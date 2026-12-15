/* =====================================================================
   FITTRACKER CONTROLS — v2.5.3 (UI Migrada a Dark Kinetic Bento)
   1. Bloqueo de registro en fechas distintas a "Hoy" (con Analíticas activas)
   2. Swapper completo con toda la Guía Nippard (sin botón duplicado)
   3. Sustraer cualquier ejercicio del día (semanal o permanente)
   4. Mover ejercicios con desplazamiento en cadena
   5. Parche anti-autocompletado de tarjetas + sync completo con Ariel y v21
   ===================================================================== */
(function () {
  'use strict';

  const CONTROLS_VERSION = window.FITTRACKER_VERSION || 'v2.5.3';
  window.FITTRACKER_VERSION = CONTROLS_VERSION;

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

  function notify(msg, isError = false) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, isError);
    } else {
      console.warn('[FitTracker Controls]', msg);
    }
  }

  function getPid() {
    return typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
  }

  function isAdmin() {
    return typeof isAdminSession !== 'undefined' && Boolean(isAdminSession);
  }

  function getWeek() {
    return typeof window.getSelectedWeekId === 'function'
      ? window.getSelectedWeekId()
      : (typeof window.getCurrentWeekId === 'function' ? window.getCurrentWeekId() : '');
  }

  function getToday() {
    if (typeof window.getTodayStr === 'function') return window.getTodayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getSelectedDate() {
    if (typeof window.getSelectedDateStr === 'function') return window.getSelectedDateStr();
    if (typeof window.getDateForDayInWeek === 'function' && typeof activeDayIndex !== 'undefined') {
      return window.getDateForDayInWeek(getWeek(), activeDayIndex);
    }
    return getToday();
  }

  function isTodaySelected() {
    return getSelectedDate() === getToday();
  }

  function formatDateShort(ymd) {
    if (!ymd) return '';
    const [y, m, d] = String(ymd).split('-');
    return d && m ? `${d}/${m}/${y}` : ymd;
  }

  function pKey(pid, suffix) {
    return typeof profileKey === 'function' ? profileKey(pid, suffix) : `fittracker::${pid}::${suffix}`;
  }

  function readLS(key, fallback) {
    if (typeof safeRead === 'function') return safeRead(key, fallback);
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeLS(key, val) {
    if (typeof safeWrite === 'function') safeWrite(key, val);
    else localStorage.setItem(key, JSON.stringify(val));
  }

  // Resolución tolerante del día activo
  function getCurrentDayInfo() {
    if (typeof window.getCurrentDayResolved === 'function') {
      const res = window.getCurrentDayResolved();
      if (res) {
        if (res.dayInfo && (res.dayInfo.templateId || Array.isArray(res.dayInfo.items))) return res.dayInfo;
        if (res.day && (res.day.templateId || Array.isArray(res.day.items))) return res.day;
        if (res.templateId || Array.isArray(res.items)) return res;
      }
    }
    if (typeof window.resolveWeekSchedule === 'function' && typeof activeDayIndex !== 'undefined') {
      const sched = window.resolveWeekSchedule(getPid());
      const days = Array.isArray(sched) ? sched : (Array.isArray(sched?.days) ? sched.days : []);
      const found = days.find((d) => d && d.dayIndex === activeDayIndex);
      if (found) return found;
    }
    return null;
  }

  function getItemsForCurrentDay() {
    const dayInfo = getCurrentDayInfo();
    if (!dayInfo) return [];
    if (dayInfo.templateId && typeof window.getDayItemsByTemplate === 'function') {
      const list = window.getDayItemsByTemplate(getPid(), dayInfo.templateId);
      if (Array.isArray(list)) return list.map((it) => ({ ...it }));
    }
    return Array.isArray(dayInfo.items) ? dayInfo.items.map((it) => ({ ...it })) : [];
  }

  function saveItemsForDay(templateId, newItems, onlyThisWeek) {
    const pid = getPid();
    const weekId = getWeek();

    if (onlyThisWeek) {
      const key = pKey(pid, 'weeklyTemplateItems');
      const store = readLS(key, {});
      if (!store[weekId]) store[weekId] = {};
      store[weekId][templateId] = newItems;
      writeLS(key, store);
    } else {
      const key = pKey(pid, 'templateItems');
      const store = readLS(key, {});
      store[templateId] = newItems;
      writeLS(key, store);
      if (typeof customTemplateItems !== 'undefined') {
        customTemplateItems[templateId] = newItems;
      }
      // Limpia copia semanal para que el cambio permanente se refleje al instante
      const wKey = pKey(pid, 'weeklyTemplateItems');
      const wStore = readLS(wKey, {});
      if (wStore[weekId] && wStore[weekId][templateId]) {
        delete wStore[weekId][templateId];
        writeLS(wKey, wStore);
      }
    }

    // Sincronizar memoria privada de v21-upgrades.js
    if (typeof window.reloadUpgradeProfileState === 'function') {
      window.reloadUpgradeProfileState(pid);
    }

    // Sincronizar nube propia y avisar cambios pendientes para Ariel si aplica
    if (window.FitCloud) {
      if (typeof window.FitCloud.syncOwnCloud === 'function') {
        window.FitCloud.syncOwnCloud(350);
      }
      if (isAdmin() && pid === 'ariel' && typeof window.FitCloud.markPendingArielChanges === 'function') {
        window.FitCloud.markPendingArielChanges();
      }
    }
  }

  function refreshWorkoutUI() {
    if (typeof window.renderDaySelector === 'function') window.renderDaySelector();
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
  }

  // ---------------- ANTI-AUTOCOMPLETADO DE TARJETAS ----------------
  function suppressPaymentAutofill(rootEl) {
    if (!rootEl) return;
    const inputs = rootEl.querySelectorAll('input[type="number"], input[inputmode="decimal"], input[inputmode="numeric"]');
    inputs.forEach((inp, idx) => {
      inp.setAttribute('autocomplete', 'off');
      inp.setAttribute('autocorrect', 'off');
      inp.setAttribute('autocapitalize', 'off');
      inp.setAttribute('spellcheck', 'false');
      inp.setAttribute('data-form-type', 'other');
      inp.setAttribute('data-lpignore', 'true');
      inp.setAttribute('data-1p-ignore', 'true');
      if (!inp.getAttribute('name')) {
        inp.setAttribute('name', `ft_num_${idx}`);
      }
    });
  }

  // ---------------- HOOK LECTURA FRESCA DE PLANTILLAS ----------------
  function hookTemplateStorageSync() {
    const origGet = window.getDayItemsByTemplate;
    if (typeof origGet === 'function' && !origGet.__ftFreshReadHooked) {
      window.getDayItemsByTemplate = function (pid, templateId) {
        const usePid = pid || getPid();
        const weekId = getWeek();

        const wStore = readLS(pKey(usePid, 'weeklyTemplateItems'), {});
        if (wStore[weekId] && Array.isArray(wStore[weekId][templateId])) {
          return wStore[weekId][templateId];
        }

        const pStore = readLS(pKey(usePid, 'templateItems'), {});
        if (Array.isArray(pStore[templateId])) {
          return pStore[templateId];
        }

        return origGet.apply(this, arguments);
      };
      window.getDayItemsByTemplate.__ftFreshReadHooked = true;
    }

    const origReset = window.resetDayLayout;
    if (typeof origReset === 'function' && !origReset.__ftResetWeekHooked) {
      window.resetDayLayout = function () {
        const dayInfo = getCurrentDayInfo();
        const pid = getPid();
        if (dayInfo && dayInfo.templateId) {
          const weekId = getWeek();
          const wKey = pKey(pid, 'weeklyTemplateItems');
          const wStore = readLS(wKey, {});
          if (wStore[weekId] && wStore[weekId][dayInfo.templateId]) {
            delete wStore[weekId][dayInfo.templateId];
            writeLS(wKey, wStore);
          }
        }
        const res = origReset.apply(this, arguments);
        if (typeof window.reloadUpgradeProfileState === 'function') {
          window.reloadUpgradeProfileState(pid);
        }
        if (window.FitCloud) {
          if (typeof window.FitCloud.syncOwnCloud === 'function') window.FitCloud.syncOwnCloud(350);
          if (isAdmin() && pid === 'ariel' && typeof window.FitCloud.markPendingArielChanges === 'function') {
            window.FitCloud.markPendingArielChanges();
          }
        }
        refreshWorkoutUI();
        return res;
      };
      window.resetDayLayout.__ftResetWeekHooked = true;
    }
  }

  // ---------------- 0. VERSIÓN EN CONSOLA LATERAL ----------------
  function updateDrawerVersionLabel() {
    const verEl = document.getElementById('fittracker-real-version');
    if (verEl && !verEl.textContent.includes('Copiloto')) {
      verEl.textContent = `FitTracker ${window.FITTRACKER_VERSION || CONTROLS_VERSION}`;
    }
  }

  function hookVersionLabelSync() {
    ['enterApp', 'adminSwitchViewingProfile', 'updateRoleAndDrawerUI', 'openConsoleDrawer'].forEach((fnName) => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftVerHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        updateDrawerVersionLabel();
        return res;
      };
      window[fnName].__ftVerHooked = true;
    });
  }

  // ---------------- 1. BLOQUEO FUERA DE "HOY" ----------------
  window.ftGoToToday = function () {
    if (typeof window.jumpToCurrentWeek === 'function') {
      window.jumpToCurrentWeek();
    }
    const todayIdx = new Date().getDay();
    if (typeof window.selectDay === 'function') {
      window.selectDay(todayIdx);
    }
  };

  function guardTodayOnly(fnName) {
    const orig = window[fnName];
    if (typeof orig !== 'function' || orig.__ftTodayGuarded) return;
    window[fnName] = function () {
      if (!isTodaySelected()) {
        notify(`Solo puedes registrar datos en el día de hoy (${formatDateShort(getToday())})`, true);
        return;
      }
      return orig.apply(this, arguments);
    };
    window[fnName].__ftTodayGuarded = true;
  }

  function applyTodayGuards() {
    [
      'saveSlotData',
      'saveSupersetData',
      'persistExerciseLog',
      'ftUpdateSetField',
      'updateSetData',
      'addSet',
      'removeSet',
      'setSetTechnique'
    ].forEach(guardTodayOnly);
  }

  // ---------------- 2. SWAPPER COMPLETO GUÍA NIPPARD ----------------
  window.ftOpenFullNippardSwap = function (slotId, currentName) {
    ensureModals();
    const modal = document.getElementById('ft-full-swap-modal');
    const muscleSel = document.getElementById('ft-full-swap-muscle');
    const exSel = document.getElementById('ft-full-swap-ex');
    const titleEl = document.getElementById('ft-full-swap-current');
    if (!modal || !muscleSel || !exSel || typeof nippardExerciseDB === 'undefined') return;

    modal.dataset.slotId = slotId;
    if (titleEl) titleEl.innerText = currentName || '';

    const muscles = Object.keys(nippardExerciseDB);
    let detected = typeof getMuscleForExercise === 'function' ? getMuscleForExercise(currentName) : '';
    if (!nippardExerciseDB[detected]) detected = muscles[0] || '';

    muscleSel.innerHTML = muscles
      .map((m) => `<option value="${escAttr(m)}" ${m === detected ? 'selected' : ''}>${escHtml(m)}</option>`)
      .join('');

    window.ftPopulateFullSwapExercises(detected, currentName);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  window.ftPopulateFullSwapExercises = function (muscle, currentName = '') {
    const exSel = document.getElementById('ft-full-swap-ex');
    if (!exSel || typeof nippardExerciseDB === 'undefined') return;
    const list = nippardExerciseDB[muscle] || [];
    exSel.innerHTML = list
      .map(
        (opt) =>
          `<option value="${escAttr(opt.name)}" ${opt.name === currentName ? 'selected' : ''}>[${opt.tier || 'A'}-Tier] ${escHtml(opt.name)}</option>`
      )
      .join('');
  };

  window.ftConfirmFullSwap = function () {
    const modal = document.getElementById('ft-full-swap-modal');
    const exSel = document.getElementById('ft-full-swap-ex');
    if (!modal || !exSel || !exSel.value) return;
    const slotId = modal.dataset.slotId;
    if (typeof window.changeSlotExercise === 'function') {
      window.changeSlotExercise(slotId, exSel.value);
    }
    window.ftCloseModal('ft-full-swap-modal');
  };

  window.ftResetFullSwap = function () {
    const modal = document.getElementById('ft-full-swap-modal');
    if (!modal) return;
    const slotId = modal.dataset.slotId;
    if (typeof window.resetExerciseSwap === 'function') {
      window.resetExerciseSwap(slotId);
    }
    window.ftCloseModal('ft-full-swap-modal');
  };

  // ---------------- 3. SUSTRAER CUALQUIER EJERCICIO ----------------
  window.ftOpenRemoveModal = function (slotId, exName) {
    ensureModals();
    const modal = document.getElementById('ft-remove-modal');
    const nameEl = document.getElementById('ft-remove-ex-name');
    const weekCheck = document.getElementById('ft-remove-only-week');
    if (!modal) return;

    modal.dataset.slotId = slotId;
    if (nameEl) nameEl.innerText = exName || 'este ejercicio';
    if (weekCheck) weekCheck.checked = true;

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  window.ftConfirmRemoveExercise = function () {
    const modal = document.getElementById('ft-remove-modal');
    const weekCheck = document.getElementById('ft-remove-only-week');
    if (!modal) return;

    const slotId = modal.dataset.slotId;
    const onlyThisWeek = weekCheck ? weekCheck.checked : true;
    const dayInfo = getCurrentDayInfo();
    if (!dayInfo || !dayInfo.templateId) {
      notify('No se pudo identificar la plantilla de este día', true);
      window.ftCloseModal('ft-remove-modal');
      return;
    }

    const items = getItemsForCurrentDay();
    if (items.length <= 1) {
      notify('Debe quedar al menos 1 ejercicio en el día', true);
      return;
    }

    const filtered = items.filter((it) => String(it.id) !== String(slotId));
    if (filtered.length === items.length) {
      notify('No se encontró ese ejercicio en la lista actual', true);
      window.ftCloseModal('ft-remove-modal');
      return;
    }

    saveItemsForDay(dayInfo.templateId, filtered, onlyThisWeek);

    if (typeof currentExerciseIdx !== 'undefined') {
      currentExerciseIdx = Math.max(0, Math.min(currentExerciseIdx, filtered.length - 1));
    }

    window.ftCloseModal('ft-remove-modal');
    refreshWorkoutUI();
    notify(`Ejercicio sustraído${onlyThisWeek ? ' (solo esta semana)' : ' (permanente)'}`);
  };

  // ---------------- 4. MOVER EJERCICIO CON DESPLAZAMIENTO ----------------
  window.ftOpenMoveModal = function (slotId) {
    ensureModals();
    const modal = document.getElementById('ft-move-modal');
    const selectEl = document.getElementById('ft-move-target-idx');
    const nameEl = document.getElementById('ft-move-ex-name');
    const posEl = document.getElementById('ft-move-current-pos');
    const weekCheck = document.getElementById('ft-move-only-week');
    if (!modal || !selectEl) return;

    const items = getItemsForCurrentDay();
    const fromIdx = items.findIndex((it) => String(it.id) === String(slotId));
    if (fromIdx === -1) {
      notify('No se pudo ubicar este ejercicio para moverlo', true);
      return;
    }

    const currentItem = items[fromIdx];
    const currentLabel = currentItem.isSuperset
      ? (currentItem.title || 'Super Serie')
      : (typeof getActiveExerciseName === 'function' ? getActiveExerciseName(currentItem) : currentItem.name);

    modal.dataset.fromIdx = String(fromIdx);
    if (nameEl) nameEl.innerText = currentLabel;
    if (posEl) posEl.innerText = `#${fromIdx + 1}`;
    if (weekCheck) weekCheck.checked = true;

    selectEl.innerHTML = items
      .map((it, idx) => {
        const label = it.isSuperset
          ? (it.title || 'Super Serie')
          : (typeof getActiveExerciseName === 'function' ? getActiveExerciseName(it) : it.name);
        const isSame = idx === fromIdx;
        return `<option value="${idx}" ${isSame ? 'selected' : ''}>Puesto #${idx + 1} — ${escHtml(label)}${isSame ? ' (actual)' : ''}</option>`;
      })
      .join('');

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  window.ftConfirmMoveExercise = function () {
    const modal = document.getElementById('ft-move-modal');
    const selectEl = document.getElementById('ft-move-target-idx');
    const weekCheck = document.getElementById('ft-move-only-week');
    if (!modal || !selectEl) return;

    const fromIdx = parseInt(modal.dataset.fromIdx, 10);
    const toIdx = parseInt(selectEl.value, 10);
    const onlyThisWeek = weekCheck ? weekCheck.checked : true;

    if (isNaN(fromIdx) || isNaN(toIdx) || fromIdx === toIdx) {
      window.ftCloseModal('ft-move-modal');
      return;
    }

    const dayInfo = getCurrentDayInfo();
    if (!dayInfo || !dayInfo.templateId) {
      notify('No se pudo identificar la plantilla de este día', true);
      window.ftCloseModal('ft-move-modal');
      return;
    }

    const items = getItemsForCurrentDay();
    if (fromIdx < 0 || fromIdx >= items.length || toIdx < 0 || toIdx >= items.length) return;

    const [moved] = items.splice(fromIdx, 1);
    items.splice(toIdx, 0, moved);

    saveItemsForDay(dayInfo.templateId, items, onlyThisWeek);

    if (typeof currentExerciseIdx !== 'undefined') {
      currentExerciseIdx = Math.max(0, Math.min(toIdx, items.length - 1));
    }

    const movedName = moved.isSuperset
      ? (moved.title || 'Super Serie')
      : (typeof getActiveExerciseName === 'function' ? getActiveExerciseName(moved) : moved.name);

    window.ftCloseModal('ft-move-modal');
    refreshWorkoutUI();
    notify(`${movedName} movido al puesto #${toIdx + 1}${onlyThisWeek ? ' (esta semana)' : ''}`);
  };

  window.ftCloseModal = function (id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add('hidden');
    m.classList.remove('flex');
  };

  // ---------------- MODALES HTML (DARK KINETIC BENTO UI) ----------------
  function ensureModals() {
    if (document.getElementById('ft-move-modal')) return;

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <!-- Modal: Mover Ejercicio (Dark Kinetic Bento) -->
      <div id="ft-move-modal" class="fixed inset-0 bg-black/80 backdrop-blur-md z-[90] hidden items-end sm:items-center justify-center p-4">
        <div data-ui-style="dark-kinetic" class="ft-box w-full max-w-md rounded-3xl p-5 bg-zinc-950/90 border border-white/10 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] space-y-3.5">
          <!-- Header -->
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300">
                <span class="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                Reordenar Rutina
              </span>
              <h3 class="text-base font-extrabold text-white mt-1.5 tracking-tight">Mover ejercicio</h3>
            </div>
            <button type="button" onclick="ftCloseModal('ft-move-modal')" aria-label="Cerrar"
              class="w-8 h-8 rounded-full bg-zinc-900/90 border border-white/10 text-zinc-400 hover:text-white hover:border-white/25 flex items-center justify-center transition">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <!-- Bento Grid: Contexto + KPI Posición Actual -->
          <div class="grid grid-cols-3 gap-2.5">
            <div class="ft-box ft-box--compact ft-box--subtle col-span-2 rounded-2xl p-3 bg-zinc-900/75 border border-white/10 flex flex-col justify-center">
              <span class="text-[10px] font-mono uppercase tracking-wider text-zinc-400">Ejercicio activo</span>
              <strong id="ft-move-ex-name" class="text-xs font-bold text-white mt-0.5 leading-snug"></strong>
            </div>
            <div class="ft-box ft-box--compact rounded-2xl p-3 bg-cyan-500/10 border border-cyan-400/30 flex flex-col items-center justify-center text-center">
              <span class="text-[10px] font-mono uppercase text-cyan-300/80">Actual</span>
              <span id="ft-move-current-pos" class="text-lg font-extrabold font-mono text-cyan-300 tabular-nums leading-tight mt-0.5"></span>
            </div>
          </div>

          <!-- Bento Box: Destino -->
          <div class="ft-box ft-box--compact ft-box--subtle rounded-2xl p-3.5 bg-zinc-900/70 border border-white/10 space-y-2">
            <div class="flex items-center justify-between">
              <label for="ft-move-target-idx" class="text-[11px] font-bold text-zinc-200">Nueva posición</label>
              <span class="text-[10px] font-mono text-zinc-500">Auto-desplazamiento</span>
            </div>
            <select id="ft-move-target-idx"
              class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-zinc-950/90 border border-white/15 text-white focus:border-cyan-400 outline-none transition"></select>
            <p class="text-[11px] text-zinc-400 leading-snug">
              Los demás ejercicios del bloque se reacomodarán en cadena automáticamente.
            </p>
          </div>

          <!-- Bento Box: Alcance Temporal -->
          <label class="ft-box ft-box--compact ft-box--interactive flex items-center justify-between gap-3 cursor-pointer p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/30 hover:border-amber-400/50 transition">
            <div>
              <span class="text-xs font-bold text-amber-300 block">Solo esta semana</span>
              <span class="text-[11px] text-zinc-400">Desmárcalo para cambiar el orden permanente</span>
            </div>
            <input type="checkbox" id="ft-move-only-week" checked class="w-5 h-5 accent-amber-400 shrink-0 cursor-pointer">
          </label>

          <!-- CTA -->
          <button type="button" onclick="ftConfirmMoveExercise()"
            class="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:brightness-110 text-zinc-950 text-sm font-extrabold shadow-[0_0_24px_rgba(34,211,238,0.28)] active:scale-[0.98] transition flex items-center justify-center gap-2">
            <i class="ph ph-arrows-down-up text-base font-bold"></i> Aplicar movimiento
          </button>
        </div>
      </div>

      <!-- Modal: Sustraer Ejercicio (Dark Kinetic Bento) -->
      <div id="ft-remove-modal" class="fixed inset-0 bg-black/80 backdrop-blur-md z-[90] hidden items-end sm:items-center justify-center p-4">
        <div data-ui-style="dark-kinetic" class="ft-box w-full max-w-md rounded-3xl p-5 bg-zinc-950/90 border border-white/10 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] space-y-3.5">
          <!-- Header -->
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/35 text-[10px] font-mono font-bold uppercase tracking-wider text-rose-300">
                <span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
                Quitar del día
              </span>
              <h3 class="text-base font-extrabold text-white mt-1.5 tracking-tight">Sustraer ejercicio</h3>
            </div>
            <button type="button" onclick="ftCloseModal('ft-remove-modal')" aria-label="Cerrar"
              class="w-8 h-8 rounded-full bg-zinc-900/90 border border-white/10 text-zinc-400 hover:text-white hover:border-white/25 flex items-center justify-center transition">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <!-- Bento Box: Confirmación + Garantía de Historial -->
          <div class="ft-box ft-box--compact rounded-2xl p-3.5 bg-rose-500/10 border border-rose-400/25 space-y-2">
            <p class="text-xs text-zinc-200 leading-relaxed">
              ¿Quieres quitar <strong id="ft-remove-ex-name" class="text-white"></strong> de esta sesión?
            </p>
            <div class="flex items-center gap-1.5 text-[11px] text-emerald-300/90 font-medium">
              <i class="ph ph-shield-check text-sm shrink-0"></i>
              <span>Tu historial previo en Analíticas no se borra.</span>
            </div>
          </div>

          <!-- Bento Box: Alcance Temporal -->
          <label class="ft-box ft-box--compact ft-box--interactive flex items-center justify-between gap-3 cursor-pointer p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/30 hover:border-amber-400/50 transition">
            <div>
              <span class="text-xs font-bold text-amber-300 block">Solo esta semana</span>
              <span class="text-[11px] text-zinc-400">Si lo desmarcas, se quitará de tu plantilla fija</span>
            </div>
            <input type="checkbox" id="ft-remove-only-week" checked class="w-5 h-5 accent-amber-400 shrink-0 cursor-pointer">
          </label>

          <!-- CTAs -->
          <div class="grid grid-cols-2 gap-2.5 pt-0.5">
            <button type="button" onclick="ftCloseModal('ft-remove-modal')"
              class="py-2.5 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 text-zinc-300 text-xs font-bold transition">
              Cancelar
            </button>
            <button type="button" onclick="ftConfirmRemoveExercise()"
              class="py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-500 hover:brightness-110 text-white text-xs font-extrabold shadow-[0_0_20px_rgba(244,63,94,0.3)] active:scale-[0.98] transition flex items-center justify-center gap-1.5">
              <i class="ph ph-trash"></i> Sustraer
            </button>
          </div>
        </div>
      </div>

      <!-- Modal: Swapper Completo Guía Nippard (Dark Kinetic Bento) -->
      <div id="ft-full-swap-modal" class="fixed inset-0 bg-black/80 backdrop-blur-md z-[90] hidden items-end sm:items-center justify-center p-4">
        <div data-ui-style="dark-kinetic" class="ft-box w-full max-w-md rounded-3xl p-5 bg-zinc-950/90 border border-white/10 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] space-y-3.5">
          <!-- Header -->
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/35 text-[10px] font-mono font-bold uppercase tracking-wider text-violet-300">
                <span class="w-1.5 h-1.5 rounded-full bg-violet-400"></span>
                Guía Nippard Completa
              </span>
              <h3 class="text-base font-extrabold text-white mt-1.5 tracking-tight">Cambiar ejercicio</h3>
            </div>
            <button type="button" onclick="ftCloseModal('ft-full-swap-modal')" aria-label="Cerrar"
              class="w-8 h-8 rounded-full bg-zinc-900/90 border border-white/10 text-zinc-400 hover:text-white hover:border-white/25 flex items-center justify-center transition">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <!-- Bento Box: Ejercicio Actual -->
          <div class="ft-box ft-box--compact ft-box--subtle rounded-2xl p-3 bg-zinc-900/75 border border-white/10">
            <span class="text-[10px] font-mono uppercase tracking-wider text-zinc-400 block">Actual en tarjeta</span>
            <strong id="ft-full-swap-current" class="text-xs font-bold text-white mt-0.5 block"></strong>
          </div>

          <!-- Bento Box: Selectores -->
          <div class="ft-box ft-box--compact ft-box--subtle rounded-2xl p-3.5 bg-zinc-900/70 border border-white/10 space-y-3">
            <div>
              <label for="ft-full-swap-muscle" class="text-[11px] font-bold text-zinc-300 block mb-1.5">Grupo muscular</label>
              <select id="ft-full-swap-muscle" onchange="ftPopulateFullSwapExercises(this.value)"
                class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-zinc-950/90 border border-white/15 text-white focus:border-violet-400 outline-none transition"></select>
            </div>
            <div>
              <label for="ft-full-swap-ex" class="text-[11px] font-bold text-zinc-300 block mb-1.5">Ejercicio (Guía Nippard)</label>
              <select id="ft-full-swap-ex"
                class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-zinc-950/90 border border-white/15 text-white focus:border-violet-400 outline-none transition"></select>
            </div>
          </div>

          <!-- CTAs -->
          <div class="flex items-center gap-2.5 pt-0.5">
            <button type="button" onclick="ftResetFullSwap()"
              class="px-4 py-3 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 text-zinc-300 text-xs font-bold transition">
              Restaurar
            </button>
            <button type="button" onclick="ftConfirmFullSwap()"
              class="flex-1 py-3 rounded-2xl bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:brightness-110 text-white text-sm font-extrabold shadow-[0_0_24px_rgba(139,92,246,0.32)] active:scale-[0.98] transition">
              Aplicar cambio
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
  }

  // ---------------- DECORADOR DE TARJETA DE EJERCICIO ----------------
  function hookCardBuilder() {
    const origBuild = window.buildExerciseCardElement;
    if (typeof origBuild !== 'function' || origBuild.__ftControlsHooked) return;

    window.buildExerciseCardElement = function (item) {
      const el = origBuild.apply(this, arguments);
      if (!el || !item) return el;

      const exName = item.isSuperset
        ? (item.title || 'Super Serie')
        : (typeof getActiveExerciseName === 'function' ? getActiveExerciseName(item) : item.name);

      // Oculta el swapper duplicado de la cabecera (se usa el botón Cambiar de la barra compacta)
      const swapBtn = el.querySelector('button[onclick^="toggleSwapper("]');
      if (swapBtn && !item.isSuperset) {
        swapBtn.classList.add('hidden');
      }

      // Barra de Controles Rápidos estilo Dark Kinetic Bento Dock
      // Mantiene [data-ft-controls-bar="1"] intacto para compatibilidad con ft-auth.js (botón Super Serie)
      if (!el.querySelector('[data-ft-controls-bar="1"]')) {
        const bar = document.createElement('div');
        bar.dataset.ftControlsBar = '1';
        bar.className =
          'flex flex-wrap items-center gap-1.5 mt-3 p-2 rounded-2xl bg-zinc-950/65 border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]';

        const swapPill = !item.isSuperset
          ? `<button type="button" onclick="ftOpenFullNippardSwap('${escAttr(item.id)}', '${escAttr(exName)}')"
               class="px-2.5 py-1.5 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border border-violet-400/35 hover:border-violet-400/60 text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition">
               <i class="ph ph-arrows-left-right text-xs text-violet-300"></i> Cambiar
             </button>`
          : '';

        bar.innerHTML = `
          ${swapPill}
          <button type="button" onclick="ftOpenMoveModal('${escAttr(item.id)}')"
            class="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/35 hover:border-cyan-400/60 text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition">
            <i class="ph ph-arrows-down-up text-xs text-cyan-300"></i> Mover
          </button>
          <button type="button" onclick="ftOpenRemoveModal('${escAttr(item.id)}', '${escAttr(exName)}')"
            class="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-400/35 hover:border-rose-400/60 text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition">
            <i class="ph ph-trash text-xs text-rose-300"></i> Sustraer
          </button>
        `;

        const headerRow = swapBtn?.parentElement?.parentElement || el.firstElementChild;
        if (headerRow && headerRow.parentNode) {
          headerRow.insertAdjacentElement('afterend', bar);
        } else {
          el.prepend(bar);
        }
      }

      // Banner de Solo Lectura estilo Dark Kinetic Status Box
      if (!isTodaySelected()) {
        const banner = document.createElement('div');
        banner.className =
          'mb-3 p-3 rounded-2xl bg-zinc-950/80 backdrop-blur-md border border-amber-400/35 shadow-[0_8px_24px_-10px_rgba(245,158,11,0.28)] flex items-center justify-between gap-2.5';
        banner.innerHTML = `
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
              <i class="ph ph-lock-simple text-sm text-amber-300"></i>
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0"></span>
                <span class="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-300">Solo lectura</span>
              </div>
              <p class="text-xs text-zinc-200 font-semibold truncate tabular-nums">
                Viendo ${escHtml(formatDateShort(getSelectedDate()))}
              </p>
            </div>
          </div>
          <button type="button" onclick="ftGoToToday()"
            class="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 text-zinc-950 text-[11px] font-extrabold shadow-[0_0_16px_rgba(251,191,36,0.3)] shrink-0 active:scale-95 transition">
            Ir a Hoy
          </button>
        `;
        el.prepend(banner);

        el.querySelectorAll('input, select').forEach((inp) => {
          inp.disabled = true;
          inp.classList.add('opacity-50', 'cursor-not-allowed');
        });

        el.querySelectorAll('button').forEach((btn) => {
          const oc = btn.getAttribute('onclick') || '';
          const allowInReadOnly =
            oc.includes('ftGoToToday') ||
            oc.includes('toggleGuide') ||
            oc.includes('openExerciseAnalyticsModal') ||
            oc.includes('ftOpenMoveModal') ||
            oc.includes('ftOpenRemoveModal') ||
            oc.includes('ftOpenFullNippardSwap') ||
            oc.includes('navigateExercise');

          if (!allowInReadOnly) {
            btn.disabled = true;
            btn.classList.add('opacity-40', 'pointer-events-none');
          }
        });
      }

      suppressPaymentAutofill(el);
      return el;
    };

    window.buildExerciseCardElement.__ftControlsHooked = true;
  }

  function init() {
    hookTemplateStorageSync();
    applyTodayGuards();
    hookCardBuilder();
    hookVersionLabelSync();
    updateDrawerVersionLabel();
    console.log(`[FitTracker] Controls ${CONTROLS_VERSION} activos`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();