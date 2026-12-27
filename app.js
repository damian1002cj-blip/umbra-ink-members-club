const $ = selector => document.querySelector(selector);
const KEY = "umbra-ink-club-v1";
const MAX_STAMPS = 3;
let db = JSON.parse(localStorage.getItem(KEY) || '{"clients":[],"referrals":[]}');
let deferredInstall = null;

const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const id = () => Math.random().toString(36).slice(2, 10).toUpperCase();
const stampCount = client => Math.min(MAX_STAMPS, Math.max(0, Number.parseInt(client.stamps, 10) || 0));
const toast = message => {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  setTimeout(() => element.classList.remove("show"), 2600);
};
const notify = (title, body) => {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body, icon: "umbra-ink-logo.jpg" });
  }
};
const esc = value => String(value || "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));

function cardUrl(client) {
  return location.origin + location.pathname + "?card=" + encodeURIComponent(client.token);
}

function renderAdmin() {
  const query = ($("#search").value || "").toLowerCase();
  const clients = db.clients.filter(client =>
    client.name.toLowerCase().includes(query) || client.code.toLowerCase().includes(query)
  );

  $("#totalClients").textContent = db.clients.length;
  $("#pendingRewards").textContent =
    db.clients.filter(client => client.flashReady > 0).reduce((total, client) => total + client.flashReady, 0) +
    db.referrals.filter(referral => referral.status === "approved").length;
  $("#totalReferrals").textContent = db.referrals.length;
  $("#clientsList").innerHTML = clients.length
    ? clients.map(client => {
      const stamps = stampCount(client);
      const phoneDigits = String(client.phone || "").replace(/\D/g, "");
      const whatsappButton = phoneDigits
        ? `<button data-whatsapp="${client.id}">Avisar por WhatsApp</button>`
        : "";

      return `<article class="client-item">
        <div class="client-top"><b>${esc(client.name)}</b><span>${stamps}/${MAX_STAMPS} sellos</span></div>
        <div class="client-meta">${esc(client.phone || "Sin teléfono")} · ${client.code} · ${client.flashReady} Flash disponibles</div>
        <div class="actions">
          <button data-stamp="${client.id}">+ Añadir sello</button>
          <button data-qr="${client.id}">Ver QR</button>
          <button data-refer="${client.id}">Registrar referido</button>
          ${whatsappButton}
          ${client.flashReady ? `<button data-claim="${client.id}">Entregar Flash</button>` : ""}
        </div>
      </article>`;
    }).join("")
    : '<p class="empty">Aún no hay clientes registrados.</p>';

  $("#referralsList").innerHTML = db.referrals
    .filter(referral => referral.status === "pending")
    .map(referral => `<div class="client-item">
      <b>${esc(referral.friendName)}</b>
      <div class="client-meta">Recomendado por ${esc(db.clients.find(client => client.id === referral.referrerId)?.name || "Cliente")}</div>
      <button data-approve="${referral.id}">Confirmar tatuaje pagado y entregar Flash</button>
    </div>`)
    .join("") || '<p class="empty">No hay referidos pendientes.</p>';
}

function renderCard(client) {
  const stamps = stampCount(client);
  $("#clientName").textContent = client.name;
  $("#stampCounter").textContent = `SELLOS ${stamps}/${MAX_STAMPS}`;
  $("#notificationText").textContent = stamps === MAX_STAMPS
    ? `¡Completaste ${MAX_STAMPS} de ${MAX_STAMPS}! Tatuaje Flash listo.`
    : `¡Nuevo sello! Ya tienes ${stamps} de ${MAX_STAMPS}.`;
  $("#stampGrid").innerHTML = Array.from({ length: MAX_STAMPS }, (_, index) => {
    const number = index + 1;
    const complete = number <= stamps;
    const label = complete ? "Sello completado" : number === MAX_STAMPS ? "FLASH" : `SELLO ${number}`;
    const content = complete
      ? '<img src="1796765905195.jpg" alt="">'
      : label;
    return `<div class="stamp${complete ? " done" : ""}" aria-label="${label}">${content}</div>`;
  }).join("");

  $("#clientQr").innerHTML = "";
  new QRCode($("#clientQr"), {
    text: cardUrl(client),
    width: 166,
    height: 166,
    colorDark: "#111111",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
}

function showQR(client) {
  $("#qrName").textContent = client.name;
  $("#qrCanvas").innerHTML = "";
  const url = cardUrl(client);
  new QRCode($("#qrCanvas"), {
    text: url,
    width: 210,
    height: 210,
    colorDark: "#111111",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
  $("#cardUrl").value = url;
  $("#qrDialog").showModal();
}

function init() {
  const token = new URLSearchParams(location.search).get("card");
  if (token) {
    const client = db.clients.find(entry => entry.token === token);
    document.body.classList.add("client-mode");
    $("#adminView").classList.add("hidden");
    $("#clientView").classList.remove("hidden");
    if (client) renderCard(client);
    else $("#clientView").innerHTML = "<h1>Tarjeta no encontrada</h1><p class='muted'>Solicita un nuevo enlace a UMBRA INK.</p>";
  } else {
    renderAdmin();
  }
}

$("#newClientForm").addEventListener("submit", event => {
  event.preventDefault();
  const client = {
    id: id(),
    token: id() + id(),
    name: $("#newName").value.trim(),
    phone: $("#newPhone").value.trim(),
    code: "UI-" + String(db.clients.length + 1).padStart(4, "0"),
    refCode: "UMBRA-" + id().slice(0, 5),
    stamps: 0,
    flashReady: 0,
    createdAt: new Date().toISOString()
  };
  db.clients.unshift(client);
  save();
  event.target.reset();
  renderAdmin();
  showQR(client);
  toast("Tarjeta creada.");
});

$("#clientsList").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const clientId = Object.values(button.dataset)[0];
  const client = db.clients.find(entry => entry.id === clientId);
  if (!client) return;

  if (button.dataset.stamp) {
    const stamps = stampCount(client);
    if (stamps < MAX_STAMPS) {
      client.stamps = stamps + 1;
      if (client.stamps === MAX_STAMPS) {
        client.flashReady++;
        notify("UMBRA INK", "¡Has desbloqueado un tatuaje Flash!");
      } else {
        notify("UMBRA INK", "Nuevo sello añadido a tu tarjeta.");
      }
      save();
      renderAdmin();
      toast("Sello registrado.");
    } else {
      toast("El cliente ya completó sus tres sellos.");
    }
  }
  if (button.dataset.qr) showQR(client);
  if (button.dataset.whatsapp) {
    const phone = String(client.phone || "").replace(/\D/g, "");
    const whatsappPhone = phone.startsWith("57") ? phone : `57${phone}`;
    const progressMessage = stampCount(client) === MAX_STAMPS
      ? `¡Completaste ${MAX_STAMPS} de ${MAX_STAMPS}! Tatuaje Flash listo.`
      : `¡Nuevo sello! Ya tienes ${stampCount(client)} de ${MAX_STAMPS}.`;
    const message = `Hola ${client.name}, ${progressMessage} Consulta tu tarjeta: ${cardUrl(client)}`;
    window.open(`https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }
  if (button.dataset.refer) {
    const friendName = prompt("Nombre del nuevo cliente referido:");
    if (friendName?.trim()) {
      db.referrals.unshift({
        id: id(),
        referrerId: client.id,
        friendName: friendName.trim(),
        status: "pending",
        createdAt: new Date().toISOString()
      });
      save();
      renderAdmin();
      toast("Referido pendiente de validar.");
    }
  }
  if (button.dataset.claim && client.flashReady > 0) {
    if (confirm("¿Confirmas que entregaste el tatuaje Flash?")) {
      client.flashReady--;
      save();
      renderAdmin();
      toast("Recompensa marcada como entregada.");
    }
  }
});

$("#referralsList").addEventListener("click", event => {
  const button = event.target.closest("[data-approve]");
  if (!button) return;
  const referral = db.referrals.find(entry => entry.id === button.dataset.approve);
  if (referral && confirm("Confirma que el referido ya completó y pagó su primer tatuaje.")) {
    referral.status = "approved";
    const client = db.clients.find(entry => entry.id === referral.referrerId);
    if (client) client.flashReady++;
    save();
    renderAdmin();
    notify("UMBRA INK", "Has validado un referido y generado una recompensa Flash.");
    toast("Referido validado. Flash acreditado.");
  }
});

$("#search").addEventListener("input", renderAdmin);
$("#enableNotifications").addEventListener("click", async () => {
  if (!("Notification" in window)) {
    toast("Este navegador no admite notificaciones.");
    return;
  }
  const permission = await Notification.requestPermission();
  $("#notificationState").textContent = permission === "granted"
    ? "Notificaciones locales activadas en este dispositivo."
    : `Permiso: ${permission}`;
  if (permission === "granted") notify("UMBRA INK", "Notificaciones de prueba activadas.");
});
$("#closeDialog").onclick = () => $("#qrDialog").close();
$("#copyCardUrl").onclick = async () => {
  await navigator.clipboard.writeText($("#cardUrl").value);
  toast("Enlace copiado.");
};
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstall = event;
  $("#installBtn").classList.remove("hidden");
});
$("#installBtn").onclick = async () => {
  if (deferredInstall) {
    deferredInstall.prompt();
    deferredInstall = null;
  }
};
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
init();
