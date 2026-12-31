(() => {
  const ignoreSelector = [
    "button",
    "a",
    "input",
    "select",
    "textarea",
    "[data-action]",
    "[data-qr]",
    "[data-copy]",
    "[data-copy-link]",
    "[data-whatsapp]",
    "[data-stamp]",
    "[data-history]",
    "[data-edit]"
  ].join(",");

  function enhanceCard(card) {
    if (card.querySelector(":scope > .flip-card-inner")) return;

    const inner = document.createElement("div");
    inner.className = "flip-card-inner";

    const front = document.createElement("div");
    front.className = "flip-card-front";
    while (card.firstChild) front.append(card.firstChild);

    const back = document.createElement("div");
    back.className = "flip-card-back";
    back.innerHTML = `
      <div class="flip-card-back-content">
        <h2>Términos y condiciones</h2>
        <p>Promoción de fidelidad UMBRA INK Members Club.</p>
        <ul>
          <li>Al completar 3 sellos, puedes reclamar un tatuaje Flash gratis.</li>
          <li>El premio aplica únicamente a diseños Flash participantes y está sujeto a disponibilidad y a la agenda del estudio.</li>
          <li>Los sellos no vencen. Presenta esta tarjeta en el estudio para validar el progreso y reclamar el premio.</li>
          <li>El premio no es canjeable por dinero ni transferible a otra persona.</li>
        </ul>
        <button type="button" data-flip-back>Volver al frente</button>
      </div>`;

    card.append(inner);
    inner.append(front, back);
    card.tabIndex = 0;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", "Tarjeta de fidelidad. Pulsa Enter o espacio para alternar y ver los términos y condiciones.");
  }

  function prepareCards() {
    document.querySelectorAll(".client-view .loyalty-card").forEach(enhanceCard);
  }

  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const backButton = target.closest("[data-flip-back]");
    if (backButton) {
      const card = backButton.closest(".loyalty-card");
      if (card?.classList.contains("is-flipped")) {
        card.classList.remove("is-flipped");
        window.UmbraAudioManager?.playCardFlip(false);
      }
      return;
    }

    const card = target.closest(".client-view .loyalty-card");
    if (!card || target.closest(ignoreSelector)) return;
    card.classList.toggle("is-flipped");
    window.UmbraAudioManager?.playCardFlip(card.classList.contains("is-flipped"));
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target instanceof Element ? event.target : null;
    const card = target?.closest(".client-view .loyalty-card");
    if (!card || target.closest(ignoreSelector)) return;

    event.preventDefault();
    card.classList.toggle("is-flipped");
    window.UmbraAudioManager?.playCardFlip(card.classList.contains("is-flipped"));
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", prepareCards, { once: true });
  } else {
    prepareCards();
  }
})();
