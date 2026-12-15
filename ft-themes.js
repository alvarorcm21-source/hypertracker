/* =====================================================================
   FITTRACKER THEMES — v3.2.2 (Rebranding + Selector Desplegable)
   Temas incluidos:
   1. crimson -> Carbono & Carmesí (por defecto)
   2. neon    -> Tokyo Neon
   3. volt    -> Volt & Cian (#343645 / #62C0F6 / #B2F601)
   4. classic -> Clásico (original)
===================================================================== */
(function () {
  'use strict';

  const THEME_VERSION = 'v3.2.2';
  const STORAGE_KEY = 'fittracker::theme';

  const THEMES = {
    crimson: {
      id: 'crimson',
      name: 'Carbono & Carmesí',
      desc: 'Grafito y rojo hierro',
      metaColor: '#141719',
      swatches: ['#282F32', '#7D1416', '#C0191F', '#E51E18']
    },
    neon: {
      id: 'neon',
      name: 'Tokyo Neon',
      desc: 'Violeta nocturno y neón',
      metaColor: '#1D0225',
      swatches: ['#1D0225', '#260B68', '#4C5DD7', '#C231C9']
    },
    volt: {
      id: 'volt',
      name: 'Volt & Cian',
      desc: 'Pizarra oscura, cian y lima volt',
      metaColor: '#181a22',
      swatches: ['#181a22', '#343645', '#62C0F6', '#B2F601']
    },
    classic: {
      id: 'classic',
      name: 'Clásico',
      desc: 'Azul oscuro original',
      metaColor: '#0b1120',
      swatches: ['#0f172a', '#1e293b', '#2563eb', '#06b6d4']
    }
  };

  function getSavedTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && THEMES[saved]) return saved;
    } catch {}
    return 'crimson';
  }

  function saveTheme(themeId) {
    try {
      localStorage.setItem(STORAGE_KEY, themeId);
    } catch {}
  }

  function updateMetaThemeColor(color) {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', color);
  }

  // ---------------- 1. HOJA DE ESTILOS DE TEMAS ----------------
  function injectThemesCSS() {
    if (document.getElementById('ft-themes-css')) return;
    const style = document.createElement('style');
    style.id = 'ft-themes-css';
    style.textContent = `
      /* ===========================================================
         TEMA 1: CARBONO & CARMESÍ
         Paleta: #282F32 #4D474F #371211 #7D1416 #C0191F #E51E18
      =========================================================== */
      html[data-ft-theme="crimson"] {
        --ft-bg-base: #141719;
        --ft-bg-deep: #0e1012;
        --ft-bg-surface: #1e2326;
        --ft-bg-elevated: #282F32;
        --ft-border: #4D474F;
        --ft-border-soft: rgba(77, 71, 79, 0.55);
        --ft-garnet-dark: #371211;
        --ft-garnet: #7D1416;
        --ft-accent: #C0191F;
        --ft-accent-bright: #E51E18;
      }

      html[data-ft-theme="crimson"] body,
      html[data-ft-theme="crimson"] #app-shell,
      html[data-ft-theme="crimson"] #user-select-screen,
      html[data-ft-theme="crimson"] #main-scroll {
        background-color: var(--ft-bg-base) !important;
        background-image: radial-gradient(circle at 85% -10%, rgba(125, 20, 22, 0.22), transparent 45%) !important;
      }

      html[data-ft-theme="crimson"] #app-shell header,
      html[data-ft-theme="crimson"] #session-tabs-nav,
      html[data-ft-theme="crimson"] #fixed-days-bar,
      html[data-ft-theme="crimson"] #console-drawer {
        background-color: rgba(20, 23, 25, 0.96) !important;
        border-color: var(--ft-border-soft) !important;
      }

      html[data-ft-theme="crimson"] .bg-\\[\\#131c2e\\],
      html[data-ft-theme="crimson"] .bg-\\[\\#131c2e\\]\\/85,
      html[data-ft-theme="crimson"] .bg-\\[\\#0f172a\\],
      html[data-ft-theme="crimson"] .bg-\\[\\#0d1424\\],
      html[data-ft-theme="crimson"] .bg-\\[\\#0b1222\\],
      html[data-ft-theme="crimson"] .bg-\\[\\#0a101f\\] {
        background-color: var(--ft-bg-surface) !important;
      }

      html[data-ft-theme="crimson"] .bg-slate-950,
      html[data-ft-theme="crimson"] .bg-slate-950\\/60,
      html[data-ft-theme="crimson"] .bg-slate-950\\/80,
      html[data-ft-theme="crimson"] .bg-slate-950\\/85,
      html[data-ft-theme="crimson"] .bg-slate-950\\/90,
      html[data-ft-theme="crimson"] .bg-slate-950\\/95 {
        background-color: rgba(14, 16, 18, 0.92) !important;
      }

      html[data-ft-theme="crimson"] #header-timer-box,
      html[data-ft-theme="crimson"] .bg-slate-900,
      html[data-ft-theme="crimson"] .bg-slate-900\\/90,
      html[data-ft-theme="crimson"] .bg-slate-900\\/80,
      html[data-ft-theme="crimson"] .bg-slate-900\\/70,
      html[data-ft-theme="crimson"] .bg-slate-900\\/60 {
        background-color: var(--ft-bg-elevated) !important;
      }

      html[data-ft-theme="crimson"] .bg-slate-800,
      html[data-ft-theme="crimson"] .bg-slate-800\\/90 {
        background-color: #343b3f !important;
      }

      html[data-ft-theme="crimson"] .border-slate-800,
      html[data-ft-theme="crimson"] .border-slate-800\\/80,
      html[data-ft-theme="crimson"] .border-slate-800\\/90,
      html[data-ft-theme="crimson"] .border-slate-700,
      html[data-ft-theme="crimson"] .border-slate-700\\/80,
      html[data-ft-theme="crimson"] .border-slate-700\\/70,
      html[data-ft-theme="crimson"] .border-slate-700\\/60 {
        border-color: var(--ft-border-soft) !important;
      }

      html[data-ft-theme="crimson"] .bg-blue-600,
      html[data-ft-theme="crimson"] .bg-accent-600,
      html[data-ft-theme="crimson"] .hover\\:bg-blue-500:hover {
        background-color: var(--ft-accent) !important;
      }

      html[data-ft-theme="crimson"] .bg-blue-600:hover,
      html[data-ft-theme="crimson"] .bg-accent-600:hover {
        background-color: var(--ft-accent-bright) !important;
      }

      html[data-ft-theme="crimson"] .bg-gradient-to-r.from-blue-600,
      html[data-ft-theme="crimson"] .bg-gradient-to-r.from-purple-600,
      html[data-ft-theme="crimson"] .bg-gradient-to-br.from-blue-600 {
        background-image: linear-gradient(135deg, #7D1416 0%, #C0191F 55%, #E51E18 100%) !important;
      }

      html[data-ft-theme="crimson"] .border-blue-500,
      html[data-ft-theme="crimson"] .border-blue-600,
      html[data-ft-theme="crimson"] .border-cyan-500\\/35,
      html[data-ft-theme="crimson"] .focus\\:border-cyan-500:focus {
        border-color: var(--ft-accent) !important;
      }

      html[data-ft-theme="crimson"] .tab-active {
        color: #f87171 !important;
        border-bottom-color: #C0191F !important;
      }

      html[data-ft-theme="crimson"] .text-blue-400,
      html[data-ft-theme="crimson"] .text-blue-300,
      html[data-ft-theme="crimson"] .text-cyan-400,
      html[data-ft-theme="crimson"] .text-cyan-300 {
        color: #f87171 !important;
      }

      html[data-ft-theme="crimson"] .bg-blue-500\\/20,
      html[data-ft-theme="crimson"] .bg-blue-600\\/20,
      html[data-ft-theme="crimson"] .bg-cyan-500\\/15,
      html[data-ft-theme="crimson"] .bg-cyan-500\\/20 {
        background-color: rgba(192, 25, 31, 0.18) !important;
      }

      html[data-ft-theme="crimson"] #exercises-list .ft-card-amber {
        background: linear-gradient(155deg, rgba(125, 20, 22, 0.24) 0%, rgba(40, 47, 50, 0.96) 44%, rgba(20, 23, 25, 0.99) 100%) !important;
        border-color: rgba(192, 25, 31, 0.48) !important;
        box-shadow: 0 12px 30px -12px rgba(192, 25, 31, 0.28) !important;
      }

      /* ===========================================================
         TEMA 2: TOKYO NEON
         Paleta: #1D0225 #260B68 #C231C9 #4C5DD7 #68A2EB
      =========================================================== */
      html[data-ft-theme="neon"] {
        --ft-bg-base: #13021a;
        --ft-bg-deep: #1D0225;
        --ft-bg-surface: #1e0836;
        --ft-bg-elevated: #260B68;
        --ft-border: rgba(104, 162, 235, 0.34);
        --ft-accent: #C231C9;
        --ft-accent-blue: #4C5DD7;
        --ft-accent-sky: #68A2EB;
      }

      html[data-ft-theme="neon"] body,
      html[data-ft-theme="neon"] #app-shell,
      html[data-ft-theme="neon"] #user-select-screen,
      html[data-ft-theme="neon"] #main-scroll {
        background-color: var(--ft-bg-base) !important;
        background-image:
          radial-gradient(circle at 12% 8%, rgba(194, 49, 201, 0.18), transparent 42%),
          radial-gradient(circle at 88% 12%, rgba(76, 93, 215, 0.22), transparent 45%) !important;
      }

      html[data-ft-theme="neon"] #app-shell header,
      html[data-ft-theme="neon"] #session-tabs-nav,
      html[data-ft-theme="neon"] #fixed-days-bar,
      html[data-ft-theme="neon"] #console-drawer {
        background-color: rgba(29, 2, 37, 0.95) !important;
        border-color: var(--ft-border) !important;
      }

      html[data-ft-theme="neon"] .bg-\\[\\#131c2e\\],
      html[data-ft-theme="neon"] .bg-\\[\\#131c2e\\]\\/85,
      html[data-ft-theme="neon"] .bg-\\[\\#0f172a\\],
      html[data-ft-theme="neon"] .bg-\\[\\#0d1424\\],
      html[data-ft-theme="neon"] .bg-\\[\\#0b1222\\],
      html[data-ft-theme="neon"] .bg-\\[\\#0a101f\\] {
        background-color: var(--ft-bg-surface) !important;
      }

      html[data-ft-theme="neon"] .bg-slate-950,
      html[data-ft-theme="neon"] .bg-slate-950\\/60,
      html[data-ft-theme="neon"] .bg-slate-950\\/80,
      html[data-ft-theme="neon"] .bg-slate-950\\/85,
      html[data-ft-theme="neon"] .bg-slate-950\\/90,
      html[data-ft-theme="neon"] .bg-slate-950\\/95 {
        background-color: rgba(19, 2, 26, 0.92) !important;
      }

      html[data-ft-theme="neon"] #header-timer-box,
      html[data-ft-theme="neon"] .bg-slate-900,
      html[data-ft-theme="neon"] .bg-slate-900\\/90,
      html[data-ft-theme="neon"] .bg-slate-900\\/80,
      html[data-ft-theme="neon"] .bg-slate-900\\/70,
      html[data-ft-theme="neon"] .bg-slate-900\\/60 {
        background-color: rgba(38, 11, 104, 0.72) !important;
      }

      html[data-ft-theme="neon"] .bg-slate-800,
      html[data-ft-theme="neon"] .bg-slate-800\\/90 {
        background-color: rgba(76, 93, 215, 0.34) !important;
      }

      html[data-ft-theme="neon"] .border-slate-800,
      html[data-ft-theme="neon"] .border-slate-800\\/80,
      html[data-ft-theme="neon"] .border-slate-800\\/90,
      html[data-ft-theme="neon"] .border-slate-700,
      html[data-ft-theme="neon"] .border-slate-700\\/80,
      html[data-ft-theme="neon"] .border-slate-700\\/70,
      html[data-ft-theme="neon"] .border-slate-700\\/60 {
        border-color: var(--ft-border) !important;
      }

      html[data-ft-theme="neon"] .bg-blue-600,
      html[data-ft-theme="neon"] .bg-accent-600 {
        background-color: var(--ft-accent-blue) !important;
      }

      html[data-ft-theme="neon"] .bg-gradient-to-r.from-blue-600,
      html[data-ft-theme="neon"] .bg-gradient-to-r.from-purple-600,
      html[data-ft-theme="neon"] .bg-gradient-to-br.from-blue-600 {
        background-image: linear-gradient(135deg, #4C5DD7 0%, #C231C9 100%) !important;
      }

      html[data-ft-theme="neon"] .border-blue-500,
      html[data-ft-theme="neon"] .border-blue-600,
      html[data-ft-theme="neon"] .border-cyan-500\\/35,
      html[data-ft-theme="neon"] .focus\\:border-cyan-500:focus {
        border-color: var(--ft-accent) !important;
      }

      html[data-ft-theme="neon"] .tab-active {
        color: #68A2EB !important;
        border-bottom-color: #C231C9 !important;
      }

      html[data-ft-theme="neon"] .text-blue-400,
      html[data-ft-theme="neon"] .text-blue-300,
      html[data-ft-theme="neon"] .text-cyan-400,
      html[data-ft-theme="neon"] .text-cyan-300 {
        color: var(--ft-accent-sky) !important;
      }

      html[data-ft-theme="neon"] .bg-blue-500\\/20,
      html[data-ft-theme="neon"] .bg-blue-600\\/20,
      html[data-ft-theme="neon"] .bg-cyan-500\\/15,
      html[data-ft-theme="neon"] .bg-cyan-500\\/20 {
        background-color: rgba(194, 49, 201, 0.2) !important;
      }

      html[data-ft-theme="neon"] #exercises-list .ft-card-amber {
        background: linear-gradient(155deg, rgba(194, 49, 201, 0.2) 0%, rgba(38, 11, 104, 0.92) 48%, rgba(29, 2, 37, 0.98) 100%) !important;
        border-color: rgba(194, 49, 201, 0.52) !important;
        box-shadow: 0 12px 30px -12px rgba(194, 49, 201, 0.34) !important;
      }

      /* ===========================================================
         TEMA 3: VOLT & CIAN
         Paleta: #343645 #62C0F6 #B2F601
      =========================================================== */
      html[data-ft-theme="volt"] {
        --ft-bg-base: #181a22;
        --ft-bg-deep: #12141b;
        --ft-bg-surface: #232531;
        --ft-bg-elevated: #343645;
        --ft-border: rgba(98, 192, 246, 0.28);
        --ft-volt: #B2F601;
        --ft-sky: #62C0F6;
      }

      html[data-ft-theme="volt"] body,
      html[data-ft-theme="volt"] #app-shell,
      html[data-ft-theme="volt"] #user-select-screen,
      html[data-ft-theme="volt"] #main-scroll {
        background-color: var(--ft-bg-base) !important;
        background-image:
          radial-gradient(circle at 12% 0%, rgba(178, 246, 1, 0.11), transparent 40%),
          radial-gradient(circle at 88% 8%, rgba(98, 192, 246, 0.14), transparent 44%) !important;
      }

      html[data-ft-theme="volt"] #app-shell header,
      html[data-ft-theme="volt"] #session-tabs-nav,
      html[data-ft-theme="volt"] #fixed-days-bar,
      html[data-ft-theme="volt"] #console-drawer {
        background-color: rgba(24, 26, 34, 0.96) !important;
        border-color: var(--ft-border) !important;
      }

      html[data-ft-theme="volt"] .bg-\\[\\#131c2e\\],
      html[data-ft-theme="volt"] .bg-\\[\\#131c2e\\]\\/85,
      html[data-ft-theme="volt"] .bg-\\[\\#0f172a\\],
      html[data-ft-theme="volt"] .bg-\\[\\#0d1424\\],
      html[data-ft-theme="volt"] .bg-\\[\\#0b1222\\],
      html[data-ft-theme="volt"] .bg-\\[\\#0a101f\\] {
        background-color: var(--ft-bg-surface) !important;
      }

      html[data-ft-theme="volt"] .bg-slate-950,
      html[data-ft-theme="volt"] .bg-slate-950\\/60,
      html[data-ft-theme="volt"] .bg-slate-950\\/80,
      html[data-ft-theme="volt"] .bg-slate-950\\/85,
      html[data-ft-theme="volt"] .bg-slate-950\\/90,
      html[data-ft-theme="volt"] .bg-slate-950\\/95 {
        background-color: rgba(18, 20, 27, 0.92) !important;
      }

      html[data-ft-theme="volt"] #header-timer-box,
      html[data-ft-theme="volt"] .bg-slate-900,
      html[data-ft-theme="volt"] .bg-slate-900\\/90,
      html[data-ft-theme="volt"] .bg-slate-900\\/80,
      html[data-ft-theme="volt"] .bg-slate-900\\/70,
      html[data-ft-theme="volt"] .bg-slate-900\\/60 {
        background-color: var(--ft-bg-elevated) !important;
      }

      html[data-ft-theme="volt"] .bg-slate-800,
      html[data-ft-theme="volt"] .bg-slate-800\\/90 {
        background-color: #404356 !important;
      }

      html[data-ft-theme="volt"] .border-slate-800,
      html[data-ft-theme="volt"] .border-slate-800\\/80,
      html[data-ft-theme="volt"] .border-slate-800\\/90,
      html[data-ft-theme="volt"] .border-slate-700,
      html[data-ft-theme="volt"] .border-slate-700\\/80,
      html[data-ft-theme="volt"] .border-slate-700\\/70,
      html[data-ft-theme="volt"] .border-slate-700\\/60 {
        border-color: var(--ft-border) !important;
      }

      /* Botones principales en lima volt con texto oscuro legible */
      html[data-ft-theme="volt"] .bg-blue-600,
      html[data-ft-theme="volt"] .bg-accent-600 {
        background-color: var(--ft-volt) !important;
        color: #14161c !important;
      }

      html[data-ft-theme="volt"] .bg-blue-600 *,
      html[data-ft-theme="volt"] .bg-accent-600 * {
        color: #14161c !important;
      }

      html[data-ft-theme="volt"] .bg-gradient-to-r.from-blue-600,
      html[data-ft-theme="volt"] .bg-gradient-to-r.from-purple-600,
      html[data-ft-theme="volt"] .bg-gradient-to-br.from-blue-600 {
        background-image: linear-gradient(135deg, #B2F601 0%, #62C0F6 100%) !important;
        color: #14161c !important;
      }

      html[data-ft-theme="volt"] .bg-gradient-to-r.from-blue-600 *,
      html[data-ft-theme="volt"] .bg-gradient-to-r.from-purple-600 *,
      html[data-ft-theme="volt"] .bg-gradient-to-br.from-blue-600 * {
        color: #14161c !important;
      }

      html[data-ft-theme="volt"] .border-blue-500,
      html[data-ft-theme="volt"] .border-blue-600,
      html[data-ft-theme="volt"] .border-cyan-500\\/35,
      html[data-ft-theme="volt"] .focus\\:border-cyan-500:focus {
        border-color: var(--ft-volt) !important;
      }

      html[data-ft-theme="volt"] .tab-active {
        color: var(--ft-volt) !important;
        border-bottom-color: var(--ft-volt) !important;
      }

      html[data-ft-theme="volt"] .text-blue-400,
      html[data-ft-theme="volt"] .text-blue-300,
      html[data-ft-theme="volt"] .text-cyan-400,
      html[data-ft-theme="volt"] .text-cyan-300 {
        color: var(--ft-sky) !important;
      }

      html[data-ft-theme="volt"] .bg-blue-500\\/20,
      html[data-ft-theme="volt"] .bg-blue-600\\/20,
      html[data-ft-theme="volt"] .bg-cyan-500\\/15,
      html[data-ft-theme="volt"] .bg-cyan-500\\/20 {
        background-color: rgba(98, 192, 246, 0.16) !important;
      }

      html[data-ft-theme="volt"] #exercises-list .ft-card-amber {
        background: linear-gradient(155deg, rgba(178, 246, 1, 0.12) 0%, rgba(52, 54, 69, 0.95) 45%, rgba(24, 26, 34, 0.99) 100%) !important;
        border-color: rgba(178, 246, 1, 0.42) !important;
        box-shadow: 0 12px 30px -12px rgba(98, 192, 246, 0.22) !important;
      }
    `;
    document.head.appendChild(style);
  }

  // ---------------- 2. APLICAR TEMA ----------------
  function applyTheme(themeId, silent = false) {
    const id = THEMES[themeId] ? themeId : 'crimson';
    const meta = THEMES[id];
    document.documentElement.setAttribute('data-ft-theme', id);
    saveTheme(id);
    updateMetaThemeColor(meta.metaColor);
    updateThemeSelectorUI(id);
    if (!silent && typeof window.showToast === 'function') {
      window.showToast(`Tema activado: ${meta.name}`);
    }
  }

  window.ftSetTheme = function (themeId) {
    applyTheme(themeId, false);
  };

  // ---------------- 3. SELECTOR DESPLEGABLE EN EL MENÚ LATERAL ----------------
  function updateThemeSelectorUI(activeId) {
    const sel = document.getElementById('ft-theme-select');
    if (sel && sel.value !== activeId) {
      sel.value = activeId;
    }

    const preview = document.getElementById('ft-theme-swatches-preview');
    const theme = THEMES[activeId] || THEMES.crimson;
    if (preview) {
      preview.innerHTML = theme.swatches
        .map(c => `<span class="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0" style="background:${c}"></span>`)
        .join('');
    }
  }

  function injectThemeDrawerSection() {
    const drawerNav = document.querySelector('#console-drawer nav');
    if (!drawerNav || document.getElementById('ft-theme-selector-box')) return;

    const activeId = getSavedTheme();
    const box = document.createElement('div');
    box.id = 'ft-theme-selector-box';
    box.className = 'pt-3 mt-2 border-t border-slate-800/80 space-y-2';

    const optionsHTML = Object.values(THEMES)
      .map(t => `<option value="${t.id}" ${t.id === activeId ? 'selected' : ''}>${t.name} — ${t.desc}</option>`)
      .join('');

    box.innerHTML = `
      <div class="flex items-center justify-between px-1">
        <label for="ft-theme-select" class="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <i class="ph ph-palette text-sm"></i> Tema Visual
        </label>
        <div id="ft-theme-swatches-preview" class="flex items-center -space-x-1"></div>
      </div>
      <div class="relative">
        <select id="ft-theme-select" onchange="ftSetTheme(this.value)"
          class="w-full appearance-none rounded-xl px-3.5 py-2.5 pr-9 bg-slate-900/90 border border-slate-700/80 text-xs font-bold text-white outline-none focus:border-cyan-500 transition">
          ${optionsHTML}
        </select>
        <i class="ph ph-caret-down absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-sm"></i>
      </div>
    `;

    drawerNav.appendChild(box);
    updateThemeSelectorUI(activeId);
  }

  // ---------------- 4. ARRANQUE ----------------
  function initThemes() {
    injectThemesCSS();
    applyTheme(getSavedTheme(), true);
    injectThemeDrawerSection();

    ['enterApp', 'openConsoleDrawer', 'updateRoleAndDrawerUI'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftThemesHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        injectThemeDrawerSection();
        updateThemeSelectorUI(getSavedTheme());
        return res;
      };
      window[fnName].__ftThemesHooked = true;
    });

    window.FT_THEMES = { version: THEME_VERSION, setTheme: window.ftSetTheme, getTheme: getSavedTheme };
    console.log(`[FitTracker] Themes ${THEME_VERSION} activos (${getSavedTheme()})`);
  }

  injectThemesCSS();
  applyTheme(getSavedTheme(), true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(initThemes, 90));
  } else {
    setTimeout(initThemes, 90);
  }
})();