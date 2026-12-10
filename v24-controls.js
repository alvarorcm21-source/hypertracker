/* =====================================================================
   FITTRACKER CONTROLS — v2.4.1
   1. Bloqueo de registro en fechas distintas a "Hoy"
   2. Swapper completo con toda la Guía Nippard (todos los músculos)
   3. Sustraer cualquier ejercicio del día (semanal o permanente)
   4. Mover ejercicios a cualquier puesto con desplazamiento en cadena
   5. Fix etiqueta de versión en consola + barra compacta sin aplastar títulos
===================================================================== */
(function () {
  'use strict';

  const CONTROLS_VERSION = 'v2.4.1';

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
      alert(msg);
    }
  }

  function getPid() {
    return typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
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

  function getCurrentDayInfo() {
    if (typeof window.getCurrentDayResolved === 'function') {
      const res = window.getCurrentDayResolved();
      if (res && res.dayInfo) return res.dayInfo;
    }
    return null;
  }

  function getItemsForCurrentDay() {
    const dayInfo = getCurrentDayInfo();
    if (!dayInfo || !dayInfo.templateId) return [];
    if (typeof window.getDayItemsByTemplate === 'function') {
      return window.getDayItemsByTemplate(getPid(), dayInfo.templateId).map(it => ({ ...it }));
    }
    return Array.isArray(dayInfo.items) ? dayInfo.items.map(it => ({ ...it })) : [];
  }

  function saveItemsForDay(templateId, newItems, onlyThisWeek) {
    const pid = getPid();
    const weekId = getWeek();

    if (onlyThisWeek) {
      const key = typeof profileKey === 'function' ? profileKey(pid, 'weeklyTemplateItems') : `ft_${pid}_weeklyTemplateItems`;
      const store = typeof safeRead === 'function' ? safeRead(key, {}) : JSON.parse(localStorage.getItem(key) || '{}');
      if (!store[weekId]) store[weekId] = {};
      store[weekId][templateId] = newItems;
      if (typeof safeWrite === 'function') safeWrite(key, store);
      else localStorage.setItem(key, JSON.stringify(store));
      if (typeof weeklyTemplateItems !== 'undefined') {
        if (!weeklyTemplateItems[weekId]) weeklyTemplateItems[weekId] = {};
        weeklyTemplateItems[weekId][templateId] = newItems;
      }
    } else {
      const key = typeof profileKey === 'function' ? profileKey(pid, 'templateItems') : `ft_${pid}_templateItems`;
      const store = typeof safeRead === 'function' ? safeRead(key, {}) : JSON.parse(localStorage.getItem(key) || '{}');
      store[templateId] = newItems;
      if (typeof safeWrite === 'function') safeWrite(key, store);
      else localStorage.setItem(key, JSON.stringify(store));
      if (typeof customTemplateItems !== 'undefined') {
        customTemplateItems[templateId] = newItems;
      }
    }

    if (typeof window.pushTemplatesToCloud === 'function') {
      window.pushTemplatesToCloud(pid);
    } else if (window.FitCloud && typeof window.FitCloud.syncOwnCloud === 'function') {
      window.FitCloud.syncOwnCloud(350);
    }
  }

  // ---------------- 0. FIX VERSIÓN EN CONSOLA LATERAL ----------------
  function updateDrawerVersionLabel() {
    const verEl = document.getElementById('fittracker-real-version');
    if (verEl) {
      verEl.textContent = `FitTracker ${CONTROLS_VERSION}`;
    }
  }

  function hookVersionLabelSync() {
    ['enterApp', 'adminSwitchViewingProfile', 'updateRoleAndDrawerUI', 'openConsoleDrawer'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftVerHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        updateDrawerVersionLabel();
        setTimeout(updateDrawerVersionLabel, 80);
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
    ['persistExerciseLog', 'ftUpdateSetField', 'updateSetData', 'addSet', 'removeSet', 'setSetTechnique'].forEach(guardTodayOnly);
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
      .map(m => `<option value="${escAttr(m)}" ${m === detected ? 'selected' : ''}>${escHtml(m)}</option>`)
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
      .map(opt => `<option value="${escAttr(opt.name)}" ${opt.name === currentName ? 'selected' : ''}>[${opt.tier || 'A'}-Tier] ${escHtml(opt.name)}</option>`)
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
    if (!dayInfo || !dayInfo.templateId) return;

    const items = getItemsForCurrentDay();
    if (items.length <= 1) {
      notify('Debe quedar al menos 1 ejercicio en el día', true);
      return;
    }

    const filtered = items.filter(it => it.id !== slotId);
    saveItemsForDay(dayInfo.templateId, filtered, onlyThisWeek);

    if (typeof currentExerciseIdx !== 'undefined') {
      currentExerciseIdx = Math.max(0, Math.min(currentExerciseIdx, filtered.length - 1));
    }

    window.ftCloseModal('ft-remove-modal');
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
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
    const fromIdx = items.findIndex(it => it.id === slotId);
    if (fromIdx === -1) return;

    const currentItem = items[fromIdx];
    const currentLabel = currentItem.isSuperset
      ? (currentItem.title || 'Super Serie')
      : (typeof getActiveExerciseName === 'function' ? getActiveExerciseName(currentItem) : currentItem.name);

    modal.dataset.fromIdx = String(fromIdx);
    if (nameEl) nameEl.innerText = currentLabel;
    if (posEl) posEl.innerText = `#${fromIdx + 1}`;
    if (weekCheck) weekCheck.checked = true;

    selectEl.innerHTML = items.map((it, idx) => {
      const label = it.isSuperset
        ? (it.title || 'Super Serie')
        : (typeof getActiveExerciseName === 'function' ? getActiveExerciseName(it) : it.name);
      const isSame = idx === fromIdx;
      return `<option value="${idx}" ${isSame ? 'selected' : ''}>Puesto #${idx + 1} — ${escHtml(label)}${isSame ? ' (actual)' : ''}</option>`;
    }).join('');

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
    if (!dayInfo || !dayInfo.templateId) return;

    const items = getItemsForCurrentDay();
    if (fromIdx < 0 || fromIdx >= items.length || toIdx < 0 || toIdx >= items.length) return;

    const [moved] = items.splice(fromIdx, 1);
    items.splice(toIdx, 0, moved);

    saveItemsForDay(dayInfo.templateId, items, onlyThisWeek);

    if (typeof currentExerciseIdx !== 'undefined') {
      currentExerciseIdx = Math.max(0, Math.min(fromIdx, items.length - 1));
    }

    const movedName = moved.isSuperset
      ? (moved.title || 'Super Serie')
      : (typeof getActiveExerciseName === 'function' ? getActiveExerciseName(moved) : moved.name);

    window.ftCloseModal('ft-move-modal');
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
    notify(`${movedName} movido al puesto #${toIdx + 1}${onlyThisWeek ? ' (esta semana)' : ''}`);
  };

  window.ftCloseModal = function (id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add('hidden');
    m.classList.remove('flex');
  };

  // ---------------- MODALES HTML INYECTADOS ----------------
  function ensureModals() {
    if (document.getElementById('ft-move-modal')) return;

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <!-- Modal: Mover Ejercicio -->
      <div id="ft-move-modal" class="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[90] hidden items-end sm:items-center justify-center p-4">
        <div class="bg-[#131c2e] w-full max-w-md rounded-3xl p-5 border border-slate-800 shadow-2xl space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-cyan-400">Reordenar Rutina</span>
              <h3 class="text-base font-extrabold text-white">Mover ejercicio</h3>
            </div>
            <button type="button" onclick="ftCloseModal('ft-move-modal')" class="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <div class="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
            Moviendo <strong id="ft-move-ex-name" class="text-white"></strong> (actualmente <span id="ft-move-current-pos" class="text-cyan-400 font-bold"></span>). Los demás ejercicios se desplazarán automáticamente.
          </div>

          <div>
            <label class="text-[11px] font-semibold text-slate-400 block mb-1.5">Mover al puesto:</label>
            <select id="ft-move-target-idx" class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white focus:border-cyan-500 outline-none"></select>
          </div>

          <label class="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <div>
              <span class="text-xs font-bold text-amber-300 block">Solo esta semana</span>
              <span class="text-[11px] text-slate-400">Desmárcalo para cambiar el orden permanente</span>
            </div>
            <input type="checkbox" id="ft-move-only-week" checked class="w-5 h-5 accent-amber-500 shrink-0">
          </label>

          <button type="button" onclick="ftConfirmMoveExercise()" class="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-bold shadow-lg active:scale-95 transition flex items-center justify-center gap-2">
            <i class="ph ph-arrows-down-up text-base"></i> Aplicar movimiento
          </button>
        </div>
      </div>

      <!-- Modal: Sustraer Ejercicio -->
      <div id="ft-remove-modal" class="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[90] hidden items-end sm:items-center justify-center p-4">
        <div class="bg-[#131c2e] w-full max-w-md rounded-3xl p-5 border border-slate-800 shadow-2xl space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-red-400">Quitar del día</span>
              <h3 class="text-base font-extrabold text-white">Sustraer ejercicio</h3>
            </div>
            <button type="button" onclick="ftCloseModal('ft-remove-modal')" class="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <p class="text-xs text-slate-300 leading-relaxed">
            ¿Quieres quitar <strong id="ft-remove-ex-name" class="text-white"></strong> de esta sesión? Tu historial previo en Analíticas no se borra.
          </p>

          <label class="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <div>
              <span class="text-xs font-bold text-amber-300 block">Solo esta semana</span>
              <span class="text-[11px] text-slate-400">Si lo desmarcas, se quitará de tu plantilla fija</span>
            </div>
            <input type="checkbox" id="ft-remove-only-week" checked class="w-5 h-5 accent-amber-500 shrink-0">
          </label>

          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="ftCloseModal('ft-remove-modal')" class="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">Cancelar</button>
            <button type="button" onclick="ftConfirmRemoveExercise()" class="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5">
              <i class="ph ph-trash"></i> Sustraer
            </button>
          </div>
        </div>
      </div>

      <!-- Modal: Swapper Completo Guía Nippard -->
      <div id="ft-full-swap-modal" class="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[90] hidden items-end sm:items-center justify-center p-4">
        <div class="bg-[#131c2e] w-full max-w-md rounded-3xl p-5 border border-slate-800 shadow-2xl space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-purple-400">Guía Nippard Completa</span>
              <h3 class="text-base font-extrabold text-white">Cambiar ejercicio</h3>
            </div>
            <button type="button" onclick="ftCloseModal('ft-full-swap-modal')" class="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <div class="text-xs text-slate-400">Actual: <strong id="ft-full-swap-current" class="text-white"></strong></div>

          <div class="space-y-3">
            <div>
              <label class="text-[11px] font-semibold text-slate-400 block mb-1.5">Grupo muscular</label>
              <select id="ft-full-swap-muscle" onchange="ftPopulateFullSwapExercises(this.value)" class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white focus:border-purple-500 outline-none"></select>
            </div>
            <div>
              <label class="text-[11px] font-semibold text-slate-400 block mb-1.5">Ejercicio (Guía Nippard)</label>
              <select id="ft-full-swap-ex" class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white focus:border-purple-500 outline-none"></select>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <button type="button" onclick="ftResetFullSwap()" class="px-3.5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold">Restaurar</button>
            <button type="button" onclick="ftConfirmFullSwap()" class="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-sm font-bold shadow-lg active:scale-95 transition">Aplicar cambio</button>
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

      // A) Redirigir el botón swapper original al modal completo de Guía Nippard (sin sumar ancho a la cabecera)
      const swapBtn = el.querySelector('button[onclick^="toggleSwapper("]');
      if (swapBtn && !item.isSuperset) {
        swapBtn.setAttribute('onclick', `ftOpenFullNippardSwap('${escAttr(item.id)}', '${escAttr(exName)}')`);
        swapBtn.title = 'Cambiar ejercicio (Guía Nippard completa)';
      }

      // B) Barra compacta debajo de la cabecera (evita aplastar el título del ejercicio en pantalla angosta)
      if (!el.querySelector('[data-ft-controls-bar="1"]')) {
        const bar = document.createElement('div');
        bar.dataset.ftControlsBar = '1';
        bar.className = 'flex flex-wrap items-center gap-1.5 mt-2.5 pt-2.5 border-t border-slate-800/70';

        const swapPill = !item.isSuperset
          ? `<button type="button" onclick="ftOpenFullNippardSwap('${escAttr(item.id)}', '${escAttr(exName)}')"
               class="px-2.5 py-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/30 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition">
               <i class="ph ph-arrows-left-right text-xs"></i> Cambiar
             </button>`
          : '';

        bar.innerHTML = `
          ${swapPill}
          <button type="button" onclick="ftOpenMoveModal('${escAttr(item.id)}')"
            class="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition">
            <i class="ph ph-arrows-down-up text-xs"></i> Mover
          </button>
          <button type="button" onclick="ftOpenRemoveModal('${escAttr(item.id)}', '${escAttr(exName)}')"
            class="px-2.5 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition">
            <i class="ph ph-trash text-xs"></i> Sustraer
          </button>
        `;

        const headerRow = swapBtn?.parentElement?.parentElement || el.firstElementChild;
        if (headerRow && headerRow.parentNode) {
          headerRow.insertAdjacentElement('afterend', bar);
        } else {
          el.prepend(bar);
        }
      }

      // C) Si NO es hoy: banner de solo lectura + deshabilitar inputs y botón guardar
      if (!isTodaySelected()) {
        const banner = document.createElement('div');
        banner.className = 'mb-3 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-2';
        banner.innerHTML = `
          <div class="flex items-center gap-2 text-xs text-amber-200 min-w-0">
            <i class="ph ph-lock-simple text-base text-amber-400 shrink-0"></i>
            <span class="truncate"><strong>Solo lectura</strong> · Viendo ${escHtml(formatDateShort(getSelectedDate()))}</span>
          </div>
          <button type="button" onclick="ftGoToToday()" class="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold shrink-0 active:scale-95 transition">
            Ir a Hoy
          </button>
        `;
        el.prepend(banner);

        el.querySelectorAll('input, select').forEach(inp => {
          inp.disabled = true;
          inp.classList.add('opacity-50', 'cursor-not-allowed');
        });

        el.querySelectorAll('button').forEach(btn => {
          const oc = btn.getAttribute('onclick') || '';
          const allowInReadOnly =
            oc.includes('ftGoToToday') ||
            oc.includes('toggleGuide') ||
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

      return el;
    };

    window.buildExerciseCardElement.__ftControlsHooked = true;
  }

  function init() {
    applyTodayGuards();
    hookCardBuilder();
    hookVersionLabelSync();
    updateDrawerVersionLabel();
    setTimeout(updateDrawerVersionLabel, 350);
    setTimeout(updateDrawerVersionLabel, 1200);
    console.log(`[FitTracker] Controls ${CONTROLS_VERSION} activos`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 60));
  } else {
    setTimeout(init, 60);
  }
})();
