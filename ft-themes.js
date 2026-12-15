/* =====================================================================
   FITTRACKER THEMES — v3.3.0 (Tema Total: Fondo + Recuadros + Controles)
   Temas incluidos:
   1. crimson -> Carbono & Carmesí (#282F32 / #4D474F / #7D1416 / #C0191F / #E51E18)
   2. neon    -> Tokyo Neon (#1D0225 / #260B68 / #4C5DD7 / #C231C9 / #68A2EB)
   3. volt    -> Volt & Cian (#343645 / #62C0F6 / #B2F601)
   4. classic -> Clásico (original)
===================================================================== */
(function () {
  'use strict';

  const THEME_VERSION = 'v3.3.0';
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

  // ---------------- 1. HOJA DE ESTILOS CON VARIABLES GLOBALES ----------------
  function injectThemesCSS() {
    if (document.getElementById('ft-themes-css')) return;
    const style = document.createElement('style');
    style.id = 'ft-themes-css';
    style.textContent = `
      /* ===== DEFINICIÓN DE PALETAS ===== */
      html[data-ft-theme="crimson"] {
        --ft-bg-base: #131618;
        --ft-bg-glow: radial-gradient(circle at 85% -10%, rgba(192, 25, 31, 0.2), transparent 46%);
        --ft-bg-header: rgba(19, 22, 24, 0.97);
        --ft-bg-surface: #1e2326;
        --ft-bg-elevated: #282F32;
        --ft-bg-input: #171b1e;
        --ft-bg-btn: #343b3f;
        --ft-border: rgba(77, 71, 79, 0.62);
        --ft-border-strong: rgba(192, 25, 31, 0.55);
        --ft-accent: #C0191F;
        --ft-accent-hover: #E51E18;
        --ft-accent-fg: #ffffff;
        --ft-accent-grad: linear-gradient(135deg, #7D1416 0%, #C0191F 55%, #E51E18 100%);
        --ft-accent-soft: rgba(192, 25, 31, 0.2);
        --ft-accent-border: rgba(229, 30, 24, 0.45);
        --ft-accent-text: #fca5a5;
        --ft-sec-soft: rgba(77, 71, 79, 0.32);
        --ft-sec-border: rgba(148, 138, 152, 0.38);
        --ft-sec-text: #e2e8f0;
        --ft-card-grad: linear-gradient(155deg, rgba(125, 20, 22, 0.34) 0%, rgba(40, 47, 50, 0.96) 44%, rgba(20, 23, 25, 0.99) 100%);
        --ft-card-shadow: 0 12px 30px -12px rgba(192, 25, 31, 0.32);
        --ft-warmup-grad: linear-gradient(150deg, rgba(125, 20, 22, 0.24) 0%, rgba(30, 35, 38, 0.96) 55%, rgba(19, 22, 24, 0.99) 100%);
        --ft-warmup-border: rgba(192, 25, 31, 0.45);
      }

      html[data-ft-theme="neon"] {
        --ft-bg-base: #13021a;
        --ft-bg-glow: radial-gradient(circle at 12% 8%, rgba(194, 49, 201, 0.2), transparent 42%), radial-gradient(circle at 88% 12%, rgba(76, 93, 215, 0.24), transparent 45%);
        --ft-bg-header: rgba(29, 2, 37, 0.96);
        --ft-bg-surface: #1e0836;
        --ft-bg-elevated: #260B68;
        --ft-bg-input: #170428;
        --ft-bg-btn: rgba(76, 93, 215, 0.38);
        --ft-border: rgba(104, 162, 235, 0.34);
        --ft-border-strong: rgba(194, 49, 201, 0.58);
        --ft-accent: #C231C9;
        --ft-accent-hover: #d946ef;
        --ft-accent-fg: #ffffff;
        --ft-accent-grad: linear-gradient(135deg, #4C5DD7 0%, #C231C9 100%);
        --ft-accent-soft: rgba(194, 49, 201, 0.2);
        --ft-accent-border: rgba(194, 49, 201, 0.48);
        --ft-accent-text: #f0abfc;
        --ft-sec-soft: rgba(76, 93, 215, 0.26);
        --ft-sec-border: rgba(104, 162, 235, 0.45);
        --ft-sec-text: #93c5fd;
        --ft-card-grad: linear-gradient(155deg, rgba(194, 49, 201, 0.24) 0%, rgba(38, 11, 104, 0.93) 48%, rgba(29, 2, 37, 0.99) 100%);
        --ft-card-shadow: 0 12px 30px -12px rgba(194, 49, 201, 0.36);
        --ft-warmup-grad: linear-gradient(150deg, rgba(76, 93, 215, 0.28) 0%, rgba(30, 8, 54, 0.96) 55%, rgba(19, 2, 26, 0.99) 100%);
        --ft-warmup-border: rgba(104, 162, 235, 0.5);
      }

      html[data-ft-theme="volt"] {
        --ft-bg-base: #181a22;
        --ft-bg-glow: radial-gradient(circle at 12% 0%, rgba(178, 246, 1, 0.12), transparent 40%), radial-gradient(circle at 88% 8%, rgba(98, 192, 246, 0.16), transparent 44%);
        --ft-bg-header: rgba(24, 26, 34, 0.97);
        --ft-bg-surface: #232531;
        --ft-bg-elevated: #343645;
        --ft-bg-input: #1b1d27;
        --ft-bg-btn: #404356;
        --ft-border: rgba(98, 192, 246, 0.28);
        --ft-border-strong: rgba(178, 246, 1, 0.52);
        --ft-accent: #B2F601;
        --ft-accent-hover: #c6ff29;
        --ft-accent-fg: #12141b;
        --ft-accent-grad: linear-gradient(135deg, #B2F601 0%, #62C0F6 100%);
        --ft-accent-soft: rgba(178, 246, 1, 0.14);
        --ft-accent-border: rgba(178, 246, 1, 0.45);
        --ft-accent-text: #d9ff66;
        --ft-sec-soft: rgba(98, 192, 246, 0.16);
        --ft-sec-border: rgba(98, 192, 246, 0.42);
        --ft-sec-text: #8cd4fa;
        --ft-card-grad: linear-gradient(155deg, rgba(178, 246, 1, 0.14) 0%, rgba(52, 54, 69, 0.95) 45%, rgba(24, 26, 34, 0.99) 100%);
        --ft-card-shadow: 0 12px 30px -12px rgba(98, 192, 246, 0.24);
        --ft-warmup-grad: linear-gradient(150deg, rgba(98, 192, 246, 0.2) 0%, rgba(35, 37, 49, 0.96) 55%, rgba(24, 26, 34, 0.99) 100%);
        --ft-warmup-border: rgba(98, 192, 246, 0.48);
      }

      /* ===== REGLAS UNIFICADAS PARA TODOS LOS TEMAS PERSONALIZADOS ===== */
      html[data-ft-theme]:not([data-ft-theme="classic"]) body,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #app-shell,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #user-select-screen,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #main-scroll {
        background-color: var(--ft-bg-base) !important;
        background-image: var(--ft-bg-glow) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) #app-shell header,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #session-tabs-nav,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #fixed-days-bar,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #console-drawer {
        background-color: var(--ft-bg-header) !important;
        border-color: var(--ft-border) !important;
      }

      /* Superficies y recuadros principales */
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#131c2e\\],
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#131c2e\\]\\/85,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#0f172a\\],
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#0d1424\\],
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#0b1222\\],
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#0a101f\\] {
        background-color: var(--ft-bg-surface) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) #header-timer-box,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercise-stepper,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-900,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-900\\/95,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-900\\/90,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-900\\/80,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-900\\/70,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-900\\/60 {
        background-color: var(--ft-bg-elevated) !important;
      }

      /* Inputs, memos y cajas profundas */
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#0b1120\\],
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-\\[\\#0b1120\\]\\/90,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-950,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-950\\/60,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-950\\/70,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-950\\/80,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-950\\/85,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-950\\/90,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-950\\/95 {
        background-color: var(--ft-bg-input) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-800,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-800\\/90,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-slate-800\\/80 {
        background-color: var(--ft-bg-btn) !important;
      }

      /* Bordes de tarjetas, recuadros e inputs */
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-800,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-800\\/90,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-800\\/80,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-800\\/70,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-700,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-700\\/90,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-700\\/80,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-700\\/70,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-slate-700\\/60 {
        border-color: var(--ft-border) !important;
      }

      /* Acciones primarias (Guardar, Día HOY, botón activo de Analíticas) */
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-blue-600,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-accent-600,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-purple-600 {
        background-color: var(--ft-accent) !important;
        color: var(--ft-accent-fg) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-blue-600 *,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-accent-600 *,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-purple-600 * {
        color: var(--ft-accent-fg) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-blue-600:hover,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-accent-600:hover,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-purple-600:hover {
        background-color: var(--ft-accent-hover) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-r.from-blue-600,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-r.from-purple-600,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-r.from-emerald-600,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-br.from-blue-600 {
        background-image: var(--ft-accent-grad) !important;
        color: var(--ft-accent-fg) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-r.from-blue-600 *,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-r.from-purple-600 *,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-r.from-emerald-600 *,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-gradient-to-br.from-blue-600 * {
        color: var(--ft-accent-fg) !important;
      }

      /* Pestaña activa y barras de progreso */
      html[data-ft-theme]:not([data-ft-theme="classic"]) .tab-active {
        color: var(--ft-accent-text) !important;
        border-bottom-color: var(--ft-accent) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-blue-500,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-blue-600,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-cyan-500\\/35,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .border-purple-500\\/35,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .focus\\:border-blue-500:focus,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .focus\\:border-cyan-500:focus {
        border-color: var(--ft-accent-border) !important;
      }

      /* Tarjeta principal de ejercicio y recuadro de Calentamiento */
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .ft-card-amber {
        background: var(--ft-card-grad) !important;
        border-color: var(--ft-border-strong) !important;
        box-shadow: var(--ft-card-shadow) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-optional-warmup-panel .ft-card-neon-green,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-optional-warmup-panel > div {
        background: var(--ft-warmup-grad) !important;
        border-color: var(--ft-warmup-border) !important;
      }

      /* Pastillas y recuadros internos de la rutina (músculo, descanso, meta, Copiloto, botones) */
      html[data-ft-theme]:not([data-ft-theme="classic"]) #routine-actions button,
      html[data-ft-theme]:not([data-ft-theme="classic"]) [data-ft-controls-bar="1"] button:not([onclick*="ftOpenRemoveModal"]),
      html[data-ft-theme]:not([data-ft-theme="classic"]) [data-ft-copilot-panel="1"] > div,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-blue-500\\/15,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-blue-500\\/20,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-cyan-500\\/15,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-cyan-500\\/20,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-purple-500\\/15,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-purple-500\\/20,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-indigo-500\\/15,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-teal-500\\/15,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .bg-emerald-500\\/15 {
        background-color: var(--ft-sec-soft) !important;
        border-color: var(--ft-sec-border) !important;
        color: var(--ft-sec-text) !important;
      }

      /* Resalte principal en botón Aplicar +1 serie del Copiloto y botón Combinar */
      html[data-ft-theme]:not([data-ft-theme="classic"]) [data-ft-copilot-panel="1"] button[onclick*="ftCopilotAddOneSet"],
      html[data-ft-theme]:not([data-ft-theme="classic"]) #routine-actions button[onclick*="openCombineModal"] {
        background-color: var(--ft-accent-soft) !important;
        border-color: var(--ft-accent-border) !important;
        color: var(--ft-accent-text) !important;
      }

      /* Botones del menú lateral (Perfil y Objetivos, Wizard, Grupos, Sesiones) */
      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-copilot-drawer-btn,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-wizard-drawer-btn,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-groups-drawer-btn,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #drawer-role-badge {
        background-color: var(--ft-accent-soft) !important;
        border-color: var(--ft-accent-border) !important;
        color: var(--ft-accent-text) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-copilot-drawer-btn i,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-wizard-drawer-btn i,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-groups-drawer-btn i {
        color: var(--ft-accent-text) !important;
      }

      /* Tarjetas de Progreso 360° (bordes y etiquetas a juego) */
      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-progress360-container > div {
        border-color: var(--ft-sec-border) !important;
      }

      /* Textos de acento generales */
      html[data-ft-theme]:not([data-ft-theme="classic"]) .text-blue-400,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .text-blue-300,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .text-cyan-400,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .text-cyan-300,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .text-purple-400,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .text-purple-300 {
        color: var(--ft-sec-text) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-blue-500\\/20,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-blue-600\\/20,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-cyan-500\\/15,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-cyan-500\\/20 {
        background-color: var(--ft-accent-soft) !important;
      }

      /* Flechas laterales y presets del temporizador */
      html[data-ft-theme]:not([data-ft-theme="classic"]) .ft-side-nav-btn {
        background-color: var(--ft-bg-elevated) !important;
        border-color: var(--ft-border-strong) !important;
        color: var(--ft-accent-text) !important;
      }

      /* Preservar verde real en botones OK completados y estado completado */
      html[data-ft-theme]:not([data-ft-theme="classic"]) button[onclick*="toggleSetComplete"].text-emerald-300 {
        background-color: rgba(16, 185, 129, 0.22) !important;
        border-color: rgba(52, 211, 153, 0.55) !important;
        color: #6ee7b7 !important;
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