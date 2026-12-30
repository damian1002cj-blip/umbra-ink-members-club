(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);
  const SUPABASE_URL = "https://dkzwvndtbzkaeqswsyac.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_WMzGd4iRGzSC4oJYCvrRHw_-Y7jaT8r";
  const ADMIN_EMAIL = "damian1002cj@gmail.com";
  const MAX_STAMPS = 3;
  const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  let members = [];
  let deferredInstall = null;
  let activeEditCode = null;
  const pendingCodes = new Set();
  const soundToggle = $("#soundToggle");
  soundToggle.textContent = `Sonido: ${window.UmbraAudioManager.enabled ? "activado" : "desactivado"}`;
  soundToggle.setAttribute("aria-pressed", String(window.UmbraAudioManager.enabled));
  soundToggle.setAttribute("aria-label", `Efectos de sonido ${window.UmbraAudioManager.enabled ? "activados" : "desactivados"}`);

  const stampCount = member => Math.min(MAX_STAMPS, Math.max(0, Number.parseInt(member.stamps, 10) || 0));
  const flashCount = member => Math.max(0, Number.parseInt(member.flashReady, 10) || 0);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character]));
  const normalizeMember = row => ({
    id: row.id,
    name: row.name || "",
    phone: row.phone || "",
    code: row.code || "",
    stamps: row.stamps ?? 0,
    flashReady: row.flash_ready ?? row.flashReady ?? row.rewards ?? 0,
    createdAt: row.created_at || row.createdAt || ""
  });
  const toast = message => {
    const element = $("#toast");
    element.textContent = message;
    element.classList.add("show");
    window.clearTimeout(toast.timeout);
    toast.timeout = window.setTimeout(() => element.classList.remove("show"), 3200);
  };
  const notify = (title, body) => {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, icon: "umbra-ink-logo.webp" });
    }
  };
  const resultRow = data => Array.isArray(data) ? data[0] : data;
  const errorMessage = error => error?.message || "Comprueba tu conexión e inténtalo de nuevo.";
  const validateName = value => {
    const name = value.trim();
    return name.length > 0 && name.length <= 60 && /[\p{L}\p{N}]/u.test(name);
  };
  const normalizePhone = value => value.replace(/\D/g, "");
  const validatePhone = value => {
    const phone = value.trim();
    const digits = normalizePhone(phone);
    return phone.length <= 24 && /^\+?[0-9 ().-]*$/.test(phone)
      && (digits.length === 0 || (digits.length >= 7 && digits.length <= 15));
  };

  function cardUrl(member) {
    return new URL(`?card=${encodeURIComponent(member.code)}`, location.href).href;
  }

  function renderAdmin() {
    const query = ($("#search").value || "").trim().toLocaleLowerCase();
    const filteredMembers = [...members]
      .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))
      .filter(member => [member.name, member.phone, member.code]
        .some(value => String(value || "").toLocaleLowerCase().includes(query)));

    $("#totalClients").textContent = members.length;
    $("#pendingRewards").textContent = members.reduce((total, member) => total + flashCount(member), 0);
    $("#clientsList").innerHTML = filteredMembers.length
      ? filteredMembers.map(member => {
        const stamps = stampCount(member);
        const phoneDigits = normalizePhone(member.phone || "");
        const locked = pendingCodes.has(member.code) ? " disabled" : "";
        const whatsappButton = phoneDigits
          ? `<button type="button" data-whatsapp="${esc(member.code)}">Avisar por WhatsApp</button>`
          : "";
        return `<article class="client-item">
          <div class="client-top"><b>${esc(member.name)}</b><span>${stamps}/${MAX_STAMPS} sellos</span></div>
          <div class="client-meta">${esc(member.phone || "Sin teléfono")} · ${esc(member.code)} · ${flashCount(member)} Flash pendientes</div>
          <div class="actions">
            <button type="button" data-stamp="${esc(member.code)}"${locked}>+ Añadir sello</button>
            <button type="button" data-qr="${esc(member.code)}">Ver / compartir QR</button>
            <button type="button" data-history="${esc(member.code)}">Historial</button>
            <button type="button" data-edit="${esc(member.code)}">Editar</button>
            ${whatsappButton}
            ${flashCount(member) ? `<button type="button" data-claim="${esc(member.code)}"${locked}>Entregar Flash</button>` : ""}
            <button type="button" data-delete="${esc(member.code)}"${locked}>Eliminar</button>
          </div>
        </article>`;
      }).join("")
      : `<p class="empty">${query ? "No se encontraron clientes." : "Aún no hay clientes registrados."}</p>`;
  }

  function renderCard(member) {
    const stamps = stampCount(member);
    const rewards = flashCount(member);
    $("#clientName").textContent = member.name;
    $("#stampCounter").textContent = `SELLOS ${stamps}/${MAX_STAMPS}`;
    $("#notificationText").textContent = rewards > 0
      ? "¡Tienes un tatuaje Flash disponible! Muéstralo en el estudio."
      : `Tu progreso: ${stamps} de ${MAX_STAMPS} sellos.`;
    $("#stampGrid").setAttribute("aria-label", `${stamps} de ${MAX_STAMPS} sellos completados`);
    $("#stampGrid").innerHTML = Array.from({ length: MAX_STAMPS }, (_, index) => {
      const number = index + 1;
      const complete = number <= stamps;
      const label = complete ? `Sello ${number} completado` : `Sello ${number}`;
      const content = complete ? '<img src="1796765905195.jpg" alt="">' : `SELLO ${number}`;
      const particles = '<span class="stamp-burst" aria-hidden="true">'
        + Array.from({ length: 10 }, () => "<i></i>").join("")
        + "</span>";
      return `<div class="stamp${complete ? " done" : ""}" data-earned="${complete}" aria-label="${label}">${particles}${content}</div>`;
    }).join("");
    $("#stampGrid").insertAdjacentHTML("afterend", `
      <div class="stamp-progress" role="progressbar" aria-label="Progreso de sellos"
        aria-valuemin="0" aria-valuemax="${MAX_STAMPS}" aria-valuenow="${stamps}">
        <span><i></i></span>
      </div>
      <p class="reveal-status" id="revealStatus" role="status" aria-live="polite"></p>
      ${rewards > 0 ? '<p class="reward-ready" role="status">TATUAJE FLASH DISPONIBLE</p>' : ""}
    `);
    $("#clientQr").replaceChildren();
    if (window.QRCode) {
      new QRCode($("#clientQr"), {
        text: cardUrl(member), width: 166, height: 166, colorDark: "#111111",
        colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.H
      });
    } else {
      $("#clientQr").textContent = "No se pudo cargar el código QR. Comprueba tu conexión.";
    }
    window.UmbraRewardReveal?.play({ stamps, rewards });
  }

  function showQR(member) {
    $("#qrName").textContent = member.name;
    $("#qrCanvas").replaceChildren();
    const url = cardUrl(member);
    if (window.QRCode) {
      new QRCode($("#qrCanvas"), {
        text: url, width: 210, height: 210, colorDark: "#111111",
        colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.H
      });
    } else {
      $("#qrCanvas").textContent = "No se pudo cargar el código QR. Comprueba tu conexión.";
    }
    $("#cardUrl").value = url;
    $("#qrDialog").showModal();
  }

  async function loadMembers() {
    $("#adminStatus").textContent = "Cargando clientes…";
    try {
      const { data, error } = await supabaseClient
        .from("members")
        .select("id,name,phone,code,stamps,flash_ready,created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      members = (data || []).map(normalizeMember);
      renderAdmin();
      $("#adminStatus").textContent = `${members.length} clientes · datos actualizados`;
      return true;
    } catch (error) {
      renderAdmin();
      $("#adminStatus").textContent = members.length
        ? "No se pudo actualizar; se muestran los últimos datos cargados."
        : "No se pudieron cargar los datos.";
      toast(`Error al cargar clientes: ${errorMessage(error)}`);
      return false;
    }
  }

  async function showAdmin(session) {
    $("#loginView").classList.add("hidden");
    $("#adminView").classList.remove("hidden");
    $("#logoutBtn").classList.remove("hidden");
    $("#adminEmail").textContent = session.user.email || "";
    await loadMembers();
  }

  function showLogin() {
    $("#adminView").classList.add("hidden");
    $("#clientView").classList.add("hidden");
    $("#loginView").classList.remove("hidden");
    $("#logoutBtn").classList.add("hidden");
    members = [];
    renderAdmin();
  }

  async function init() {
    if (!supabaseClient) {
      $("#loginView").innerHTML = "<h1>Servicio no disponible</h1><p class='muted'>No se pudo cargar la conexión segura. Recarga la página cuando tengas conexión.</p>";
      return;
    }
    const code = new URLSearchParams(location.search).get("card");
    if (code) {
      document.body.classList.add("client-mode");
      $("#adminView").classList.add("hidden");
      $("#loginView").classList.add("hidden");
      $("#logoutBtn").classList.add("hidden");
      $("#clientView").classList.remove("hidden");
      try {
        const { data, error } = await supabaseClient.rpc("get_member_card", { p_code: code });
        if (error) throw error;
        const row = resultRow(data);
        if (row) renderCard(normalizeMember(row));
        else $("#clientView").innerHTML = "<h1>Tarjeta no encontrada</h1><p class='muted'>Solicita un nuevo enlace a UMBRA INK.</p>";
      } catch (error) {
        console.error("Could not load member card", error);
        $("#clientView").innerHTML = "<h1>Tarjeta no disponible</h1><p class='muted'>Comprueba tu conexión e inténtalo de nuevo más tarde.</p>";
      }
      return;
    }

    try {
      const { data, error } = await supabaseClient.auth.getSession();
      if (error) throw error;
      if (data.session?.user.email?.toLowerCase() === ADMIN_EMAIL) {
        await showAdmin(data.session);
      } else {
        if (data.session) await supabaseClient.auth.signOut();
        showLogin();
      }
      supabaseClient.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_IN" && session?.user.email?.toLowerCase() === ADMIN_EMAIL) {
          void showAdmin(session);
        }
        if (event === "SIGNED_OUT") showLogin();
      });
    } catch (error) {
      showLogin();
      toast(`No se pudo validar la sesión: ${errorMessage(error)}`);
    }
  }

  async function withMemberLock(code, operation) {
    if (pendingCodes.has(code)) return;
    pendingCodes.add(code);
    renderAdmin();
    try {
      await operation();
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      pendingCodes.delete(code);
      renderAdmin();
    }
  }

  async function loadHistory(member) {
    $("#historyMember").textContent = `${member.name} · ${member.code}`;
    $("#historyList").textContent = "Cargando historial…";
    $("#historyDialog").showModal();
    try {
      const { data, error } = await supabaseClient.from("member_history")
        .select("event_type,stamps_after,rewards_after,performed_by_email,created_at")
        .eq("member_code", member.code)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const labels = {
        stamp_added: "Sello registrado",
        reward_generated: "Recompensa generada",
        reward_redeemed: "Tatuaje Flash entregado"
      };
      const history = data || [];
      if (!history.length) {
        $("#historyList").textContent = "Todavía no hay movimientos registrados.";
        return;
      }
      $("#historyList").replaceChildren(...history.map(item => {
        const entry = document.createElement("article");
        entry.className = "history-item";
        const title = document.createElement("strong");
        title.textContent = labels[item.event_type] || "Movimiento";
        const detail = document.createElement("span");
        detail.textContent = `${item.stamps_after}/${MAX_STAMPS} sellos · ${item.rewards_after} Flash pendientes`;
        const meta = document.createElement("small");
        meta.textContent = `${new Date(item.created_at).toLocaleString()} · ${item.performed_by_email}`;
        entry.append(title, detail, meta);
        return entry;
      }));
    } catch (error) {
      $("#historyList").textContent = `No se pudo cargar el historial: ${errorMessage(error)}`;
    }
  }

  $("#loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("#loginButton");
    button.disabled = true;
    try {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: $("#loginEmail").value.trim(),
        password: $("#loginPassword").value
      });
      if (error) throw error;
      $("#loginPassword").value = "";
    } catch (error) {
      toast(`No se pudo iniciar sesión: ${errorMessage(error)}`);
    } finally {
      button.disabled = false;
    }
  });

  $("#logoutBtn").addEventListener("click", async () => {
    $("#logoutBtn").disabled = true;
    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) throw error;
    } catch (error) {
      toast(`No se pudo cerrar sesión: ${errorMessage(error)}`);
    } finally {
      $("#logoutBtn").disabled = false;
    }
  });

  $("#newClientForm").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("#createClientButton");
    const name = $("#newName").value.trim();
    const phone = $("#newPhone").value.trim();
    if (!validateName(name)) {
      toast("Escribe un nombre válido (máximo 60 caracteres).");
      return;
    }
    if (!validatePhone(phone)) {
      toast("El teléfono debe tener entre 7 y 15 dígitos, o dejarse vacío.");
      return;
    }
    const digits = normalizePhone(phone);
    if (digits && members.some(member => normalizePhone(member.phone) === digits)) {
      toast("Ese teléfono ya está registrado. Busca al cliente para actualizar su tarjeta.");
      return;
    }
    button.disabled = true;
    try {
      const { data, error } = await supabaseClient.rpc("create_member", {
        p_name: name, p_phone: phone
      });
      if (error) throw error;
      const row = resultRow(data);
      if (!row?.code) throw new Error("Supabase no devolvió la tarjeta creada.");
      const member = normalizeMember(row);
      event.target.reset();
      members.push(member);
      renderAdmin();
      const synchronized = await loadMembers();
      showQR(member);
      toast(synchronized
        ? "Tarjeta creada."
        : "Tarjeta creada; no se pudieron sincronizar los demás clientes.");
    } catch (error) {
      toast(`No se pudo crear la tarjeta: ${errorMessage(error)}`);
    } finally {
      button.disabled = false;
    }
  });

  $("#clientsList").addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const code = Object.values(button.dataset)[0];
    const member = members.find(entry => entry.code === code);
    if (!member) return;

    if (button.dataset.qr) {
      showQR(member);
      return;
    }
    if (button.dataset.history) {
      await loadHistory(member);
      return;
    }
    if (button.dataset.whatsapp) {
      const phone = normalizePhone(member.phone);
      const whatsappPhone = phone.startsWith("57") ? phone : `57${phone}`;
      const progressMessage = flashCount(member) > 0
        ? "Tu tatuaje Flash está disponible."
        : `Tienes ${stampCount(member)} de ${MAX_STAMPS} sellos.`;
      const message = `Hola ${member.name}, ${progressMessage} Consulta tu tarjeta: ${cardUrl(member)}`;
      window.open(`https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
      return;
    }
    if (button.dataset.edit) {
      activeEditCode = member.code;
      $("#editName").value = member.name;
      $("#editPhone").value = member.phone;
      $("#editDialog").showModal();
      return;
    }
    if (button.dataset.stamp) {
      await withMemberLock(member.code, async () => {
        const { data, error } = await supabaseClient.rpc("add_member_stamp", { p_code: member.code });
        if (error) throw error;
        const updated = resultRow(data);
        if (!updated) throw new Error("No se recibió la actualización del sello.");
        Object.assign(member, {
          stamps: Number(updated.stamps),
          flashReady: Number(updated.flash_ready ?? updated.flashReady)
        });
        renderAdmin();
        const synchronized = await loadMembers();
        if (Number(updated.stamps) === MAX_STAMPS) {
          notify("UMBRA INK", "¡Has desbloqueado un tatuaje Flash!");
        } else {
          notify("UMBRA INK", "Nuevo sello añadido a tu tarjeta.");
        }
        toast(synchronized
          ? "Sello registrado."
          : "Sello registrado; no se pudo sincronizar la lista.");
      });
      return;
    }
    if (button.dataset.claim) {
      if (!confirm("¿Confirmas que entregaste el tatuaje Flash? El ciclo de sellos volverá a cero.")) return;
      await withMemberLock(member.code, async () => {
        const { data, error } = await supabaseClient.rpc("redeem_member_reward", { p_code: member.code });
        if (error) throw error;
        const updated = resultRow(data);
        if (!updated) throw new Error("No se recibió la actualización de la recompensa.");
        Object.assign(member, {
          stamps: Number(updated.stamps),
          flashReady: Number(updated.flash_ready ?? updated.flashReady)
        });
        renderAdmin();
        const synchronized = await loadMembers();
        toast(synchronized
          ? "Recompensa entregada. El cliente puede iniciar un nuevo ciclo."
          : "Recompensa entregada; no se pudo sincronizar la lista.");
      });
      return;
    }
    if (button.dataset.delete) {
      if (!confirm(`¿Eliminar la tarjeta de ${member.name}? Esta acción no se puede deshacer. El historial se conservará.`)) return;
      await withMemberLock(member.code, async () => {
        const { data, error } = await supabaseClient.from("members").delete()
          .eq("code", member.code).select("code");
        if (error) throw error;
        if (!data?.length) throw new Error("No se eliminó el cliente. Verifica los permisos de RLS.");
        members = members.filter(entry => entry.code !== member.code);
        renderAdmin();
        toast("Cliente eliminado. El historial se conservó.");
      });
    }
  });

  $("#editForm").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("#saveEditButton");
    const name = $("#editName").value.trim();
    const phone = $("#editPhone").value.trim();
    if (!validateName(name)) {
      toast("Escribe un nombre válido (máximo 60 caracteres).");
      return;
    }
    if (!validatePhone(phone)) {
      toast("El teléfono debe tener entre 7 y 15 dígitos, o dejarse vacío.");
      return;
    }
    const digits = normalizePhone(phone);
    if (digits && members.some(member =>
      member.code !== activeEditCode && normalizePhone(member.phone) === digits)) {
      toast("Ese teléfono ya pertenece a otro cliente.");
      return;
    }
    button.disabled = true;
    try {
      const { data, error } = await supabaseClient.from("members")
        .update({ name, phone }).eq("code", activeEditCode).select("code");
      if (error) throw error;
      if (!data?.length) throw new Error("No se actualizó el cliente. Verifica los permisos de RLS.");
      const member = members.find(entry => entry.code === activeEditCode);
      if (member) Object.assign(member, { name, phone });
      $("#editDialog").close();
      const synchronized = await loadMembers();
      toast(synchronized
        ? "Cliente actualizado."
        : "Cliente actualizado; no se pudo sincronizar la lista.");
    } catch (error) {
      toast(`No se pudo editar el cliente: ${errorMessage(error)}`);
    } finally {
      button.disabled = false;
    }
  });

  $("#search").addEventListener("input", renderAdmin);
  $("#enableNotifications").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      toast("Este navegador no admite notificaciones.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      $("#notificationState").textContent = permission === "granted"
        ? "Notificaciones locales activadas en este dispositivo."
        : `Permiso: ${permission}`;
      if (permission === "granted") notify("UMBRA INK", "Notificaciones de prueba activadas.");
    } catch (error) {
      toast(`No se pudieron activar las notificaciones: ${errorMessage(error)}`);
    }
  });

  $("#closeDialog").addEventListener("click", () => $("#qrDialog").close());
  $("#closeEditDialog").addEventListener("click", () => $("#editDialog").close());
  $("#closeHistoryDialog").addEventListener("click", () => $("#historyDialog").close());
  $("#copyCardUrl").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#cardUrl").value);
      toast("Enlace copiado.");
    } catch (error) {
      toast(`No se pudo copiar el enlace: ${errorMessage(error)}`);
    }
  });
  $("#shareCardUrl").addEventListener("click", async () => {
    const url = $("#cardUrl").value;
    try {
      if (navigator.share) await navigator.share({ title: "Tarjeta UMBRA INK", url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Tu dispositivo no permite compartir directamente; enlace copiado.");
      }
    } catch (error) {
      if (error.name !== "AbortError") toast(`No se pudo compartir: ${errorMessage(error)}`);
    }
  });
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstall = event;
    $("#installBtn").classList.remove("hidden");
  });
  $("#installBtn").addEventListener("click", async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    $("#installBtn").classList.add("hidden");
  });
  $("#soundToggle").addEventListener("click", () => {
    const enabled = !window.UmbraAudioManager.enabled;
    window.UmbraAudioManager.setEnabled(enabled);
    $("#soundToggle").textContent = `Sonido: ${enabled ? "activado" : "desactivado"}`;
    $("#soundToggle").setAttribute("aria-pressed", String(enabled));
    $("#soundToggle").setAttribute("aria-label", `Efectos de sonido ${enabled ? "activados" : "desactivados"}`);
  });
  $("#skipRevealBtn").addEventListener("click", () => window.UmbraRewardReveal?.skip());

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
      .then(registration => registration.update())
      .catch(error => console.error("Service worker registration failed", error));
  }
  void init();
})();
