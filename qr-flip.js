(() => {
  const hostsSelector = "#clientQr, #qrCanvas, .client-qr-code, [data-qr-container]";
  const qrSelector = "canvas, img";
  const socialLinks = [
    ["https://wa.me/573142613573?text=Hola%2C%20quisiera%20agendar%20una%20cita%20para%20un%20tatuaje", "WhatsApp"],
    ["https://www.instagram.com/umbra_ink_cj", "Instagram"],
    ["https://www.facebook.com/share/1JG5Ap5nT4/", "Facebook"],
    ["tel:+573142613573", "llamar", false]
  ];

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

  function syncBack(stage) {
    const back = stage.querySelector(".qr-flip-back");
    if (!back) return;

    let links = back.querySelector(":scope > .qr-flip-links");
    if (!links) {
      links = document.createElement("div");
      links.className = "qr-flip-links";
    }

    const existingLinks = [...links.querySelectorAll("a")];
    const linksMatch = existingLinks.length === socialLinks.length && socialLinks.every(([href, label, external = true], index) => {
      const link = existingLinks[index];
      return link.getAttribute("href") === href
        && link.textContent === label
        && link.getAttribute("target") === (external ? "_blank" : null)
        && link.getAttribute("rel") === (external ? "noopener noreferrer" : null);
    });
    if (!linksMatch) {
      links.replaceChildren(...socialLinks.map(([href, label, external]) => createLink(href, label, external)));
    }

    let backButton = back.querySelector(":scope > button");
    if (!backButton) {
      backButton = document.createElement("button");
    }
    if (backButton.type !== "button") backButton.type = "button";
    if (backButton.textContent !== "Volver al QR") backButton.textContent = "Volver al QR";

    if (back.children.length !== 2 || back.children[0] !== links || back.children[1] !== backButton) {
      back.replaceChildren(links, backButton);
    }
  }

  function enhanceHost(host) {
    const stage = host.querySelector(":scope > .qr-flip-stage");
    const qrNodes = [...host.querySelectorAll(qrSelector)]
      .filter(node => !node.closest(".qr-flip-stage"));

    if (stage) {
      const front = stage.querySelector(".qr-flip-front");
      if (front) qrNodes.forEach(node => front.append(node));
      syncBack(stage);
      return;
    }

    const visibleQr = qrNodes.find(node => node.getClientRects().length > 0) || qrNodes[0];
    if (!visibleQr) return;

    const bounds = visibleQr.getBoundingClientRect();
    const width = bounds.width || visibleQr.naturalWidth || visibleQr.width;
    const height = bounds.height || visibleQr.naturalHeight || visibleQr.height;
    if (!width || !height) return;

    const newStage = document.createElement("div");
    newStage.className = "qr-flip-stage";
    newStage.style.width = `${Math.round(width)}px`;
    newStage.style.height = `${Math.round(height)}px`;
    newStage.tabIndex = 0;
    newStage.setAttribute("role", "group");
    newStage.setAttribute("aria-label", "Código QR. Pulsa Enter o espacio para ver las redes sociales.");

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
    links.append(...socialLinks.map(([href, label, external]) => createLink(href, label, external)));

    const backButton = document.createElement("button");
    backButton.type = "button";
    backButton.textContent = "Volver al QR";
    back.append(links, backButton);
    inner.append(front, back);
    newStage.append(inner);
    host.append(newStage);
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
      const target = record.target instanceof Element ? record.target : record.target.parentElement;
      const host = target?.closest(hostsSelector);
      if (host) enhanceHost(host);
      else {
        const stage = target?.closest(".qr-flip-stage");
        if (stage) syncBack(stage);
      }

      if (record.type === "childList") {
        scan(record.target);
        record.addedNodes.forEach(node => {
          if (node instanceof Element) scan(node);
        });
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
})();
