(() => {
  "use strict";

  const MAX_STAMPS = 3;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let started = false;
  let active = null;
  let revealPromise = null;

  function wait(milliseconds) {
    if (!active || active.skip || reducedMotion.matches) return Promise.resolve();
    return new Promise(resolve => {
      const timer = window.setTimeout(() => {
        active?.timers.delete(timer);
        resolve();
      }, milliseconds);
      active.timers.add(timer);
      active.resolvers.add(resolve);
    });
  }

  function finish() {
    const view = document.querySelector("#clientView");
    const stamps = [...view.querySelectorAll(".stamp")];
    stamps.forEach(stamp => {
      stamp.classList.add("is-revealed");
      if (stamp.dataset.earned === "true") stamp.classList.add("is-inked");
    });
    const count = stamps.filter(stamp => stamp.dataset.earned === "true").length;
    updateProgress(count);
    if (count === 2) showAnticipation();
    else if (count === MAX_STAMPS) showReward();
    view.classList.remove("reveal-active");
    document.querySelector("#skipRevealBtn").classList.add("hidden");
  }

  function updateProgress(count) {
    const progress = document.querySelector(".stamp-progress");
    if (!progress) return;
    progress.setAttribute("aria-valuenow", String(count));
    progress.querySelector("i").style.width = `${(count / MAX_STAMPS) * 100}%`;
  }

  function setStatus(message) {
    const status = document.querySelector("#revealStatus");
    if (status) status.textContent = message;
  }

  function showAnticipation() {
    const thirdStamp = document.querySelectorAll("#stampGrid .stamp")[2];
    thirdStamp?.classList.add("is-anticipating");
    document.querySelector("#clientView").classList.add("reveal-anticipating");
    setStatus("UN PASO MÁS CERCA");
    window.UmbraAudioManager?.play("glow");
  }

  function showReward() {
    const rewards = Number(document.querySelector("#stampGrid")?.dataset.rewards || 0);
    if (rewards < 1) return;
    document.querySelector("#clientView").classList.add("reveal-complete");
    setStatus("RECOMPENSA DESBLOQUEADA");
    window.UmbraAudioManager?.play("reward");
    window.UmbraCelebration?.show("RECOMPENSA DESBLOQUEADA", "Tatuaje Flash gratis disponible en el estudio.");
  }

  async function reveal({ stamps, rewards }) {
    const view = document.querySelector("#clientView");
    const grid = document.querySelector("#stampGrid");
    const slots = [...grid.querySelectorAll(".stamp")];
    grid.dataset.rewards = String(rewards);
    active = { skip: false, timers: new Set(), resolvers: new Set() };
    view.classList.add("reveal-active");
    document.querySelector("#skipRevealBtn").classList.remove("hidden");
    window.UmbraAudioManager?.play("open");

    if (stamps === 0) {
      for (const slot of slots) {
        await wait(45);
        if (active.skip) break;
        slot.classList.add("is-revealed");
      }
    } else if (reducedMotion.matches) {
      slots.forEach(slot => slot.classList.add("is-revealed"));
      for (let index = 0; index < stamps; index += 1) {
        slots[index].classList.add("is-inked");
      }
      updateProgress(stamps);
    } else {
      let revealedStamps = 0;
      for (const slot of slots) {
        await wait(135);
        if (active.skip) break;
        slot.classList.add("is-revealed");
        if (slot.dataset.earned === "true") {
          slot.classList.add("is-inked");
          revealedStamps += 1;
          window.UmbraAudioManager?.play("stamp");
          updateProgress(revealedStamps);
        }
      }
    }

    if (stamps > 0) {
      window.UmbraAudioManager?.play("progress");
      await wait(190);
    }

    if (active.skip) finish();
    else if (stamps === 2) showAnticipation();
    else if (stamps === MAX_STAMPS) showReward();
    view.classList.remove("reveal-active");
    document.querySelector("#skipRevealBtn").classList.add("hidden");
    active = null;
  }

  function skip() {
    if (!active) return;
    active.skip = true;
    active.timers.forEach(timer => window.clearTimeout(timer));
    active.timers.clear();
    active.resolvers.forEach(resolve => resolve());
    active.resolvers.clear();
  }

  function play(state) {
    if (started) return revealPromise;
    started = true;
    const stamps = Math.max(0, Math.min(MAX_STAMPS, Number(state.stamps) || 0));
    const rewards = Math.max(0, Number(state.rewards) || 0);
    revealPromise = reveal({ stamps, rewards });
    return revealPromise;
  }

  window.UmbraRewardReveal = { play, skip };
})();
