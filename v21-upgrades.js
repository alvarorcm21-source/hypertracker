/* =====================================================================
   FITTRACKER UPGRADE MODULE — v2.2.0
   Incluye:
   - v2.1.0: Selector semanal, Por Zona + Antebrazo, Superseries semanales
   - v2.2.0:
     1) Fix definitivo de fechas locales (adiós bug 7-12)
     2) Modo Unilateral (Peso | Der. | Izq. | RIR) automático + toggle
     3) Bloque inmediato Myo-Reps (Peso | Comp. | Myo-R | RIR)
     4) Agregar ejercicio completo al día (+ quitar extra)
     5) Navegación táctil Swipe Izquierda / Derecha entre ejercicios
   ===================================================================== */
(function () {
  'use strict';

  const UPGRADE_VERSION = 'v2.2.0';

  // ===================================================================
  // 0. CONSTANTES: ZONAS, TÉCNICAS Y LISTA DE EJERCICIOS UNILATERALES
  // ===================================================================
  const BODY_ZONES = {
    'Brazos': ['Bíceps', 'Tríceps', 'Hombros', 'Antebrazo', 'Agarre y Core'],
    'Torso': ['Pectoral', 'Espalda', 'Abdominales'],
    'Piernas': ['Cuádriceps', 'Isquiosurales', 'Glúteos', 'Abductores', 'Aductores', 'Gemelos']
  };

  const FT_TECHS = {
    normal: { id: 'normal', label: 'Normal', badge: '', beyondFailure: false },
    partials: { id: 'partials', label: 'Parciales', badge: 'Parciales', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40', beyondFailure: true },
    dropset: { id: 'dropset', label: 'Drop Set', badge: 'Drop Set', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', beyondFailure: true },
    myo: { id: 'myo', label: 'Myo-Reps', badge: 'Myo-Reps', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', beyondFailure: true },
    eccentric: { id: 'eccentric', label: 'Excéntrica', badge: 'Excéntrica', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', beyondFailure: false }
  };

  const UNILATERAL_EXERCISES = new Set([
    'press inclinado con mancuernas',
    'press plano con mancuernas',
    'cruce de poleas sentado',
    'remo unilateral en polea (iliac row)',
    'remo con mancuerna a una mano',
    'elevaciones laterales',
    'elevaciones laterales en polea',
    'elevaciones posteriores en polea',
    'press de hombros con mancuernas sentado',
    'curl martillo',
    'curl de biceps inclinado',
    'curl bayesiano en polea',
    'curl concentrado',
    'extension katana en polea',
    'prensa de piernas / bulgara',
    'sentadilla bulgara (enfoque gluteo)',
    'zancadas caminando (lunges)',
    'patada de gluteo en polea',
    'step-ups altos con mancuerna',
    'abduccion de cadera en polea',
    'abduccion en polea con tobillera',
    'aduccion de cadera en polea',
    'aduccion en polea / copenhagen plank',
    'plancha copenhagen',
    'elevaciones de gemelos a una pierna',
    'paseo de la maleta (unilateral)'
  ]);

  let ftSelectedWeekId = null;
  let ftWeeklyTemplateItems = {};
  let ftUnilateralPrefs = {};
  let ftOpenTechRows = {};
  let ftPendingEnrichLog = null;
  let ftZoneChartInstance = null;

  // ===================================================================
  // 1. HELPERS SEGUROS Y MOTOR DE FECHAS 100% LOCAL (FIX BUG 7-12)
  // ===================================================================
  function norm(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escAttr(str) {
    return String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
  }

  function formatLocalYMD(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseLocalYMD(ymdStr) {
    const parts = String(ymdStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
    }
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }

  function getTodayLocalStr() {
    const now = new Date();
    return formatLocalYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0));
  }

  function getCurrentMondayYMD() {
    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
    const dow = base.getDay(); // 0=Dom, 1=Lun ... 6=Sáb
    const diff = dow === 0 ? -6 : 1 - dow;
    base.setDate(base.getDate() + diff);
    return formatLocalYMD(base);
  }

  function getDateForDayInWeek(weekId, dayIndex) {
    const monday = parseLocalYMD(weekId);
    const offset = dayIndex === 0 ? 6 : dayIndex - 1; // Lun=0, Mar=1, Mié=2, Jue=3, Vie=4, Sáb=5, Dom=6
    monday.setDate(monday.getDate() + offset);
    return formatLocalYMD(monday);
  }

  function shiftWeekYMD(weekId, deltaWeeks) {
    const dt = parseLocalYMD(weekId);
    dt.setDate(dt.getDate() + deltaWeeks * 7);
    return formatLocalYMD(dt);
  }

  function formatWeekRangeEs(weekId) {
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const start = parseLocalYMD(weekId);
    const end = parseLocalYMD(weekId);
    end.setDate(end.getDate() + 6);
    const s = `${String(start.getDate()).padStart(2, '0')} ${months[start.getMonth()]}`;
    const e = `${String(end.getDate()).padStart(2, '0')} ${months[end.getMonth()]}`;
    return `${s} – ${e}`;
  }

  function getSelectedWeek() {
    if (!ftSelectedWeekId) ftSelectedWeekId = getCurrentMondayYMD();
    return ftSelectedWeekId;
  }

  function readLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeLS(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      console.error('[FitTracker v2.2] Error guardando localStorage:', e);
    }
  }

  function pKey(pid, suffix) {
    if (typeof profileKey === 'function') return profileKey(pid, suffix);
    return `fittracker::${pid}::${suffix}`;
  }

  function getViewingPid() {
    return typeof viewingProfileId !== 'undefined' && viewingProfileId ? viewingProfileId : 'alvaro';
  }

  function isAdmin() {
    return typeof isAdminSession !== 'undefined' && Boolean(isAdminSession);
  }

  function notify(msg, isError = false) {
    if (typeof showToast === 'function') showToast(msg, isError);
    else console.log(msg);
  }

  // Sobrescribir helpers globales de fecha para eliminar cualquier cálculo desfasado
  window.getTodayStr = getTodayLocalStr;
  window.getCurrentWeekId = getCurrentMondayYMD;
  window.getSelectedWeekId = getSelectedWeek;
  window.shiftWeekId = shiftWeekYMD;
  window.getDateForDayInWeek = getDateForDayInWeek;
  window.formatWeekRange = formatWeekRangeEs;

  // ===================================================================
  // 2. ACTUALIZAR BASE DE EJERCICIOS (ANTEBRAZO + DETECCIÓN UNILATERAL)
  // ===================================================================
  function ensureExtraExercisesInDB() {
    if (typeof nippardExerciseDB === 'undefined') return;
    if (!nippardExerciseDB['Antebrazo']) {
      nippardExerciseDB['Antebrazo'] = [
        { name: 'Curl de Muñeca en Polea / Barra', tier: 'S', cue: 'Flexión completa de muñeca controlando el estiramiento en los dedos' },
        { name: 'Curl Inverso con Barra EZ', tier: 'A', cue: 'Enfoque directo en braquiorradial y extensores del antebrazo' }
      ];
    }
  }

  function loadUpgradeProfileState(pid) {
    ftWeeklyTemplateItems = readLS(pKey(pid, 'weeklyTemplateItems'), {});
    ftUnilateralPrefs = readLS(pKey(pid, 'unilateralPrefs'), {});
    ftOpenTechRows = {};
  }

  function isUnilateralExercise(exerciseName) {
    const key = norm(exerciseName);
    if (typeof ftUnilateralPrefs[key] === 'boolean') return ftUnilateralPrefs[key];
    if (UNILATERAL_EXERCISES.has(key)) return true;
    return key.includes('unilateral') || key.includes('una mano') || key.includes('una pierna') || key.includes('bulgara');
  }
  window.isUnilateralExercise = isUnilateralExercise;

  window.ftToggleUnilateral = function (slotKey, exerciseName) {
    const pid = getViewingPid();
    const normEx = norm(exerciseName);
    const next = !isUnilateralExercise(exerciseName);
    ftUnilateralPrefs[normEx] = next;
    writeLS(pKey(pid, 'unilateralPrefs'), ftUnilateralPrefs);

    if (typeof activeExerciseInputs !== 'undefined' && Array.isArray(activeExerciseInputs[slotKey])) {
      activeExerciseInputs[slotKey].forEach(s => {
        s.unilateral = next;
        if (next) {
          const base = s.reps !== '' && s.reps !== undefined ? s.reps : '';
          if (s.repsR === '' || s.repsR === undefined) s.repsR = base;
          if (s.repsL === '' || s.repsL === undefined) s.repsL = base;
        } else {
          if (s.reps === '' || s.reps === undefined) {
            s.reps = s.repsR || s.repsL || '';
          }
        }
      });
    }
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    notify(next ? `${exerciseName}: modo Der. / Izq. activado` : `${exerciseName}: modo bilateral`);
  };

  function calcSetVolume(set) {
    const w = parseFloat(set?.weight) || 0;
    if (set?.unilateral) {
      const totalReps =
        (parseInt(set.repsR, 10) || 0) +
        (parseInt(set.repsL, 10) || 0) +
        (parseInt(set.myoRepsR, 10) || 0) +
        (parseInt(set.myoRepsL, 10) || 0);
      return w > 0 ? w * totalReps : totalReps;
    }
    const totalReps = (parseInt(set?.reps, 10) || 0) + (parseInt(set?.myoReps, 10) || 0);
    return w > 0 ? w * totalReps : totalReps;
  }
  window.getSetVolume = calcSetVolume;

  // ===================================================================
  // 3. INYECCIÓN DE UI (BARRAS SEMANALES, POR ZONA Y MODAL + EJERCICIO)
  // ===================================================================
  function injectUIElements() {
    // 3.1. Barra de semanas en Rutina (#fixed-days-bar)
    const fixedBar = document.getElementById('fixed-days-bar');
    if (fixedBar && !document.getElementById('routine-week-label')) {
      const weekBar = document.createElement('div');
      weekBar.className = 'max-w-2xl mx-auto flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-2 py-1 mb-2';
      weekBar.innerHTML = `
        <button type="button" onclick="changeSelectedWeek(-1)" class="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center active:scale-95 transition">
          <i class="ph ph-caret-left font-bold"></i>
        </button>
        <div class="flex items-center gap-2 min-w-0">
          <span id="routine-week-label" class="text-xs font-extrabold text-white truncate">Semana actual</span>
          <button type="button" id="routine-week-today-btn" onclick="jumpToCurrentWeek()" class="hidden px-2 py-0.5 rounded-md bg-blue-600/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold">
            Hoy
          </button>
        </div>
        <button type="button" onclick="changeSelectedWeek(1)" class="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center active:scale-95 transition">
          <i class="ph ph-caret-right font-bold"></i>
        </button>
      `;
      fixedBar.insertBefore(weekBar, fixedBar.firstChild);
    }

    // 3.2. Barra de semanas en "Cambio de días" (#view-schedule)
    const schedView = document.getElementById('view-schedule');
    if (schedView && !document.getElementById('schedule-week-range')) {
      const sBar = document.createElement('div');
      sBar.className = 'flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-2';
      sBar.innerHTML = `
        <button type="button" onclick="changeSelectedWeek(-1)" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 active:scale-95 transition">
          <i class="ph ph-caret-left font-bold"></i> Ant
        </button>
        <div class="text-center min-w-0">
          <span id="schedule-week-range" class="text-xs sm:text-sm font-extrabold text-white block truncate">Semana actual</span>
          <button type="button" id="schedule-week-today-btn" onclick="jumpToCurrentWeek()" class="hidden mt-0.5 text-[10px] font-bold text-cyan-400 underline">
            Volver a semana actual
          </button>
        </div>
        <button type="button" onclick="changeSelectedWeek(1)" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 active:scale-95 transition">
          Sig <i class="ph ph-caret-right font-bold"></i>
        </button>
      `;
      const firstHeader = schedView.firstElementChild;
      if (firstHeader && firstHeader.nextSibling) {
        schedView.insertBefore(sBar, firstHeader.nextSibling);
      } else {
        schedView.prepend(sBar);
      }
    }

    // 3.3. Botón y selector "Por Zona" en Analíticas
    const modeMuscleBtn = document.getElementById('analytics-mode-muscle');
    if (modeMuscleBtn && !document.getElementById('analytics-mode-zone')) {
      const grid = modeMuscleBtn.parentElement;
      if (grid) {
        grid.classList.remove('grid-cols-2');
        grid.classList.add('grid-cols-3');
        const zoneBtn = document.createElement('button');
        zoneBtn.id = 'analytics-mode-zone';
        zoneBtn.setAttribute('onclick', "setAnalyticsMode('zone')");
        zoneBtn.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white';
        zoneBtn.innerHTML = `<i class="ph ph-person text-sm sm:text-base"></i> Por Zona`;
        grid.appendChild(zoneBtn);
      }
    }

    const muscleBox = document.getElementById('analytics-muscle-selector-box');
    if (muscleBox && !document.getElementById('analytics-zone-selector-box')) {
      const zoneBox = document.createElement('div');
      zoneBox.id = 'analytics-zone-selector-box';
      zoneBox.className = 'hidden flex-col gap-3';
      zoneBox.innerHTML = `
        <div class="relative">
          <select id="chart-zone-select" onchange="updateAnalyticsTab()" class="w-full bg-slate-900 text-white rounded-2xl px-4 py-3.5 font-semibold appearance-none border border-slate-700/80 outline-none focus:border-purple-500 text-sm">
            <option value="Brazos">Brazos (Bíceps, Tríceps, Hombros, Antebrazo)</option>
            <option value="Torso">Torso (Pectoral, Espalda, Abdominales)</option>
            <option value="Piernas">Piernas (Cuádriceps, Isquios, Glúteos, Gemelos)</option>
          </select>
          <i class="ph ph-caret-down absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
        </div>
      `;
      muscleBox.insertAdjacentElement('afterend', zoneBox);
    }

    // 3.4. Check "Solo esta semana" en Modal de Super Serie
    const combineModal = document.getElementById('combine-modal');
    if (combineModal && !document.getElementById('combine-only-week')) {
      const confirmBtn = combineModal.querySelector('button[onclick*="confirmCombineExercises"]');
      if (confirmBtn) {
        const lbl = document.createElement('label');
        lbl.className = 'flex items-center justify-between gap-3 cursor-pointer p-3 rounded-xl bg-amber-500/10 border border-amber-500/30';
        lbl.innerHTML = `
          <div>
            <span class="text-xs font-bold text-amber-300 block">Aplicar solo esta semana</span>
            <span class="text-[11px] text-slate-400">Las semanas siguientes mantienen tu rutina normal</span>
          </div>
          <input type="checkbox" id="combine-only-week" class="w-5 h-5 accent-amber-500 shrink-0">
        `;
        confirmBtn.parentElement.insertBefore(lbl, confirmBtn);
      }
    }

    // 3.5. Modal: Agregar Ejercicio Completo al Día
    if (!document.getElementById('add-exercise-modal')) {
      const modal = document.createElement('div');
      modal.id = 'add-exercise-modal';
      modal.className = 'fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[85] hidden items-end sm:items-center justify-center p-4';
      modal.innerHTML = `
        <div class="bg-[#131c2e] w-full max-w-md rounded-3xl p-5 border border-slate-800 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Ejercicio Extra</span>
              <h3 class="text-lg font-extrabold text-white">Agregar ejercicio al día</h3>
            </div>
            <button type="button" onclick="closeAddExerciseModal()" class="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <div class="space-y-3">
            <div>
              <label class="text-[11px] font-semibold text-slate-400 block mb-1.5">Grupo muscular</label>
              <select id="add-ex-muscle" onchange="populateAddExerciseOptions()" class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white focus:border-emerald-500 outline-none"></select>
            </div>

            <div>
              <label class="text-[11px] font-semibold text-slate-400 block mb-1.5">Ejercicio (Guía Nippard)</label>
              <select id="add-ex-select" class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white focus:border-emerald-500 outline-none"></select>
            </div>

            <div>
              <label class="text-[11px] font-semibold text-slate-400 block mb-1.5">O escribe uno personalizado (opcional)</label>
              <input type="text" id="add-ex-custom" placeholder="Ej: Curl Zottman con mancuernas" class="w-full text-sm font-semibold rounded-xl px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white focus:border-emerald-500 outline-none">
            </div>

            <label class="flex items-center justify-between gap-3 cursor-pointer p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
              <div>
                <span class="text-xs font-bold text-amber-300 block">Solo esta semana</span>
                <span class="text-[11px] text-slate-400">Si lo desmarcas, quedará fijo en esta rutina</span>
              </div>
              <input type="checkbox" id="add-ex-only-week" checked class="w-5 h-5 accent-amber-500 shrink-0">
            </label>

            <label id="add-ex-sync-ariel-wrap" class="hidden items-center justify-between gap-3 cursor-pointer p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
              <div>
                <span class="text-xs font-bold text-emerald-300 block">Agregar también a Ariel</span>
                <span class="text-[11px] text-slate-400">Déjalo desmarcado si cada uno hará un extra distinto</span>
              </div>
              <input type="checkbox" id="add-ex-sync-ariel" class="w-5 h-5 accent-emerald-500 shrink-0">
            </label>
          </div>

          <button type="button" onclick="confirmAddExtraExercise()" class="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-sm font-bold shadow-lg active:scale-95 transition flex justify-center items-center gap-2">
            <i class="ph ph-plus-circle text-lg"></i> Añadir a la rutina
          </button>
        </div>
      `;
      document.body.appendChild(modal);
    }

    // 3.6. Indicación sutil de swipe en el stepper
    const stepper = document.getElementById('exercise-stepper');
    if (stepper && !document.getElementById('ft-swipe-hint')) {
      const hint = document.createElement('p');
      hint.id = 'ft-swipe-hint';
      hint.className = 'text-[10px] text-slate-500 text-center flex items-center justify-center gap-1 pt-0.5';
      hint.innerHTML = `<i class="ph ph-hand-swipe-left text-xs text-slate-400"></i> Desliza a izquierda o derecha para cambiar de ejercicio`;
      stepper.appendChild(hint);
    }

    // 3.7. Etiqueta de versión en consola lateral
    document.querySelectorAll('*').forEach(el => {
      if (el.children.length === 0 && /FitTracker\s*v\d+\.\d+\.\d+/i.test(el.textContent || '')) {
        el.textContent = el.textContent.replace(/FitTracker\s*v\d+\.\d+\.\d+/i, `FitTracker ${UPGRADE_VERSION}`);
      }
    });
  }

  // ===================================================================
  // 4. SEMANAS, SELECTOR DE DÍAS Y PLANIFICADOR (SIN BUG 7-12)
  // ===================================================================
  function updateWeekSelectorBars() {
    const wId = getSelectedWeek();
    const isCurrent = wId === getCurrentMondayYMD();
    const rangeText = `${formatWeekRangeEs(wId)}${isCurrent ? ' (Actual)' : ''}`;

    const rLbl = document.getElementById('routine-week-label');
    const rBtn = document.getElementById('routine-week-today-btn');
    const sLbl = document.getElementById('schedule-week-range');
    const sBtn = document.getElementById('schedule-week-today-btn');

    if (rLbl) rLbl.innerText = rangeText;
    if (rBtn) rBtn.classList.toggle('hidden', isCurrent);
    if (sLbl) sLbl.innerText = rangeText;
    if (sBtn) sBtn.classList.toggle('hidden', isCurrent);
  }
  window.updateWeekSelectorBars = updateWeekSelectorBars;

  window.changeSelectedWeek = function (deltaWeeks) {
    ftSelectedWeekId = shiftWeekYMD(getSelectedWeek(), deltaWeeks);
    updateWeekSelectorBars();
    if (typeof currentConsoleSection !== 'undefined' && currentConsoleSection === 'schedule') {
      if (typeof initScheduleDraft === 'function') initScheduleDraft();
      if (typeof renderScheduleView === 'function') renderScheduleView();
    } else {
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof selectDay === 'function') selectDay(activeDayIndex);
    }
  };

  window.jumpToCurrentWeek = function () {
    ftSelectedWeekId = getCurrentMondayYMD();
    const realTodayIdx = new Date().getDay();
    if (typeof activeDayIndex !== 'undefined') activeDayIndex = realTodayIdx;
    updateWeekSelectorBars();
    if (typeof currentConsoleSection !== 'undefined' && currentConsoleSection === 'schedule') {
      if (typeof initScheduleDraft === 'function') initScheduleDraft();
      if (typeof renderScheduleView === 'function') renderScheduleView();
    } else {
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof selectDay === 'function') selectDay(realTodayIdx);
    }
  };

  // Sobrescribir resolución semanal usando siempre la semana seleccionada
  const origGetEffectiveMap = window.getEffectiveActiveDaysMap;
  window.getEffectiveActiveDaysMap = function (pid, weekId) {
    const targetWeek = weekId || getSelectedWeek();
    const weeklyOverrides = readLS(pKey(pid, 'weeklySchedule'), {});
    if (weeklyOverrides[targetWeek]) {
      return { map: weeklyOverrides[targetWeek], isCustomWeek: true };
    }
    const perm = readLS(pKey(pid, 'permSchedule'), null);
    if (perm) {
      return { map: perm, isCustomWeek: false };
    }
    if (typeof getBaseActiveDaysMap === 'function') {
      return { map: getBaseActiveDaysMap(pid), isCustomWeek: false };
    }
    if (typeof origGetEffectiveMap === 'function') {
      return origGetEffectiveMap(pid, targetWeek);
    }
    return { map: { 1: true, 2: true, 3: true, 4: false, 5: true, 6: true, 0: false }, isCustomWeek: false };
  };

  // Sobrescribir renderDaySelector con fechas DD/MM exactas e indicador "HOY" real
  window.renderDaySelector = function () {
    const container = document.getElementById('days-container');
    if (!container || typeof resolveWeekSchedule !== 'function') return;

    const pid = getViewingPid();
    const weekId = getSelectedWeek();
    const todayStr = getTodayLocalStr();
    const { days } = resolveWeekSchedule(pid, weekId);

    updateWeekSelectorBars();
    container.innerHTML = '';

    const ordered = [1, 2, 3, 4, 5, 6, 0];
    const shortLabels = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 0: 'D' };
    const logs = typeof trainingLogs !== 'undefined' ? trainingLogs : [];

    ordered.forEach(dIndex => {
      const dayObj = days.find(d => d.dayIndex === dIndex);
      const dayDateStr = getDateForDayInWeek(weekId, dIndex);
      const [, mm, dd] = dayDateStr.split('-');
      const isToday = dayDateStr === todayStr;
      const isSelected = typeof activeDayIndex !== 'undefined' && activeDayIndex === dIndex;
      const isRest = !dayObj || !dayObj.templateId;
      const hasLogsOnDate = logs.some(l => l.date === dayDateStr);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.onclick = () => {
        if (typeof selectDay === 'function') selectDay(dIndex);
      };

      const baseCls = isSelected
        ? 'bg-blue-600 text-white border-blue-400 shadow-lg shadow-blue-600/25 scale-[1.02]'
        : isToday
          ? 'bg-slate-800/95 text-cyan-200 border-cyan-400/60'
          : isRest
            ? 'bg-slate-900/50 text-slate-500 border-slate-800/70 hover:bg-slate-800/60'
            : 'bg-slate-900/90 text-slate-300 border-slate-800 hover:bg-slate-800';

      btn.className = `min-w-[50px] sm:min-w-[58px] py-1.5 px-2 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 snap-center ${baseCls}`;

      const dotColor = hasLogsOnDate
        ? 'bg-emerald-400'
        : isRest
          ? 'bg-slate-600'
          : isSelected
            ? 'bg-white'
            : 'bg-blue-400/70';

      btn.innerHTML = `
        <span class="text-[11px] font-extrabold leading-none">${shortLabels[dIndex]}</span>
        <span class="text-[10px] font-semibold leading-none ${isSelected ? 'text-blue-100' : 'text-slate-400'}">${dd}/${mm}</span>
        ${isToday
          ? `<span class="text-[8px] font-black uppercase tracking-wider px-1.5 py-[1px] rounded bg-cyan-400/20 text-cyan-200 border border-cyan-400/40 leading-tight mt-0.5">HOY</span>`
          : `<span class="w-1.5 h-1.5 rounded-full mt-0.5 ${dotColor}"></span>`
        }
      `;
      container.appendChild(btn);
    });
  };

  // Envolver renderScheduleView y saveScheduleChanges para respetar semana seleccionada
  const origRenderScheduleView = window.renderScheduleView;
  if (typeof origRenderScheduleView === 'function') {
    window.renderScheduleView = function () {
      const res = origRenderScheduleView.apply(this, arguments);
      updateWeekSelectorBars();
      const lbl = document.getElementById('schedule-week-label');
      if (lbl && typeof USER_PROFILES !== 'undefined') {
        const prof = USER_PROFILES[getViewingPid()] || { name: getViewingPid() };
        lbl.innerText = `Perfil: ${prof.name} · Semana ${formatWeekRangeEs(getSelectedWeek())}`;
      }
      return res;
    };
  }

  // ===================================================================
  // 5. PLANTILLAS SEMANALES + AGREGAR / QUITAR EJERCICIO COMPLETO
  // ===================================================================
  const origGetDayItemsByTemplate = window.getDayItemsByTemplate;
  window.getDayItemsByTemplate = function (pid, templateId) {
    if (!templateId) return [];
    const weekId = getSelectedWeek();
    const wStore = pid === getViewingPid()
      ? ftWeeklyTemplateItems
      : readLS(pKey(pid, 'weeklyTemplateItems'), {});
    if (wStore[weekId] && Array.isArray(wStore[weekId][templateId])) {
      return JSON.parse(JSON.stringify(wStore[weekId][templateId]));
    }
    if (typeof origGetDayItemsByTemplate === 'function') {
      return origGetDayItemsByTemplate(pid, templateId);
    }
    return [];
  };

  function saveTemplateItemsForScope(pid, templateId, items, onlyThisWeek) {
    const weekId = getSelectedWeek();
    if (onlyThisWeek) {
      const store = pid === getViewingPid()
        ? ftWeeklyTemplateItems
        : readLS(pKey(pid, 'weeklyTemplateItems'), {});
      if (!store[weekId]) store[weekId] = {};
      store[weekId][templateId] = items;
      writeLS(pKey(pid, 'weeklyTemplateItems'), store);
      if (pid === getViewingPid()) ftWeeklyTemplateItems = store;
    } else {
      const store = pid === getViewingPid() && typeof customTemplateItems !== 'undefined'
        ? customTemplateItems
        : readLS(pKey(pid, 'templateItems'), {});
      store[templateId] = items;
      writeLS(pKey(pid, 'templateItems'), store);
      if (pid === getViewingPid() && typeof customTemplateItems !== 'undefined') {
        customTemplateItems[templateId] = items;
      }
    }
  }

  // Agregar botón "+ Ejercicio" a las acciones del día
  const origRenderHeaderActions = window.renderRoutineHeaderActions;
  window.renderRoutineHeaderActions = function (dayInfo, items) {
    if (typeof origRenderHeaderActions === 'function') {
      origRenderHeaderActions.apply(this, arguments);
    }
    const actionsEl = document.getElementById('routine-actions');
    if (!actionsEl || !dayInfo || !dayInfo.templateId) return;

    if (!actionsEl.querySelector('[data-ft-add-ex="1"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.ftAddEx = '1';
      btn.setAttribute('onclick', 'openAddExerciseModal()');
      btn.className = 'px-2.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/35 text-xs font-bold flex items-center gap-1 active:scale-95 transition';
      btn.innerHTML = `<i class="ph ph-plus-circle text-sm"></i> Ejercicio`;
      actionsEl.insertBefore(btn, actionsEl.firstChild);
    }
  };

  window.openAddExerciseModal = function () {
    if (typeof getCurrentDayResolved !== 'function') return;
    const { dayInfo } = getCurrentDayResolved();
    if (!dayInfo || !dayInfo.templateId) {
      notify('No puedes agregar ejercicios en un día de descanso', true);
      return;
    }

    ensureExtraExercisesInDB();
    const muscleSel = document.getElementById('add-ex-muscle');
    if (muscleSel && typeof nippardExerciseDB !== 'undefined') {
      muscleSel.innerHTML = Object.keys(nippardExerciseDB)
        .map(m => `<option value="${escAttr(m)}">${escHtml(m)}</option>`)
        .join('');
    }
    window.populateAddExerciseOptions();

    const customInput = document.getElementById('add-ex-custom');
    if (customInput) customInput.value = '';

    const onlyWeek = document.getElementById('add-ex-only-week');
    if (onlyWeek) onlyWeek.checked = true;

    const syncWrap = document.getElementById('add-ex-sync-ariel-wrap');
    const syncCheck = document.getElementById('add-ex-sync-ariel');
    if (syncWrap && syncCheck) {
      const showSync = isAdmin() && getViewingPid() === 'alvaro';
      syncWrap.classList.toggle('hidden', !showSync);
      syncWrap.classList.toggle('flex', showSync);
      syncCheck.checked = false;
    }

    const modal = document.getElementById('add-exercise-modal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.closeAddExerciseModal = function () {
    const modal = document.getElementById('add-exercise-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.populateAddExerciseOptions = function () {
    const muscle = document.getElementById('add-ex-muscle')?.value;
    const list = (typeof nippardExerciseDB !== 'undefined' && nippardExerciseDB[muscle]) || [];
    const sel = document.getElementById('add-ex-select');
    if (sel) {
      sel.innerHTML = list
        .map(ex => `<option value="${escAttr(ex.name)}">[${ex.tier || 'A'}-Tier] ${escHtml(ex.name)}</option>`)
        .join('');
    }
  };

  window.confirmAddExtraExercise = function () {
    if (typeof getCurrentDayResolved !== 'function') return;
    const { dayInfo } = getCurrentDayResolved();
    if (!dayInfo || !dayInfo.templateId) return;

    const muscle = document.getElementById('add-ex-muscle')?.value || 'Bíceps';
    const customName = (document.getElementById('add-ex-custom')?.value || '').trim();
    const exerciseName = customName || document.getElementById('add-ex-select')?.value || '';
    if (!exerciseName) return;

    const onlyThisWeek = Boolean(document.getElementById('add-ex-only-week')?.checked);
    const syncAriel = isAdmin() && getViewingPid() === 'alvaro' &&
      Boolean(document.getElementById('add-ex-sync-ariel')?.checked);

    const pid = getViewingPid();
    const newSlot = {
      id: `extra-${Date.now()}`,
      muscle,
      name: exerciseName,
      isExtra: true
    };

    const items = window.getDayItemsByTemplate(pid, dayInfo.templateId);
    items.push(newSlot);
    saveTemplateItemsForScope(pid, dayInfo.templateId, items, onlyThisWeek);

    if (syncAriel && typeof resolveWeekSchedule === 'function') {
      const arielDay = resolveWeekSchedule('ariel', getSelectedWeek()).days.find(d => d.dayIndex === activeDayIndex);
      if (arielDay && arielDay.templateId) {
        const arielItems = window.getDayItemsByTemplate('ariel', arielDay.templateId);
        arielItems.push({ ...newSlot, id: `extra-ari-${Date.now()}` });
        saveTemplateItemsForScope('ariel', arielDay.templateId, arielItems, onlyThisWeek);
      }
    }

    window.closeAddExerciseModal();
    if (typeof currentExerciseIdx !== 'undefined') currentExerciseIdx = items.length - 1;
    if (typeof showCompletedScreen !== 'undefined') showCompletedScreen = false;
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();

    notify(`Agregado: ${exerciseName}${onlyThisWeek ? ' (solo esta semana)' : ''}`);
  };

  window.removeExtraExercise = function (slotId) {
    if (typeof getCurrentDayResolved !== 'function') return;
    const { dayInfo } = getCurrentDayResolved();
    if (!dayInfo || !dayInfo.templateId) return;

    const pid = getViewingPid();
    const weekId = getSelectedWeek();
    const isWeekly = Boolean(ftWeeklyTemplateItems[weekId]?.[dayInfo.templateId]);
    const items = window.getDayItemsByTemplate(pid, dayInfo.templateId).filter(it => it.id !== slotId);

    saveTemplateItemsForScope(pid, dayInfo.templateId, items, isWeekly);
    if (typeof currentExerciseIdx !== 'undefined') {
      currentExerciseIdx = Math.max(0, Math.min(currentExerciseIdx, items.length - 1));
    }
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    notify('Ejercicio extra eliminado');
  };

  // Envolver confirmCombineExercises para respetar check "Aplicar solo esta semana"
  const origConfirmCombine = window.confirmCombineExercises;
  if (typeof origConfirmCombine === 'function') {
    window.confirmCombineExercises = function () {
      const onlyWeek = Boolean(document.getElementById('combine-only-week')?.checked);
      if (!onlyWeek) {
        return origConfirmCombine.apply(this, arguments);
      }
      // Guardar snapshot temporal de customTemplateItems para redirigir a weeklyTemplateItems
      const pid = getViewingPid();
      const { dayInfo } = getCurrentDayResolved();
      const tplId = dayInfo?.templateId;
      const prevPerm = tplId ? JSON.parse(JSON.stringify(readLS(pKey(pid, 'templateItems'), {}))) : null;

      const res = origConfirmCombine.apply(this, arguments);

      if (tplId) {
        const afterPerm = readLS(pKey(pid, 'templateItems'), {});
        if (afterPerm[tplId]) {
          saveTemplateItemsForScope(pid, tplId, afterPerm[tplId], true);
          writeLS(pKey(pid, 'templateItems'), prevPerm);
          if (typeof customTemplateItems !== 'undefined') {
            if (prevPerm[tplId]) customTemplateItems[tplId] = prevPerm[tplId];
            else delete customTemplateItems[tplId];
          }
          if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
          notify('Super serie aplicada solo esta semana');
        }
      }
      return res;
    };
  }

  // ===================================================================
  // 6. SERIES UNILATERALES (Der./Izq.) + MYO-REPS INMEDIATO (Comp./Myo-R)
  // ===================================================================
  function normalizeSetObj(rawSet, uniDefault) {
    const isUni = typeof rawSet.unilateral === 'boolean' ? rawSet.unilateral : uniDefault;
    return {
      weight: rawSet.weight ?? '',
      reps: rawSet.reps ?? '',
      repsR: rawSet.repsR ?? (isUni && rawSet.reps !== '' && rawSet.reps !== undefined ? rawSet.reps : ''),
      repsL: rawSet.repsL ?? (isUni && rawSet.reps !== '' && rawSet.reps !== undefined ? rawSet.reps : ''),
      myoReps: rawSet.myoReps ?? '',
      myoRepsR: rawSet.myoRepsR ?? '',
      myoRepsL: rawSet.myoRepsL ?? '',
      unilateral: isUni,
      rir: rawSet.rir ?? '2',
      technique: rawSet.technique || 'normal',
      techNote: rawSet.techNote || '',
      done: Boolean(rawSet.done)
    };
  }

  // Envolver ensureSlotInputs para hidratar repsR, repsL y myoReps
  const origEnsureSlotInputs = window.ensureSlotInputs;
  window.ensureSlotInputs = function (slotId, exerciseName) {
    const key = `${slotId}::${exerciseName}`;
    const alreadyExists = typeof activeExerciseInputs !== 'undefined' && Boolean(activeExerciseInputs[key]);
    const arr = typeof origEnsureSlotInputs === 'function'
      ? origEnsureSlotInputs.apply(this, arguments)
      : [];

    if (!Array.isArray(arr)) return arr;
    const uni = isUnilateralExercise(exerciseName);

    if (!alreadyExists) {
      const todayStr = getTodayLocalStr();
      const logToday = typeof findTodayLogForSlot === 'function'
        ? findTodayLogForSlot(slotId, exerciseName, todayStr)
        : null;

      arr.forEach((s, idx) => {
        const savedSet = logToday?.sets?.[idx];
        if (savedSet) {
          const normS = normalizeSetObj({ ...savedSet, done: true }, uni);
          Object.assign(s, normS);
        } else {
          s.unilateral = uni;
          if (s.repsR === undefined) s.repsR = '';
          if (s.repsL === undefined) s.repsL = '';
          if (s.myoReps === undefined) s.myoReps = '';
          if (s.myoRepsR === undefined) s.myoRepsR = '';
          if (s.myoRepsL === undefined) s.myoRepsL = '';
        }
      });
    } else {
      arr.forEach(s => {
        if (s.repsR === undefined) s.repsR = '';
        if (s.repsL === undefined) s.repsL = '';
        if (s.myoReps === undefined) s.myoReps = '';
        if (s.myoRepsR === undefined) s.myoRepsR = '';
        if (s.myoRepsL === undefined) s.myoRepsL = '';
      });
    }
    return arr;
  };

  window.ftUpdateSetField = function (key, sIdx, field, value) {
    if (typeof activeExerciseInputs === 'undefined' || !activeExerciseInputs[key]?.[sIdx]) return;
    const s = activeExerciseInputs[key][sIdx];
    s[field] = value;

    if (field === 'repsR' || field === 'repsL') {
      const rR = parseInt(s.repsR, 10) || 0;
      const rL = parseInt(s.repsL, 10) || 0;
      const lim = rR > 0 && rL > 0 ? Math.min(rR, rL) : Math.max(rR, rL);
      s.reps = lim > 0 ? String(lim) : '';
    }
  };

  window.ftToggleTechRow = function (rowKey) {
    ftOpenTechRows[rowKey] = !ftOpenTechRows[rowKey];
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  window.ftSetRowTechnique = function (key, sIdx, techId) {
    if (typeof activeExerciseInputs === 'undefined' || !activeExerciseInputs[key]?.[sIdx]) return;
    const s = activeExerciseInputs[key][sIdx];
    s.technique = techId;
    if (FT_TECHS[techId]?.beyondFailure) s.rir = '0';
    if (techId === 'myo') {
      if (s.myoReps === undefined) s.myoReps = '';
      if (s.myoRepsR === undefined) s.myoRepsR = '';
      if (s.myoRepsL === undefined) s.myoRepsL = '';
      ftOpenTechRows[`${key}::${sIdx}`] = false; // Cierra selector para mostrar de inmediato el bloque Myo-R
    }
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  // Envolver addSet para conservar estructura unilateral / myo limpia
  const origAddSet = window.addSet;
  window.addSet = function (key) {
    if (typeof activeExerciseInputs !== 'undefined' && Array.isArray(activeExerciseInputs[key])) {
      const sets = activeExerciseInputs[key];
      const last = sets[sets.length - 1] || {};
      const exName = key.split('::')[1] || '';
      const uni = isUnilateralExercise(exName);
      sets.push({
        weight: last.weight ?? '',
        reps: uni ? '' : (last.reps ?? ''),
        repsR: uni ? (last.repsR ?? '') : '',
        repsL: uni ? (last.repsL ?? '') : '',
        myoReps: '',
        myoRepsR: '',
        myoRepsL: '',
        unilateral: uni,
        rir: last.rir ?? '1',
        technique: 'normal',
        techNote: '',
        done: false
      });
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
      return;
    }
    if (typeof origAddSet === 'function') return origAddSet.apply(this, arguments);
  };

  // Reemplazar buildExerciseBodyHTML con soporte total Unilateral + Myo-Reps
  window.buildExerciseBodyHTML = function (slot, isInsideSuperset = false) {
    const exName = typeof getActiveExerciseName === 'function' ? getActiveExerciseName(slot) : slot.name;
    const key = `${slot.id}::${exName}`;
    const sets = window.ensureSlotInputs(slot.id, exName);
    const bwOnly = typeof isBodyweightOnlyExercise === 'function' ? isBodyweightOnlyExercise(exName) : false;
    const isDist = typeof isDistanceExercise === 'function' ? isDistanceExercise(exName) : false;
    const uniMode = !bwOnly && !isDist && isUnilateralExercise(exName);
    const restProf = typeof getRestProfile === 'function'
      ? getRestProfile(exName, isInsideSuperset)
      : { seconds: 120, label: '2m', desc: 'Descanso' };

    const isGuideOpen = typeof openGuides !== 'undefined' && Boolean(openGuides[slot.id]);
    const isSwapOpen = typeof openSwappers !== 'undefined' && Boolean(openSwappers[slot.id]);
    const isSwapped = typeof exerciseSwaps !== 'undefined' && Boolean(exerciseSwaps[slot.id]);
    const memo = (typeof setupMemos !== 'undefined' && setupMemos[exName]) || '';
    const guideObj = (typeof exerciseGuidesDB !== 'undefined' && exerciseGuidesDB[exName]) || {
      checklist: (typeof fallbackChecklist !== 'undefined' ? fallbackChecklist : [
        'Controla la fase excéntrica (2–3 segundos) con rango completo.',
        'Mantén estabilidad articular antes de iniciar cada repetición.'
      ])
    };
    const muscleOptions = (typeof nippardExerciseDB !== 'undefined' && nippardExerciseDB[slot.muscle]) || [];
    const unitLabel = isDist ? 'Dist (m)' : 'Reps';

    const swapperHTML = isSwapOpen ? `
      <div class="mb-3 p-3 rounded-2xl bg-slate-900/95 border border-purple-500/35 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-purple-300">Máquina ocupada · ${escHtml(slot.muscle)}</span>
          ${isSwapped ? `<button type="button" onclick="resetExerciseSwap('${escAttr(slot.id)}')" class="text-[11px] text-slate-400 hover:text-white underline">Restaurar</button>` : ''}
        </div>
        <select onchange="changeSlotExercise('${escAttr(slot.id)}', this.value)" class="w-full text-xs font-semibold rounded-xl px-3 py-2.5 bg-slate-950 text-white border border-slate-700 outline-none">
          ${muscleOptions.map(opt => `<option value="${escAttr(opt.name)}" ${opt.name === exName ? 'selected' : ''}>[${opt.tier || 'A'}-Tier] ${escHtml(opt.name)}</option>`).join('')}
        </select>
      </div>
    ` : '';

    const memoHTML = `
      <div class="relative mb-2.5">
        <i class="ph ph-note-pencil absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm"></i>
        <input type="text" value="${escHtml(memo)}" placeholder="Memo de máquina (ej: asiento #4, polea baja)..."
          oninput="saveSetupMemo('${escAttr(exName)}', this.value)"
          class="w-full bg-[#0b1120]/90 text-slate-200 placeholder:text-slate-500 text-xs rounded-xl pl-8 pr-3 py-2 border border-slate-800 focus:border-blue-500/70 outline-none transition" />
      </div>
    `;

    const guideHTML = `
      <div class="mb-3">
        <div class="flex items-center gap-2">
          <button type="button" onclick="toggleGuide('${escAttr(slot.id)}')" class="flex-1 flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-300 transition">
            <span class="flex items-center gap-1.5"><i class="ph ph-book-open-text text-blue-400"></i> Guía Técnica y Checklist</span>
            <i class="ph ${isGuideOpen ? 'ph-caret-up' : 'ph-caret-down'} text-slate-400"></i>
          </button>
          <button type="button" onclick="openImageModal('${escAttr(exName)}')" title="Asignar imagen de máquina" class="w-9 h-9 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-cyan-300 flex items-center justify-center shrink-0 transition active:scale-95">
            <i class="ph ph-image text-base"></i>
          </button>
        </div>
        ${isGuideOpen ? `
          <div class="mt-2 p-3 rounded-2xl bg-[#0b1120] border border-blue-500/25 space-y-2">
            <ul class="space-y-1.5">
              ${(guideObj.checklist || []).map(pt => `
                <li class="flex items-start gap-2 text-xs text-slate-300 leading-relaxed">
                  <i class="ph ph-check-circle text-blue-400 text-sm shrink-0 mt-0.5"></i>
                  <span>${escHtml(pt)}</span>
                </li>
              `).join('')}
            </ul>
          </div>
        ` : ''}
      </div>
    `;

    // Barra superior de tabla + interruptor Der/Izq
    const tableToolbarHTML = `
      <div class="flex items-center justify-between gap-2 mb-2 px-0.5">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          ${uniMode ? 'Peso por lado (Der. / Izq.)' : bwOnly ? 'Peso corporal' : 'Registro de series'}
        </span>
        ${!bwOnly && !isDist ? `
          <button type="button" onclick="ftToggleUnilateral('${escAttr(key)}', '${escAttr(exName)}')"
            class="px-2.5 py-1 rounded-lg text-[10px] font-bold border transition active:scale-95 ${
              uniMode
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/45'
                : 'bg-slate-800/80 text-slate-400 border-slate-700/80 hover:text-white'
            }">
            ${uniMode ? '↔ Der / Izq ON' : '↔ Separar Der/Izq'}
          </button>
        ` : ''}
      </div>
    `;

    // Encabezado de columnas
    let headerColsHTML = '';
    if (bwOnly) {
      headerColsHTML = `
        <div class="grid grid-cols-[20px_1fr_36px] gap-1.5 text-[10px] font-bold uppercase text-slate-400 text-center px-1 mb-1.5">
          <span>#</span><span>Reps (Peso Corporal)</span><span>OK</span>
        </div>
      `;
    } else if (uniMode) {
      headerColsHTML = `
        <div class="grid grid-cols-[20px_1fr_0.82fr_0.82fr_0.95fr_34px] gap-1.5 text-[10px] font-bold uppercase text-slate-400 text-center px-1 mb-1.5">
          <span>#</span><span>Peso</span><span class="text-purple-300">Der.</span><span class="text-purple-300">Izq.</span><span>RIR</span><span>OK</span>
        </div>
      `;
    } else {
      headerColsHTML = `
        <div class="grid grid-cols-[20px_1fr_0.9fr_0.95fr_34px] gap-1.5 text-[10px] font-bold uppercase text-slate-400 text-center px-1 mb-1.5">
          <span>#</span><span>Peso</span><span>${unitLabel}</span><span>RIR</span><span>OK</span>
        </div>
      `;
    }

    // Filas de series
    const rowsHTML = sets.map((set, sIdx) => {
      const rowKey = `${key}::${sIdx}`;
      const techId = set.technique || 'normal';
      const techMeta = FT_TECHS[techId] || FT_TECHS.normal;
      const isMyo = techId === 'myo';
      const isTechOpen = Boolean(ftOpenTechRows[rowKey]);

      const rirOptions = `
        <option value="3" ${String(set.rir) === '3' ? 'selected' : ''}>RIR 3</option>
        <option value="2" ${String(set.rir) === '2' ? 'selected' : ''}>RIR 2</option>
        <option value="1" ${String(set.rir) === '1' ? 'selected' : ''}>RIR 1</option>
        <option value="0" ${String(set.rir) === '0' ? 'selected' : ''}>RIR 0</option>
      `;

      const okBtnHTML = `
        <button type="button" onclick="toggleSetComplete('${escAttr(key)}', ${sIdx}, ${restProf.seconds})"
          class="w-[34px] h-[34px] rounded-lg border flex items-center justify-center transition active:scale-95 ${
            set.done
              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
              : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-cyan-300'
          }">
          <i class="ph ${set.done ? 'ph-check-bold' : 'ph-timer'} text-base"></i>
        </button>
      `;

      let mainRowHTML = '';

      if (bwOnly) {
        mainRowHTML = `
          <div class="grid grid-cols-[20px_1fr_36px] gap-1.5 items-center">
            <span class="text-center text-xs font-bold text-slate-400">${sIdx + 1}</span>
            <input type="number" inputmode="numeric" placeholder="Reps" value="${escHtml(set.reps)}"
              oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'reps', this.value)"
              class="min-w-0 w-full text-sm py-2 px-2 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white focus:border-blue-500 outline-none">
            ${okBtnHTML}
          </div>
        `;
      } else if (uniMode) {
        // UNILATERAL: Peso | Der. | Izq. | RIR | OK
        mainRowHTML = `
          <div class="grid grid-cols-[20px_1fr_0.82fr_0.82fr_0.95fr_34px] gap-1.5 items-center">
            <span class="text-center text-xs font-bold ${isMyo ? 'text-cyan-300' : 'text-slate-400'}">${sIdx + 1}</span>
            <input type="number" step="0.5" inputmode="decimal" placeholder="kg" value="${escHtml(set.weight)}"
              oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'weight', this.value)"
              class="min-w-0 w-full text-xs sm:text-sm py-2 px-1 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white focus:border-blue-500 outline-none">
            <input type="number" inputmode="numeric" placeholder="Der" value="${escHtml(set.repsR)}"
              oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'repsR', this.value)"
              class="min-w-0 w-full text-xs sm:text-sm py-2 px-1 rounded-lg bg-slate-900 border border-purple-500/45 text-center text-white focus:border-purple-400 outline-none">
            <input type="number" inputmode="numeric" placeholder="Izq" value="${escHtml(set.repsL)}"
              oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'repsL', this.value)"
              class="min-w-0 w-full text-xs sm:text-sm py-2 px-1 rounded-lg bg-slate-900 border border-purple-500/45 text-center text-white focus:border-purple-400 outline-none">
            <select onchange="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'rir', this.value)"
              class="min-w-0 w-full text-[11px] sm:text-xs py-2 px-0.5 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white appearance-none outline-none">
              ${rirOptions}
            </select>
            ${okBtnHTML}
          </div>
          ${isMyo ? `
            <div class="mt-1.5 ml-6 p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/35 grid grid-cols-2 gap-2">
              <div>
                <span class="text-[9px] font-bold uppercase text-cyan-300 block mb-0.5 text-center">Myo-R Der.</span>
                <input type="number" inputmode="numeric" placeholder="Ej: 6" value="${escHtml(set.myoRepsR)}"
                  oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'myoRepsR', this.value)"
                  class="min-w-0 w-full text-xs py-1.5 px-2 rounded-lg bg-slate-950/90 border border-cyan-400/50 text-center text-cyan-200 font-bold outline-none">
              </div>
              <div>
                <span class="text-[9px] font-bold uppercase text-cyan-300 block mb-0.5 text-center">Myo-R Izq.</span>
                <input type="number" inputmode="numeric" placeholder="Ej: 6" value="${escHtml(set.myoRepsL)}"
                  oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'myoRepsL', this.value)"
                  class="min-w-0 w-full text-xs py-1.5 px-2 rounded-lg bg-slate-950/90 border border-cyan-400/50 text-center text-cyan-200 font-bold outline-none">
              </div>
            </div>
          ` : ''}
        `;
      } else if (isMyo) {
        // BILATERAL + MYO-REPS: 4 bloques inmediatos (Peso | Comp. | Myo-R | RIR)
        mainRowHTML = `
          <div class="p-1.5 -mx-1 rounded-xl bg-cyan-500/10 border border-cyan-500/35">
            <div class="grid grid-cols-[20px_1fr_0.82fr_0.82fr_0.95fr_34px] gap-1.5 text-[9px] font-bold uppercase text-center mb-1">
              <span></span>
              <span class="text-slate-400">Peso</span>
              <span class="text-slate-200">Comp.</span>
              <span class="text-cyan-300">Myo-R</span>
              <span class="text-slate-400">RIR</span>
              <span></span>
            </div>
            <div class="grid grid-cols-[20px_1fr_0.82fr_0.82fr_0.95fr_34px] gap-1.5 items-center">
              <span class="text-center text-xs font-bold text-cyan-300">${sIdx + 1}</span>
              <input type="number" step="0.5" inputmode="decimal" placeholder="kg" value="${escHtml(set.weight)}"
                oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'weight', this.value)"
                class="min-w-0 w-full text-xs sm:text-sm py-2 px-1 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white focus:border-blue-500 outline-none">
              <input type="number" inputmode="numeric" placeholder="Comp" value="${escHtml(set.reps)}"
                oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'reps', this.value)"
                class="min-w-0 w-full text-xs sm:text-sm py-2 px-1 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white focus:border-blue-500 outline-none">
              <input type="number" inputmode="numeric" placeholder="Myo" value="${escHtml(set.myoReps)}"
                oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'myoReps', this.value)"
                class="min-w-0 w-full text-xs sm:text-sm py-2 px-1 rounded-lg bg-slate-950 border border-cyan-400/70 text-center text-cyan-200 font-bold focus:border-cyan-300 outline-none">
              <select onchange="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'rir', this.value)"
                class="min-w-0 w-full text-[11px] sm:text-xs py-2 px-0.5 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white appearance-none outline-none">
                ${rirOptions}
              </select>
              ${okBtnHTML}
            </div>
          </div>
        `;
      } else {
        // BILATERAL NORMAL: Peso | Reps | RIR | OK
        mainRowHTML = `
          <div class="grid grid-cols-[20px_1fr_0.9fr_0.95fr_34px] gap-1.5 items-center">
            <span class="text-center text-xs font-bold text-slate-400">${sIdx + 1}</span>
            <input type="number" step="0.5" inputmode="decimal" placeholder="kg" value="${escHtml(set.weight)}"
              oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'weight', this.value)"
              class="min-w-0 w-full text-xs sm:text-sm py-2 px-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white focus:border-blue-500 outline-none">
            <input type="number" inputmode="numeric" placeholder="${isDist ? 'm' : 'Reps'}" value="${escHtml(set.reps)}"
              oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'reps', this.value)"
              class="min-w-0 w-full text-xs sm:text-sm py-2 px-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white focus:border-blue-500 outline-none">
            <select onchange="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'rir', this.value)"
              class="min-w-0 w-full text-[11px] sm:text-xs py-2 px-0.5 rounded-lg bg-slate-900 border border-slate-700/80 text-center text-white appearance-none outline-none">
              ${rirOptions}
            </select>
            ${okBtnHTML}
          </div>
        `;
      }

      const techBarHTML = !bwOnly ? `
        <div class="ml-6 mt-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <button type="button" onclick="ftToggleTechRow('${escAttr(rowKey)}')"
              class="text-[10px] font-bold px-2 py-0.5 rounded-md border transition ${
                techId !== 'normal'
                  ? techMeta.cls
                  : 'bg-slate-900/70 text-slate-500 border-slate-800 hover:text-slate-300'
              }">
              <i class="ph ph-lightning text-[11px]"></i> ${techId !== 'normal' ? techMeta.badge : '+ Técnica'}
            </button>
            ${techId !== 'normal' && !isMyo && set.techNote ? `<span class="text-[10px] text-slate-400 truncate max-w-[180px]">${escHtml(set.techNote)}</span>` : ''}
          </div>
          ${isTechOpen ? `
            <div class="mt-1.5 p-2 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
              <div class="flex flex-wrap gap-1.5">
                ${Object.values(FT_TECHS).map(t => `
                  <button type="button" onclick="ftSetRowTechnique('${escAttr(key)}', ${sIdx}, '${t.id}')"
                    class="px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                      techId === t.id
                        ? 'bg-blue-600 text-white border-blue-400'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }">
                    ${t.label}
                  </button>
                `).join('')}
              </div>
              ${techId !== 'normal' && !isMyo ? `
                <input type="text" value="${escHtml(set.techNote)}" placeholder="Nota técnica (ej: drop a 10kg × 8)..."
                  oninput="ftUpdateSetField('${escAttr(key)}', ${sIdx}, 'techNote', this.value)"
                  class="w-full text-[11px] rounded-lg px-2.5 py-1.5 bg-slate-900 border border-slate-700 text-slate-200 outline-none">
              ` : ''}
            </div>
          ` : ''}
        </div>
      ` : '';

      return `<div class="mb-2.5">${mainRowHTML}${techBarHTML}</div>`;
    }).join('');

    return `
      ${swapperHTML}
      ${memoHTML}
      ${guideHTML}
      ${tableToolbarHTML}
      ${headerColsHTML}
      <div>${rowsHTML}</div>
      <div class="flex gap-2 mt-3">
        <button type="button" onclick="addSet('${escAttr(key)}')" class="py-2.5 px-3 rounded-xl border border-dashed border-slate-600 text-slate-300 text-xs font-semibold hover:bg-slate-800 active:scale-95 transition flex items-center justify-center gap-1">
          <i class="ph ph-plus font-bold"></i> Serie
        </button>
        <button type="button" onclick="removeSet('${escAttr(key)}')" ${sets.length <= 1 ? 'disabled' : ''} class="py-2.5 px-3 rounded-xl border border-slate-700 text-slate-400 hover:text-rose-300 disabled:opacity-35 text-xs font-semibold active:scale-95 transition flex items-center justify-center">
          <i class="ph ph-minus font-bold"></i>
        </button>
        ${!isInsideSuperset ? `
          <button type="button" onclick="saveSlotData('${escAttr(slot.id)}', '${escAttr(exName)}')" class="flex-1 py-2.5 px-3 rounded-xl bg-accent-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-blue-500/20 active:scale-95 transition flex justify-center items-center gap-1.5">
            <i class="ph ph-floppy-disk text-base"></i> Guardar y Siguiente
          </button>
        ` : ''}
      </div>
    `;
  };

  // Envolver buildExerciseCardElement para agregar botón "Quitar" en ejercicios extra y mejorar badge "Ant:"
  const origBuildCard = window.buildExerciseCardElement;
  if (typeof origBuildCard === 'function') {
    window.buildExerciseCardElement = function (item) {
      const el = origBuildCard.apply(this, arguments);
      if (item && item.isExtra && el) {
        const actionGroup = el.querySelector('button[onclick^="toggleSwapper("]')?.parentElement;
        if (actionGroup && !actionGroup.querySelector('[data-ft-remove-extra="1"]')) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.dataset.ftRemoveExtra = '1';
          delBtn.title = 'Quitar ejercicio extra';
          delBtn.setAttribute('onclick', `removeExtraExercise('${escAttr(item.id)}')`);
          delBtn.className = 'w-9 h-9 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 flex items-center justify-center border border-red-500/40 backdrop-blur-sm transition active:scale-95';
          delBtn.innerHTML = `<i class="ph ph-trash text-base"></i>`;
          actionGroup.appendChild(delBtn);
        }
      }
      return el;
    };
  }

  // Envolver safeWrite + persistExerciseLog para guardar repsR/repsL/myoReps SIN romper sync con Supabase
  const origSafeWrite = window.safeWrite;
  if (typeof origSafeWrite === 'function') {
    window.safeWrite = function (key, val) {
      if (ftPendingEnrichLog && typeof key === 'string' && key.endsWith('::logs') && Array.isArray(val)) {
        const { date, slotId, exName, sets } = ftPendingEnrichLog;
        const target =
          val.find(l => l.date === date && l.exercise === exName && l.slotId === slotId) ||
          val.find(l => l.date === date && l.exercise === exName);
        if (target) {
          target.sets = sets;
        }
        ftPendingEnrichLog = null;
      }
      return origSafeWrite.apply(this, arguments);
    };
  }

  const origPersistLog = window.persistExerciseLog;
  if (typeof origPersistLog === 'function') {
    window.persistExerciseLog = function (slotId, exName) {
      const key = `${slotId}::${exName}`;
      const setsData = (typeof activeExerciseInputs !== 'undefined' && activeExerciseInputs[key]) || [];
      const bwOnly = typeof isBodyweightOnlyExercise === 'function' ? isBodyweightOnlyExercise(exName) : false;
      const isDist = typeof isDistanceExercise === 'function' ? isDistanceExercise(exName) : false;
      const uniMode = !bwOnly && !isDist && isUnilateralExercise(exName);

      const enrichedValidSets = [];
      setsData.forEach(s => {
        const w = bwOnly ? 0 : parseFloat(s.weight);
        const wOk = bwOnly || (!isNaN(w) && w >= 0);

        if (uniMode) {
          const rR = parseInt(s.repsR, 10) || 0;
          const rL = parseInt(s.repsL, 10) || 0;
          if (wOk && (rR > 0 || rL > 0)) {
            const lim = rR > 0 && rL > 0 ? Math.min(rR, rL) : Math.max(rR, rL);
            s.reps = String(lim); // Para que el validador original lo acepte y dispare Supabase
            if (s.weight === '' || s.weight === undefined) s.weight = '0';

            const entry = {
              weight: w,
              unilateral: true,
              repsR: rR,
              repsL: rL,
              reps: lim,
              rir: String(s.rir ?? '1')
            };
            if (s.technique && s.technique !== 'normal') {
              entry.technique = s.technique;
              if (s.technique === 'myo') {
                const mR = parseInt(s.myoRepsR, 10) || 0;
                const mL = parseInt(s.myoRepsL, 10) || 0;
                if (mR > 0) entry.myoRepsR = mR;
                if (mL > 0) entry.myoRepsL = mL;
                if (mR + mL > 0) entry.myoReps = mR + mL;
              }
              if (s.techNote && s.techNote.trim()) entry.techNote = s.techNote.trim();
            }
            enrichedValidSets.push(entry);
          }
        } else {
          const r = parseInt(s.reps, 10) || 0;
          if (wOk && r > 0) {
            const entry = {
              weight: bwOnly ? 0 : w,
              reps: r,
              rir: bwOnly ? '' : String(s.rir ?? '1')
            };
            if (s.technique && s.technique !== 'normal') {
              entry.technique = s.technique;
              if (s.technique === 'myo') {
                const m = parseInt(s.myoReps, 10) || 0;
                if (m > 0) entry.myoReps = m;
              }
              if (s.techNote && s.techNote.trim()) entry.techNote = s.techNote.trim();
            }
            enrichedValidSets.push(entry);
          }
        }
      });

      if (enrichedValidSets.length > 0) {
        ftPendingEnrichLog = {
          date: getTodayLocalStr(),
          slotId,
          exName,
          sets: enrichedValidSets
        };
      }

      const result = origPersistLog.apply(this, arguments);

      // Fallback si origPersistLog no pasó por window.safeWrite
      if (ftPendingEnrichLog && typeof trainingLogs !== 'undefined') {
        const { date, sets } = ftPendingEnrichLog;
        const target =
          trainingLogs.find(l => l.date === date && l.exercise === exName && l.slotId === slotId) ||
          trainingLogs.find(l => l.date === date && l.exercise === exName);
        if (target) {
          target.sets = sets;
          writeLS(pKey(getViewingPid(), 'logs'), trainingLogs);
        }
        ftPendingEnrichLog = null;
      }

      return result;
    };
  }

  // ===================================================================
  // 7. ANALÍTICAS: ANTEBRAZO + POR ZONA + VOLUMEN UNILATERAL / MYO-REPS
  // ===================================================================
  const origGetMuscle = window.getMuscleForExercise;
  if (typeof origGetMuscle === 'function') {
    window.getMuscleForExercise = function (exerciseName) {
      const t = norm(exerciseName);
      if (t.includes('antebrazo') || t.includes('muneca') || t.includes('curl inverso')) {
        return 'Antebrazo';
      }
      return origGetMuscle.apply(this, arguments);
    };
  }

  const origSetAnalyticsMode = window.setAnalyticsMode;
  if (typeof origSetAnalyticsMode === 'function') {
    window.setAnalyticsMode = function (mode) {
      const btnEx = document.getElementById('analytics-mode-exercise');
      const btnMus = document.getElementById('analytics-mode-muscle');
      const btnZone = document.getElementById('analytics-mode-zone');
      const boxEx = document.getElementById('analytics-exercise-selector-box');
      const boxMus = document.getElementById('analytics-muscle-selector-box');
      const boxZone = document.getElementById('analytics-zone-selector-box');

      if (mode !== 'zone') {
        if (boxZone) { boxZone.classList.add('hidden'); boxZone.classList.remove('flex'); }
        if (btnZone) {
          btnZone.className = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white';
        }
        return origSetAnalyticsMode.apply(this, arguments);
      }

      if (typeof analyticsMode !== 'undefined') analyticsMode = 'zone';
      const inactiveCls = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white';
      const activeCls = 'py-2.5 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition flex items-center justify-center gap-1 bg-blue-600 text-white shadow';

      if (btnEx) btnEx.className = inactiveCls;
      if (btnMus) btnMus.className = inactiveCls;
      if (btnZone) btnZone.className = activeCls;

      if (boxEx) { boxEx.classList.add('hidden'); boxEx.classList.remove('flex'); }
      if (boxMus) { boxMus.classList.add('hidden'); boxMus.classList.remove('flex'); }
      if (boxZone) { boxZone.classList.remove('hidden'); boxZone.classList.add('flex'); }

      window.updateAnalyticsTab();
    };
  }

  function renderZoneAnalytics(zoneName, container) {
    const muscles = BODY_ZONES[zoneName] || [];
    const logs = (typeof trainingLogs !== 'undefined' ? trainingLogs : []).filter(l => {
      const m = window.getMuscleForExercise(l.exercise);
      return muscles.includes(m);
    });

    if (ftZoneChartInstance) {
      ftZoneChartInstance.destroy();
      ftZoneChartInstance = null;
    }

    if (logs.length === 0) {
      container.innerHTML = `
        <div class="text-center p-10 bg-[#0d1424] rounded-2xl border border-slate-800 border-dashed">
          <i class="ph ph-person text-4xl text-slate-600 mb-2 block"></i>
          <p class="text-slate-300 font-semibold">Aún no hay registros en ${escHtml(zoneName)}</p>
        </div>
      `;
      return;
    }

    const byDate = {};
    const byMuscleSets = {};
    muscles.forEach(m => { byMuscleSets[m] = 0; });

    logs.forEach(l => {
      const m = window.getMuscleForExercise(l.exercise);
      const vol = (l.sets || []).reduce((acc, s) => acc + calcSetVolume(s), 0);
      byDate[l.date] = (byDate[l.date] || 0) + vol;
      byMuscleSets[m] = (byMuscleSets[m] || 0) + (l.sets ? l.sets.length : 0);
    });

    const dates = Object.keys(byDate).sort((a, b) => a.localeCompare(b));
    const totalVol = Math.round(Object.values(byDate).reduce((a, b) => a + b, 0));
    const totalSets = Object.values(byMuscleSets).reduce((a, b) => a + b, 0);

    container.innerHTML = `
      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-2.5">
          <div class="bg-[#0d1424] border border-slate-800 rounded-2xl p-3.5">
            <span class="text-[10px] font-bold uppercase text-slate-400">Volumen Total · ${escHtml(zoneName)}</span>
            <p class="text-xl font-black text-purple-400 mt-1">${totalVol.toLocaleString('es-CL')} kg</p>
          </div>
          <div class="bg-[#0d1424] border border-slate-800 rounded-2xl p-3.5">
            <span class="text-[10px] font-bold uppercase text-slate-400">Series Acumuladas</span>
            <p class="text-xl font-black text-cyan-400 mt-1">${totalSets} series</p>
          </div>
        </div>

        <div class="bg-[#0a101f] border border-slate-800 rounded-2xl p-3.5">
          <p class="text-xs font-bold text-slate-300 mb-2">Evolución de Volumen · ${escHtml(zoneName)}</p>
          <div class="relative h-[200px] w-full"><canvas id="ft-zone-chart"></canvas></div>
        </div>

        <div class="bg-[#131c2e] border border-slate-800 rounded-2xl p-4 space-y-2.5">
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-purple-300">Desglose por Músculo</h4>
          ${muscles.map(m => {
            const count = byMuscleSets[m] || 0;
            const pct = totalSets > 0 ? Math.round((count / totalSets) * 100) : 0;
            return `
              <div class="space-y-1">
                <div class="flex justify-between text-xs">
                  <span class="font-semibold text-slate-200">${escHtml(m)}</span>
                  <span class="text-slate-400 font-bold">${count} series (${pct}%)</span>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div class="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-400" style="width:${pct}%"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    const canvas = document.getElementById('ft-zone-chart');
    if (canvas && typeof Chart !== 'undefined') {
      ftZoneChartInstance = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: dates.map(d => {
            const [, mm, dd] = d.split('-');
            return `${dd}/${mm}`;
          }),
          datasets: [{
            label: `Volumen ${zoneName} (kg)`,
            data: dates.map(d => Math.round(byDate[d])),
            borderColor: '#a855f7',
            backgroundColor: 'rgba(168, 85, 247, 0.16)',
            fill: true,
            borderWidth: 2.5,
            tension: 0.25,
            pointRadius: 4,
            pointBackgroundColor: '#0f172a',
            pointBorderColor: '#a855f7',
            pointBorderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
            y: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } }
          }
        }
      });
    }
  }

  const origUpdateAnalyticsTab = window.updateAnalyticsTab;
  if (typeof origUpdateAnalyticsTab === 'function') {
    window.updateAnalyticsTab = function () {
      if (typeof analyticsMode !== 'undefined' && analyticsMode === 'zone') {
        const container = document.getElementById('analytics-tab-content');
        const zone = document.getElementById('chart-zone-select')?.value || 'Brazos';
        if (container) renderZoneAnalytics(zone, container);
        return;
      }
      return origUpdateAnalyticsTab.apply(this, arguments);
    };
  }

  // ===================================================================
  // 8. NAVEGACIÓN POR DESLIZAMIENTO (SWIPE IZQUIERDA / DERECHA)
  // ===================================================================
  function setupExerciseSwipeGestures() {
    const stage = document.getElementById('exercises-list');
    if (!stage || stage.dataset.ftSwipeReady === '1') return;
    stage.dataset.ftSwipeReady = '1';

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let tracking = false;

    const isInteractiveField = (target) => {
      if (!target || !target.closest) return false;
      return Boolean(target.closest('input, textarea, select, option'));
    };

    const isAnyModalOpen = () => {
      const modals = document.querySelectorAll('[id$="-modal"]');
      for (const m of modals) {
        if (!m.classList.contains('hidden')) return true;
      }
      return false;
    };

    stage.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) {
        tracking = false;
        return;
      }
      if (isInteractiveField(e.target) || isAnyModalOpen()) {
        tracking = false;
        return;
      }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
      tracking = true;
    }, { passive: true });

    stage.addEventListener('touchcancel', () => {
      tracking = false;
    }, { passive: true });

    stage.addEventListener('touchend', (e) => {
      if (!tracking || !e.changedTouches || e.changedTouches.length === 0) return;
      tracking = false;

      if (typeof isTransitioningCard !== 'undefined' && isTransitioningCard) return;
      if (typeof navigateExercise !== 'function') return;

      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const dx = endX - startX;
      const dy = endY - startY;
      const elapsed = Date.now() - startTime;

      // Exige gesto horizontal claro (>55px, dominante sobre scroll vertical y rápido <700ms)
      if (elapsed > 700) return;
      if (Math.abs(dx) < 55) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.45) return;

      const { dayInfo } = typeof getCurrentDayResolved === 'function' ? getCurrentDayResolved() : {};
      if (!dayInfo || !dayInfo.templateId) return;
      const items = window.getDayItemsByTemplate(getViewingPid(), dayInfo.templateId);
      if (!items || items.length <= 1) return;

      if (dx < 0) {
        // Dedo hacia la izquierda -> Siguiente ejercicio
        if (typeof showCompletedScreen !== 'undefined' && showCompletedScreen) return;
        if (typeof currentExerciseIdx !== 'undefined' && currentExerciseIdx < items.length - 1) {
          navigateExercise(1);
        }
      } else {
        // Dedo hacia la derecha -> Ejercicio anterior
        if (typeof showCompletedScreen !== 'undefined' && showCompletedScreen) {
          navigateExercise(-1);
        } else if (typeof currentExerciseIdx !== 'undefined' && currentExerciseIdx > 0) {
          navigateExercise(-1);
        }
      }
    }, { passive: true });
  }

  // ===================================================================
  // 9. HOOKS DE PERFIL Y ARRANQUE SEGURO
  // ===================================================================
  const origLoadProfileData = window.loadProfileData;
  if (typeof origLoadProfileData === 'function') {
    window.loadProfileData = function (pid) {
      loadUpgradeProfileState(pid);
      return origLoadProfileData.apply(this, arguments);
    };
  }

  const origEnterApp = window.enterApp;
  if (typeof origEnterApp === 'function') {
    window.enterApp = function () {
      ftSelectedWeekId = getCurrentMondayYMD();
      const res = origEnterApp.apply(this, arguments);
      injectUIElements();
      setupExerciseSwipeGestures();
      updateWeekSelectorBars();
      if (typeof renderDaySelector === 'function') renderDaySelector();
      return res;
    };
  }

  function bootUpgrade() {
    ensureExtraExercisesInDB();
    ftSelectedWeekId = getCurrentMondayYMD();
    loadUpgradeProfileState(getViewingPid());
    injectUIElements();
    setupExerciseSwipeGestures();
    updateWeekSelectorBars();

    if (typeof renderDaySelector === 'function' && document.getElementById('days-container')) {
      renderDaySelector();
    }
    if (typeof rerenderCurrentDay === 'function' && document.getElementById('exercises-list')) {
      try {
        rerenderCurrentDay();
      } catch (e) {
        // Aún en pantalla de selección de usuario
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootUpgrade);
  } else {
    bootUpgrade();
  }
})();
