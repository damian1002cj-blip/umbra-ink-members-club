const $ = selector => document.querySelector(selector);
const SUPABASE_URL = "https://dkzwvndtbzkaeqswsyac.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_WMzGd4iRGzSC4oJYCvrRHw_-Y7jaT8r";
const ADMIN_EMAIL = "damian1002cj@gmail.com";
const MAX_STAMPS = 3;
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let members = [];
let deferredInstall = null;

const stampCount = member => Math.min(MAX_STAMPS, Math.max(0, Number.parseInt(member.stamps, 10) || 0));
const flashCount = member => Math.max(0, Number.parseInt(member.flashReady, 10) || 0);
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
const normalizeMember = row => ({
  id: row.id,
  name: row.name || "",
  phone: row.phone || "",
  code: row.code || "",
  stamps: row.stamps || 0,
  flashReady: row.flash_ready ?? row.flashReady ?? 0,
  createdAt: row.created_at || row.createdAt || ""
});

function cardUrl(member) {
  return location.origin + location.pathname + "?card=" + encodeURIComponent(member.code);
}

function renderAdmin() {
  const query = ($("#search").value || "").toLowerCase();
  const filteredMembers = members.filter(member =>
    member.name.toLowerCase().includes(query) || member.code.toLowerCase().includes(query)
  );

  $("#totalClients").textContent = members.length;
  $("#pendingRewards").textContent = members.reduce((total, member) => total + flashCount(member), 0);
  $("#clientsList").innerHTML = filteredMembers.length
    ? filteredMembers.map(member => {
      const stamps = stampCount(member);
      const phoneDigits = String(member.phone || "").replace(/\D/g, "");
      const whatsappButton = phoneDigits
        ? `<button data-whatsapp="${esc(member.code)}">Avisar por WhatsApp</button>`
        : "";

      return `<article class="client-item">
        <div class="client-top"><b>${esc(member.name)}</b><span>${stamps}/${MAX_STAMPS} sellos</span></div>
        <div class="client-meta">${esc(member.phone || "Sin teléfono")} · ${esc(member.code)} · ${flashCount(member)} Flash disponibles</div>
        <div class="actions">
          <button data-stamp="${esc(member.code)}">+ Añadir sello</button>
          <button data-qr="${esc(member.code)}">Ver QR</button>
          <button data-edit="${esc(member.code)}">Editar</button>
          ${whatsappButton}
          ${flashCount(member) ? `<button data-claim="${esc(member.code)}">Entregar Flash</button>` : ""}
          <button data-delete="${esc(member.code)}">Eliminar</button>
        </div>
      </article>`;
    }).join("")
    : '<p class="empty">Aún no hay clientes registrados.</p>';
}

function renderCard(member) {
  const stamps = stampCount(member);
  $("#clientName").textContent = member.name;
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
    text: cardUrl(member),
    width: 166,
    height: 166,
    colorDark: "#111111",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.H
  });
}

function showQR(member) {
  $("#qrName").textContent = member.name;
  $("#qrCanvas").innerHTML = "";
  const url = cardUrl(member);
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

async function loadMembers() {
  const { data, error } = await supabaseClient
    .from("members")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    toast(`No se pudieron cargar los clientes: ${error.message}`);
    return;
  }
  members = (data || []).map(normalizeMember);
  renderAdmin();
}

function showAdmin(session) {
  $("#loginView").classList.add("hidden");
  $("#adminView").classList.remove("hidden");
  $("#logoutBtn").classList.remove("hidden");
  $("#adminEmail").textContent = session.user.email;
  loadMembers();
}

function showLogin() {
  $("#adminView").classList.add("hidden");
  $("#loginView").classList.remove("hidden");
  $("#logoutBtn").classList.add("hidden");
  members = [];
}

async function init() {
  const code = new URLSearchParams(location.search).get("card");
  if (code) {
    document.body.classList.add("client-mode");
    $("#adminView").classList.add("hidden");
    $("#loginView").classList.add("hidden");
    $("#logoutBtn").classList.add("hidden");
    $("#clientView").classList.remove("hidden");
    const { data, error } = await supabaseClient.rpc("get_member_card", { p_code: code });
    if (error) {
      console.error("Could not load member card", error);
      $("#clientView").innerHTML = "<h1>Tarjeta no disponible</h1><p class='muted'>Inténtalo de nuevo más tarde o solicita ayuda a UMBRA INK.</p>";
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (row) renderCard(normalizeMember(row));
    else $("#clientView").innerHTML = "<h1>Tarjeta no encontrada</h1><p class='muted'>Solicita un nuevo enlace a UMBRA INK.</p>";
    return;
  }

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    toast(`No se pudo validar la sesión: ${error.message}`);
    showLogin();
    return;
  }
  if (data.session?.user.email?.toLowerCase() === ADMIN_EMAIL) showAdmin(data.session);
  else {
    if (data.session) await supabaseClient.auth.signOut();
    showLogin();
  }
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && session?.user.email?.toLowerCase() === ADMIN_EMAIL) showAdmin(session);
    if (event === "SIGNED_OUT") showLogin();
  });
}

$("#loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("#loginButton");
  button.disabled = true;
  const { error } = await supabaseClient.auth.signInWithPassword({
    email: $("#loginEmail").value.trim(),
    password: $("#loginPassword").value
  });
  button.disabled = false;
  if (error) toast(`No se pudo iniciar sesión: ${error.message}`);
  else $("#loginPassword").value = "";
});

$("#logoutBtn").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) toast(`No se pudo cerrar sesión: ${error.message}`);
});

$("#newClientForm").addEventListener("submit", async event => {
  event.preventDefault();
  const name = $("#newName").value.trim();
  const phone = $("#newPhone").value.trim();
  const code = `UI-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const { data, error } = await supabaseClient.from("members").insert({
    name,
    phone,
    code,
    stamps: 0,
    flash_ready: 0
  }).select("*").single();
  if (error) {
    toast(`No se pudo crear la tarjeta: ${error.message}`);
    return;
  }
  const member = normalizeMember(data);
  event.target.reset();
  members.unshift(member);
  renderAdmin();
  showQR(member);
  toast("Tarjeta creada.");
});

$("#clientsList").addEventListener("click", async event => {
  const button = event.target.closest("button");
  if (!button) return;
  const member = members.find(entry => entry.code === Object.values(button.dataset)[0]);
  if (!member) return;

  if (button.dataset.stamp) {
    const stamps = stampCount(member);
    if (stamps >= MAX_STAMPS) {
      toast("El cliente ya completó sus tres sellos.");
      return;
    }
    const nextStamps = stamps + 1;
    const nextFlashCount = flashCount(member) + (nextStamps === MAX_STAMPS ? 1 : 0);
    const { data, error } = await supabaseClient.from("members").update({
      stamps: nextStamps,
      flash_ready: nextFlashCount
    }).eq("code", member.code).select("code");
    if (error) {
      toast(`No se pudo registrar el sello: ${error.message}`);
      return;
    }
    if (!data?.length) {
      toast("No se pudo registrar el sello. Verifica los permisos de RLS.");
      return;
    }
    member.stamps = nextStamps;
    member.flashReady = nextFlashCount;
    renderAdmin();
    notify("UMBRA INK", nextStamps === MAX_STAMPS
      ? "¡Has desbloqueado un tatuaje Flash!"
      : "Nuevo sello añadido a tu tarjeta.");
    toast("Sello registrado.");
  }
  if (button.dataset.qr) showQR(member);
  if (button.dataset.whatsapp) {
    const phone = String(member.phone || "").replace(/\D/g, "");
    const whatsappPhone = phone.startsWith("57") ? phone : `57${phone}`;
    const progressMessage = stampCount(member) === MAX_STAMPS
      ? `¡Completaste ${MAX_STAMPS} de ${MAX_STAMPS}! Tatuaje Flash listo.`
      : `¡Nuevo sello! Ya tienes ${stampCount(member)} de ${MAX_STAMPS}.`;
    const message = `Hola ${member.name}, ${progressMessage} Consulta tu tarjeta: ${cardUrl(member)}`;
    window.open(`https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }
  if (button.dataset.edit) {
    const name = prompt("Nombre del cliente:", member.name);
    if (name === null || !name.trim()) return;
    const phone = prompt("Teléfono de WhatsApp:", member.phone || "");
    if (phone === null) return;
    const changes = { name: name.trim(), phone: phone.trim() };
    const { data, error } = await supabaseClient.from("members").update(changes).eq("code", member.code).select("code");
    if (error) {
      toast(`No se pudo editar el cliente: ${error.message}`);
      return;
    }
    if (!data?.length) {
      toast("No se pudo editar el cliente. Verifica los permisos de RLS.");
      return;
    }
    Object.assign(member, changes);
    renderAdmin();
    toast("Cliente actualizado.");
  }
  if (button.dataset.claim && flashCount(member) > 0 && confirm("¿Confirmas que entregaste el tatuaje Flash?")) {
    const nextFlashCount = flashCount(member) - 1;
    const { data, error } = await supabaseClient.from("members").update({ flash_ready: nextFlashCount })
      .eq("code", member.code).select("code");
    if (error) {
      toast(`No se pudo actualizar la recompensa: ${error.message}`);
      return;
    }
    if (!data?.length) {
      toast("No se pudo actualizar la recompensa. Verifica los permisos de RLS.");
      return;
    }
    member.flashReady = nextFlashCount;
    renderAdmin();
    toast("Recompensa marcada como entregada.");
  }
  if (button.dataset.delete && confirm(`¿Eliminar la tarjeta de ${member.name}?`)) {
    const { data, error } = await supabaseClient.from("members").delete().eq("code", member.code).select("code");
    if (error) {
      toast(`No se pudo eliminar el cliente: ${error.message}`);
      return;
    }
    if (!data?.length) {
      toast("No se eliminó el cliente. Verifica los permisos de RLS.");
      return;
    }
    members = members.filter(entry => entry.code !== member.code);
    renderAdmin();
    toast("Cliente eliminado.");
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
  try {
    await navigator.clipboard.writeText($("#cardUrl").value);
    toast("Enlace copiado.");
  } catch (error) {
    toast(`No se pudo copiar el enlace: ${error.message}`);
  }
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
  navigator.serviceWorker.register("sw.js").catch(error => console.error("Service worker registration failed", error));
}
init();
