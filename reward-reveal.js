(() => {
  "use strict";

  const MAX_STAMPS = 3;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let started = false;
  let active = null;
  let revealPromise = null;

  function wait(milliseconds) {
    if (!active || active.skip) return Promise.resolve();
    if (reducedMotion.matches) milliseconds = Math.min(milliseconds, 320);
    return new Promise(resolve => {
      let timer;
      const finishWait = () => {
        active?.timers.delete(timer);
        active?.resolvers.delete(finishWait);
        resolve();
      };
      timer = window.setTimeout(finishWait, milliseconds);
      active.timers.add(timer);
      active.resolvers.add(finishWait);
    });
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

  function celebrateFinal(count, rewards) {
    const view = document.querySelector("#clientView");
    const completed = count === MAX_STAMPS && rewards > 0;
    view.classList.add("reveal-finale");
    window.setTimeout(() => view.classList.remove("reveal-finale"), 1100);
    window.UmbraAudioManager?.playFinal(completed);

    if (completed) {
      view.classList.add("reveal-complete");
      setStatus("RECOMPENSA DESBLOQUEADA");
      window.UmbraCelebration?.show(
        "¡RECOMPENSA DESBLOQUEADA!",
        "Tatuaje Flash gratis disponible en el estudio."
      );
    } else if (count === 2) {
      setStatus("¡UN PASO MÁS CERCA!");
    } else if (count === 1) {
      setStatus("¡BUEN COMIENZO! SIGUE SUMANDO SELLOS.");
    }
  }

  function finish(count, rewards) {
    const view = document.querySelector("#clientView");
    const stamps = [...view.querySelectorAll(".stamp")];
    stamps.forEach((stamp, index) => {
      stamp.classList.add("is-revealed");
      if (index < count) stamp.classList.add("is-inked");
    });
    updateProgress(count);
    if (count > 0) celebrateFinal(count, rewards);
    view.classList.remove("reveal-active");
    document.querySelector("#skipRevealBtn").classList.add("hidden");
    window.UmbraAudioManager?.completeStampSequence();
    active = null;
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
      updateProgress(0);
      setStatus("EMPIEZA A COLECCIONAR TUS SELLOS.");
      await wait(480);
      view.classList.remove("reveal-active");
      document.querySelector("#skipRevealBtn").classList.add("hidden");
      window.UmbraAudioManager?.completeStampSequence();
      active = null;
      return;
    }

    window.UmbraAudioManager?.prepareStampSequence(stamps);
    await wait(560);
    for (let index = 0; index < stamps; index += 1) {
      if (active.skip) break;
      if (index > 0) await wait(620);
      if (active.skip) break;

      const stamp = slots[index];
      stamp.classList.add(`stamp-tier-${index + 1}`, "is-revealed", "is-inked");
      window.UmbraAudioManager?.playStamp(index + 1);
      updateProgress(index + 1);
    }

    await wait(720);
    finish(stamps, rewards);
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
