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
  const activeSources = new Set();
  const activeTones = new Set();
  let enabled = true;
  let unlocked = false;
  let audioContext = null;
  let pendingInteractions = [];
  let pendingSounds = [];
  let stampSequence = null;
  let lateStampFallback = false;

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
      stampSequence = null;
      lateStampFallback = false;
      activeSources.forEach(source => source.stop());
      activeTones.forEach(oscillator => oscillator.stop());
      activeSources.clear();
      activeTones.clear();
    }
    publishState();
  }

  function getAudioContext() {
    if (!audioContext && AudioContextConstructor) {
      audioContext = new AudioContextConstructor();
    }
    return audioContext;
  }

  function playTone(frequency, startTime, duration, volume) {
    if (!audioContext || audioContext.state !== "running" || !enabled) return false;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    activeTones.add(oscillator);
    oscillator.addEventListener("ended", () => activeTones.delete(oscillator), { once: true });
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.03);
    return true;
  }

  function playInteractionNow(name) {
    const notes = interactionSounds[name];
    if (!notes || !enabled || !audioContext || audioContext.state !== "running") return false;
    const start = audioContext.currentTime;
    notes.forEach(([frequency, offset, duration, volume]) => {
      playTone(frequency, start + offset, duration, volume);
    });
    return true;
  }

  function playPendingStampSequence() {
    if (!enabled || !stampSequence
      || !audioContext || audioContext.state !== "running") return;
    const pendingNotes = stampSequence.notes.filter((_, index) =>
      stampSequence.attempted.has(index) && !stampSequence.played.has(index));
    if (!pendingNotes.length) return;
    const start = audioContext.currentTime + 0.02;
    let offset = 0;
    stampSequence.notes.forEach((note, index) => {
      if (!stampSequence.attempted.has(index) || stampSequence.played.has(index)) return;
      playTone(note, start + offset * 0.22, 0.34, 0.13);
      stampSequence.played.add(index);
      offset += 1;
    });
  }

  function flushPendingAudio() {
    if (!enabled || !unlocked || !audioContext || audioContext.state !== "running") return;
    const interactions = pendingInteractions;
    pendingInteractions = [];
    interactions.forEach(playInteractionNow);
    const queuedSounds = pendingSounds;
    pendingSounds = [];
    queuedSounds.forEach(playSoundNow);
    playPendingStampSequence();
    if (lateStampFallback) {
      lateStampFallback = false;
      playTone(659.25, audioContext.currentTime, 0.18, 0.08);
    }
  }

  function unlockAudio() {
    if (!enabled || !AudioContextConstructor) return;
    unlocked = true;
    const context = getAudioContext();
    if (!context) return;

    if (context.state === "suspended") {
      context.resume().then(flushPendingAudio).catch(error => {
        if (error.name !== "NotAllowedError") {
          console.warn("Could not resume the audio context", error);
        }
      });
    } else {
      flushPendingAudio();
    }
  }

  function playSoundNow(name) {
    if (!enabled || !unlocked || !audioContext || audioContext.state !== "running") return false;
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

    decoded.then(buffer => {
      if (!buffer || !enabled || !unlocked || audioContext.state !== "running") return;
      const source = audioContext.createBufferSource();
      const gain = audioContext.createGain();
      source.buffer = buffer;
      gain.gain.value = name === "reward" ? 0.3 : 0.18;
      source.connect(gain);
      gain.connect(audioContext.destination);
      activeSources.add(source);
      source.addEventListener("ended", () => activeSources.delete(source), { once: true });
      source.start();
    });
    return true;
  }

  function play(name) {
    if (!enabled || !sounds[name] || !unlocked) return false;
    if (!audioContext || audioContext.state !== "running") {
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

  function prepareStampSequence(count) {
    if (!enabled || count <= 0) {
      stampSequence = null;
      lateStampFallback = false;
      return;
    }
    stampSequence = {
      notes: stampNotes.slice(0, Math.min(stampNotes.length, count)),
      attempted: new Set(),
      played: new Set()
    };
    lateStampFallback = false;
  }

  function playStamp(index) {
    if (!enabled || !Number.isFinite(index) || index < 1 || index > stampNotes.length) return false;
    const noteIndex = Math.floor(index) - 1;
    if (stampSequence?.played.has(noteIndex)) return true;
    stampSequence?.attempted.add(noteIndex);
    if (!unlocked || !audioContext || audioContext.state !== "running") return false;
    const played = playTone(stampNotes[noteIndex], audioContext.currentTime, 0.34, 0.13);
    if (played) stampSequence?.played.add(noteIndex);
    return played;
  }

  function completeStampSequence() {
    if (!stampSequence) return;
    if (enabled
      && stampSequence.played.size < stampSequence.notes.length) {
      lateStampFallback = true;
    }
    stampSequence = null;
  }

  function playFinal(completed) {
    if (!completed || !enabled || !unlocked || !audioContext || audioContext.state !== "running") return false;
    return playTone(1046.5, audioContext.currentTime, 0.34, 0.1);
  }

  document.addEventListener("pointerdown", unlockAudio, { capture: true, once: true });
  document.addEventListener("keydown", unlockAudio, { capture: true, once: true });
  document.addEventListener("click", event => {
    if (enabled) unlockAudio();
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("#clientView button:not(#soundToggle)")) play("button");
  });
  window.addEventListener("storage", event => {
    if (event.key !== preferenceKey) return;
    setEnabled(event.newValue !== "false", false);
  });

  window.UmbraAudioManager = {
    get enabled() { return enabled; },
    play,
    playInteraction,
    playStamp,
    playFinal,
    prepareStampSequence,
    completeStampSequence,
    setEnabled
  };
})();
