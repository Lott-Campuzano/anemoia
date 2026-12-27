/* ==========================================================================
   ANEMOIA — Portal de entrega por invitación (invitacion.html)
   --------------------------------------------------------------------------
   - Valida el código ANEMOIA-XXXX-XXXX en vivo contra Supabase (`invite.verify`).
   - Ofrece un compositor literario con vista previa impresa en tiempo real
     que conserva saltos de verso, estrofas y sangrías.
   - Envía el manuscrito a la cola de curaduría consumiendo el token de un
     solo uso (`invite.submit`).
   ========================================================================== */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);

  const state = {
    token: "",
    invite: null,
    submitting: false
  };

  function showSection(name) {
    ["loading", "gate", "composer", "done"].forEach((key) => {
      const el = $(`#inv-${key}`);
      if (el) el.hidden = key !== name;
    });
  }

  function setGateError(msg) {
    const el = $("#gate-error");
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || "";
  }

  function setFormStatus(msg, isError = false) {
    const el = $("#inv-status");
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || "";
    el.className = `an-alert${isError ? " an-alert--error" : ""}`;
  }

  function countStats(text) {
    const clean = String(text || "");
    const words = clean.trim() ? clean.trim().split(/\s+/).filter(Boolean).length : 0;
    const lines = clean.trim() ? clean.split("\n").filter((l) => l.trim().length > 0).length : 0;
    const minutes = window.AnemoiaUI.estimateReadingMinutes(clean);
    return { words, lines, minutes };
  }

  function updatePreview() {
    const formEl = $("#inv-form");
    if (!formEl) return;

    const UI = window.AnemoiaUI;
    const fd = new FormData(formEl);

    const name = String(fd.get("name") || "").trim();
    const alias = String(fd.get("alias") || "").trim();
    const location = String(fd.get("location") || "").trim();
    const title = String(fd.get("title") || "").trim();
    const form = String(fd.get("form") || "poesia").trim();
    const year = String(fd.get("year") || "").trim();
    const dedication = String(fd.get("dedication") || "").trim();
    const epigraph = String(fd.get("epigraph") || "").trim();
    const body = String(fd.get("body") || "");
    const authorNote = String(fd.get("authorNote") || "").trim();

    const stats = countStats(body);
    const counter = $("#inv-body-counter");
    if (counter) {
      counter.textContent = `${stats.words} palabras · ${stats.lines} líneas · ~${stats.minutes} min de lectura`;
    }

    const previewMeta = $("#prev-meta");
    if (previewMeta) {
      previewMeta.textContent = `${UI.formatForm(form)} · ${stats.minutes} min${year ? ` · ${year}` : ""}`;
    }

    const previewHost = $("#inv-live-preview");
    if (!previewHost) return;

    const displayAuthor = name || "Tu nombre";
    const authorSuffix = [alias && alias !== name ? `(${alias})` : "", location].filter(Boolean).join(" · ");
    const isPoem = form === "poesia";

    previewHost.innerHTML = `
      <article class="an-reading-sheet">
        <header>
          <h3 class="an-reading-sheet__title">${UI.esc(title || "Título de tu texto")}</h3>
          <p class="an-reading-sheet__byline">
            <span>Por ${UI.esc(displayAuthor)}${authorSuffix ? ` · ${UI.esc(authorSuffix)}` : ""}</span>
          </p>
        </header>
        ${dedication ? `<p class="an-reading-sheet__dedication">${UI.esc(dedication)}</p>` : ""}
        ${epigraph ? `<blockquote class="an-reading-sheet__epigraph">${UI.esc(epigraph)}</blockquote>` : ""}
        <hr class="an-reading-sheet__rule">
        <div class="an-piece-text${isPoem ? " an-piece-text--poesia" : ""}">${
          body.trim()
            ? UI.esc(body)
            : `<span class="an-muted">Escribe o pega tus versos o párrafos en el editor para previsualizar el ritmo y los saltos de estrofa tal como se leerán en Anemoia.</span>`
        }</div>
        ${
          authorNote
            ? `<footer class="an-reading-sheet__colophon">
                 <div class="an-reading-sheet__note"><strong>Nota del autor</strong>${UI.esc(authorNote)}</div>
               </footer>`
            : ""
        }
      </article>
    `;
  }

  async function verifyToken(rawToken) {
    const token = String(rawToken || "").trim().toUpperCase();
    setGateError("");
    if (!token) {
      showSection("gate");
      return;
    }

    showSection("loading");
    try {
      const res = await window.AnemoiaAPI.verifyInvite(token);
      if (!res || !res.valid) {
        showSection("gate");
        const input = $("#gate-token");
        if (input) input.value = token;
        setGateError((res && res.error) || "Invitación no válida, ya utilizada o expirada.");
        return;
      }

      state.token = (res.invite && res.invite.token) || token;
      state.invite = res.invite || { token: state.token };

      const badge = $("#inv-token-badge");
      if (badge) {
        const parts = [state.token];
        if (state.invite.label) parts.push(state.invite.label);
        if (state.invite.expiresAt) {
          parts.push(`vence ${window.AnemoiaUI.formatDate(state.invite.expiresAt)}`);
        }
        badge.textContent = parts.join(" · ");
      }

      const yearInput = $("#f-year");
      if (yearInput && !yearInput.value) {
        yearInput.value = String(new Date().getFullYear());
      }

      showSection("composer");
      updatePreview();
    } catch (err) {
      showSection("gate");
      const input = $("#gate-token");
      if (input) input.value = token;
      setGateError(err.message || "No se pudo verificar el código de invitación.");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (state.submitting) return;

    const formEl = event.currentTarget;
    if (!formEl.checkValidity()) {
      formEl.reportValidity();
      return;
    }

    const fd = new FormData(formEl);
    const bodyText = String(fd.get("body") || "");
    if (!bodyText.trim()) {
      setFormStatus("El cuerpo del texto es obligatorio.", true);
      return;
    }

    const payload = {
      name: String(fd.get("name") || "").trim(),
      alias: String(fd.get("alias") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      location: String(fd.get("location") || "").trim(),
      bio: String(fd.get("bio") || "").trim(),
      instagram: String(fd.get("instagram") || "").trim().replace(/^@/, ""),
      website: String(fd.get("website") || "").trim(),
      title: String(fd.get("title") || "").trim(),
      form: String(fd.get("form") || "poesia").trim(),
      year: String(fd.get("year") || new Date().getFullYear()).trim(),
      epigraph: String(fd.get("epigraph") || "").trim(),
      body: bodyText.replace(/\r\n/g, "\n").trimEnd(),
      authorNote: String(fd.get("authorNote") || "").trim(),
      dedication: String(fd.get("dedication") || "").trim()
    };

    const submitBtn = $("#inv-submit-btn");
    state.submitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Enviando manuscrito…";
    }
    setFormStatus("Enviando tu texto a la cola editorial de Anemoia…");

    try {
      await window.AnemoiaAPI.submitInvite(state.token, payload);
      const doneTitle = $("#inv-done-title");
      if (doneTitle) doneTitle.textContent = `«${payload.title}» ha sido recibido.`;
      showSection("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setFormStatus(err.message || "No se pudo registrar el envío. Intenta de nuevo.", true);
    } finally {
      state.submitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Enviar a curaduría";
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const gateForm = $("#gate-form");
    if (gateForm) {
      gateForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const input = $("#gate-token");
        const token = input ? input.value.trim() : "";
        if (!token) {
          setGateError("Ingresa tu código de invitación (ej. ANEMOIA-XXXX-XXXX).");
          return;
        }
        verifyToken(token);
      });
    }

    const composerForm = $("#inv-form");
    if (composerForm) {
      composerForm.addEventListener("input", updatePreview);
      composerForm.addEventListener("change", updatePreview);
      composerForm.addEventListener("submit", handleSubmit);
    }

    const params = new URLSearchParams(window.location.search);
    const urlToken = (params.get("token") || "").trim();
    if (urlToken) {
      verifyToken(urlToken);
    } else {
      showSection("gate");
    }
  });
})();
