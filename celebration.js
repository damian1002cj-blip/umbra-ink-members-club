(() => {
  "use strict";

  let activeCelebration = null;
  let timeout = null;

  function dismiss() {
    activeCelebration?.remove();
    activeCelebration = null;
    window.clearTimeout(timeout);
  }

  function show(title, detail) {
    if (activeCelebration) return;
    const notice = document.createElement("aside");
    notice.className = "card-celebration";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");

    const copy = document.createElement("span");
    const heading = document.createElement("strong");
    heading.textContent = title;
    const description = document.createElement("small");
    description.textContent = detail;
    copy.append(heading, description);

    const closeButton = document.createElement("button");
    closeButton.className = "card-celebration-close";
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Cerrar aviso de recompensa");
    closeButton.textContent = "×";
    closeButton.addEventListener("click", dismiss, { once: true });

    const particles = document.createElement("div");
    particles.className = "card-celebration-particles";
    particles.setAttribute("aria-hidden", "true");
    const flash = document.createElement("div");
    flash.className = "card-celebration-flash";
    const waves = document.createElement("div");
    waves.className = "card-celebration-waves";
    for (let index = 0; index < 3; index += 1) {
      const wave = document.createElement("i");
      wave.style.setProperty("--delay", `${index * 0.16}s`);
      waves.append(wave);
    }
    particles.append(flash, waves);
    for (let index = 0; index < 24; index += 1) {
      const particle = document.createElement("span");
      particle.style.setProperty("--x", `${(index * 41) % 100}%`);
      particle.style.setProperty("--drift", `${(index % 2 ? 1 : -1) * (18 + (index % 5) * 7)}px`);
      particle.style.setProperty("--delay", `${(index % 6) * 0.08}s`);
      particles.append(particle);
    }

    activeCelebration = notice;
    document.body.append(particles, notice);
    timeout = window.setTimeout(() => {
      particles.remove();
      dismiss();
    }, 5600);
  }

  window.UmbraCelebration = { show };
})();
