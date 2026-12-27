/* ==========================================================================
   ANEMOIA — Panel de curaduría conectado a Supabase (admin.html)
   --------------------------------------------------------------------------
   - Acceso protegido por clave verificada server-side (`admin.login`).
   - Estadísticas vivas: pendientes, invitaciones activas, textos reales,
     textos demo y autores.
   - Retiro definitivo en 1 clic de textos demo (`demos.purge`).
   - Pestañas: Envíos pendientes, Invitaciones, Textos, Autores, Auditoría
     y Seguridad (rotación de clave).
   ========================================================================== */
(function () {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);

  const FORMS = (window.ANEMOIA_FORMS || [
    { value: "poesia", label: "Poesía" },
    { value: "prosa-poetica", label: "Prosa poética" },
    { value: "ensayo", label: "Ensayo breve" },
    { value: "microcuento", label: "Microcuento" },
    { value: "cronica", label: "Crónica" },
    { value: "epistola", label: "Epístola" }
  ]);

  const state = {
    authenticated: false,
    loading: false,
    tab: "submissions",
    subFilter: "pending",
    pieceSearch: "",
    stats: {},
    invites: [],
    submissions: [],
    authors: [],
    pieces: [],
    auditLogs: []
  };

  function inviteUrlFor(token) {
    const base = new URL("invitacion.html", window.location.href).href;
    return `${base}?token=${encodeURIComponent(token)}`;
  }

  function setAuthView(authed) {
    state.authenticated = authed;
    const gate = $("#admin-gate");
    const app = $("#admin-app");
    const logoutBtn = $("#admin-logout");
    const refreshBtn = $("#admin-refresh");
    if (gate) gate.hidden = authed;
    if (app) app.hidden = !authed;
    if (logoutBtn) logoutBtn.hidden = !authed;
    if (refreshBtn) refreshBtn.hidden = !authed;
  }

  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      const active = btn.dataset.adminTab === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-admin-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.adminPanel !== tab;
    });
  }

  function formOptionsHtml(selected) {
    const UI = window.AnemoiaUI;
    return FORMS.map(
      (f) => `<option value="${UI.esc(f.value)}" ${f.value === selected ? "selected" : ""}>${UI.esc(f.label)}</option>`
    ).join("");
  }

  function authorOptionsHtml(selectedId) {
    const UI = window.AnemoiaUI;
    if (!state.authors.length) {
      return `<option value="">Sin autores registrados</option>`;
    }
    return state.authors
      .map(
        (a) =>
          `<option value="${UI.esc(a.id)}" ${a.id === selectedId ? "selected" : ""}>${UI.esc(a.name)}${
            a.is_demo ? " (DEMO)" : ""
          }</option>`
      )
      .join("");
  }

  async function refreshDashboard(silent = false) {
    if (state.loading) return;
    state.loading = true;
    const syncLabel = $("#admin-sync-meta");
    if (syncLabel && !silent) syncLabel.textContent = "Sincronizando con Supabase…";

    try {
      const data = await window.AnemoiaAPI.adminDashboard();
      state.stats = data.stats || {};
      state.invites = Array.isArray(data.invites) ? data.invites : [];
      state.submissions = Array.isArray(data.submissions) ? data.submissions : [];
      state.authors = Array.isArray(data.authors)
        ? data.authors
        : Array.isArray(data.creators)
          ? data.creators
          : [];
      state.pieces = Array.isArray(data.pieces) ? data.pieces : [];
      state.auditLogs = Array.isArray(data.auditLogs) ? data.auditLogs : [];

      if (syncLabel) {
        syncLabel.textContent = `Supabase conectado · ${window.AnemoiaUI.formatDateTime(new Date().toISOString())}`;
      }
      renderAll();
    } catch (err) {
      if (err.status === 401) {
        setAuthView(false);
        window.AnemoiaUI.showToast("Sesión expirada. Vuelve a iniciar sesión.", "error");
      } else {
        window.AnemoiaUI.showToast(err.message || "No se pudo sincronizar el panel.", "error");
      }
    } finally {
      state.loading = false;
    }
  }

  function computeMetrics() {
    const s = state.stats || {};
    const pendingSubmissions =
      s.pendingSubmissions ?? state.submissions.filter((item) => item.status === "pending").length;
    const activeInvites =
      s.activeInvites ??
      state.invites.filter(
        (inv) => inv.status === "active" && (!inv.expires_at || new Date(inv.expires_at).getTime() > Date.now())
      ).length;
    const realPieces = s.realPieces ?? state.pieces.filter((p) => !p.is_demo).length;
    const demoPieces = s.demoPieces ?? state.pieces.filter((p) => p.is_demo === true).length;
    const totalAuthors =
      s.totalAuthors ?? s.totalCreators ?? state.authors.filter((a) => a.is_active !== false).length;

    return { pendingSubmissions, activeInvites, realPieces, demoPieces, totalAuthors };
  }

  function renderStats() {
    const m = computeMetrics();
    const setText = (id, val) => {
      const el = $(id);
      if (el) el.textContent = String(val);
    };

    setText("#st-pending", m.pendingSubmissions);
    setText("#st-invites", m.activeInvites);
    setText("#st-real-pieces", m.realPieces);
    setText("#st-demo-pieces", m.demoPieces);
    setText("#st-authors", m.totalAuthors);

    setText("#tab-count-submissions", m.pendingSubmissions);
    setText("#tab-count-invites", m.activeInvites);
    setText("#tab-count-pieces", state.pieces.length);
    setText("#tab-count-authors", state.authors.length);

    const demoBanner = $("#an-demo-admin-banner");
    const demoText = $("#an-demo-admin-text");
    if (demoBanner) {
      demoBanner.hidden = m.demoPieces <= 0;
      if (demoText && m.demoPieces > 0) {
        const remainingSlots = Math.max(0, 4 - m.realPieces);
        demoText.textContent =
          remainingSlots > 0
            ? `Hay ${m.demoPieces} textos demo en Supabase (${Math.min(m.demoPieces, remainingSlots)} visibles mientras llegan más textos reales). Puedes retirarlos definitivamente en un clic.`
            : `Hay ${m.demoPieces} textos demo archivados en Supabase (ya ocultos al público porque existen ${m.realPieces} textos reales). Puedes limpiarlos de la base de datos ahora.`;
      }
    }
  }

  function renderSubmissions() {
    const host = $("#admin-submissions-list");
    if (!host) return;
    const UI = window.AnemoiaUI;

    document.querySelectorAll("[data-sub-filter]").forEach((btn) => {
      const active = btn.dataset.subFilter === state.subFilter;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const list = state.submissions.filter(
      (sub) => state.subFilter === "all" || sub.status === state.subFilter
    );

    if (!list.length) {
      host.innerHTML = `
        <div class="an-empty">
          <p class="an-mono">Sin envíos en esta vista.</p>
          <p>Cuando un autor utilice su enlace de invitación, su manuscrito completo aparecerá aquí para lectura y aprobación.</p>
        </div>
      `;
      return;
    }

    host.innerHTML = list
      .map((sub) => {
        const tagClass =
          sub.status === "approved"
            ? "an-tag--ok"
            : sub.status === "rejected"
              ? "an-tag--danger"
              : "an-tag--accent";
        const tagLabel =
          sub.status === "approved" ? "Aprobado" : sub.status === "rejected" ? "Rechazado" : "Pendiente";
        const safeWebsite = UI.safeUrl(sub.author_website);

        return `
          <article class="an-sub-card" data-sub-id="${UI.esc(sub.id)}">
            <div class="an-sub-card__head">
              <div>
                <div class="an-mono an-muted" style="margin-bottom:0.3rem">
                  <span class="an-rubric">${UI.esc(UI.formatForm(sub.form))}</span>
                  ${sub.year ? ` · ${UI.esc(sub.year)}` : ""}
                  · Token: ${UI.esc(sub.invite_token)} · ${UI.esc(UI.formatDateTime(sub.created_at))}
                </div>
                <h3 class="an-sub-card__title">${UI.esc(sub.title)}</h3>
                <p class="an-mono an-muted" style="margin:0.3rem 0 0">
                  ${UI.esc(sub.author_name)}${sub.author_alias ? ` (${UI.esc(sub.author_alias)})` : ""}
                  · ${UI.esc(sub.author_email)}
                  ${sub.author_location ? ` · ${UI.esc(sub.author_location)}` : ""}
                  ${sub.author_instagram ? ` · @${UI.esc(sub.author_instagram)}` : ""}
                  ${safeWebsite ? ` · <a href="${UI.esc(safeWebsite)}" target="_blank" rel="noopener noreferrer">${UI.esc(safeWebsite)}</a>` : ""}
                </p>
              </div>
              <span class="an-tag ${tagClass}">${tagLabel}</span>
            </div>

            ${sub.author_bio ? `<p class="an-muted" style="margin:0;font-size:0.94rem"><strong>Bio:</strong> ${UI.esc(sub.author_bio)}</p>` : ""}
            ${sub.dedication ? `<p class="an-muted" style="margin:0;font-style:italic">Dedicatoria: ${UI.esc(sub.dedication)}</p>` : ""}
            ${sub.epigraph ? `<blockquote class="an-reading-sheet__epigraph" style="margin:0">${UI.esc(sub.epigraph)}</blockquote>` : ""}

            <div class="an-sub-card__manuscript">${UI.esc(sub.body)}</div>

            ${
              sub.author_note
                ? `<div class="an-reading-sheet__note"><strong>Nota del autor</strong>${UI.esc(sub.author_note)}</div>`
                : ""
            }

            ${
              sub.status === "pending"
                ? `<div class="an-sub-card__actions">
                     <input type="text" class="an-input an-input--mono" placeholder="Nota curatorial opcional…" data-sub-note="${UI.esc(sub.id)}">
                     <button type="button" class="an-btn an-btn--primary" data-sub-approve="${UI.esc(sub.id)}">Aprobar y publicar</button>
                     <button type="button" class="an-btn an-btn--danger" data-sub-reject="${UI.esc(sub.id)}">Rechazar</button>
                   </div>`
                : sub.reviewer_note
                  ? `<p class="an-mono an-muted" style="margin:0">Nota de curaduría: ${UI.esc(sub.reviewer_note)}</p>`
                  : ""
            }
          </article>
        `;
      })
      .join("");
  }

  function renderInvites() {
    const host = $("#admin-invites-list");
    if (!host) return;
    const UI = window.AnemoiaUI;

    if (!state.invites.length) {
      host.innerHTML = `<div class="an-empty"><p class="an-mono">Todavía no has generado invitaciones.</p></div>`;
      return;
    }

    host.innerHTML = state.invites
      .map((inv) => {
        const expired = inv.expires_at && new Date(inv.expires_at).getTime() <= Date.now();
        const status = expired && inv.status === "active" ? "expired" : inv.status;
        const tagClass =
          status === "active" ? "an-tag--ok" : status === "used" ? "an-tag--demo" : "an-tag--danger";
        const statusLabel = { active: "Activa", used: "Usada", revoked: "Revocada", expired: "Expirada" }[status] || status;
        const url = inviteUrlFor(inv.token);
        const maxCount = inv.max_pieces ?? inv.maxItems ?? 1;

        return `
          <div class="an-list-row" data-invite-id="${UI.esc(inv.id)}">
            <div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem">
                <span class="an-tag ${tagClass}">${statusLabel}</span>
                <code class="an-mono">${UI.esc(inv.token)}</code>
                ${inv.label ? `<span>· ${UI.esc(inv.label)}</span>` : ""}
              </div>
              <div class="an-mono an-muted" style="margin-top:0.3rem">
                Máx. ${UI.esc(maxCount)} texto(s) · creada ${UI.esc(UI.formatDateTime(inv.created_at))}${
                  inv.expires_at ? ` · vence ${UI.esc(UI.formatDate(inv.expires_at))}` : " · sin vencimiento"
                }${inv.used_at ? ` · usada ${UI.esc(UI.formatDateTime(inv.used_at))}` : ""}
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem">
              ${
                status === "active"
                  ? `<button type="button" class="an-btn an-btn--sm" data-copy-invite="${UI.esc(url)}">Copiar enlace</button>
                     <button type="button" class="an-btn an-btn--sm an-btn--danger" data-revoke-invite="${UI.esc(inv.id)}">Revocar</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderNewPieceAuthorSelect() {
    const sel = $("#new-piece-author");
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = authorOptionsHtml(prev || (state.authors[0] ? state.authors[0].id : ""));
  }

  function renderPieces() {
    const host = $("#admin-pieces-list");
    if (!host) return;
    const UI = window.AnemoiaUI;
    const q = state.pieceSearch.trim().toLowerCase();

    const filtered = state.pieces.filter((p) => {
      if (!q) return true;
      return (
        String(p.title || "").toLowerCase().includes(q) ||
        String(p.author_name || "").toLowerCase().includes(q) ||
        String(p.form || "").toLowerCase().includes(q) ||
        String(p.body || "").toLowerCase().includes(q)
      );
    });

    if (!filtered.length) {
      host.innerHTML = `<div class="an-empty"><p class="an-mono">No se encontraron textos con ese criterio.</p></div>`;
      return;
    }

    host.innerHTML = filtered
      .map((p) => `
        <details class="an-details" data-piece-id="${UI.esc(p.id)}">
          <summary>
            <div>
              <strong style="font-weight:500">${UI.esc(p.title)}</strong>
              <span class="an-mono an-muted" style="margin-left:0.5rem">
                ${UI.esc(p.author_name)} · ${UI.esc(UI.formatForm(p.form))}${p.year ? ` · ${UI.esc(p.year)}` : ""}
              </span>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem">
              <span class="an-tag ${p.is_published ? "an-tag--ok" : "an-tag--warn"}">${p.is_published ? "Publicado" : "Oculto"}</span>
              ${p.featured ? `<span class="an-tag an-tag--accent">Destacado</span>` : ""}
              ${p.is_demo ? `<span class="an-tag an-tag--demo">DEMO</span>` : ""}
            </div>
          </summary>

          <div class="an-details__body">
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-bottom:1rem">
              <button type="button" class="an-btn an-btn--sm" data-toggle-publish="${UI.esc(p.id)}">
                ${p.is_published ? "Ocultar del archivo" : "Publicar ahora"}
              </button>
              <button type="button" class="an-btn an-btn--sm" data-toggle-featured="${UI.esc(p.id)}">
                ${p.featured ? "Quitar destacado" : "Destacar en portada"}
              </button>
            </div>

            <form class="an-form" data-edit-piece="${UI.esc(p.id)}">
              <div class="an-form-grid">
                <div class="an-field">
                  <label>Título *</label>
                  <input class="an-input" name="title" value="${UI.esc(p.title)}" required>
                </div>
                <div class="an-field">
                  <label>Autor</label>
                  <select class="an-select" name="author_id">${authorOptionsHtml(p.author_id)}</select>
                </div>
                <div class="an-field">
                  <label>Forma literaria</label>
                  <select class="an-select" name="form">${formOptionsHtml(p.form)}</select>
                </div>
                <div class="an-field">
                  <label>Año</label>
                  <input class="an-input an-input--mono" name="year" value="${UI.esc(p.year || "")}">
                </div>
                <div class="an-field">
                  <label>Dedicatoria</label>
                  <input class="an-input" name="dedication" value="${UI.esc(p.dedication || "")}">
                </div>
                <div class="an-field">
                  <label>Orden editorial</label>
                  <input class="an-input an-input--mono" type="number" name="sort_order" value="${UI.esc(p.sort_order ?? 0)}">
                </div>
                <div class="an-field an-field--full">
                  <label>Epígrafe</label>
                  <input class="an-input" name="epigraph" value="${UI.esc(p.epigraph || "")}">
                </div>
                <div class="an-field an-field--full">
                  <label>Texto completo *</label>
                  <textarea class="an-textarea an-textarea--manuscript" name="body" required>${UI.esc(p.body || "")}</textarea>
                </div>
                <div class="an-field an-field--full">
                  <label>Nota del autor</label>
                  <textarea class="an-textarea" name="author_note" rows="2">${UI.esc(p.author_note || "")}</textarea>
                </div>
              </div>

              <div class="an-check-row">
                <label><input type="checkbox" name="is_published" ${p.is_published ? "checked" : ""}> Publicado</label>
                <label><input type="checkbox" name="featured" ${p.featured ? "checked" : ""}> Destacado en portada</label>
                <label><input type="checkbox" name="is_demo" ${p.is_demo ? "checked" : ""}> Marcado como DEMO</label>
              </div>

              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.75rem">
                <button type="submit" class="an-btn an-btn--primary">Guardar cambios</button>
                <button type="button" class="an-btn an-btn--danger" data-delete-piece="${UI.esc(p.id)}">Eliminar texto</button>
              </div>
            </form>
          </div>
        </details>
      `)
      .join("");
  }

  function renderAuthors() {
    const host = $("#admin-authors-list");
    if (!host) return;
    const UI = window.AnemoiaUI;

    if (!state.authors.length) {
      host.innerHTML = `<div class="an-empty"><p class="an-mono">Sin autores registrados.</p></div>`;
      return;
    }

    host.innerHTML = state.authors
      .map((a) => `
        <details class="an-details" data-author-id="${UI.esc(a.id)}">
          <summary>
            <div>
              <strong style="font-weight:500">${UI.esc(a.name)}</strong>
              <span class="an-mono an-muted" style="margin-left:0.5rem">
                ${a.alias ? `${UI.esc(a.alias)} · ` : ""}${a.location ? UI.esc(a.location) : a.slug}
              </span>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem">
              <span class="an-tag ${a.is_active !== false ? "an-tag--ok" : "an-tag--warn"}">${a.is_active !== false ? "Activo" : "Oculto"}</span>
              ${a.is_founder ? `<span class="an-tag an-tag--accent">Editor</span>` : ""}
              ${a.is_demo ? `<span class="an-tag an-tag--demo">DEMO</span>` : ""}
            </div>
          </summary>

          <div class="an-details__body">
            <form class="an-form" data-edit-author="${UI.esc(a.id)}">
              <div class="an-form-grid">
                <div class="an-field">
                  <label>Nombre *</label>
                  <input class="an-input" name="name" value="${UI.esc(a.name)}" required>
                </div>
                <div class="an-field">
                  <label>Seudónimo / alias</label>
                  <input class="an-input" name="alias" value="${UI.esc(a.alias || "")}">
                </div>
                <div class="an-field">
                  <label>Ubicación</label>
                  <input class="an-input" name="location" value="${UI.esc(a.location || "")}">
                </div>
                <div class="an-field">
                  <label>Correo electrónico</label>
                  <input class="an-input an-input--mono" type="email" name="email" value="${UI.esc(a.email || "")}">
                </div>
                <div class="an-field">
                  <label>Instagram (sin @)</label>
                  <input class="an-input an-input--mono" name="instagram" value="${UI.esc(a.instagram || "")}">
                </div>
                <div class="an-field">
                  <label>Sitio web</label>
                  <input class="an-input an-input--mono" type="url" name="website" value="${UI.esc(a.website || "")}">
                </div>
                <div class="an-field an-field--full">
                  <label>Biografía</label>
                  <textarea class="an-textarea" name="bio" rows="3">${UI.esc(a.bio || "")}</textarea>
                </div>
              </div>

              <div class="an-check-row">
                <label><input type="checkbox" name="is_active" ${a.is_active !== false ? "checked" : ""}> Perfil visible en directorio</label>
              </div>

              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.75rem">
                <button type="submit" class="an-btn an-btn--primary">Guardar autor</button>
                <button type="button" class="an-btn an-btn--danger" data-delete-author="${UI.esc(a.id)}">Eliminar autor</button>
              </div>
            </form>
          </div>
        </details>
      `)
      .join("");
  }

  function renderAudit() {
    const tbody = $("#admin-audit-body");
    if (!tbody) return;
    const UI = window.AnemoiaUI;

    if (!state.auditLogs.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="an-muted">Sin registros de auditoría todavía.</td></tr>`;
      return;
    }

    tbody.innerHTML = state.auditLogs
      .map(
        (log) => `
          <tr>
            <td>${UI.esc(UI.formatDateTime(log.created_at))}</td>
            <td>${UI.esc(log.action)}</td>
            <td>${UI.esc(log.entity)}</td>
            <td>${UI.esc(log.detail || log.entity_id || "—")}</td>
            <td>${UI.esc(log.ip || "—")}</td>
          </tr>
        `
      )
      .join("");
  }

  function renderAll() {
    renderStats();
    renderSubmissions();
    renderInvites();
    renderNewPieceAuthorSelect();
    renderPieces();
    renderAuthors();
    renderAudit();
  }

  function findAuthorName(authorId) {
    const match = state.authors.find((a) => a.id === authorId);
    return match ? match.name : "Lott Campuzano";
  }

  function bindActions() {
    const loginForm = $("#admin-login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const errBox = $("#login-error");
        const pwInput = $("#admin-password");
        const btn = $("#login-submit");
        if (errBox) errBox.hidden = true;
        const password = pwInput ? pwInput.value : "";
        if (!password) return;

        if (btn) {
          btn.disabled = true;
          btn.textContent = "Verificando…";
        }
        try {
          await window.AnemoiaAPI.adminLogin(password);
          if (pwInput) pwInput.value = "";
          setAuthView(true);
          await refreshDashboard();
        } catch (err) {
          if (errBox) {
            errBox.hidden = false;
            errBox.textContent = err.message || "Clave incorrecta.";
          }
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Entrar al escritorio";
          }
        }
      });
    }

    const logoutBtn = $("#admin-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        window.AnemoiaAPI.clearAdminSession();
        setAuthView(false);
        window.AnemoiaUI.showToast("Sesión cerrada.", "ok");
      });
    }

    const refreshBtn = $("#admin-refresh");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => refreshDashboard());
    }

    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.adminTab));
    });

    document.querySelectorAll("[data-sub-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.subFilter = btn.dataset.subFilter;
        renderSubmissions();
      });
    });

    const purgeBtn = $("#btn-purge-demos");
    if (purgeBtn) {
      purgeBtn.addEventListener("click", async () => {
        if (!window.confirm("¿Retirar definitivamente todos los textos y perfiles demo de Supabase?")) {
          return;
        }
        purgeBtn.disabled = true;
        purgeBtn.textContent = "Retirando textos demo…";
        try {
          await window.AnemoiaAPI.purgeDemos();
          window.AnemoiaUI.showToast("Textos demo retirados definitivamente.", "ok");
          await refreshDashboard(true);
        } catch (err) {
          window.AnemoiaUI.showToast(err.message || "Error al retirar textos demo.", "error");
        } finally {
          purgeBtn.disabled = false;
          purgeBtn.textContent = "Retirar textos demo";
        }
      });
    }

    const createInviteForm = $("#create-invite-form");
    if (createInviteForm) {
      createInviteForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(createInviteForm);
        const btn = createInviteForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          const res = await window.AnemoiaAPI.createInvite({
            label: String(fd.get("label") || "").trim(),
            maxItems: Number(fd.get("maxItems") || 1),
            expiresDays: Number(fd.get("expiresDays") || 30)
          });
          createInviteForm.reset();
          const url = inviteUrlFor(res.invite.token);
          const createdBox = $("#invite-created-box");
          if (createdBox) {
            createdBox.hidden = false;
            createdBox.innerHTML = `
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.75rem">
                <div>
                  <strong>Enlace listo:</strong> <code>${window.AnemoiaUI.esc(url)}</code>
                </div>
                <button type="button" class="an-btn an-btn--sm an-btn--primary" data-copy-invite="${window.AnemoiaUI.esc(url)}">Copiar enlace</button>
              </div>
            `;
          }
          window.AnemoiaUI.showToast(`Invitación ${res.invite.token} creada.`, "ok");
          await refreshDashboard(true);
        } catch (err) {
          window.AnemoiaUI.showToast(err.message || "No se pudo generar la invitación.", "error");
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    const newPieceForm = $("#new-piece-form");
    if (newPieceForm) {
      const yearField = newPieceForm.querySelector('[name="year"]');
      if (yearField && !yearField.value) yearField.value = String(new Date().getFullYear());
      newPieceForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(newPieceForm);
        const authorId = String(fd.get("author_id") || "");
        const bodyText = String(fd.get("body") || "").replace(/\r\n/g, "\n").trimEnd();
        const btn = newPieceForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await window.AnemoiaAPI.savePiece({
            author_id: authorId || null,
            author_name: findAuthorName(authorId),
            title: String(fd.get("title") || "").trim(),
            form: String(fd.get("form") || "poesia").trim(),
            year: String(fd.get("year") || new Date().getFullYear()).trim(),
            dedication: String(fd.get("dedication") || "").trim(),
            epigraph: String(fd.get("epigraph") || "").trim(),
            body: bodyText,
            author_note: String(fd.get("author_note") || "").trim(),
            reading_minutes: window.AnemoiaUI.estimateReadingMinutes(bodyText),
            featured: fd.get("featured") === "on",
            is_published: fd.get("is_published") === "on",
            is_demo: false,
            sort_order: Number(fd.get("sort_order") || 0)
          });
          newPieceForm.reset();
          if (yearField) yearField.value = String(new Date().getFullYear());
          const pubCheck = newPieceForm.querySelector('[name="is_published"]');
          if (pubCheck) pubCheck.checked = true;
          window.AnemoiaUI.showToast("Texto guardado y publicado.", "ok");
          await refreshDashboard(true);
        } catch (err) {
          window.AnemoiaUI.showToast(err.message || "Error al guardar el texto.", "error");
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    const pieceSearch = $("#admin-piece-search");
    if (pieceSearch) {
      pieceSearch.addEventListener("input", () => {
        state.pieceSearch = pieceSearch.value;
        renderPieces();
      });
    }

    const newAuthorForm = $("#new-author-form");
    if (newAuthorForm) {
      newAuthorForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(newAuthorForm);
        const btn = newAuthorForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await window.AnemoiaAPI.saveAuthor({
            name: String(fd.get("name") || "").trim(),
            alias: String(fd.get("alias") || "").trim(),
            location: String(fd.get("location") || "").trim(),
            email: String(fd.get("email") || "").trim(),
            instagram: String(fd.get("instagram") || "").trim().replace(/^@/, ""),
            website: String(fd.get("website") || "").trim(),
            bio: String(fd.get("bio") || "").trim(),
            is_active: fd.get("is_active") === "on"
          });
          newAuthorForm.reset();
          const actCheck = newAuthorForm.querySelector('[name="is_active"]');
          if (actCheck) actCheck.checked = true;
          window.AnemoiaUI.showToast("Autor creado.", "ok");
          await refreshDashboard(true);
        } catch (err) {
          window.AnemoiaUI.showToast(err.message || "Error al crear autor.", "error");
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    const changePwForm = $("#change-password-form");
    if (changePwForm) {
      changePwForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fd = new FormData(changePwForm);
        const currentPassword = String(fd.get("currentPassword") || "");
        const newPassword = String(fd.get("newPassword") || "");
        const confirmPassword = String(fd.get("confirmPassword") || "");
        const msg = $("#pw-status");
        if (msg) msg.hidden = true;

        if (newPassword.length < 8) {
          if (msg) {
            msg.hidden = false;
            msg.className = "an-alert an-alert--error";
            msg.textContent = "La nueva clave debe tener al menos 8 caracteres.";
          }
          return;
        }
        if (newPassword !== confirmPassword) {
          if (msg) {
            msg.hidden = false;
            msg.className = "an-alert an-alert--error";
            msg.textContent = "La confirmación no coincide con la nueva clave.";
          }
          return;
        }

        const btn = changePwForm.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        try {
          await window.AnemoiaAPI.adminChangePassword(currentPassword, newPassword);
          changePwForm.reset();
          if (msg) {
            msg.hidden = false;
            msg.className = "an-alert an-alert--ok";
            msg.textContent = "Clave de curaduría actualizada correctamente.";
          }
          window.AnemoiaUI.showToast("Clave actualizada.", "ok");
        } catch (err) {
          if (msg) {
            msg.hidden = false;
            msg.className = "an-alert an-alert--error";
            msg.textContent = err.message || "No se pudo actualizar la clave.";
          }
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    // Delegated clicks & form submits across dynamic lists
    const appRoot = $("#admin-app");
    if (appRoot) {
      appRoot.addEventListener("click", async (event) => {
        const copyBtn = event.target.closest("[data-copy-invite]");
        if (copyBtn) {
          await window.AnemoiaUI.copyText(copyBtn.dataset.copyInvite, "Enlace de invitación copiado.");
          return;
        }

        const revokeBtn = event.target.closest("[data-revoke-invite]");
        if (revokeBtn) {
          if (!window.confirm("¿Revocar esta invitación? Ya no podrá usarse.")) return;
          revokeBtn.disabled = true;
          try {
            await window.AnemoiaAPI.revokeInvite(revokeBtn.dataset.revokeInvite);
            window.AnemoiaUI.showToast("Invitación revocada.", "ok");
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "Error al revocar.", "error");
            revokeBtn.disabled = false;
          }
          return;
        }

        const approveBtn = event.target.closest("[data-sub-approve]");
        if (approveBtn) {
          const id = approveBtn.dataset.subApprove;
          const noteInput = appRoot.querySelector(`[data-sub-note="${CSS.escape(id)}"]`);
          const note = noteInput ? noteInput.value.trim() : "";
          approveBtn.disabled = true;
          try {
            await window.AnemoiaAPI.approveSubmission(id, note);
            window.AnemoiaUI.showToast("Envío aprobado y publicado en el archivo.", "ok");
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "No se pudo aprobar el envío.", "error");
            approveBtn.disabled = false;
          }
          return;
        }

        const rejectBtn = event.target.closest("[data-sub-reject]");
        if (rejectBtn) {
          const id = rejectBtn.dataset.subReject;
          const noteInput = appRoot.querySelector(`[data-sub-note="${CSS.escape(id)}"]`);
          const note = noteInput ? noteInput.value.trim() : "";
          if (!window.confirm("¿Marcar este envío como rechazado?")) return;
          rejectBtn.disabled = true;
          try {
            await window.AnemoiaAPI.rejectSubmission(id, note);
            window.AnemoiaUI.showToast("Envío marcado como rechazado.", "ok");
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "No se pudo rechazar el envío.", "error");
            rejectBtn.disabled = false;
          }
          return;
        }

        const togglePub = event.target.closest("[data-toggle-publish]");
        if (togglePub) {
          const piece = state.pieces.find((item) => item.id === togglePub.dataset.togglePublish);
          if (!piece) return;
          togglePub.disabled = true;
          try {
            await window.AnemoiaAPI.savePiece({ ...piece, is_published: !piece.is_published });
            window.AnemoiaUI.showToast(
              piece.is_published ? "Texto ocultado del archivo público." : "Texto publicado en el archivo.",
              "ok"
            );
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "No se pudo actualizar visibilidad.", "error");
            togglePub.disabled = false;
          }
          return;
        }

        const toggleFeat = event.target.closest("[data-toggle-featured]");
        if (toggleFeat) {
          const piece = state.pieces.find((item) => item.id === toggleFeat.dataset.toggleFeatured);
          if (!piece) return;
          toggleFeat.disabled = true;
          try {
            await window.AnemoiaAPI.savePiece({ ...piece, featured: !piece.featured });
            window.AnemoiaUI.showToast(
              piece.featured ? "Texto retirado de portada." : "Texto marcado como destacado.",
              "ok"
            );
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "No se pudo actualizar estado destacado.", "error");
            toggleFeat.disabled = false;
          }
          return;
        }

        const delPieceBtn = event.target.closest("[data-delete-piece]");
        if (delPieceBtn) {
          if (!window.confirm("¿Eliminar este texto permanentemente?")) return;
          delPieceBtn.disabled = true;
          try {
            await window.AnemoiaAPI.deletePiece(delPieceBtn.dataset.deletePiece);
            window.AnemoiaUI.showToast("Texto eliminado.", "ok");
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "Error al eliminar el texto.", "error");
            delPieceBtn.disabled = false;
          }
          return;
        }

        const delAuthorBtn = event.target.closest("[data-delete-author]");
        if (delAuthorBtn) {
          if (!window.confirm("¿Eliminar este autor? Verifica que no tenga textos asociados.")) return;
          delAuthorBtn.disabled = true;
          try {
            await window.AnemoiaAPI.deleteAuthor(delAuthorBtn.dataset.deleteAuthor);
            window.AnemoiaUI.showToast("Autor eliminado.", "ok");
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "Error al eliminar el autor.", "error");
            delAuthorBtn.disabled = false;
          }
        }
      });

      appRoot.addEventListener("submit", async (event) => {
        const pieceForm = event.target.closest("[data-edit-piece]");
        if (pieceForm) {
          event.preventDefault();
          const id = pieceForm.dataset.editPiece;
          const fd = new FormData(pieceForm);
          const authorId = String(fd.get("author_id") || "");
          const bodyText = String(fd.get("body") || "").replace(/\r\n/g, "\n").trimEnd();
          const submitBtn = pieceForm.querySelector('button[type="submit"]');
          if (submitBtn) submitBtn.disabled = true;
          try {
            await window.AnemoiaAPI.savePiece({
              id,
              author_id: authorId || null,
              author_name: findAuthorName(authorId),
              title: String(fd.get("title") || "").trim(),
              form: String(fd.get("form") || "poesia").trim(),
              year: String(fd.get("year") || "").trim(),
              dedication: String(fd.get("dedication") || "").trim(),
              epigraph: String(fd.get("epigraph") || "").trim(),
              body: bodyText,
              author_note: String(fd.get("author_note") || "").trim(),
              reading_minutes: window.AnemoiaUI.estimateReadingMinutes(bodyText),
              is_published: fd.get("is_published") === "on",
              featured: fd.get("featured") === "on",
              is_demo: fd.get("is_demo") === "on",
              sort_order: Number(fd.get("sort_order") || 0)
            });
            window.AnemoiaUI.showToast("Texto actualizado.", "ok");
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "Error al guardar texto.", "error");
            if (submitBtn) submitBtn.disabled = false;
          }
          return;
        }

        const authorForm = event.target.closest("[data-edit-author]");
        if (authorForm) {
          event.preventDefault();
          const id = authorForm.dataset.editAuthor;
          const fd = new FormData(authorForm);
          const submitBtn = authorForm.querySelector('button[type="submit"]');
          if (submitBtn) submitBtn.disabled = true;
          try {
            await window.AnemoiaAPI.saveAuthor({
              id,
              name: String(fd.get("name") || "").trim(),
              alias: String(fd.get("alias") || "").trim(),
              location: String(fd.get("location") || "").trim(),
              email: String(fd.get("email") || "").trim(),
              instagram: String(fd.get("instagram") || "").trim().replace(/^@/, ""),
              website: String(fd.get("website") || "").trim(),
              bio: String(fd.get("bio") || "").trim(),
              is_active: fd.get("is_active") === "on"
            });
            window.AnemoiaUI.showToast("Autor actualizado.", "ok");
            await refreshDashboard(true);
          } catch (err) {
            window.AnemoiaUI.showToast(err.message || "Error al guardar autor.", "error");
            if (submitBtn) submitBtn.disabled = false;
          }
        }
      });
    }
  }

  async function initSession() {
    if (!window.AnemoiaAPI.getAdminToken()) {
      setAuthView(false);
      return;
    }
    try {
      const res = await window.AnemoiaAPI.adminSession();
      if (res && res.valid) {
        setAuthView(true);
        await refreshDashboard();
        return;
      }
    } catch {
      window.AnemoiaAPI.clearAdminSession();
    }
    setAuthView(false);
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindActions();
    switchTab("submissions");
    initSession();
  });
})();
