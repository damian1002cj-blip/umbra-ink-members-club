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
    if (!unlocked) {
      if (name === "open") queuedSound = name;
      return false;
    }
    queuedSound = name;
    playQueued();
    return true;
  }

  function unlockAudio() {
    unlocked = true;
    playQueued();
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
    setEnabled
  };
})();
