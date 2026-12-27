(() => {
  const hostsSelector = "#clientQr, #qrCanvas";
  const qrSelector = "canvas, img";
  const whatsappMessage = "Hola, quiero agendar una cita para tatuarme.\n\nMe gustaría recibir información sobre disponibilidad, precios y el proceso para reservar una sesión.\n\n¡Gracias!";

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

  function enhanceHost(host) {
    if (host.querySelector(":scope > .qr-flip-stage")) return;

    const qrNodes = [...host.querySelectorAll(qrSelector)]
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
      createLink(`https://wa.me/573142613573?text=${encodeURIComponent(whatsappMessage)}`, "314 261 3573"),
      createLink("tel:+573142613573", "Llamar", false),
      createLink("https://www.instagram.com/umbra_ink_cj", "@umbra_ink_cj"),
      createLink("https://www.facebook.com/share/1JG5Ap5nT4/", "Umbra Ink")
    );

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.textContent = "Volver al QR";
    back.append(links, backButton);
    inner.append(front, back);
    stage.append(inner);
    host.append(stage);
  }

  function scan(root = document) {
    if (root instanceof Element && root.matches(hostsSelector)) {
      enhanceHost(root);
    }
    root.querySelectorAll?.(hostsSelector).forEach(enhanceHost);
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

  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    const stage = target?.closest(".qr-flip-stage");
    if (!stage) return;

    if (target.closest(".qr-flip-back a")) {
      event.stopPropagation();
      return;
    }

    if (target.closest(".qr-flip-back button")) {
      event.stopPropagation();
      setFlipped(stage, false);
      return;
    }

    setFlipped(stage, !stage.classList.contains("is-flipped"));
  }, true);

  document.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target instanceof Element ? event.target : null;
    const stage = target?.closest(".qr-flip-stage");
    if (!stage) return;
    if (target.closest(".qr-flip-back a, .qr-flip-back button")) return;

    event.preventDefault();
    setFlipped(stage, !stage.classList.contains("is-flipped"));
  });

  scan();
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === "childList") {
        scan(record.target);
        record.addedNodes.forEach(node => {
          if (node instanceof Element) scan(node);
        });
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
