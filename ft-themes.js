/* =====================================================================
   FITTRACKER THEMES & DUAL BENTO UI — v3.4.0
   100% Retrocompatible con Themes 2.0 / v3.3.0:
     - Temas clásicos preservados:
       1. crimson -> Carbono & Carmesí
       2. neon    -> Tokyo Neon
       3. volt    -> Volt & Cian
       4. classic -> Clásico (original)
     - Nueva capa Dual Bento (sin colisiones, controlada por data-ui-style):
       1. hybrid       -> Dark Kinetic en Rutina + Clean Bento en Analíticas/Peso/Planificador/Modales
       2. clean-bento  -> Estilo 1 (Clean Bento UI) en todas las vistas
       3. dark-kinetic -> Estilo 2 (Dark Kinetic Bento UI) en todas las vistas
       4. legacy       -> Desactiva data-ui-style (100% modo clásico/tema)
   NO modifica lógica de auth, sync, wizard, upgrades ni cálculos.
   ===================================================================== */
(function () {
  'use strict';

  const THEME_VERSION = 'v3.4.0';
  const STORAGE_THEME_KEY = 'fittracker::theme';
  const STORAGE_UI_MODE_KEY = 'fittracker::uiStyleMode';
  const STORAGE_VIEW_OVERRIDES_KEY = 'fittracker::uiViewOverrides';

  const VALID_THEMES = ['crimson', 'neon', 'volt', 'classic'];
  const VALID_UI_MODES = ['hybrid', 'clean-bento', 'dark-kinetic', 'legacy'];
  const VALID_STYLES = ['clean-bento', 'dark-kinetic', 'legacy'];

  // Mapa de vistas y modales a los que se aplica data-ui-style por alcance
  const VIEW_TARGETS = {
    workout: { selector: '#view-workout', defaultHybrid: 'dark-kinetic' },
    body: { selector: '#view-body', defaultHybrid: 'clean-bento' },
    analytics: { selector: '#view-analytics', defaultHybrid: 'clean-bento' },
    schedule: { selector: '#view-schedule', defaultHybrid: 'clean-bento' }
  };

  const MODAL_SELECTORS = [
    '#ft-wizard-modal > div',
    '#ft-copilot-profile-modal > div',
    '#ft-groups-modal > div',
    '#add-exercise-modal > div'
  ];

  // ---------------- 1. STORAGE SEGURO ----------------
  function safeGet(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v !== null ? v : fallback;
    } catch {
      return fallback;
    }
  }

  function safeSet(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {}
  }

  function getSavedTheme() {
    const saved = safeGet(STORAGE_THEME_KEY, 'classic');
    return VALID_THEMES.includes(saved) ? saved : 'classic';
  }

  function getSavedUIMode() {
    const saved = safeGet(STORAGE_UI_MODE_KEY, 'hybrid');
    return VALID_UI_MODES.includes(saved) ? saved : 'hybrid';
  }

  function getViewOverrides() {
    try {
      const raw = safeGet(STORAGE_VIEW_OVERRIDES_KEY, '{}');
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveViewOverrides(map) {
    try {
      safeSet(STORAGE_VIEW_OVERRIDES_KEY, JSON.stringify(map || {}));
    } catch {}
  }

  // ---------------- 2. CSS DE TEMAS LEGACY (CON PROTECCIÓN DE SCOPE) ----------------
  function injectThemesCSS() {
    if (document.getElementById('ft-themes-css')) return;
    const style = document.createElement('style');
    style.id = 'ft-themes-css';
    style.textContent = `
      /* ===== DEFINICIÓN DE PALETAS (THEMES 2.0 / v3.3.0 PRESERVADAS) ===== */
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
        --ft-bg-base: #12021a;
        --ft-bg-glow: radial-gradient(circle at 80% -5%, rgba(194, 49, 201, 0.24), transparent 48%),
                      radial-gradient(circle at 12% 30%, rgba(76, 93, 215, 0.2), transparent 45%);
        --ft-bg-header: rgba(20, 3, 28, 0.97);
        --ft-bg-surface: #1d0833;
        --ft-bg-elevated: #260B68;
        --ft-bg-input: #140524;
        --ft-bg-btn: #321678;
        --ft-border: rgba(104, 162, 235, 0.26);
        --ft-border-strong: rgba(194, 49, 201, 0.55);
        --ft-accent: #C231C9;
        --ft-accent-hover: #d946ef;
        --ft-accent-fg: #ffffff;
        --ft-accent-grad: linear-gradient(135deg, #4C5DD7 0%, #C231C9 100%);
        --ft-accent-soft: rgba(194, 49, 201, 0.2);
        --ft-accent-border: rgba(194, 49, 201, 0.48);
        --ft-accent-text: #f5d0fe;
        --ft-sec-soft: rgba(104, 162, 235, 0.16);
        --ft-sec-border: rgba(104, 162, 235, 0.4);
        --ft-sec-text: #93c5fd;
        --ft-card-grad: linear-gradient(155deg, rgba(76, 93, 215, 0.28) 0%, rgba(38, 11, 104, 0.92) 48%, rgba(20, 3, 28, 0.98) 100%);
        --ft-card-shadow: 0 12px 32px -12px rgba(194, 49, 201, 0.36);
        --ft-warmup-grad: linear-gradient(150deg, rgba(76, 93, 215, 0.24) 0%, rgba(29, 8, 51, 0.95) 55%, rgba(18, 2, 26, 0.98) 100%);
        --ft-warmup-border: rgba(104, 162, 235, 0.42);
      }

      html[data-ft-theme="volt"] {
        --ft-bg-base: #1b1d26;
        --ft-bg-glow: radial-gradient(circle at 85% -10%, rgba(178, 246, 1, 0.14), transparent 46%),
                      radial-gradient(circle at 10% 25%, rgba(98, 192, 246, 0.14), transparent 42%);
        --ft-bg-header: rgba(27, 29, 38, 0.97);
        --ft-bg-surface: #252734;
        --ft-bg-elevated: #343645;
        --ft-bg-input: #1f212c;
        --ft-bg-btn: #3d4052;
        --ft-border: rgba(98, 192, 246, 0.24);
        --ft-border-strong: rgba(178, 246, 1, 0.48);
        --ft-accent: #B2F601;
        --ft-accent-hover: #c5ff2b;
        --ft-accent-fg: #14161d;
        --ft-accent-grad: linear-gradient(135deg, #62C0F6 0%, #B2F601 100%);
        --ft-accent-soft: rgba(178, 246, 1, 0.16);
        --ft-accent-border: rgba(178, 246, 1, 0.45);
        --ft-accent-text: #d9f99d;
        --ft-sec-soft: rgba(98, 192, 246, 0.16);
        --ft-sec-border: rgba(98, 192, 246, 0.4);
        --ft-sec-text: #7dd3fc;
        --ft-card-grad: linear-gradient(155deg, rgba(98, 192, 246, 0.18) 0%, rgba(52, 54, 69, 0.95) 48%, rgba(27, 29, 38, 0.99) 100%);
        --ft-card-shadow: 0 12px 30px -12px rgba(98, 192, 246, 0.28);
        --ft-warmup-grad: linear-gradient(150deg, rgba(178, 246, 1, 0.12) 0%, rgba(37, 39, 52, 0.95) 55%, rgba(27, 29, 38, 0.99) 100%);
        --ft-warmup-border: rgba(178, 246, 1, 0.4);
      }

      /* ===== OVERRIDES DE TEMA GLOBAL (RESPETANDO [data-ui-style="clean-bento"]) ===== */
      html[data-ft-theme]:not([data-ft-theme="classic"]) body,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #main-scroll:not([data-ft-active-surface="clean-bento"]) {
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

      html[data-ft-theme]:not([data-ft-theme="classic"]) :not([data-ui-style="clean-bento"]) > .bg-\\[\\#131c2e\\],
      html[data-ft-theme]:not([data-ft-theme="classic"]) #console-drawer .bg-\\[\\#131c2e\\],
      html[data-ft-theme]:not([data-ft-theme="classic"]) #header-timer-box:not([data-ui-style="clean-bento"]) {
        background-color: var(--ft-bg-surface) !important;
        border-color: var(--ft-border) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) #console-drawer .bg-slate-900\\/90,
      html[data-ft-theme]:not([data-ft-theme="classic"]) #console-drawer .bg-slate-900 {
        background-color: var(--ft-bg-elevated) !important;
        border-color: var(--ft-border) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .tab-active {
        color: var(--ft-accent-text) !important;
        border-bottom-color: var(--ft-accent) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) #exercises-list .rounded-3xl:not(.ft-card-neon-green) {
        background: var(--ft-card-grad) !important;
        border-color: var(--ft-border-strong) !important;
        box-shadow: var(--ft-card-shadow) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) #ft-optional-warmup-panel > div {
        background: var(--ft-warmup-grad) !important;
        border-color: var(--ft-warmup-border) !important;
      }

      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-blue-600,
      html[data-ft-theme]:not([data-ft-theme="classic"]) .bg-accent-600 {
        background: var(--ft-accent-grad) !important;
        color: var(--ft-accent-fg) !important;
        border-color: var(--ft-accent-border) !important;
      }
    `;
    document.head.appendChild(style);
  }

  // ---------------- 3. RESOLUCIÓN Y APLICACIÓN DE ESTILO DUAL BENTO ----------------
  function resolveStyleForView(viewKey) {
    const mode = getSavedUIMode();
    if (mode === 'legacy') return 'legacy';

    const overrides = getViewOverrides();
    const override = overrides[viewKey];
    if (override && VALID_STYLES.includes(override)) {
      return override;
    }

    if (mode === 'clean-bento' || mode === 'dark-kinetic') {
      return mode;
    }

    // Modo híbrido por defecto
    return VIEW_TARGETS[viewKey]?.defaultHybrid || 'dark-kinetic';
  }

  function detectActiveViewKey() {
    const order = ['schedule', 'analytics', 'body', 'workout'];
    for (let i = 0; i < order.length; i += 1) {
      const key = order[i];
      const el = document.querySelector(VIEW_TARGETS[key].selector);
      if (el && !el.classList.contains('hidden')) {
        return key;
      }
    }
    return 'workout';
  }

  function applySurfaceAttribute(el, styleName) {
    if (!el) return;
    if (!styleName || styleName === 'legacy') {
      el.removeAttribute('data-ui-style');
    } else {
      el.setAttribute('data-ui-style', styleName);
    }
  }

  function syncChartsTheme() {
    if (typeof window.Chart === 'undefined') return;
    const activeView = detectActiveViewKey();
    const activeStyle = resolveStyleForView(activeView);
    const isLight = activeStyle === 'clean-bento';

    const textColor = isLight ? '#475569' : '#94a3b8';
    const gridColor = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.12)';

    try {
      window.Chart.defaults.color = textColor;
      window.Chart.defaults.borderColor = gridColor;

      const instances = window.Chart.instances;
      if (instances) {
        const list = Array.isArray(instances) ? instances : Object.values(instances);
        list.forEach((chart) => {
          if (!chart || !chart.options) return;
          if (chart.options.scales) {
            Object.values(chart.options.scales).forEach((axis) => {
              if (!axis) return;
              if (axis.ticks) axis.ticks.color = textColor;
              if (axis.grid) axis.grid.color = gridColor;
            });
          }
          if (chart.options.plugins?.legend?.labels) {
            chart.options.plugins.legend.labels.color = textColor;
          }
          chart.update('none');
        });
      }
    } catch {}
  }

  function applyAllStyles() {
    const theme = getSavedTheme();
    const mode = getSavedUIMode();

    document.documentElement.setAttribute('data-ft-theme', theme);
    document.documentElement.setAttribute('data-ft-ui-mode', mode);

    // 1. Aplicar data-ui-style a cada vista raíz
    Object.keys(VIEW_TARGETS).forEach((viewKey) => {
      const el = document.querySelector(VIEW_TARGETS[viewKey].selector);
      applySurfaceAttribute(el, resolveStyleForView(viewKey));
    });

    // 2. Aplicar al temporizador del header según el estilo de Rutina
    const timerBox = document.getElementById('header-timer-box');
    const workoutStyle = resolveStyleForView('workout');
    applySurfaceAttribute(timerBox, workoutStyle === 'dark-kinetic' ? 'dark-kinetic' : 'legacy');

    // 3. Aplicar a los modales de planificación / configuración
    const modalStyle =
      mode === 'legacy'
        ? 'legacy'
        : mode === 'dark-kinetic'
          ? 'dark-kinetic'
          : 'clean-bento';

    MODAL_SELECTORS.forEach((sel) => {
      const el = document.querySelector(sel);
      applySurfaceAttribute(el, modalStyle);
    });

    // 4. Sincronizar fondo de #main-scroll con la vista activa
    const mainScroll = document.getElementById('main-scroll');
    if (mainScroll) {
      const activeKey = detectActiveViewKey();
      const activeStyle = resolveStyleForView(activeKey);
      if (activeStyle === 'legacy') {
        mainScroll.removeAttribute('data-ft-active-surface');
      } else {
        mainScroll.setAttribute('data-ft-active-surface', activeStyle);
      }
    }

    // 5. Sincronizar selectores UI si ya existen
    const themeSel = document.getElementById('ft-theme-select');
    if (themeSel && themeSel.value !== theme) themeSel.value = theme;

    const modeSel = document.getElementById('ft-uistyle-select');
    if (modeSel && modeSel.value !== mode) modeSel.value = mode;

    // 6. Adaptar Chart.js al contraste actual
    syncChartsTheme();
  }

  // ---------------- 4. SELECTOR COMPACTO EN MENÚ LATERAL ----------------
  function injectThemeAndUISelector() {
    const drawerNav = document.querySelector('#console-drawer nav');
    if (!drawerNav || document.getElementById('ft-theme-selector-box')) return;

    const currentTheme = getSavedTheme();
    const currentMode = getSavedUIMode();

    const box = document.createElement('div');
    box.id = 'ft-theme-selector-box';
    box.className = 'pt-3 mt-2 border-t border-slate-800/80 space-y-2.5';
    box.innerHTML = `
      <p class="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2.5">
        Apariencia &amp; Bento UI
      </p>
      <div class="px-1 space-y-2">
        <div>
          <label for="ft-theme-select" class="text-[10px] font-semibold text-slate-400 block px-1.5 mb-1">
            Paleta de Color
          </label>
          <select id="ft-theme-select"
            class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-xs font-bold text-white outline-none">
            <option value="classic" ${currentTheme === 'classic' ? 'selected' : ''}>Clásico (Original)</option>
            <option value="crimson" ${currentTheme === 'crimson' ? 'selected' : ''}>Carbono &amp; Carmesí</option>
            <option value="neon" ${currentTheme === 'neon' ? 'selected' : ''}>Tokyo Neon</option>
            <option value="volt" ${currentTheme === 'volt' ? 'selected' : ''}>Volt &amp; Cian</option>
          </select>
        </div>
        <div>
          <label for="ft-uistyle-select" class="text-[10px] font-semibold text-slate-400 block px-1.5 mb-1">
            Estilo de Superficie (Bento)
          </label>
          <select id="ft-uistyle-select"
            class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-xs font-bold text-white outline-none">
            <option value="hybrid" ${currentMode === 'hybrid' ? 'selected' : ''}>Híbrido (Kinetic + Clean Bento)</option>
            <option value="clean-bento" ${currentMode === 'clean-bento' ? 'selected' : ''}>Clean Bento (Claro)</option>
            <option value="dark-kinetic" ${currentMode === 'dark-kinetic' ? 'selected' : ''}>Dark Kinetic (Oscuro)</option>
            <option value="legacy" ${currentMode === 'legacy' ? 'selected' : ''}>Solo Paleta Clásica</option>
          </select>
        </div>
      </div>
    `;

    drawerNav.appendChild(box);

    const themeSel = box.querySelector('#ft-theme-select');
    if (themeSel) {
      themeSel.addEventListener('change', (e) => {
        window.FitThemes.setTheme(e.target.value);
      });
    }

    const modeSel = box.querySelector('#ft-uistyle-select');
    if (modeSel) {
      modeSel.addEventListener('change', (e) => {
        window.FitUI.setMode(e.target.value);
      });
    }
  }

  // ---------------- 5. HOOKS NO INVASIVOS DE CICLO DE VIDA ----------------
  function hookLifecycle() {
    [
      'switchTab',
      'switchConsoleSection',
      'enterApp',
      'openConsoleDrawer',
      'updateRoleAndDrawerUI',
      'updateAnalyticsTab',
      'initBodyTab',
      'renderBodyStats'
    ].forEach((fnName) => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftThemesHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        injectThemeAndUISelector();
        applyAllStyles();
        return res;
      };
      window[fnName].__ftThemesHooked = true;
    });
  }

  // ---------------- 6. API PÚBLICA RETROCOMPATIBLE + HELPERS BENTO ----------------
  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.FitThemes = {
    version: THEME_VERSION,
    getTheme: getSavedTheme,
    setTheme(themeId) {
      const next = VALID_THEMES.includes(themeId) ? themeId : 'classic';
      safeSet(STORAGE_THEME_KEY, next);
      applyAllStyles();
    }
  };

  window.FitUI = {
    version: THEME_VERSION,
    getMode: getSavedUIMode,
    setMode(modeId) {
      const next = VALID_UI_MODES.includes(modeId) ? modeId : 'hybrid';
      safeSet(STORAGE_UI_MODE_KEY, next);
      applyAllStyles();
    },
    getViewStyle: resolveStyleForView,
    setViewStyle(viewKey, styleName) {
      if (!VIEW_TARGETS[viewKey]) return;
      const overrides = getViewOverrides();
      if (!styleName || styleName === 'auto') {
        delete overrides[viewKey];
      } else if (VALID_STYLES.includes(styleName)) {
        overrides[viewKey] = styleName;
      }
      saveViewOverrides(overrides);
      applyAllStyles();
    },
    clearViewOverrides() {
      saveViewOverrides({});
      applyAllStyles();
    },
    applyAll: applyAllStyles,
    syncChartsTheme,
    /**
     * Helper reutilizable para que cualquier módulo ft-*.js genere cajas Bento
     * con clases y proporciones estandarizadas.
     */
    createBox({
      title = '',
      subtitle = '',
      badge = '',
      badgeTone = '',
      span = '1x1',
      interactive = false,
      extraClass = '',
      bodyHtml = ''
    } = {}) {
      const spanClass = ['1x1', '2x1', '1x2', '2x2', 'full'].includes(span)
        ? `ft-box--${span}`
        : 'ft-box--1x1';
      const toneClass = badgeTone ? `ft-box-badge--${badgeTone}` : '';
      const headerHtml =
        title || badge
          ? `<div class="ft-box-header">
               <div class="min-w-0">
                 ${title ? `<h3 class="ft-box-title">${escHtml(title)}</h3>` : ''}
                 ${subtitle ? `<p class="ft-box-subtitle">${escHtml(subtitle)}</p>` : ''}
               </div>
               ${badge ? `<span class="ft-box-badge ${toneClass}">${escHtml(badge)}</span>` : ''}
             </div>`
          : '';
      return `<div class="ft-box ${spanClass} ${interactive ? 'ft-box--interactive' : ''} ${extraClass}">${headerHtml}${bodyHtml}</div>`;
    }
  };

  // ---------------- 7. ARRANQUE ----------------
  function init() {
    injectThemesCSS();
    injectThemeAndUISelector();
    hookLifecycle();
    applyAllStyles();
    console.log(`[FitTracker] Themes & Dual Bento UI ${THEME_VERSION} activos`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();