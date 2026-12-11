/* =====================================================================
   FITTRACKER EXTRAS — v2.5.7
   1. Paleta visual: Ámbar en ejercicios + Verde neón suave en calentamientos
   2. Candado automático en ejercicios completados hoy + botón Desbloquear
   3. Navegación inteligente (< / >) que salta ejercicios ya completados
   4. Selector opcional de calentamientos con checklist por sesión
   5. Escudo global anti-autocompletado (tarjetas + gestor de contraseñas)
===================================================================== */
(function () {
  'use strict';

  const EXTRAS_VERSION = 'v2.5.7';
  const unlockedTodayMap = {};
  let autofillSeq = 0;

  // ---------------- CATÁLOGO DE CALENTAMIENTOS OPCIONALES ----------------
  const WARMUP_PROTOCOLS = {
    none: {
      label: 'Sin calentamiento hoy (ocultar)',
      subtitle: '',
      steps: []
    },
    nippard_general: {
      label: 'General Nippard (7–10 min · Cardio + Movilidad)',
      subtitle: 'Protocolo general antes de series de aproximación',
      steps: [
        '5–8 min de cardio suave (caminadora, bici o elíptica) para subir temperatura',
        '10 reps por lado · Balanceo de brazos (arm swings)',
        '10 reps por lado · Círculos de hombros/brazos (arm circles)',
        '10 reps por lado · Balanceo de piernas adelante-atrás',
        '10 reps por lado · Balanceo de piernas lado a lado',
        'Aproximación 1er ejercicio: 50% × 6–10 reps → 70% × 4–6 reps → 85% × 3–4 reps'
      ]
    },
    push: {
      label: 'Push / Empuje (Hombros, escápulas y pecho)',
      subtitle: 'Enfoque articular en hombro, manguito rotador y estabilidad escapular',
      steps: [
        '5 min cardio suave o remo ligero',
        '2 × 12 · Dislocaciones con banda elástica o palo (sin forzar)',
        '2 × 12 por lado · Rotación externa en polea o banda (codo pegado)',
        '2 × 12 · Band pull-aparts (retracción escapular controlada)',
        '2–3 series de aproximación progresiva en el primer press'
      ]
    },
    pull: {
      label: 'Pull / Tracción (Escápulas, dorsales y codos)',
      subtitle: 'Activación escapular y lubricación de codos antes de remar o traccionar',
      steps: [
        '5 min cardio suave',
        '2 × 10 · Colgado pasivo/activo en barra o jalón escapular suave',
        '2 × 12 · Face pulls muy ligeros en polea (foco en control)',
        '2 × 10 por lado · Rotación torácica (open books o en cuadrupedia)',
        '2–3 series de aproximación progresiva en el primer ejercicio de espalda'
      ]
    },
    legs: {
      label: 'Legs / Pierna y Cadera (Cadera, tobillos y glúteo)',
      subtitle: 'Movilidad de cadera/tobillo y activación previa a cargas pesadas',
      steps: [
        '5 min bici estática o caminata inclinada suave',
        '10 por lado · Balanceos de pierna (frontal y lateral)',
        '10 por lado · Movilidad de tobillo contra pared (rodilla sobre punta)',
        '2 × 12 · Puentes de glúteo controlados (pausa 1s arriba)',
        '1 × 10 · Sentadillas con peso corporal profundas y lentas',
        '3–4 series de aproximación progresiva en el primer compuesto de pierna'
      ]
    },
    mcgill: {
      label: 'McGill Big 3 (Core y estabilidad lumbar · 6-4-2)',
      subtitle: 'Activación de rigidez del core sin fatigar la zona lumbar',
      steps: [
        'McGill Curl-Up: 6 reps (10s c/u) → 4 reps → 2 reps (manos bajo lumbar)',
        'Plancha Lateral (Side Plank): 6-4-2 por lado (10s por repetición)',
        'Bird-Dog: 6-4-2 por lado (pausa 8–10s apretando puño y talón, sin arquear)'
      ]
    }
  };

  // ---------------- HELPERS SEGUROS ----------------
  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escAttr(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '&quot;');
  }

  function getPid() {
    return typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
  }

  function getToday() {
    if (typeof window.getTodayStr === 'function') return window.getTodayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getSelectedDate() {
    if (typeof window.getSelectedDateStr === 'function') return window.getSelectedDateStr();
    return getToday();
  }

  function isTodaySelected() {
    return getSelectedDate() === getToday();
  }

  function notify(msg, isError = false) {
    if (typeof window.showToast === 'function') window.showToast(msg, isError);
  }

  function getCurrentDayInfo() {
    if (typeof window.getCurrentDayResolved === 'function') {
      const res = window.getCurrentDayResolved();
      if (res && res.dayInfo) return res.dayInfo;
    }
    return null;
  }

  function getCurrentDayItems() {
    const dayInfo = getCurrentDayInfo();
    if (!dayInfo || !dayInfo.templateId) return [];
    if (typeof window.getDayItemsByTemplate === 'function') {
      const list = window.getDayItemsByTemplate(getPid(), dayInfo.templateId);
      if (Array.isArray(list)) return list;
    }
    return Array.isArray(dayInfo.items) ? dayInfo.items : [];
  }

  function isItemDoneToday(item) {
    if (!item) return false;
    if (typeof window.isItemLoggedToday === 'function') {
      return Boolean(window.isItemLoggedToday(item));
    }
    return false;
  }

  function unlockKey(slotId) {
    return `${getSelectedDate()}::${getPid()}::${slotId}`;
  }

  function isSlotUnlocked(slotId) {
    return Boolean(unlockedTodayMap[unlockKey(slotId)]);
  }

  window.ftUnlockCompletedSlot = function (slotId) {
    unlockedTodayMap[unlockKey(slotId)] = true;
    notify('Ejercicio desbloqueado para editar');
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
  };

  window.ftRelockCompletedSlot = function (slotId) {
    delete unlockedTodayMap[unlockKey(slotId)];
    notify('Ejercicio bloqueado nuevamente');
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
  };

  // ---------------- 1. PALETA VISUAL ----------------
  function injectExtrasTheme() {
    if (document.getElementById('ft-extras-color-theme')) return;
    const style = document.createElement('style');
    style.id = 'ft-extras-color-theme';
    style.textContent = `
      #exercises-list .ft-card-amber {
        background: linear-gradient(145deg, rgba(245, 158, 11, 0.13) 0%, rgba(19, 28, 46, 0.96) 45%, rgba(15, 23, 42, 0.98) 100%) !important;
        border-color: rgba(245, 158, 11, 0.42) !important;
        box-shadow: 0 10px 28px -12px rgba(245, 158, 11, 0.22);
      }
      .ft-card-neon-green {
        background: linear-gradient(145deg, rgba(16, 185, 129, 0.16) 0%, rgba(19, 28, 46, 0.96) 48%, rgba(15, 23, 42, 0.98) 100%) !important;
        border-color: rgba(52, 211, 153, 0.48) !important;
        box-shadow: 0 10px 28px -12px rgba(16, 185, 129, 0.28);
      }
    `;
    document.head.appendChild(style);
  }

  // ---------------- 2. SELECTOR OPCIONAL DE CALENTAMIENTOS ----------------
  function warmupStorageKey() {
    return `fittracker::warmup::${getPid()}::${getSelectedDate()}`;
  }

  function readWarmupState() {
    try {
      const raw = localStorage.getItem(warmupStorageKey());
      return raw ? JSON.parse(raw) : { selected: 'none', checks: {}, collapsed: false };
    } catch {
      return { selected: 'none', checks: {}, collapsed: false };
    }
  }

  function writeWarmupState(state) {
    try {
      localStorage.setItem(warmupStorageKey(), JSON.stringify(state));
    } catch {}
  }

  window.ftSelectWarmupProtocol = function (protocolId) {
    const state = readWarmupState();
    state.selected = WARMUP_PROTOCOLS[protocolId] ? protocolId : 'none';
    state.checks = {};
    state.collapsed = false;
    writeWarmupState(state);
    renderOptionalWarmupBar();
  };

  window.ftToggleWarmupStep = function (stepIdx) {
    const state = readWarmupState();
    state.checks = state.checks || {};
    state.checks[stepIdx] = !state.checks[stepIdx];
    writeWarmupState(state);
    renderOptionalWarmupBar();
  };

  window.ftToggleWarmupCollapse = function () {
    const state = readWarmupState();
    state.collapsed = !state.collapsed;
    writeWarmupState(state);
    renderOptionalWarmupBar();
  };

  function renderOptionalWarmupBar() {
    const listEl = document.getElementById('exercises-list');
    if (!listEl || !listEl.parentNode) return;

    const existing = document.getElementById('ft-optional-warmup-panel');
    const items = getCurrentDayItems();

    if (!items || items.length === 0) {
      if (existing) existing.remove();
      return;
    }

    let box = existing;
    if (!box) {
      box = document.createElement('div');
      box.id = 'ft-optional-warmup-panel';
      box.className = 'mb-3';
      listEl.parentNode.insertBefore(box, listEl);
    }

    const state = readWarmupState();
    const protoId = WARMUP_PROTOCOLS[state.selected] ? state.selected : 'none';
    const proto = WARMUP_PROTOCOLS[protoId];
    const hasActive = protoId !== 'none';
    const totalSteps = proto.steps.length;
    const doneSteps = proto.steps.filter((_, idx) => Boolean(state.checks?.[idx])).length;
    const allDone = hasActive && totalSteps > 0 && doneSteps === totalSteps;

    const optionsHTML = Object.keys(WARMUP_PROTOCOLS)
      .map(id => `<option value="${escAttr(id)}" ${id === protoId ? 'selected' : ''}>${escHtml(WARMUP_PROTOCOLS[id].label)}</option>`)
      .join('');

    const stepsHTML = hasActive && !state.collapsed
      ? `
        <div class="mt-3 pt-3 border-t border-emerald-500/25 space-y-2">
          ${proto.subtitle ? `<p class="text-[11px] text-emerald-200/80">\${escHtml(proto.subtitle)}</p>` : ''}
          <div class="space-y-1.5">
            ${proto.steps.map((txt, idx) => {
              const checked = Boolean(state.checks?.[idx]);
              return `
                <button type="button" onclick="ftToggleWarmupStep(\${idx})"
                  class="w-full text-left flex items-start gap-2.5 p-2 rounded-xl border transition active:scale-[0.99] \${
                    checked
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 line-through opacity-80'
                      : 'bg-slate-900/60 border-slate-800/80 text-slate-200 hover:border-emerald-500/35'
                  }">
                  <span class="w-5 h-5 mt-0.5 rounded-md border flex items-center justify-center shrink-0 \${
                    checked ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'border-emerald-500/45 text-transparent'
                  }">
                    <i class="ph ph-check-bold text-xs"></i>
                  </span>
                  <span class="text-xs leading-snug">\${escHtml(txt)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `
      : '';

    box.innerHTML = `
      <div class="rounded-3xl p-3.5 border transition ${
        hasActive ? 'ft-card-neon-green' : 'bg-[#131c2e]/85 border-slate-800'
      }">
        <div class="flex flex-col sm:flex-row sm:items-center gap-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="w-7 h-7 rounded-xl flex items-center justify-center ${
                hasActive ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-slate-800 text-emerald-400'
              }">
                <i class="ph ph-flame text-base"></i>
              </span>
              <div>
                <span class="text-[11px] font-extrabold uppercase tracking-wider ${
                  hasActive ? 'text-emerald-300' : 'text-slate-300'
                }">Calentamiento opcional</span>
                ${hasActive ? `<span class="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md \${
                  allDone ? 'bg-emerald-500/25 text-emerald-200' : 'bg-slate-900/80 text-emerald-300'
                }">${doneSteps}/${totalSteps}</span>` : ''}
              </div>
            </div>
            ${hasActive ? `
              <button type="button" onclick="ftToggleWarmupCollapse()"
                class="px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                \${state.collapsed ? 'Mostrar' : 'Ocultar'}
              </button>
            ` : ''}
          </div>
          <select onchange="ftSelectWarmupProtocol(this.value)"
            class="w-full sm:flex-1 text-xs font-semibold rounded-xl px-3 py-2 bg-slate-900/90 border ${
              hasActive ? 'border-emerald-500/40 text-emerald-100' : 'border-slate-700 text-slate-300'
            } outline-none focus:border-emerald-400">
            ${optionsHTML}
          </select>
        </div>
        ${stepsHTML}
      </div>
    `;
  }

  // ---------------- 3. CANDADO AL COMPLETAR + PALETA ÁMBAR ----------------
  function hookCardDecorationsAndLock() {
    const origBuild = window.buildExerciseCardElement;
    if (typeof origBuild !== 'function' || origBuild.__ftExtrasHooked) return;

    window.buildExerciseCardElement = function (item) {
      const el = origBuild.apply(this, arguments);
      if (!el || !item) return el;

      const cardBox = el.querySelector('.rounded-3xl') || el;
      const isWarmup = Boolean(item.isWarmup || String(item.id || '').includes('warmup'));
      cardBox.classList.add(isWarmup ? 'ft-card-neon-green' : 'ft-card-amber');

      if (isTodaySelected() && isItemDoneToday(item)) {
        const unlocked = isSlotUnlocked(item.id);
        const lockBanner = document.createElement('div');
        lockBanner.dataset.ftDoneLockBanner = '1';

        if (!unlocked) {
          lockBanner.className = 'mb-3 p-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-between gap-2';
          lockBanner.innerHTML = `
            <div class="flex items-center gap-2 text-xs text-emerald-200 min-w-0">
              <i class="ph ph-lock-key text-base text-emerald-400 shrink-0"></i>
              <span class="truncate"><strong>Completado hoy</strong> · Bloqueado para evitar toques accidentales</span>
            </div>
            <button type="button" onclick="ftUnlockCompletedSlot('${escAttr(item.id)}')"
              class="px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold shrink-0 active:scale-95 transition">
              Desbloquear
            </button>
          `;
          el.prepend(lockBanner);

          el.querySelectorAll('input, select, textarea').forEach(inp => {
            inp.disabled = true;
            inp.classList.add('opacity-60', 'cursor-not-allowed');
          });

          el.querySelectorAll('button').forEach(btn => {
            const oc = btn.getAttribute('onclick') || '';
            const allowLocked =
              oc.includes('ftUnlockCompletedSlot') ||
              oc.includes('toggleGuide') ||
              oc.includes('openExerciseAnalyticsModal') ||
              oc.includes('navigateExercise') ||
              oc.includes('ftOpenMoveModal') ||
              oc.includes('ftOpenRemoveModal') ||
              oc.includes('ftOpenFullNippardSwap');

            if (!allowLocked) {
              btn.disabled = true;
              btn.classList.add('opacity-45', 'pointer-events-none');
            }
          });
        } else {
          lockBanner.className = 'mb-3 p-2 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-between gap-2';
          lockBanner.innerHTML = `
            <div class="flex items-center gap-2 text-xs text-amber-200 min-w-0">
              <i class="ph ph-lock-open text-base text-amber-400 shrink-0"></i>
              <span class="truncate"><strong>Editando ejercicio guardado</strong></span>
            </div>
            <button type="button" onclick="ftRelockCompletedSlot('${escAttr(item.id)}')"
              class="px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-amber-300 border border-amber-500/40 text-[11px] font-bold shrink-0">
              Bloquear
            </button>
          `;
          el.prepend(lockBanner);
        }
      }

      suppressPaymentAutofillEverywhere(el);
      return el;
    };

    window.buildExerciseCardElement.__ftExtrasHooked = true;
  }

  // ---------------- 4. NAVEGACIÓN INTELIGENTE ----------------
  function hookSmartNavigation() {
    const origNav = window.navigateExercise;
    if (typeof origNav === 'function' && !origNav.__ftSmartNavHooked) {
      window.navigateExercise = function (delta) {
        const items = getCurrentDayItems();
        if (!items || items.length <= 1 || !isTodaySelected()) {
          return origNav.apply(this, arguments);
        }

        const dir = delta >= 0 ? 1 : -1;
        const curIdx = typeof currentExerciseIdx === 'number' ? currentExerciseIdx : 0;

        let probe = curIdx + dir;
        while (probe >= 0 && probe < items.length) {
          if (!isItemDoneToday(items[probe])) {
            if (typeof window.transitionExerciseStage === 'function') {
              window.transitionExerciseStage(probe, dir > 0 ? 'next' : 'prev', false);
              return;
            }
            if (typeof window.jumpToExercise === 'function') {
              window.jumpToExercise(probe);
              return;
            }
          }
          probe += dir;
        }

        return origNav.apply(this, arguments);
      };
      window.navigateExercise.__ftSmartNavHooked = true;
    }

    ['saveSlotData', 'saveSupersetData'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftRelockHooked) return;
      window[fnName] = function (slotId) {
        const res = orig.apply(this, arguments);
        if (slotId) delete unlockedTodayMap[unlockKey(slotId)];
        return res;
      };
      window[fnName].__ftRelockHooked = true;
    });

    const origRerender = window.rerenderCurrentDay;
    if (typeof origRerender === 'function' && !origRerender.__ftWarmupHooked) {
      window.rerenderCurrentDay = function () {
        const res = origRerender.apply(this, arguments);
        renderOptionalWarmupBar();
        neutralizeHiddenAuthInputs();
        suppressPaymentAutofillEverywhere(document);
        return res;
      };
      window.rerenderCurrentDay.__ftWarmupHooked = true;
    }
  }

  // ---------------- 5. ESCUDO GLOBAL ANTI-TARJETAS Y ANTI-GESTOR DE CONTRASEÑAS ----------------
  function neutralizeHiddenAuthInputs() {
    ['user-select-screen', 'fitcloud-modal'].forEach(id => {
      const container = document.getElementById(id);
      if (!container) return;
      const isHidden = container.classList.contains('hidden');
      container.querySelectorAll('input').forEach(inp => {
        const curType = String(inp.getAttribute('type') || inp.type || '').toLowerCase();
        if (isHidden) {
          if (curType === 'password' || curType === 'email') {
            inp.dataset.ftOrigType = curType;
            inp.type = 'hidden';
            inp.disabled = true;
          }
        } else if (inp.dataset.ftOrigType) {
          inp.type = inp.dataset.ftOrigType;
          inp.disabled = false;
          delete inp.dataset.ftOrigType;
        }
      });
    });
  }

  function isAuthOrProtectedInput(inp) {
    if (!inp || inp.tagName !== 'INPUT') return true;
    const t = String(inp.getAttribute('type') || inp.type || '').toLowerCase();
    if (['email', 'password', 'date', 'file', 'checkbox', 'radio', 'hidden', 'submit', 'button'].includes(t)) {
      return true;
    }
    if (inp.closest('#user-select-screen, #nexus-auth-form, #fitcloud-login-view')) {
      return true;
    }
    return false;
  }

  function hardenNumericInput(inp) {
    if (!inp || inp.dataset.ftNoPayAutofill === '1' || isAuthOrProtectedInput(inp)) return;

    const rawType = String(inp.getAttribute('type') || inp.type || '').toLowerCase();
    const rawMode = String(inp.getAttribute('inputmode') || '').toLowerCase();
    const isNumericField =
      rawType === 'number' ||
      rawMode === 'decimal' ||
      rawMode === 'numeric';

    if (!isNumericField) return;

    const stepAttr = String(inp.getAttribute('step') || '');
    const ph = String(inp.getAttribute('placeholder') || '').toLowerCase();
    const idStr = String(inp.id || '').toLowerCase();
    const isDecimal =
      rawMode === 'decimal' ||
      stepAttr.includes('.') ||
      ph.includes('kg') ||
      idStr.includes('weight') ||
      idStr.includes('sleep') ||
      idStr.includes('incline') ||
      idStr.includes('speed');

    if (rawType === 'number') {
      const curVal = inp.value;
      inp.type = 'text';
      inp.value = curVal;
    }

    autofillSeq += 1;
    inp.setAttribute('inputmode', isDecimal ? 'decimal' : 'numeric');
    inp.setAttribute('autocomplete', 'one-time-code');
    inp.setAttribute('autocorrect', 'off');
    inp.setAttribute('autocapitalize', 'off');
    inp.setAttribute('spellcheck', 'false');
    inp.setAttribute('aria-autocomplete', 'none');
    inp.setAttribute('data-form-type', 'other');
    inp.setAttribute('data-lpignore', 'true');
    inp.setAttribute('data-1p-ignore', 'true');
    inp.setAttribute('data-bwignore', 'true');
    inp.setAttribute('data-protonpass-ignore', 'true');
    inp.setAttribute('name', `ft_gym_val_${Date.now().toString(36)}_${autofillSeq}`);
    inp.dataset.ftNoPayAutofill = '1';

    inp.addEventListener('input', () => {
      const cleaned = isDecimal
        ? inp.value.replace(/,/g, '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '\$1')
        : inp.value.replace(/[^0-9]/g, '');
      if (cleaned !== inp.value) {
        inp.value = cleaned;
      }
    }, true);
  }

  function suppressPaymentAutofillEverywhere(root = document) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll('input').forEach(hardenNumericInput);
  }

  function startGlobalAutofillShield() {
    neutralizeHiddenAuthInputs();
    suppressPaymentAutofillEverywhere(document);

    if (typeof MutationObserver !== 'undefined' && document.body && !window.__ftAutofillObserver) {
      const observer = new MutationObserver((mutations) => {
        let authClassTouched = false;
        for (const m of mutations) {
          if (m.type === 'attributes' && (m.target.id === 'user-select-screen' || m.target.id === 'fitcloud-modal')) {
            authClassTouched = true;
          }
          for (const node of m.addedNodes) {
            if (!node || node.nodeType !== 1) continue;
            if (node.tagName === 'INPUT') {
              hardenNumericInput(node);
            } else if (typeof node.querySelectorAll === 'function') {
              suppressPaymentAutofillEverywhere(node);
            }
          }
        }
        if (authClassTouched) neutralizeHiddenAuthInputs();
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class']
      });
      window.__ftAutofillObserver = observer;
    }

    document.addEventListener('focusin', (e) => {
      neutralizeHiddenAuthInputs();
      if (e.target && e.target.tagName === 'INPUT') {
        hardenNumericInput(e.target);
      }
    }, true);
  }

  function initExtras() {
    injectExtrasTheme();
    hookCardDecorationsAndLock();
    hookSmartNavigation();
    renderOptionalWarmupBar();
    startGlobalAutofillShield();
    console.log(`[FitTracker] Extras ${EXTRAS_VERSION} activos (Escudo anti-tarjetas + anti-correos ON)`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(initExtras, 80));
  } else {
    setTimeout(initExtras, 80);
  }
})();