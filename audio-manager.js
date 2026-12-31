(() => {
  "use strict";

  const preferenceKey = "umbra-sound-enabled";
  const sounds = {
    open: "sounds/card-open.wav",
    stamp: "sounds/stamp.wav",
    glow: "sounds/glow.wav",
    progress: "sounds/progress.wav",
    reward: "sounds/reward.wav",
    button: "sounds/button.wav",
    flip: "sounds/flip.wav"
  };
  const soundVolumes = {
    open: 0.85,
    stamp: 0.90,
    glow: 0.85,
    progress: 0.85,
    reward: 0.85,
    button: 0.75,
    flip: 0.95
  };
  const interactionVolumes = {
    qrFlip: 0.85,
    qrReturn: 0.85,
    qrConfirm: 0.85,
    instagram: 0.85,
    facebook: 0.85,
    whatsapp: 0.85,
    phone: 0.75
  };
  const NORMALIZED_PEAK = 0.9;
  const MAX_TONE_PEAK = 0.68;
  const interactionSounds = {
    qrFlip: [[440, 0, 0.16, 0.08], [660, 0.065, 0.13, 0.06]],
    qrReturn: [[660, 0, 0.12, 0.07], [440, 0.045, 0.16, 0.06]],
    qrConfirm: [[880, 0, 0.1, 0.045]],
    instagram: [[740, 0, 0.075, 0.055], [988, 0.045, 0.085, 0.045]],
    facebook: [[659, 0, 0.1, 0.045]],
    whatsapp: [[523, 0, 0.08, 0.05], [784, 0.05, 0.1, 0.045]],
    phone: [[440, 0, 0.12, 0.045]]
  };
  const stampNotes = [523.25, 659.25, 783.99];
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  const decodedSounds = new Map();
  const decodedPeaks = new WeakMap();
  const activeSources = new Set();
  const activeTones = new Set();
  let enabled = true;
  let unlocked = false;
  let audioContext = null;
  let masterGain = null;
  let noiseBuffer = null;
  let pendingInteractions = [];
  let pendingSounds = [];
  let pendingFlips = [];
  let pendingStamps = [];
  let pendingFinals = 0;
  let stampSequence = null;

  try {
    const preference = window.localStorage.getItem(preferenceKey);
    enabled = preference !== "false";
  } catch (error) {
    console.warn("Could not read the sound preference", error);
  }

  function publishState() {
    document.dispatchEvent(new CustomEvent("umbra-audio-state-change", {
      detail: { enabled }
    }));
  }

  function setEnabled(value, persist = true) {
    enabled = Boolean(value);
    if (persist) {
      try {
        window.localStorage.setItem(preferenceKey, String(enabled));
      } catch (error) {
        console.warn("Could not save the sound preference", error);
      }
    }

    if (!enabled) {
      pendingInteractions = [];
      pendingSounds = [];
      pendingFlips = [];
      pendingStamps = [];
      pendingFinals = 0;
      stampSequence = null;
      activeSources.forEach(source => source.stop());
      activeTones.forEach(oscillator => oscillator.stop());
      activeSources.clear();
      activeTones.clear();
    }
    publishState();
  }

  function getAudioContext() {
    if (!audioContext && AudioContextConstructor) {
      try {
        audioContext = new AudioContextConstructor({ latencyHint: "interactive" });
      } catch (error) {
        console.warn("Could not initialize audio with interactive latency; retrying with defaults", error);
        audioContext = new AudioContextConstructor();
      }
      masterGain = audioContext.createGain();
      const limiter = audioContext.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-2, audioContext.currentTime);
      limiter.knee.setValueAtTime(2, audioContext.currentTime);
      limiter.ratio.setValueAtTime(12, audioContext.currentTime);
      limiter.attack.setValueAtTime(0.003, audioContext.currentTime);
      limiter.release.setValueAtTime(0.12, audioContext.currentTime);
      masterGain.connect(limiter);
      limiter.connect(audioContext.destination);
      audioContext.addEventListener("statechange", () => {
        if (audioContext.state === "running") flushPendingAudio();
      });
    }
    return audioContext;
  }

  function trackSource(source, collection = activeSources) {
    collection.add(source);
    source.addEventListener("ended", () => collection.delete(source), { once: true });
  }

  function playTone(frequency, startTime, duration, volume) {
    if (!audioContext || audioContext.state !== "running" || !enabled) return false;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const level = Math.min(MAX_TONE_PEAK, Math.max(0.0001, volume));
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(level, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(gain);
    gain.connect(masterGain);
    trackSource(oscillator, activeTones);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.03);
    return true;
  }

  function playInteractionNow(name) {
    const notes = interactionSounds[name];
    if (!notes || !enabled || !audioContext || audioContext.state !== "running") return false;
    const start = audioContext.currentTime;
    notes.forEach(([frequency, offset, duration, noteLevel]) => {
      const normalizedLevel = Math.min(MAX_TONE_PEAK, noteLevel * (MAX_TONE_PEAK / 0.08));
      playTone(frequency, start + offset, duration, normalizedLevel * interactionVolumes[name] / 0.85);
    });
    return true;
  }

  function playSoundNow(name, startTime = audioContext.currentTime) {
    if (!enabled || !unlocked || !audioContext || audioContext.state !== "running") return false;
    const decoded = loadSound(name);
    decoded.then(buffer => {
      if (!buffer || !enabled || !unlocked || audioContext.state !== "running") return;
      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      let peak = decodedPeaks.get(buffer);
      if (peak === undefined) {
        peak = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
          const samples = buffer.getChannelData(channel);
          for (let index = 0; index < samples.length; index += 1) {
            peak = Math.max(peak, Math.abs(samples[index]));
          }
        }
        decodedPeaks.set(buffer, peak);
      }
      if (peak === 0) return;
      source.buffer = buffer;
      gain.gain.value = (NORMALIZED_PEAK / peak) * soundVolumes[name];
      source.connect(gain);
      gain.connect(masterGain);
      trackSource(source);
      source.start(Math.max(audioContext.currentTime, startTime));
    }).catch(error => console.warn(`Could not play the ${name} sound`, error));
    return true;
  }

  function loadSound(name) {
    let decoded = decodedSounds.get(name);
    if (!decoded) {
      decoded = fetch(sounds[name])
        .then(response => {
          if (!response.ok) throw new Error(`Could not load ${sounds[name]} (${response.status})`);
          return response.arrayBuffer();
        })
        .then(buffer => audioContext.decodeAudioData(buffer))
        .catch(error => {
          decodedSounds.delete(name);
          console.warn(`Could not load the ${name} sound`, error);
          return null;
        });
      decodedSounds.set(name, decoded);
    }
    return decoded;
  }

  function playFlipTexture(towardBack) {
    if (!enabled || !audioContext || audioContext.state !== "running") return false;
    const start = audioContext.currentTime;
    const volume = soundVolumes.flip;
    const duration = 0.42;
    if (!noiseBuffer) {
      noiseBuffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * duration), audioContext.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let index = 0; index < samples.length; index += 1) {
        samples[index] = Math.random() * 2 - 1;
      }
    }

    const noise = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const noiseGain = audioContext.createGain();
    noise.buffer = noiseBuffer;
    filter.type = "bandpass";
    filter.Q.setValueAtTime(0.8, start);
    filter.frequency.setValueAtTime(towardBack ? 1900 : 1400, start);
    filter.frequency.exponentialRampToValueAtTime(towardBack ? 750 : 950, start + duration);
    noiseGain.gain.setValueAtTime(0.0001, start);
    noiseGain.gain.exponentialRampToValueAtTime(0.11 * volume, start + 0.025);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(masterGain);
    trackSource(noise);
    noise.start(start);
    noise.stop(start + duration + 0.02);

    const resonance = audioContext.createOscillator();
    const resonanceGain = audioContext.createGain();
    const firstFrequency = towardBack ? 760 : 1180;
    const lastFrequency = towardBack ? 1180 : 760;
    resonance.type = "triangle";
    resonance.frequency.setValueAtTime(firstFrequency, start);
    resonance.frequency.exponentialRampToValueAtTime(lastFrequency, start + 0.18);
    resonanceGain.gain.setValueAtTime(0.0001, start);
    resonanceGain.gain.exponentialRampToValueAtTime(0.09 * volume, start + 0.018);
    resonanceGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
    resonance.connect(resonanceGain);
    resonanceGain.connect(masterGain);
    trackSource(resonance, activeTones);
    resonance.start(start);
    resonance.stop(start + 0.32);
    return true;
  }

  function playCardFlip(towardBack) {
    const filePlayed = play("flip");
    if (!enabled) return false;
    if (!unlocked || !audioContext || audioContext.state !== "running") {
      pendingFlips.push(Boolean(towardBack));
      if (unlocked) unlockAudio();
      return filePlayed;
    }
    playFlipTexture(Boolean(towardBack));
    return true;
  }

  function flushPendingAudio() {
    if (!enabled || !unlocked || !audioContext || audioContext.state !== "running") return;
    const interactions = pendingInteractions;
    pendingInteractions = [];
    interactions.forEach(playInteractionNow);
    const queuedSounds = pendingSounds;
    pendingSounds = [];
    queuedSounds.forEach(name => playSoundNow(name));
    const queuedFlips = pendingFlips;
    pendingFlips = [];
    queuedFlips.forEach(towardBack => playFlipTexture(towardBack));
    const queuedStamps = pendingStamps;
    pendingStamps = [];
    const stampStart = audioContext.currentTime + 0.02;
    queuedStamps.forEach((noteIndex, index) => {
      playStampNow(noteIndex, stampStart + index * 0.22);
    });
    const queuedFinals = pendingFinals;
    pendingFinals = 0;
    for (let index = 0; index < queuedFinals; index += 1) playFinalNow();
  }

  function unlockAudio() {
    if (!enabled || !AudioContextConstructor) return;
    unlocked = true;
    const context = getAudioContext();
    if (!context) return;
    Object.keys(sounds).forEach(loadSound);

    if (context.state === "suspended") {
      context.resume().then(flushPendingAudio).catch(error => {
        console.warn("Could not resume the audio context after user interaction", error);
      });
    } else {
      flushPendingAudio();
    }
  }

  function play(name) {
    if (!enabled || !sounds[name]) return false;
    if (!audioContext || audioContext.state !== "running") {
      pendingSounds.push(name);
      if (unlocked) unlockAudio();
      return false;
    }
    if (!unlocked) {
      pendingSounds.push(name);
      return false;
    }
    return playSoundNow(name);
  }

  function playInteraction(name) {
    if (!enabled || !interactionSounds[name]) return false;
    if (!unlocked || audioContext?.state === "suspended") unlockAudio();
    if (!unlocked || !audioContext || audioContext.state !== "running") {
      if (unlocked) pendingInteractions.push(name);
      return false;
    }
    return playInteractionNow(name);
  }

  function playStampNow(noteIndex, startTime = audioContext.currentTime) {
    const played = playSoundNow("stamp", startTime);
    if (played) playTone(stampNotes[noteIndex], startTime, 0.3, 0.2);
    return played;
  }

  function prepareStampSequence(count) {
    if (!enabled || count <= 0) {
      stampSequence = null;
      return;
    }
    stampSequence = {
      count: Math.min(stampNotes.length, count),
      attempted: new Set()
    };
  }

  function playStamp(index) {
    if (!enabled || !Number.isFinite(index) || index < 1 || index > stampNotes.length) return false;
    const noteIndex = Math.floor(index) - 1;
    if (stampSequence && noteIndex >= stampSequence.count) return false;
    if (stampSequence?.attempted.has(noteIndex)) return true;
    stampSequence?.attempted.add(noteIndex);
    if (!unlocked || !audioContext || audioContext.state !== "running") {
      pendingStamps.push(noteIndex);
      if (unlocked) unlockAudio();
      return false;
    }
    const played = playStampNow(noteIndex);
    return played;
  }

  function completeStampSequence() {
    stampSequence = null;
  }

  function playFinalNow() {
    play("reward");
    playTone(1046.5, audioContext.currentTime, 0.34, 0.2);
    return true;
  }

  function playFinal(completed) {
    if (!completed || !enabled) return false;
    if (!unlocked || !audioContext || audioContext.state !== "running") {
      pendingFinals += 1;
      if (unlocked) unlockAudio();
      return false;
    }
    return playFinalNow();
  }

  document.addEventListener("pointerdown", unlockAudio, { capture: true, once: true });
  document.addEventListener("keydown", unlockAudio, { capture: true, once: true });
  document.addEventListener("click", event => {
    if (enabled) unlockAudio();
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest("button");
    if (button
      && !button.matches("#soundToggle, [data-stamp], [data-flip-back]")
      && !button.closest(".qr-flip-stage")) play("button");
  });
  window.addEventListener("storage", event => {
    if (event.key !== preferenceKey) return;
    setEnabled(event.newValue !== "false", false);
  });

  window.UmbraAudioManager = {
    get enabled() { return enabled; },
    play,
    playInteraction,
    playCardFlip,
    playStamp,
    playFinal,
    prepareStampSequence,
    completeStampSequence,
    setEnabled
  };
})();
