(() => {
  "use strict";

  const clientView = document.querySelector("#clientView");
  const cardCode = new URLSearchParams(window.location.search).get("card");
  if (!clientView || !cardCode) return;

  const storageKey = `umbra-card-celebration:${encodeURIComponent(cardCode)}`;
  const messageText = "¡Wuu! Completaste tus 3 sellos — Reclama ya tu premio";

  function alreadyShown() {
    try {
      return window.sessionStorage.getItem(storageKey) === "shown";
    } catch (error) {
      console.warn("Could not read the card celebration session flag", error);
      return false;
    }
  }

  function markShown() {
    try {
      window.sessionStorage.setItem(storageKey, "shown");
    } catch (error) {
      console.warn("Could not save the card celebration session flag", error);
    }
  }

  function removeCelebration(notice, confetti) {
    notice.remove();
    confetti.remove();
  }

  function celebrate() {
    const notice = document.createElement("aside");
    notice.className = "card-celebration";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");

    const message = document.createElement("span");
    message.textContent = messageText;

    const closeButton = document.createElement("button");
    closeButton.className = "card-celebration-close";
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Cerrar aviso de celebración");
    closeButton.textContent = "×";
    notice.append(message, closeButton);

    const confetti = document.createElement("div");
    confetti.className = "card-celebration-confetti";
    confetti.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 24; index += 1) {
      const piece = document.createElement("span");
      piece.style.setProperty("--x", `${(index * 43) % 100}%`);
      piece.style.setProperty("--drift", `${(index % 2 ? 1 : -1) * (18 + (index % 5) * 8)}px`);
      piece.style.setProperty("--rotation", `${180 + (index % 4) * 90}deg`);
      piece.style.setProperty("--delay", `${(index % 6) * 0.07}s`);
      piece.style.setProperty("--hue", `${(index * 47) % 360}`);
      confetti.append(piece);
    }

    closeButton.addEventListener("click", event => {
      event.stopPropagation();
      removeCelebration(notice, confetti);
    }, { once: true });

    document.body.append(confetti, notice);
    window.setTimeout(() => removeCelebration(notice, confetti), 6000);
  }

  function checkCard() {
    if (!document.body.classList.contains("client-mode")) return;

    const card = clientView.querySelector(".loyalty-card");
    if (!card) return;

    const counter = card.querySelector("#stampCounter")?.textContent || "";
    const rewardReady = card.querySelector(".reward-ready") !== null;
    const complete = /SELLOS\s*3\s*\/\s*3/i.test(counter) || rewardReady;
    if (!complete) return;

    observer.disconnect();
    if (alreadyShown()) return;

    markShown();
    celebrate();
  }

  const observer = new MutationObserver(checkCard);
  observer.observe(clientView, { childList: true, subtree: true, characterData: true });
  checkCard();
})();
