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
  let enabled = false;
  let unlocked = false;
  let currentAudio = null;
  let queuedSound = null;
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  let audioContext = null;

  try {
    enabled = window.localStorage.getItem(preferenceKey) === "true";
  } catch (error) {
    console.warn("Could not read the sound preference", error);
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    try {
      window.localStorage.setItem(preferenceKey, String(enabled));
    } catch (error) {
      console.warn("Could not save the sound preference", error);
    }
    if (!enabled) {
      queuedSound = null;
      currentAudio?.pause();
      currentAudio = null;
    } else {
      playQueued();
    }
  }

  function playQueued() {
    if (!enabled || !unlocked || currentAudio || !queuedSound) return;
    const name = queuedSound;
    queuedSound = null;
    const audio = new Audio(sounds[name]);
    audio.preload = "auto";
    audio.volume = name === "reward" ? 0.3 : 0.18;
    currentAudio = audio;
    audio.addEventListener("ended", () => {
      if (currentAudio === audio) {
        currentAudio = null;
        playQueued();
      }
    }, { once: true });
    audio.play().catch(error => {
      if (currentAudio === audio) currentAudio = null;
      if (error.name !== "NotAllowedError") {
        console.warn(`Could not play the ${name} sound`, error);
      }
    });
  }

  function play(name) {
    if (!enabled || !sounds[name]) return false;
    if (!unlocked) return false;
    queuedSound = name;
    playQueued();
    return true;
  }

  function unlockAudio() {
    unlocked = true;
    if (AudioContextConstructor && !audioContext) {
      audioContext = new AudioContextConstructor();
    }
    if (audioContext?.state === "suspended") {
      audioContext.resume().catch(error => {
        if (error.name !== "NotAllowedError") {
          console.warn("Could not resume the audio context", error);
        }
      });
    }
    playQueued();
  }

  function playTone(frequency, startTime, duration, volume) {
    if (!audioContext || audioContext.state !== "running") return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.03);
  }

  function playStamp(index) {
    if (!enabled || !unlocked || !audioContext || audioContext.state !== "running") return false;
    const notes = [523.25, 659.25, 783.99];
    playTone(notes[Math.max(0, Math.min(notes.length - 1, index - 1))], audioContext.currentTime, 0.34, 0.13);
    return true;
  }

  function playFinal(completed) {
    if (!enabled || !unlocked || !audioContext || audioContext.state !== "running") return false;
    const start = audioContext.currentTime;
    const notes = completed ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    notes.forEach((note, index) => playTone(note, start + index * 0.045, 0.62, 0.1));
    return true;
  }

  document.addEventListener("pointerdown", unlockAudio, { capture: true, once: true });
  document.addEventListener("keydown", unlockAudio, { capture: true, once: true });
  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("#clientView button:not(#soundToggle)")) play("button");
  });

  window.UmbraAudioManager = {
    get enabled() { return enabled; },
    play,
    playStamp,
    playFinal,
    setEnabled
  };
})();
