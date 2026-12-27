(() => {
  const qrHost = document.querySelector("#clientView #clientQr");
  if (!qrHost) return;

  const qrSelector = "canvas, img";

  function createLink(href, label, external = true) {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    if (external) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    return link;
  }

  function enhanceQr() {
    if (qrHost.querySelector(":scope > .qr-flip-stage")) return;

    const qrNodes = [...qrHost.querySelectorAll(qrSelector)]
      .filter(node => !node.closest(".qr-flip-stage"));
    const visibleQr = qrNodes.find(node => node.getClientRects().length > 0) || qrNodes[0];
    if (!visibleQr) return;

    const bounds = visibleQr.getBoundingClientRect();
    const width = bounds.width || visibleQr.naturalWidth || visibleQr.width;
    const height = bounds.height || visibleQr.naturalHeight || visibleQr.height;
    if (!width || !height) return;

    const stage = document.createElement("div");
    stage.className = "qr-flip-stage";
    stage.style.width = `${Math.round(width)}px`;
    stage.style.height = `${Math.round(height)}px`;
    stage.tabIndex = 0;
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "Código QR. Pulsa Enter o espacio para ver las redes sociales.");

    const inner = document.createElement("div");
    inner.className = "qr-flip-inner";

    const front = document.createElement("div");
    front.className = "qr-flip-face qr-flip-front";
    front.setAttribute("aria-hidden", "false");
    front.inert = false;
    qrNodes.forEach(node => front.append(node));

    const back = document.createElement("div");
    back.className = "qr-flip-face qr-flip-back";
    back.setAttribute("aria-hidden", "true");
    back.inert = true;

    const links = document.createElement("div");
    links.className = "qr-flip-links";
    links.append(
      createLink("https://wa.me/573142613573?text=Hola%2C%20quisiera%20agendar%20una%20cita%20para%20un%20tatuaje", "WhatsApp"),
      createLink("https://www.instagram.com/umbra_ink_cj", "Instagram"),
      createLink("https://www.facebook.com/share/1JG5Ap5nT4/", "Facebook"),
      createLink("tel:+573142613573", "llamar", false)
    );

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.textContent = "Volver al QR";
    back.append(links, backButton);
    inner.append(front, back);
    stage.append(inner);
    qrHost.append(stage);
  }

  function setFlipped(stage, flipped) {
    stage.classList.toggle("is-flipped", flipped);
    stage.setAttribute("aria-label", flipped
      ? "Redes sociales de UMBRA INK. Pulsa Enter o espacio para volver al código QR."
      : "Código QR. Pulsa Enter o espacio para ver las redes sociales.");
    stage.querySelector(".qr-flip-front")?.setAttribute("aria-hidden", String(flipped));
    stage.querySelector(".qr-flip-back")?.setAttribute("aria-hidden", String(!flipped));
    stage.querySelector(".qr-flip-front").inert = flipped;
    stage.querySelector(".qr-flip-back").inert = !flipped;
  }

  qrHost.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    const stage = target?.closest(".qr-flip-stage");
    if (!stage) return;

    if (target.closest(".qr-flip-back a")) {
      event.stopPropagation();
      return;
    }

    event.stopPropagation();
    if (target.closest(".qr-flip-back button")) {
      setFlipped(stage, false);
      return;
    }

    setFlipped(stage, !stage.classList.contains("is-flipped"));
  });

  qrHost.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target instanceof Element ? event.target : null;
    const stage = target?.closest(".qr-flip-stage");
    if (!stage) return;

    event.stopPropagation();
    if (target.closest(".qr-flip-back a, .qr-flip-back button")) return;

    event.preventDefault();
    setFlipped(stage, !stage.classList.contains("is-flipped"));
  });

  enhanceQr();
  new MutationObserver(enhanceQr).observe(qrHost, { childList: true });
})();
