/* ==========================================================================
   ANEMOIA — UI compartida, tema Papel/Noche, menú móvil y modal de lectura
   --------------------------------------------------------------------------
   - Alternador Papel / Noche persistido en localStorage.
   - Modal de lectura responsivo (hoja inferior móvil, pliego centrado en
     tableta/escritorio) con controles A- / A+, copiado de enlace profundo
     (?texto=<slug>), trampa de foco, tecla Escape y restauración del foco.
   - Renderizadores editoriales compartidos para portada, archivo y autores.
   ========================================================================== */
(function (global) {
  "use strict";

  const THEME_KEY = "anemoia.theme.v1";
  const SCALE_KEY = "anemoia.readerScale.v1";
  const SCALE_STEPS = [0.88, 0.96, 1, 1.12, 1.24, 1.36];

  const FORM_LABELS = {
    poesia: "Poesía",
    "prosa-poetica": "Prosa poética",
    ensayo: "Ensayo breve",
    microcuento: "Microcuento",
    cronica: "Crónica",
    epistola: "Epístola"
  };

  const modalState = {
    pieces: [],
    currentIndex: -1,
    authorMap: new Map(),
    lastTrigger: null,
    isOpen: false,
    scaleIndex: 2
  };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch]));
  }

  function safeUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
      return "";
    } catch {
      return "";
    }
  }

  function formatForm(key) {
    const clean = String(key || "").toLowerCase();
    return FORM_LABELS[clean] || clean || "Texto";
  }

  function estimateReadingMinutes(text) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 145));
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function showToast(message, type = "info") {
    let host = document.getElementById("an-toasts");
    if (!host) {
      host = document.createElement("div");
      host.id = "an-toasts";
      host.className = "an-toasts";
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    const node = document.createElement("div");
    node.className = `an-toast${type === "ok" ? " an-toast--ok" : type === "error" ? " an-toast--error" : ""}`;
    node.textContent = message;
    host.appendChild(node);
    window.setTimeout(() => {
      node.style.opacity = "0";
      node.style.transition = "opacity 0.2s ease";
      window.setTimeout(() => node.remove(), 220);
    }, 3400);
  }

  async function copyText(text, okMessage = "Enlace copiado.") {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMessage, "ok");
      return true;
    } catch {
      window.prompt("Copia este enlace:", text);
      return false;
    }
  }

  /* ---------- Theme Toggle (Papel / Noche) ---------- */

  function getSavedTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "paper" || saved === "night") return saved;
    } catch {
      /* ignore */
    }
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "night";
    }
    return "paper";
  }

  function applyTheme(theme, persist = false) {
    const resolved = theme === "night" ? "night" : "paper";
    document.documentElement.dataset.theme = resolved;
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, resolved);
      } catch {
        /* ignore */
      }
    }
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      const isNight = resolved === "night";
      btn.setAttribute("aria-pressed", String(isNight));
      btn.setAttribute(
        "aria-label",
        isNight ? "Cambiar a tema Papel (claro)" : "Cambiar a tema Noche (oscuro)"
      );
      const label = btn.querySelector("[data-theme-label]");
      if (label) {
        label.textContent = isNight ? "Papel" : "Noche";
      }
    });
  }

  function initTheme() {
    const initial = document.documentElement.dataset.theme || getSavedTheme();
    applyTheme(initial, false);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = document.documentElement.dataset.theme === "night" ? "paper" : "night";
        applyTheme(next, true);
      });
    });
  }

  /* ---------- Mobile Menu ---------- */

  function initMobileMenu() {
    const toggle = document.getElementById("menu-toggle");
    const drawer = document.getElementById("mobile-menu");
    if (!toggle || !drawer) return;

    function setOpen(open) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Cerrar menú de navegación" : "Abrir menú de navegación");
      drawer.hidden = !open;
    }

    toggle.addEventListener("click", () => {
      const currentlyOpen = toggle.getAttribute("aria-expanded") === "true";
      setOpen(!currentlyOpen);
    });

    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setOpen(false));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  /* ---------- Reader Scale Persistence ---------- */

  function initReaderScale() {
    try {
      const raw = Number(localStorage.getItem(SCALE_KEY));
      if (Number.isInteger(raw) && raw >= 0 && raw < SCALE_STEPS.length) {
        modalState.scaleIndex = raw;
      }
    } catch {
      /* ignore */
    }
    document.documentElement.style.setProperty(
      "--reader-scale",
      String(SCALE_STEPS[modalState.scaleIndex])
    );
  }

  function adjustReaderScale(delta) {
    const next = Math.max(0, Math.min(SCALE_STEPS.length - 1, modalState.scaleIndex + delta));
    modalState.scaleIndex = next;
    const scale = SCALE_STEPS[next];
    document.documentElement.style.setProperty("--reader-scale", String(scale));
    try {
      localStorage.setItem(SCALE_KEY, String(next));
    } catch {
      /* ignore */
    }
    const decBtn = document.getElementById("an-font-dec");
    const incBtn = document.getElementById("an-font-inc");
    if (decBtn) decBtn.disabled = next === 0;
    if (incBtn) incBtn.disabled = next === SCALE_STEPS.length - 1;
  }

  /* ---------- Bulletproof Reading Modal ---------- */

  function getPieceShareUrl(slug) {
    const url = new URL(window.location.href);
    url.searchParams.set("texto", slug);
    return url.toString();
  }

  function syncUrlSlug(slug) {
    try {
      const url = new URL(window.location.href);
      if (slug) {
        url.searchParams.set("texto", slug);
      } else {
        url.searchParams.delete("texto");
      }
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    } catch {
      /* ignore */
    }
  }

  function ensureModalElement() {
    let modal = document.getElementById("an-reader-modal");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.id = "an-reader-modal";
    modal.className = "an-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "an-modal-title");
    modal.hidden = true;
    modal.innerHTML = `
      <div class="an-modal-sheet" tabindex="-1">
        <div class="an-modal-head">
          <div class="an-modal-head__meta" id="an-modal-meta"></div>
          <div class="an-modal-controls">
            <button type="button" class="an-modal-ctrl" id="an-font-dec" aria-label="Reducir tamaño de lectura" title="Reducir tamaño">A−</button>
            <button type="button" class="an-modal-ctrl" id="an-font-inc" aria-label="Aumentar tamaño de lectura" title="Aumentar tamaño">A+</button>
            <button type="button" class="an-modal-ctrl" id="an-copy-piece" aria-label="Copiar enlace a este texto">Enlace</button>
            <button type="button" class="an-modal-close" id="an-modal-close" aria-label="Cerrar lectura">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M6 6L18 18M18 6L6 18" stroke-linecap="round"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="an-modal-body" id="an-modal-body"></div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  function getFocusableElements(container) {
    return Array.from(
      container.querySelectorAll(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hidden && el.offsetParent !== null);
  }

  function renderModalContent(piece) {
    const metaHost = document.getElementById("an-modal-meta");
    const bodyHost = document.getElementById("an-modal-body");
    const copyBtn = document.getElementById("an-copy-piece");
    if (!metaHost || !bodyHost) return;

    const author = modalState.authorMap.get(piece.author_id) || null;
    const authorSlug = author ? author.slug : "";
    const authorLocation = author && author.location ? author.location : "";
    const formLabel = formatForm(piece.form);
    const isPoem = piece.form === "poesia";

    metaHost.innerHTML = `
      <span class="an-modal-head__form">${esc(formLabel)}</span>
      <span aria-hidden="true">·</span>
      <span>${esc(piece.reading_minutes)} min</span>
      ${piece.year ? `<span aria-hidden="true">·</span><span>${esc(piece.year)}</span>` : ""}
      ${piece.is_demo ? `<span class="an-tag an-tag--demo">DEMO</span>` : ""}
    `;

    const hasPrev = modalState.pieces.length > 1 && modalState.currentIndex > 0;
    const hasNext =
      modalState.pieces.length > 1 &&
      modalState.currentIndex >= 0 &&
      modalState.currentIndex < modalState.pieces.length - 1;

    const authorLinkHtml = authorSlug
      ? `<a href="./autores.html#autor-${encodeURIComponent(authorSlug)}">${esc(piece.author_name)}</a>`
      : `<span>${esc(piece.author_name)}</span>`;

    bodyHost.innerHTML = `
      <article class="an-reading-sheet">
        <header>
          <h2 class="an-reading-sheet__title" id="an-modal-title">${esc(piece.title)}</h2>
          <p class="an-reading-sheet__byline">
            <span>Por ${authorLinkHtml}</span>
            ${authorLocation ? `<span aria-hidden="true">·</span><span>${esc(authorLocation)}</span>` : ""}
          </p>
        </header>

        ${piece.dedication ? `<p class="an-reading-sheet__dedication">${esc(piece.dedication)}</p>` : ""}
        ${piece.epigraph ? `<blockquote class="an-reading-sheet__epigraph">${esc(piece.epigraph)}</blockquote>` : ""}

        <hr class="an-reading-sheet__rule">

        <div class="an-piece-text${isPoem ? " an-piece-text--poesia" : ""}">${esc(piece.body)}</div>

        <footer class="an-reading-sheet__colophon">
          ${
            piece.author_note
              ? `<div class="an-reading-sheet__note"><strong>Nota del autor</strong>${esc(piece.author_note)}</div>`
              : ""
          }
          <div class="an-mono an-muted">
            ${esc(formLabel)} · Lectura estimada: ${esc(piece.reading_minutes)} min${piece.year ? ` · ${esc(piece.year)}` : ""}
          </div>
          ${
            modalState.pieces.length > 1
              ? `<div class="an-reading-sheet__nav">
                   <button type="button" class="an-btn an-btn--sm" data-modal-step="-1" ${hasPrev ? "" : "disabled"}>← Anterior</button>
                   <span class="an-mono an-muted">${modalState.currentIndex + 1} / ${modalState.pieces.length}</span>
                   <button type="button" class="an-btn an-btn--sm" data-modal-step="1" ${hasNext ? "" : "disabled"}>Siguiente →</button>
                 </div>`
              : ""
          }
        </footer>
      </article>
    `;

    bodyHost.scrollTop = 0;

    if (copyBtn) {
      copyBtn.textContent = "Enlace";
      copyBtn.dataset.slug = piece.slug || piece.id;
    }

    bodyHost.querySelectorAll("[data-modal-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const step = Number(btn.dataset.modalStep) || 0;
        const nextIdx = modalState.currentIndex + step;
        if (nextIdx >= 0 && nextIdx < modalState.pieces.length) {
          modalState.currentIndex = nextIdx;
          const nextPiece = modalState.pieces[nextIdx];
          renderModalContent(nextPiece);
          syncUrlSlug(nextPiece.slug || nextPiece.id);
        }
      });
    });

    adjustReaderScale(0);
  }

  function bindModalEvents() {
    const modal = ensureModalElement();
    if (modal.dataset.bound === "true") return;
    modal.dataset.bound = "true";

    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        closePieceModal();
      }
    });

    const closeBtn = document.getElementById("an-modal-close");
    if (closeBtn) closeBtn.addEventListener("click", closePieceModal);

    const decBtn = document.getElementById("an-font-dec");
    const incBtn = document.getElementById("an-font-inc");
    if (decBtn) decBtn.addEventListener("click", () => adjustReaderScale(-1));
    if (incBtn) incBtn.addEventListener("click", () => adjustReaderScale(1));

    const copyBtn = document.getElementById("an-copy-piece");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const slug = copyBtn.dataset.slug;
        if (!slug) return;
        const ok = await copyText(getPieceShareUrl(slug), "Enlace directo al texto copiado.");
        if (ok) {
          copyBtn.textContent = "Copiado";
          window.setTimeout(() => {
            if (copyBtn.dataset.slug === slug) copyBtn.textContent = "Enlace";
          }, 1800);
        }
      });
    }

    document.addEventListener("keydown", (event) => {
      if (!modalState.isOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closePieceModal();
        return;
      }
      if (event.key === "Tab") {
        const sheet = modal.querySelector(".an-modal-sheet");
        if (!sheet) return;
        const focusables = getFocusableElements(sheet);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  function openPieceModal(piece, options = {}) {
    if (!piece) return;
    bindModalEvents();
    const modal = ensureModalElement();

    if (Array.isArray(options.pieces)) {
      modalState.pieces = options.pieces;
      modalState.currentIndex = options.pieces.findIndex(
        (item) => (item.slug && item.slug === piece.slug) || item.id === piece.id
      );
    } else if (modalState.pieces.length) {
      modalState.currentIndex = modalState.pieces.findIndex(
        (item) => (item.slug && item.slug === piece.slug) || item.id === piece.id
      );
    }

    if (options.authorMap instanceof Map) {
      modalState.authorMap = options.authorMap;
    }

    if (!modalState.isOpen) {
      modalState.lastTrigger = options.trigger || document.activeElement;
    }

    renderModalContent(piece);
    modal.hidden = false;
    document.body.classList.add("an-modal-open");
    modalState.isOpen = true;

    window.requestAnimationFrame(() => {
      modal.classList.add("is-open");
      const closeBtn = document.getElementById("an-modal-close");
      if (closeBtn) closeBtn.focus();
    });

    if (options.updateUrl !== false) {
      syncUrlSlug(piece.slug || piece.id);
    }
  }

  function closePieceModal() {
    const modal = document.getElementById("an-reader-modal");
    if (!modal || !modalState.isOpen) return;

    modal.classList.remove("is-open");
    modalState.isOpen = false;
    document.body.classList.remove("an-modal-open");
    syncUrlSlug("");

    window.setTimeout(() => {
      if (!modalState.isOpen) {
        modal.hidden = true;
      }
    }, 180);

    if (modalState.lastTrigger && typeof modalState.lastTrigger.focus === "function") {
      try {
        modalState.lastTrigger.focus();
      } catch {
        /* ignore */
      }
    }
    modalState.lastTrigger = null;
  }

  function openPieceFromQuery(pieces, authorMap) {
    const params = new URLSearchParams(window.location.search);
    const slug = (params.get("texto") || "").trim();
    if (!slug || !Array.isArray(pieces) || !pieces.length) return;
    const match = pieces.find((p) => p.slug === slug || p.id === slug);
    if (match) {
      openPieceModal(match, { pieces, authorMap, updateUrl: false });
    }
  }

  /* ---------- Editorial Renderers ---------- */

  function renderDemoNotice(meta) {
    const notice = document.getElementById("an-demo-notice");
    if (!notice) return;
    const activeDemos = Number(meta?.activeDemoCount || 0);
    notice.hidden = activeDemos <= 0;
  }

  function buildAuthorMap(authors) {
    const map = new Map();
    (Array.isArray(authors) ? authors : []).forEach((a) => {
      map.set(a.id, a);
    });
    return map;
  }

  function excerptLines(body, maxLines = 4) {
    const lines = String(body || "").split("\n");
    return lines.slice(0, maxLines).join("\n");
  }

  function renderFeaturedSpread(piece) {
    if (!piece) return "";
    const formLabel = formatForm(piece.form);
    const preview = excerptLines(piece.body, 9);
    const hasMore = String(piece.body || "").split("\n").length > 9;
    return `
      <article class="an-spread">
        <div class="an-spread__colophon">
          <div>
            <div class="an-spread__kicker">
              <span class="an-rubric">${esc(formLabel)}</span>
              <span class="an-mono an-muted">· ${esc(piece.reading_minutes)} min${piece.year ? ` · ${esc(piece.year)}` : ""}</span>
              ${piece.is_demo ? `<span class="an-tag an-tag--demo">DEMO</span>` : ""}
            </div>
            <h2 class="an-spread__title">${esc(piece.title)}</h2>
            <p class="an-spread__byline">Por ${esc(piece.author_name)}</p>
            ${piece.epigraph ? `<p class="an-spread__epigraph">${esc(piece.epigraph)}</p>` : ""}
          </div>
          <div class="an-spread__foot">
            <button type="button" class="an-btn an-btn--primary" data-open-piece="${esc(piece.slug || piece.id)}">
              Leer texto completo
            </button>
          </div>
        </div>
        <div>
          <div class="an-spread__excerpt">${esc(preview)}${hasMore ? "\n…" : ""}</div>
        </div>
      </article>
    `;
  }

  function renderPieceCard(piece) {
    const formLabel = formatForm(piece.form);
    const key = piece.slug || piece.id;
    return `
      <article class="an-piece-card">
        <div>
          <div class="an-piece-card__meta">
            <div class="an-piece-card__rubric">
              <span class="an-piece-card__form">${esc(formLabel)}</span>
              <span aria-hidden="true">·</span>
              <span>${esc(piece.reading_minutes)} min</span>
              ${piece.year ? `<span aria-hidden="true">·</span><span>${esc(piece.year)}</span>` : ""}
            </div>
            ${piece.is_demo ? `<span class="an-tag an-tag--demo">DEMO</span>` : ""}
          </div>
          <h3 class="an-piece-card__title">
            <button type="button" class="an-piece-card__title-btn" data-open-piece="${esc(key)}">
              ${esc(piece.title)}
            </button>
          </h3>
          <p class="an-piece-card__author">${esc(piece.author_name)}</p>
          <p class="an-piece-card__excerpt">${esc(piece.body)}</p>
        </div>
        <div class="an-piece-card__foot">
          <button type="button" class="an-read-link" data-open-piece="${esc(key)}">
            Leer texto <span aria-hidden="true">→</span>
          </button>
        </div>
      </article>
    `;
  }

  function renderArchiveRow(piece) {
    const formLabel = formatForm(piece.form);
    const key = piece.slug || piece.id;
    return `
      <article class="an-archive-row">
        <div class="an-archive-row__meta">
          <span class="an-rubric">${esc(formLabel)}</span>
          <span>${esc(piece.reading_minutes)} min${piece.year ? ` · ${esc(piece.year)}` : ""}</span>
          ${piece.is_demo ? `<span><span class="an-tag an-tag--demo">DEMO</span></span>` : ""}
        </div>
        <div>
          <h2 class="an-archive-row__title">
            <button type="button" class="an-piece-card__title-btn" data-open-piece="${esc(key)}">
              ${esc(piece.title)}
            </button>
          </h2>
          <p class="an-archive-row__author">${esc(piece.author_name)}</p>
        </div>
        <p class="an-archive-row__snippet">${esc(piece.body)}</p>
        <div>
          <button type="button" class="an-read-link" data-open-piece="${esc(key)}">
            Leer <span aria-hidden="true">→</span>
          </button>
        </div>
      </article>
    `;
  }

  function bindPieceTriggers(root, pieces, authorMap) {
    if (!root) return;
    root.querySelectorAll("[data-open-piece]").forEach((btn) => {
      if (btn.dataset.pieceBound === "true") return;
      btn.dataset.pieceBound = "true";
      btn.addEventListener("click", () => {
        const key = btn.dataset.openPiece;
        const piece = pieces.find((item) => item.slug === key || item.id === key);
        if (piece) {
          openPieceModal(piece, { pieces, authorMap, trigger: btn });
        }
      });
    });
  }

  /* ---------- Page Controllers (Portada, Archivo, Autores) ---------- */

  function sortPieces(list, mode) {
    const copy = list.slice();
    if (mode === "recent") {
      copy.sort((a, b) => {
        if (a.is_demo !== b.is_demo) return a.is_demo ? 1 : -1;
        return String(b.created_at || b.year || "").localeCompare(String(a.created_at || a.year || ""));
      });
    } else if (mode === "short") {
      copy.sort((a, b) => {
        if (a.is_demo !== b.is_demo) return a.is_demo ? 1 : -1;
        return (a.reading_minutes || 1) - (b.reading_minutes || 1);
      });
    } else if (mode === "title") {
      copy.sort((a, b) => a.title.localeCompare(b.title, "es"));
    } else {
      // Editorial order: real pieces always precede demo pieces
      copy.sort((a, b) => {
        if (a.is_demo !== b.is_demo) return a.is_demo ? 1 : -1;
        return (a.sort_order || 0) - (b.sort_order || 0);
      });
    }
    return copy;
  }

  async function initHomePage() {
    const spreadHost = document.getElementById("an-featured-spread");
    const gridHost = document.getElementById("an-pieces-grid");
    const filterBar = document.getElementById("an-filter-bar");
    const countLabel = document.getElementById("an-index-count");
    const statPieces = document.getElementById("an-stat-pieces");
    const statAuthors = document.getElementById("an-stat-authors");

    const catalog = await global.AnemoiaAPI.fetchCatalog();
    const pieces = catalog.pieces || [];
    const authors = catalog.authors || [];
    const authorMap = buildAuthorMap(authors);

    renderDemoNotice(catalog.meta);

    if (statPieces) {
      statPieces.textContent = `${pieces.length} ${pieces.length === 1 ? "texto" : "textos"}`;
    }
    if (statAuthors) {
      statAuthors.textContent = `${authors.length} ${authors.length === 1 ? "autor" : "autores"}`;
    }

    // Featured reading spread: lead real piece first, otherwise lead featured demo
    if (spreadHost) {
      const realFeatured = pieces.find((p) => !p.is_demo && p.featured);
      const anyReal = pieces.find((p) => !p.is_demo);
      const demoFeatured = pieces.find((p) => p.featured);
      const lead = realFeatured || anyReal || demoFeatured || pieces[0] || null;
      if (lead) {
        spreadHost.innerHTML = renderFeaturedSpread(lead);
        bindPieceTriggers(spreadHost, pieces, authorMap);
      } else {
        spreadHost.innerHTML = `
          <div class="an-empty">
            <p class="an-mono">El cuaderno está abriendo sus primeras páginas.</p>
            <p>Muy pronto aparecerán aquí los textos publicados por la comunidad.</p>
          </div>
        `;
      }
    }

    // Dynamically append extra forms (Crónica, Epístola) if present in live catalog
    if (filterBar) {
      const existingValues = new Set(
        Array.from(filterBar.querySelectorAll("[data-form-filter]")).map((b) => b.dataset.formFilter)
      );
      ["cronica", "epistola"].forEach((extraForm) => {
        if (!existingValues.has(extraForm) && pieces.some((p) => p.form === extraForm)) {
          const pill = document.createElement("button");
          pill.type = "button";
          pill.className = "an-pill";
          pill.dataset.formFilter = extraForm;
          pill.setAttribute("aria-pressed", "false");
          pill.textContent = formatForm(extraForm);
          filterBar.appendChild(pill);
        }
      });
    }

    let activeForm = "all";

    function renderIndex() {
      if (!gridHost) return;
      const filtered = activeForm === "all" ? pieces : pieces.filter((p) => p.form === activeForm);

      if (countLabel) {
        countLabel.textContent = `${filtered.length} ${filtered.length === 1 ? "texto" : "textos"}`;
      }

      if (!filtered.length) {
        gridHost.innerHTML = `
          <div class="an-empty" style="grid-column:1 / -1;border-top:0;border-left:0">
            <p class="an-mono">Aún no hay textos publicados en «${esc(formatForm(activeForm))}».</p>
            <p>Explora otra forma literaria o consulta el archivo completo.</p>
          </div>
        `;
        return;
      }

      gridHost.innerHTML = filtered.map(renderPieceCard).join("");
      bindPieceTriggers(gridHost, filtered, authorMap);
    }

    if (filterBar) {
      filterBar.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-form-filter]");
        if (!btn) return;
        activeForm = btn.dataset.formFilter || "all";
        filterBar.querySelectorAll("[data-form-filter]").forEach((pill) => {
          const isActive = pill === btn;
          pill.classList.toggle("is-active", isActive);
          pill.setAttribute("aria-pressed", String(isActive));
        });
        renderIndex();
      });
    }

    renderIndex();
    openPieceFromQuery(pieces, authorMap);
  }

  async function initArchivoPage() {
    const listHost = document.getElementById("an-archive-list");
    const filterBar = document.getElementById("an-archive-filters");
    const searchInput = document.getElementById("an-archive-search");
    const sortSelect = document.getElementById("an-archive-sort");
    const countLabel = document.getElementById("an-archive-count");
    const authorChipHost = document.getElementById("an-author-filter-host");

    const catalog = await global.AnemoiaAPI.fetchCatalog();
    const pieces = catalog.pieces || [];
    const authors = catalog.authors || [];
    const authorMap = buildAuthorMap(authors);

    renderDemoNotice(catalog.meta);

    const params = new URLSearchParams(window.location.search);
    let authorSlugFilter = (params.get("autor") || "").trim();
    let activeForm = "all";
    let query = "";
    let sortMode = "editorial";

    function resolveAuthorFilter() {
      if (!authorSlugFilter) return null;
      return authors.find((a) => a.slug === authorSlugFilter || a.id === authorSlugFilter) || null;
    }

    function renderAuthorChip() {
      if (!authorChipHost) return;
      const author = resolveAuthorFilter();
      if (!authorSlugFilter) {
        authorChipHost.innerHTML = "";
        return;
      }
      authorChipHost.innerHTML = `
        <span class="an-active-filter">
          Autor: ${esc(author ? author.name : authorSlugFilter)}
          <button type="button" id="an-clear-author-filter">Quitar</button>
        </span>
      `;
      const clearBtn = document.getElementById("an-clear-author-filter");
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          authorSlugFilter = "";
          try {
            const u = new URL(window.location.href);
            u.searchParams.delete("autor");
            window.history.replaceState({}, "", u.pathname + u.search);
          } catch {
            /* ignore */
          }
          renderAuthorChip();
          renderArchive();
        });
      }
    }

    function renderArchive() {
      if (!listHost) return;
      const targetAuthor = resolveAuthorFilter();
      const q = query.trim().toLowerCase();

      const filtered = sortPieces(
        pieces.filter((p) => {
          if (activeForm !== "all" && p.form !== activeForm) return false;
          if (authorSlugFilter) {
            const matchId = targetAuthor && p.author_id === targetAuthor.id;
            const matchName =
              targetAuthor && p.author_name.toLowerCase() === targetAuthor.name.toLowerCase();
            if (!matchId && !matchName) return false;
          }
          if (q) {
            const haystack = [
              p.title,
              p.author_name,
              p.body,
              p.epigraph,
              p.dedication,
              formatForm(p.form),
              p.year
            ]
              .join(" ")
              .toLowerCase();
            if (!haystack.includes(q)) return false;
          }
          return true;
        }),
        sortMode
      );

      if (countLabel) {
        countLabel.textContent = `${filtered.length} ${filtered.length === 1 ? "texto encontrado" : "textos encontrados"}`;
      }

      if (!filtered.length) {
        listHost.innerHTML = `
          <div class="an-empty" style="margin-top:1rem">
            <p class="an-mono">Ningún texto coincide con los filtros actuales.</p>
            <p>Prueba otra palabra clave o regresa a todas las formas literarias.</p>
          </div>
        `;
        return;
      }

      listHost.innerHTML = filtered.map(renderArchiveRow).join("");
      bindPieceTriggers(listHost, filtered, authorMap);
    }

    if (filterBar) {
      filterBar.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-form-filter]");
        if (!btn) return;
        activeForm = btn.dataset.formFilter || "all";
        filterBar.querySelectorAll("[data-form-filter]").forEach((pill) => {
          const isActive = pill === btn;
          pill.classList.toggle("is-active", isActive);
          pill.setAttribute("aria-pressed", String(isActive));
        });
        renderArchive();
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        query = searchInput.value;
        renderArchive();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener("change", () => {
        sortMode = sortSelect.value;
        renderArchive();
      });
    }

    renderAuthorChip();
    renderArchive();
    openPieceFromQuery(pieces, authorMap);
  }

  async function initAutoresPage() {
    const listHost = document.getElementById("an-authors-list");
    const countLabel = document.getElementById("an-authors-count");

    const catalog = await global.AnemoiaAPI.fetchCatalog();
    const pieces = catalog.pieces || [];
    const authors = catalog.authors || [];
    const authorMap = buildAuthorMap(authors);

    renderDemoNotice(catalog.meta);

    if (countLabel) {
      countLabel.textContent = `${authors.length} ${authors.length === 1 ? "voz publicada" : "voces publicadas"}`;
    }

    if (!listHost) return;

    if (!authors.length) {
      listHost.innerHTML = `
        <div class="an-empty">
          <p class="an-mono">Aún no hay perfiles de autor visibles.</p>
        </div>
      `;
      return;
    }

    const sortedAuthors = authors.slice().sort((a, b) => {
      if (a.is_demo !== b.is_demo) return a.is_demo ? 1 : -1;
      if (a.is_founder !== b.is_founder) return a.is_founder ? -1 : 1;
      return a.name.localeCompare(b.name, "es");
    });

    listHost.innerHTML = sortedAuthors
      .map((author) => {
        const authorPieces = pieces.filter((p) => p.author_id === author.id);
        const webHref = safeUrl(author.website);
        const igHandle = author.instagram ? author.instagram.replace(/^@/, "") : "";

        return `
          <article class="an-author-card" id="autor-${esc(author.slug)}">
            <div>
              <div class="an-author-card__head">
                <h2 class="an-author-card__name">${esc(author.name)}</h2>
                ${author.is_founder ? `<span class="an-tag an-tag--accent">Editor</span>` : ""}
                ${author.is_demo ? `<span class="an-tag an-tag--demo">DEMO</span>` : ""}
              </div>
              <p class="an-author-card__meta">
                ${[
                  author.alias && author.alias !== author.name ? author.alias : "",
                  author.location || "",
                  `${authorPieces.length} ${authorPieces.length === 1 ? "texto" : "textos"}`
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              ${author.bio ? `<p class="an-author-card__bio">${esc(author.bio)}</p>` : ""}
              <div class="an-author-card__links">
                ${
                  igHandle
                    ? `<a href="https://instagram.com/${encodeURIComponent(igHandle)}" target="_blank" rel="noopener noreferrer">Instagram (@${esc(igHandle)})</a>`
                    : ""
                }
                ${
                  webHref
                    ? `<a href="${esc(webHref)}" target="_blank" rel="noopener noreferrer">Sitio web</a>`
                    : ""
                }
                <a href="./archivo.html?autor=${encodeURIComponent(author.slug)}">Ver en archivo →</a>
              </div>
            </div>

            <div class="an-author-works">
              <p class="an-author-works__label">Textos publicados</p>
              ${
                authorPieces.length
                  ? `<ul class="an-author-works__list">
                      ${authorPieces
                        .map(
                          (p) => `
                        <li class="an-author-works__item">
                          <button type="button" class="an-author-works__btn" data-open-piece="${esc(p.slug || p.id)}">
                            <span class="an-author-works__title">${esc(p.title)}</span>
                            <span class="an-author-works__info">${esc(formatForm(p.form))} · ${esc(p.reading_minutes)} min${
                              p.is_demo ? " · DEMO" : ""
                            }</span>
                          </button>
                        </li>
                      `
                        )
                        .join("")}
                    </ul>`
                  : `<p class="an-mono an-muted">Sin textos publicados por el momento.</p>`
              }
            </div>
          </article>
        `;
      })
      .join("");

    bindPieceTriggers(listHost, pieces, authorMap);
    openPieceFromQuery(pieces, authorMap);
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initMobileMenu();
    initReaderScale();
    bindModalEvents();

    const page = document.body && document.body.dataset ? document.body.dataset.page : "";
    if (page === "home") {
      initHomePage();
    } else if (page === "archivo") {
      initArchivoPage();
    } else if (page === "autores") {
      initAutoresPage();
    }
  });

  global.AnemoiaUI = {
    esc,
    safeUrl,
    formatForm,
    estimateReadingMinutes,
    formatDate,
    formatDateTime,
    showToast,
    copyText,
    applyTheme,
    buildAuthorMap,
    renderDemoNotice,
    renderFeaturedSpread,
    renderPieceCard,
    renderArchiveRow,
    bindPieceTriggers,
    openPieceModal,
    closePieceModal,
    openPieceFromQuery
  };
})(window);
