/* =====================================================================
   FITTRACKER UPGRADE MODULE — v2.2.2
   Novedades v2.2.2:
   1) Unificación de nombres de ejercicios al estándar de Álvaro,
      respetando 100% los registros previos de Ariel sin perder historial
   2) Separar Super Series siempre disponible para el Coach (base,
      permanentes y semanales)
   3) Eliminación completa del gesto swipe y de la animación superpuesta
      (corrige el bug visual de borde cortado y ejercicios repetidos)
   4) Flechas laterales centradas (◀ / ▶) a los lados de cada tarjeta
      para cambiar de ejercicio sin tener que subir
   5) Integración con el botón maestro "Enviar cambios a Ariel"
   ===================================================================== */
(function () {
  'use strict';

  const UPGRADE_VERSION = 'v2.2.2';

  // ===================================================================
  // 0. CONSTANTES: ZONAS, TÉCNICAS, ALIAS UNIFICADOS Y UNILATERALES
  // ===================================================================
  const BODY_ZONES = {
    'Brazos': ['Bíceps', 'Tríceps', 'Hombros', 'Antebrazo', 'Agarre y Core'],
    'Torso': ['Pectoral', 'Espalda', 'Abdominales'],
    'Piernas': ['Cuádriceps', 'Isquiosurales', 'Glúteos', 'Abductores', 'Aductores', 'Gemelos']
  };

  // Estándar de nombres (sesión de Álvaro) -> conserva intactos los registros previos de Ariel
  const EXERCISE_NAME_ALIASES = {
    'remo con apoyo en pecho': 'Remo en T',
    'remo en t con apoyo al pecho': 'Remo en T',
    'sentadilla barra baja / prensa pesada': 'Sentadilla con barra',
    'dominadas lastradas / jalon pesado': 'Dominadas / Jalón al pecho',
    'prensa de piernas / bulgara': 'Prensa con Pies Arriba',
    'crunches abdominales': 'Crunches en Máquina',
    'curl de isquios acostado': 'Curl de Isquios Sentado'
  };

  const FT_TECHS = {
    normal: { id: 'normal', label: 'Normal', short: '', badge: '', cls: '', beyondFailure: false, exclude1RM: false },
    lp: { id: 'lp', label: 'Parciales largas', short: 'LP', badge: 'Parciales', cls: 'bg-purple-500/20 text-purple-300 border-purple-400/40', beyondFailure: true, exclude1RM: true },
    ds: { id: 'ds', label: 'Drop Set', short: 'DS', badge: 'Drop Set', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40', beyondFailure: true, exclude1RM: true },
    myo: { id: 'myo', label: 'Myo-Reps', short: 'MYO', badge: 'Myo-Reps', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40', beyondFailure: true, exclude1RM: true },
    ecc: { id: 'ecc', label: 'Excéntrica lenta', short: 'ECC', badge: 'Excéntrica', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40', beyondFailure: false, exclude1RM: false }
  };

  function normalizeTechId(id) {
    if (id === 'partials') return 'lp';
    if (id === 'dropset') return 'ds';
    if (id === 'eccentric') return 'ecc';
    return FT_TECHS[id] ? id : 'normal';
  }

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
  let ftZoneChartInstance = null;

  // ===================================================================
  // 1. HELPERS SEGUROS, CANONICALIZACIÓN Y MOTOR DE FECHAS 100% LOCAL
  // ===================================================================
  function norm(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  function canonicalName(name) {
    const raw = String(name || '').trim();
    if (!raw) return '';
    return EXERCISE_NAME_ALIASES[norm(raw)] || raw;
  }

  function sameExercise(a, b) {
    return norm(canonicalName(a)) === norm(canonicalName(b));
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
    const dow = base.getDay();
    const diff = dow === 0 ? -6 : 1 - dow;
    base.setDate(base.getDate() + diff);
    return formatLocalYMD(base);
  }

  function getDateForDayInWeek(weekId, dayIndex) {
    const monday = parseLocalYMD(weekId);
    const offset = dayIndex === 0 ? 6 : dayIndex - 1;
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

  function formatShortDateEs(ymdStr) {
    const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const dt = parseLocalYMD(ymdStr);
    const [, mm, dd] = ymdStr.split('-');
    return `${days[dt.getDay()]} ${dd}/${mm}`;
  }

  function getSelectedWeek() {
    if (!ftSelectedWeekId) ftSelectedWeekId = getCurrentMondayYMD();
    return ftSelectedWeekId;
  }

  function getSelectedDateStr() {
    const dIdx = typeof activeDayIndex !== 'undefined' ? activeDayIndex : new Date().getDay();
    return getDateForDayInWeek(getSelectedWeek(), dIdx);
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
      console.error('[FitTracker v2.2.2] Error guardando localStorage:', e);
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

  function syncCloudAfterChange({ affectsAriel = false } = {}) {
    if (!window.FitCloud) return;
    if (typeof window.FitCloud.syncOwnCloud === 'function') {
      window.FitCloud.syncOwnCloud(350);
    }
    if (affectsAriel && typeof window.FitCloud.markPendingArielChanges === 'function') {
      window.FitCloud.markPendingArielChanges();
    }
  }

  window.getTodayStr = getTodayLocalStr;
  window.getCurrentWeekId = getCurrentMondayYMD;
  window.getSelectedWeekId = getSelectedWeek;
  window.getSelectedDateStr = getSelectedDateStr;
  window.shiftWeekId = shiftWeekYMD;
  window.getDateForDayInWeek = getDateForDayInWeek;
  window.formatWeekRange = formatWeekRangeEs;
  window.canonicalExerciseName = canonicalName;
  window.sameExerciseName = sameExercise;

  // ===================================================================
  // 2. UNIFICACIÓN DE NOMBRES (ESTÁNDAR ÁLVARO) + UNILATERAL + VOLUMEN
  // ===================================================================
  function unifyExerciseCatalogAndRoutines() {
    if (typeof nippardExerciseDB !== 'undefined') {
      if (!nippardExerciseDB['Antebrazo']) {
        nippardExerciseDB['Antebrazo'] = [
          { name: 'Curl de Muñeca en Polea / Barra', tier: 'S', cue: 'Flexión completa de muñeca controlando el estiramiento en los dedos' },
          { name: 'Curl Inverso con Barra EZ', tier: 'A', cue: 'Enfoque directo en braquiorradial y extensores del antebrazo' }
        ];
      }
      Object.keys(nippardExerciseDB).forEach(muscle => {
        const seen = new Set();
        const cleaned = [];
        (nippardExerciseDB[muscle] || []).forEach(entry => {
          const canon = canonicalName(entry.name);
          const key = norm(canon);
          if (seen.has(key)) return;
          seen.add(key);
          cleaned.push({ ...entry, name: canon });
        });
        nippardExerciseDB[muscle] = cleaned;
      });
    }

    if (typeof BASE_ROUTINES !== 'undefined' && Array.isArray(BASE_ROUTINES.ariel)) {
      BASE_ROUTINES.ariel.forEach(tpl => {
        (tpl.items || []).forEach(it => {
          if (it.isSuperset && Array.isArray(it.subExercises)) {
            it.subExercises.forEach(sub => {
              if (sub.name) sub.name = canonicalName(sub.name);
            });
          } else if (it.name) {
            it.name = canonicalName(it.name);
          }
        });
      });
    }
  }

  const origGetActiveExerciseName = window.getActiveExerciseName;
  if (typeof origGetActiveExerciseName === 'function') {
    window.getActiveExerciseName = function (slot) {
      return canonicalName(origGetActiveExerciseName.apply(this, arguments));
    };
  }

  window.findTodayLogForSlot = function (slotId, exerciseName, dateStr) {
    const targetDate = dateStr || getSelectedDateStr();
    const logs = typeof trainingLogs !== 'undefined' ? trainingLogs : [];
    const bySlot = logs.find(l => l.date === targetDate && l.slotId === slotId && sameExercise(l.exercise, exerciseName));
    if (bySlot) return bySlot;
    return logs.find(l => l.date === targetDate && (!l.slotId || l.slotId === slotId) && sameExercise(l.exercise, exerciseName)) || null;
  };

  function loadUpgradeProfileState(pid) {
    ftWeeklyTemplateItems = readLS(pKey(pid, 'weeklyTemplateItems'), {});
    ftUnilateralPrefs = readLS(pKey(pid, 'unilateralPrefs'), {});
    ftOpenTechRows = {};
  }
  window.reloadUpgradeProfileState = loadUpgradeProfileState;

  function isUnilateralExercise(exerciseName) {
    const key = norm(canonicalName(exerciseName));
    if (typeof ftUnilateralPrefs[key] === 'boolean') return ftUnilateralPrefs[key];
    if (UNILATERAL_EXERCISES.has(key)) return true;
    return key.includes('unilateral') || key.includes('una mano') || key.includes('una pierna') || key.includes('bulgara');
  }
  window.isUnilateralExercise = isUnilateralExercise;

  window.ftToggleUnilateral = function (slotKey, exerciseName) {
    const pid = getViewingPid();
    const canon = canonicalName(exerciseName);
    const normEx = norm(canon);
    const next = !isUnilateralExercise(canon);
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
    syncCloudAfterChange({ affectsAriel: isAdmin() && pid === 'ariel' });
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    notify(next ? `${canon}: modo Der. / Izq. activado` : `${canon}: modo bilateral`);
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
  // 3. INYECCIÓN DE UI (SEMANAS, POR ZONA, MODAL + EJERCICIO, SIN SWIPE)
  // ===================================================================
  function injectUIElements() {
    const oldHint = document.getElementById('ft-swipe-hint');
    if (oldHint) oldHint.remove();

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

    const verEl = document.getElementById('fittracker-real-version');
    if (verEl) verEl.textContent = `FitTracker ${UPGRADE_VERSION}`;
  }

  // ===================================================================
  // 4. FIX BUG VISUAL: TRANSICIÓN LIMPIA + FLECHAS LATERALES CENTRADAS
  // ===================================================================
  window.transitionExerciseStage = function (targetIdx, _direction, isCompletedScreen = false) {
    if (typeof cancelCardTransition === 'function') cancelCardTransition();
    if (typeof isTransitioningCard !== 'undefined') isTransitioningCard = false;
    currentExerciseIdx = targetIdx;
    showCompletedScreen = Boolean(isCompletedScreen);
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  function renderSideNavArrows() {
    const stage = document.getElementById('exercises-list');
    if (!stage || typeof getCurrentDayResolved !== 'function') return;

    stage.querySelectorAll('.ft-side-nav-btn').forEach(b => b.remove());
    stage.classList.add('relative');

    const { dayInfo } = getCurrentDayResolved();
    if (!dayInfo || !dayInfo.templateId) return;
    const items = window.getDayItemsByTemplate(getViewingPid(), dayInfo.templateId);
    if (!items || items.length <= 1) return;

    const isCompleted = typeof showCompletedScreen !== 'undefined' && Boolean(showCompletedScreen);
    const idx = typeof currentExerciseIdx !== 'undefined' ? currentExerciseIdx : 0;
    const canPrev = isCompleted || idx > 0;
    const canNext = !isCompleted && idx < items.length - 1;

    const card = stage.querySelector('.rounded-3xl');
    if (!card) return;
    card.classList.add('relative');

    if (canPrev) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.title = 'Ejercicio anterior';
      prevBtn.setAttribute('aria-label', 'Ejercicio anterior');
      prevBtn.className = 'ft-side-nav-btn absolute -left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-12 rounded-full bg-slate-900/95 hover:bg-blue-600/90 text-slate-200 hover:text-white border border-slate-700/90 shadow-lg shadow-slate-950/80 flex items-center justify-center active:scale-90 transition';
      prevBtn.innerHTML = `<i class="ph ph-caret-left text-base font-bold"></i>`;
      prevBtn.onclick = () => {
        if (typeof navigateExercise === 'function') navigateExercise(-1);
        else window.transitionExerciseStage(Math.max(0, idx - 1), 'backward', false);
      };
      card.appendChild(prevBtn);
    }

    if (canNext) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.title = 'Siguiente ejercicio';
      nextBtn.setAttribute('aria-label', 'Siguiente ejercicio');
      nextBtn.className = 'ft-side-nav-btn absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-12 rounded-full bg-slate-900/95 hover:bg-blue-600/90 text-slate-200 hover:text-white border border-slate-700/90 shadow-lg shadow-slate-950/80 flex items-center justify-center active:scale-90 transition';
      nextBtn.innerHTML = `<i class="ph ph-caret-right text-base font-bold"></i>`;
      nextBtn.onclick = () => {
        if (typeof navigateExercise === 'function') navigateExercise(1);
        else window.transitionExerciseStage(Math.min(items.length - 1, idx + 1), 'forward', false);
      };
      card.appendChild(nextBtn);
    }
  }

  // ===================================================================
  // 5. SEMANAS, SELECTOR DE DÍAS Y PLANIFICADOR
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
    if (typeof activeExerciseInputs !== 'undefined') activeExerciseInputs = {};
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
    if (typeof activeExerciseInputs !== 'undefined') activeExerciseInputs = {};
    updateWeekSelectorBars();
    if (typeof currentConsoleSection !== 'undefined' && currentConsoleSection === 'schedule') {
      if (typeof initScheduleDraft === 'function') initScheduleDraft();
      if (typeof renderScheduleView === 'function') renderScheduleView();
    } else {
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof selectDay === 'function') selectDay(realTodayIdx);
    }
  };

  const origGetEffectiveMap = window.getEffectiveActiveDaysMap;
  window.getEffectiveActiveDaysMap = function (pid, weekId) {
    const targetWeek = (typeof weekId === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(weekId))
      ? weekId
      : getSelectedWeek();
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
      return origGetEffectiveMap(pid);
    }
    return { map: { 1: true, 2: true, 3: true, 4: false, 5: true, 6: true, 0: false }, isCustomWeek: false };
  };

  const origResolveWeekSchedule = window.resolveWeekSchedule;
  if (typeof origResolveWeekSchedule === 'function') {
    window.resolveWeekSchedule = function (pid, arg2 = null) {
      if (typeof arg2 === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(arg2)) {
        const eff = window.getEffectiveActiveDaysMap(pid, arg2);
        const res = origResolveWeekSchedule.call(this, pid, eff.map);
        return { ...res, isCustomWeek: eff.isCustomWeek };
      }
      if (arg2 === null || arg2 === undefined) {
        const eff = window.getEffectiveActiveDaysMap(pid, getSelectedWeek());
        const res = origResolveWeekSchedule.call(this, pid, eff.map);
        return { ...res, isCustomWeek: eff.isCustomWeek };
      }
      return origResolveWeekSchedule.call(this, pid, arg2);
    };
  }

  window.saveScheduleChanges = function (scope) {
    if (!isAdmin()) return;
    const weekId = getSelectedWeek();
    const pid = getViewingPid();
    const applyToProfile = (targetPid, mapToSave) => {
      if (scope === 'week') {
        const weekly = readLS(pKey(targetPid, 'weeklySchedule'), {});
        weekly[weekId] = { ...mapToSave };
        writeLS(pKey(targetPid, 'weeklySchedule'), weekly);
      } else {
        writeLS(pKey(targetPid, 'permSchedule'), { ...mapToSave });
        const weekly = readLS(pKey(targetPid, 'weeklySchedule'), {});
        delete weekly[weekId];
        writeLS(pKey(targetPid, 'weeklySchedule'), weekly);
      }
    };
    applyToProfile(pid, draftScheduleDays);
    const syncCb = document.getElementById('schedule-sync-ariel');
    const syncAriel = pid === 'alvaro' && Boolean(syncCb?.checked);
    if (syncAriel) {
      applyToProfile('ariel', draftScheduleDays);
    }
    syncCloudAfterChange({ affectsAriel: pid === 'ariel' || syncAriel });
    notify(
      scope === 'week'
        ? (syncAriel ? `Semana ${formatWeekRangeEs(weekId)} guardada. Pulsa "Enviar cambios a Ariel" cuando termines.` : `Semana ${formatWeekRangeEs(weekId)} actualizada`)
        : (syncAriel ? 'Plantilla permanente guardada. Pulsa "Enviar cambios a Ariel" cuando termines.' : 'Plantilla permanente guardada')
    );
    if (typeof switchConsoleSection === 'function') switchConsoleSection('session');
  };

  window.selectDay = function (dayIndex) {
    if (typeof cancelCardTransition === 'function') cancelCardTransition();
    activeDayIndex = dayIndex;
    currentExerciseIdx = 0;
    showCompletedScreen = false;
    if (typeof activeExerciseInputs !== 'undefined') activeExerciseInputs = {};
    if (typeof renderDaySelector === 'function') renderDaySelector();
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();

    const selectedDate = getSelectedDateStr();
    const todayStr = getTodayLocalStr();
    const { dayInfo } = getCurrentDayResolved();
    const items = dayInfo?.templateId ? window.getDayItemsByTemplate(getViewingPid(), dayInfo.templateId) : [];
    if (selectedDate === todayStr && items.length > 0 && typeof readinessLogs !== 'undefined' && !readinessLogs[todayStr]) {
      if (typeof openReadinessModal === 'function') openReadinessModal();
    }
  };

  window.isItemLoggedToday = function (item) {
    if (!item) return false;
    const targetDate = getSelectedDateStr();
    if (item.isSuperset && item.subExercises) {
      return item.subExercises.every(sub => Boolean(window.findTodayLogForSlot(sub.id, window.getActiveExerciseName(sub), targetDate)));
    }
    return Boolean(window.findTodayLogForSlot(item.id, window.getActiveExerciseName(item), targetDate));
  };

  window.renderDaySelector = function () {
    const container = document.getElementById('days-container');
    if (!container || typeof resolveWeekSchedule !== 'function') return;
    const pid = getViewingPid();
    const weekId = getSelectedWeek();
    const todayStr = getTodayLocalStr();
    const { days } = window.resolveWeekSchedule(pid, weekId);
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
      btn.onclick = () => window.selectDay(dIndex);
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

  function renderSelectedDateBanner() {
    const container = document.getElementById('exercises-list');
    if (!container) return;
    const oldBanner = document.getElementById('ft-selected-date-banner');
    if (oldBanner) oldBanner.remove();
    const selectedDate = getSelectedDateStr();
    const todayStr = getTodayLocalStr();
    if (selectedDate === todayStr) return;
    const banner = document.createElement('div');
    banner.id = 'ft-selected-date-banner';
    banner.className = 'mb-3 px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 flex items-center justify-between gap-2 text-xs';
    banner.innerHTML = `
      <span class="font-bold text-amber-200 flex items-center gap-1.5">
        <i class="ph ph-calendar-blank text-amber-400 text-base"></i>
        Viendo/editando: ${escHtml(formatShortDateEs(selectedDate))}
      </span>
      <button type="button" onclick="jumpToCurrentWeek()" class="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-400/40 text-[11px] font-bold shrink-0">
        Ir a Hoy
      </button>
    `;
    container.prepend(banner);
  }

  const origRerenderCurrentDay = window.rerenderCurrentDay;
  if (typeof origRerenderCurrentDay === 'function') {
    window.rerenderCurrentDay = function () {
      const res = origRerenderCurrentDay.apply(this, arguments);
      renderSelectedDateBanner();
      const counterEl = document.getElementById('stepper-saved-count');
      if (counterEl && getSelectedDateStr() !== getTodayLocalStr()) {
        counterEl.innerText = counterEl.innerText.replace('guardados hoy', `guardados (${formatShortDateEs(getSelectedDateStr())})`);
      }
      if (window.FitCloud && typeof window.FitCloud.enhanceCard === 'function') {
        window.FitCloud.enhanceCard();
      }
      renderSideNavArrows();
      return res;
    };
  }

  // ===================================================================
  // 6. PLANTILLAS SEMANALES + EXTRA + SEPARAR SUPERSERIES GARANTIZADO
  // ===================================================================
  const origGetDayItemsByTemplate = window.getDayItemsByTemplate;
  window.getDayItemsByTemplate = function (pid, templateId) {
    if (!templateId) return [];
    const weekId = getSelectedWeek();
    const wStore = pid === getViewingPid()
      ? ftWeeklyTemplateItems
      : readLS(pKey(pid, 'weeklyTemplateItems'), {});
    let rawItems = [];
    if (wStore[weekId] && Array.isArray(wStore[weekId][templateId])) {
      rawItems = JSON.parse(JSON.stringify(wStore[weekId][templateId]));
    } else if (typeof origGetDayItemsByTemplate === 'function') {
      rawItems = origGetDayItemsByTemplate(pid, templateId);
    }
    rawItems.forEach(it => {
      if (it.isSuperset && Array.isArray(it.subExercises)) {
        it.subExercises.forEach(sub => { if (sub.name) sub.name = canonicalName(sub.name); });
      } else if (it.name) {
        it.name = canonicalName(it.name);
      }
    });
    return rawItems;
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

  const origRenderHeaderActions = window.renderRoutineHeaderActions;
  window.renderRoutineHeaderActions = function (dayInfo, items) {
    if (typeof origRenderHeaderActions === 'function') {
      origRenderHeaderActions.apply(this, arguments);
    }
    const actionsEl = document.getElementById('routine-actions');
    if (!actionsEl || !dayInfo || !dayInfo.templateId) return;
    const weekId = getSelectedWeek();
    const hasWeeklyOverride = Boolean(ftWeeklyTemplateItems[weekId]?.[dayInfo.templateId]);
    if (hasWeeklyOverride && isAdmin() && !actionsEl.querySelector('button[onclick^="resetDayLayout("]')) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.title = 'Restaurar ejercicios originales';
      resetBtn.setAttribute('onclick', `resetDayLayout('${escAttr(dayInfo.templateId)}')`);
      resetBtn.className = 'w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/60 flex items-center justify-center active:scale-95 transition';
      resetBtn.innerHTML = `<i class="ph ph-arrow-counter-clockwise text-sm"></i>`;
      actionsEl.appendChild(resetBtn);
    }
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
    unifyExerciseCatalogAndRoutines();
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
    const exerciseName = canonicalName(customName || document.getElementById('add-ex-select')?.value || '');
    if (!exerciseName) return;
    const onlyThisWeek = Boolean(document.getElementById('add-ex-only-week')?.checked);
    const pid = getViewingPid();
    const syncAriel = isAdmin() && pid === 'alvaro' &&
      Boolean(document.getElementById('add-ex-sync-ariel')?.checked);
    const newSlot = {
      id: `extra-${Date.now()}`,
      muscle,
      name: exerciseName,
      isExtra: true
    };
    const items = window.getDayItemsByTemplate(pid, dayInfo.templateId);
    items.push(newSlot);
    saveTemplateItemsForScope(pid, dayInfo.templateId, items, onlyThisWeek);

    if (syncAriel && typeof window.resolveWeekSchedule === 'function') {
      const arielDay = window.resolveWeekSchedule('ariel', getSelectedWeek()).days.find(d => d.dayIndex === activeDayIndex);
      if (arielDay && arielDay.templateId) {
        const arielItems = window.getDayItemsByTemplate('ariel', arielDay.templateId);
        arielItems.push({ ...newSlot, id: `extra-ari-${Date.now()}` });
        saveTemplateItemsForScope('ariel', arielDay.templateId, arielItems, onlyThisWeek);
      }
    }

    syncCloudAfterChange({ affectsAriel: pid === 'ariel' || syncAriel });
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
    syncCloudAfterChange({ affectsAriel: isAdmin() && pid === 'ariel' });
    if (typeof currentExerciseIdx !== 'undefined') {
      currentExerciseIdx = Math.max(0, Math.min(currentExerciseIdx, items.length - 1));
    }
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    notify('Ejercicio extra eliminado');
  };

  const origResetDayLayout = window.resetDayLayout;
  window.resetDayLayout = function (templateId) {
    if (!isAdmin()) return;
    const pid = getViewingPid();
    const weekId = getSelectedWeek();
    if (ftWeeklyTemplateItems[weekId] && ftWeeklyTemplateItems[weekId][templateId]) {
      delete ftWeeklyTemplateItems[weekId][templateId];
      if (Object.keys(ftWeeklyTemplateItems[weekId]).length === 0) delete ftWeeklyTemplateItems[weekId];
      writeLS(pKey(pid, 'weeklyTemplateItems'), ftWeeklyTemplateItems);
    }
    if (typeof origResetDayLayout === 'function') {
      origResetDayLayout.apply(this, arguments);
    }
    syncCloudAfterChange({ affectsAriel: pid === 'ariel' });
  };

  window.ungroupSuperset = function (ssId) {
    if (!isAdmin()) return;
    const pid = getViewingPid();
    const { dayInfo } = getCurrentDayResolved();
    const tplId = dayInfo?.templateId;
    if (!tplId) return;

    const weekId = getSelectedWeek();
    const isWeekly = Boolean(ftWeeklyTemplateItems[weekId]?.[tplId]);
    const items = window.getDayItemsByTemplate(pid, tplId);
    const idx = items.findIndex(i => i.id === ssId && i.isSuperset);
    if (idx === -1) return;

    const subs = (items[idx].subExercises || []).map(s => {
      const copy = { ...s };
      delete copy.label;
      return copy;
    });
    items.splice(idx, 1, ...subs);
    saveTemplateItemsForScope(pid, tplId, items, isWeekly);

    syncCloudAfterChange({ affectsAriel: pid === 'ariel' });
    if (typeof currentExerciseIdx !== 'undefined') {
      currentExerciseIdx = Math.min(idx, items.length - 1);
    }
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    notify(isWeekly ? 'Super Serie semanal separada' : 'Super Serie separada en ejercicios individuales');
  };

  const origConfirmCombine = window.confirmCombineExercises;
  if (typeof origConfirmCombine === 'function') {
    window.confirmCombineExercises = function () {
      const onlyWeek = Boolean(document.getElementById('combine-only-week')?.checked);
      const pid = getViewingPid();
      const syncAriel = isAdmin() && pid === 'alvaro' && Boolean(document.getElementById('combine-sync-ariel')?.checked);
      if (!onlyWeek) {
        const res = origConfirmCombine.apply(this, arguments);
        syncCloudAfterChange({ affectsAriel: pid === 'ariel' || syncAriel });
        return res;
      }
      const { dayInfo } = getCurrentDayResolved();
      const tplId = dayInfo?.templateId;
      const prevPermOwn = tplId ? JSON.parse(JSON.stringify(readLS(pKey(pid, 'templateItems'), {}))) : null;
      const prevPermAriel = syncAriel ? JSON.parse(JSON.stringify(readLS(pKey('ariel', 'templateItems'), {}))) : null;
      const res = origConfirmCombine.apply(this, arguments);
      if (tplId) {
        const afterOwn = readLS(pKey(pid, 'templateItems'), {});
        if (afterOwn[tplId]) {
          saveTemplateItemsForScope(pid, tplId, afterOwn[tplId], true);
          writeLS(pKey(pid, 'templateItems'), prevPermOwn);
          if (typeof customTemplateItems !== 'undefined') {
            if (prevPermOwn[tplId]) customTemplateItems[tplId] = prevPermOwn[tplId];
            else delete customTemplateItems[tplId];
          }
        }
      }
      if (syncAriel && prevPermAriel) {
        const afterAriel = readLS(pKey('ariel', 'templateItems'), {});
        Object.keys(afterAriel).forEach(aTplId => {
          if (JSON.stringify(afterAriel[aTplId]) !== JSON.stringify(prevPermAriel[aTplId])) {
            saveTemplateItemsForScope('ariel', aTplId, afterAriel[aTplId], true);
          }
        });
        writeLS(pKey('ariel', 'templateItems'), prevPermAriel);
      }
      syncCloudAfterChange({ affectsAriel: pid === 'ariel' || syncAriel });
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
      notify('Super serie aplicada solo esta semana');
      return res;
    };
  }

  // ===================================================================
  // 7. SERIES UNILATERALES (Der./Izq.) + MYO-REPS + GUARDADO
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
      technique: normalizeTechId(rawSet.technique),
      techNote: rawSet.techNote || '',
      done: Boolean(rawSet.done)
    };
  }

  window.ensureSlotInputs = function (slotId, exerciseName) {
    const targetDate = getSelectedDateStr();
    const canonEx = canonicalName(exerciseName);
    const key = `${slotId}::${canonEx}`;
    const uni = isUnilateralExercise(canonEx);
    if (typeof activeExerciseInputs !== 'undefined' && activeExerciseInputs[key]) {
      activeExerciseInputs[key].forEach(s => {
        s.technique = normalizeTechId(s.technique);
        if (s.repsR === undefined) s.repsR = '';
        if (s.repsL === undefined) s.repsL = '';
        if (s.myoReps === undefined) s.myoReps = '';
        if (s.myoRepsR === undefined) s.myoRepsR = '';
        if (s.myoRepsL === undefined) s.myoRepsL = '';
      });
      return activeExerciseInputs[key];
    }

    const logSelected = window.findTodayLogForSlot(slotId, canonEx, targetDate);
    const logs = typeof trainingLogs !== 'undefined' ? trainingLogs : [];
    const lastLog = [...logs].reverse().find(l => sameExercise(l.exercise, canonEx) && l.date < targetDate) ||
      [...logs].reverse().find(l => sameExercise(l.exercise, canonEx));

    let result;
    if (logSelected && Array.isArray(logSelected.sets) && logSelected.sets.length > 0) {
      result = logSelected.sets.map(s => normalizeSetObj({ ...s, done: true }, uni));
    } else if (lastLog && Array.isArray(lastLog.sets) && lastLog.sets.length > 0) {
      result = lastLog.sets.map(s => ({
        weight: s.weight ?? '',
        reps: '',
        repsR: '',
        repsL: '',
        myoReps: '',
        myoRepsR: '',
        myoRepsL: '',
        unilateral: uni,
        rir: s.rir ?? '2',
        technique: 'normal',
        techNote: '',
        done: false
      }));
    } else {
      result = [
        { weight: '', reps: '', repsR: '', repsL: '', myoReps: '', myoRepsR: '', myoRepsL: '', unilateral: uni, rir: '2', technique: 'normal', techNote: '', done: false },
        { weight: '', reps: '', repsR: '', repsL: '', myoReps: '', myoRepsR: '', myoRepsL: '', unilateral: uni, rir: '1', technique: 'normal', techNote: '', done: false },
        { weight: '', reps: '', repsR: '', repsL: '', myoReps: '', myoRepsR: '', myoRepsL: '', unilateral: uni, rir: '1', technique: 'normal', techNote: '', done: false }
      ];
    }

    const coachCounts = readLS(pKey(getViewingPid(), 'coachSetCounts'), {});
    const targetSets = parseInt(coachCounts[canonEx] || coachCounts[exerciseName], 10);
    if (targetSets > 0) {
      while (result.length < targetSets) {
        const last = result[result.length - 1] || { weight: '', rir: '1' };
        result.push({
          weight: last.weight ?? '',
          reps: '',
          repsR: '',
          repsL: '',
          myoReps: '',
          myoRepsR: '',
          myoRepsL: '',
          unilateral: uni,
          rir: last.rir ?? '1',
          technique: 'normal',
          techNote: '',
          done: false
        });
      }
    }

    if (typeof activeExerciseInputs !== 'undefined') activeExerciseInputs[key] = result;
    return result;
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
    const cleanId = normalizeTechId(techId);
    s.technique = cleanId;
    if (FT_TECHS[cleanId]?.beyondFailure) s.rir = '0';
    if (cleanId === 'normal') {
      s.techNote = '';
      ftOpenTechRows[`${key}::${sIdx}`] = false;
    } else if (cleanId === 'myo') {
      if (s.myoReps === undefined) s.myoReps = '';
      if (s.myoRepsR === undefined) s.myoRepsR = '';
      if (s.myoRepsL === undefined) s.myoRepsL = '';
      ftOpenTechRows[`${key}::${sIdx}`] = false;
    }
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  window.addSet = function (key) {
    if (typeof activeExerciseInputs === 'undefined' || !Array.isArray(activeExerciseInputs[key])) return;
    const sets = activeExerciseInputs[key];
    const last = sets[sets.length - 1] || {};
    const exName = canonicalName((key || '').split('::')[1] || '');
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
    if (window.FitCloud && typeof window.FitCloud.recordArielSetCount === 'function') {
      window.FitCloud.recordArielSetCount(exName, sets.length);
    }
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  window.buildExerciseBodyHTML = function (slot, isInsideSuperset = false) {
    const exName = canonicalName(typeof getActiveExerciseName === 'function' ? getActiveExerciseName(slot) : slot.name);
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
          ${muscleOptions.map(opt => `<option value="${escAttr(opt.name)}" ${sameExercise(opt.name, exName) ? 'selected' : ''}>[${opt.tier || 'A'}-Tier] ${escHtml(opt.name)}</option>`).join('')}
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

    const rowsHTML = sets.map((set, sIdx) => {
      const rowKey = `${key}::${sIdx}`;
      const techId = normalizeTechId(set.technique);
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

  // Garantiza botón "Quitar" en ejercicios extra Y botón "Separar" en TODAS las superseries para el Coach
  const origBuildCard = window.buildExerciseCardElement;
  if (typeof origBuildCard === 'function') {
    window.buildExerciseCardElement = function (item) {
      const el = origBuildCard.apply(this, arguments);
      if (!el || !item) return el;

      if (item.isExtra) {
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

      if (item.isSuperset && isAdmin()) {
        const existingUngroup = el.querySelector('button[onclick^="ungroupSuperset("]');
        if (!existingUngroup) {
          const headerBar = el.firstElementChild;
          if (headerBar) {
            const sepBtn = document.createElement('button');
            sepBtn.type = 'button';
            sepBtn.title = 'Separar en ejercicios individuales';
            sepBtn.setAttribute('onclick', `ungroupSuperset('${escAttr(item.id)}')`);
            sepBtn.className = 'px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-purple-200 text-[11px] font-bold border border-purple-400/40 flex items-center gap-1 shrink-0 active:scale-95 transition';
            sepBtn.innerHTML = `<i class="ph ph-link-break text-purple-300"></i> Separar`;
            headerBar.classList.add('flex', 'items-center', 'justify-between', 'gap-2');
            headerBar.appendChild(sepBtn);
          }
        }
      }

      return el;
    };
  }

  window.persistExerciseLog = function (slotId, exName) {
    const canonEx = canonicalName(exName);
    const key = `${slotId}::${canonEx}`;
    const setsData = (typeof activeExerciseInputs !== 'undefined' && (activeExerciseInputs[key] || activeExerciseInputs[`${slotId}::${exName}`])) || [];
    const bwOnly = typeof isBodyweightOnlyExercise === 'function' ? isBodyweightOnlyExercise(canonEx) : false;
    const isDist = typeof isDistanceExercise === 'function' ? isDistanceExercise(canonEx) : false;
    const uniMode = !bwOnly && !isDist && isUnilateralExercise(canonEx);

    const validSets = [];
    setsData.forEach(s => {
      const w = bwOnly ? 0 : parseFloat(s.weight);
      const wOk = bwOnly || (!isNaN(w) && w >= 0);
      const techId = normalizeTechId(s.technique);
      if (uniMode) {
        const rR = parseInt(s.repsR, 10) || 0;
        const rL = parseInt(s.repsL, 10) || 0;
        if (wOk && (rR > 0 || rL > 0)) {
          const lim = rR > 0 && rL > 0 ? Math.min(rR, rL) : Math.max(rR, rL);
          const entry = {
            weight: w,
            unilateral: true,
            repsR: rR,
            repsL: rL,
            reps: lim,
            rir: String(s.rir ?? '1')
          };
          if (techId !== 'normal') {
            entry.technique = techId;
            if (techId === 'myo') {
              const mR = parseInt(s.myoRepsR, 10) || 0;
              const mL = parseInt(s.myoRepsL, 10) || 0;
              if (mR > 0) entry.myoRepsR = mR;
              if (mL > 0) entry.myoRepsL = mL;
              if (mR + mL > 0) entry.myoReps = mR + mL;
            }
            if (s.techNote && s.techNote.trim()) entry.techNote = s.techNote.trim();
          }
          s.done = true;
          validSets.push(entry);
        }
      } else {
        const r = parseInt(s.reps, 10) || 0;
        if (wOk && r > 0) {
          const entry = {
            weight: bwOnly ? 0 : w,
            reps: r,
            rir: bwOnly ? '' : String(s.rir ?? '1')
          };
          if (techId !== 'normal') {
            entry.technique = techId;
            if (techId === 'myo') {
              const m = parseInt(s.myoReps, 10) || 0;
              if (m > 0) entry.myoReps = m;
            }
            if (s.techNote && s.techNote.trim()) entry.techNote = s.techNote.trim();
          }
          s.done = true;
          validSets.push(entry);
        }
      }
    });

    if (validSets.length === 0) return false;
    const targetDate = getSelectedDateStr();
    trainingLogs = trainingLogs.filter(
      l => !(l.date === targetDate && sameExercise(l.exercise, canonEx) && (!l.slotId || l.slotId === slotId))
    );
    trainingLogs.push({ date: targetDate, slotId, exercise: canonEx, sets: validSets });
    trainingLogs.sort((a, b) => a.date.localeCompare(b.date));
    if (typeof safeWrite === 'function') safeWrite(pKey(getViewingPid(), 'logs'), trainingLogs);
    else writeLS(pKey(getViewingPid(), 'logs'), trainingLogs);
    return true;
  };

  // ===================================================================
  // 8. ANALÍTICAS UNIFICADAS (RESPETANDO ALIAS HISTÓRICOS DE ARIEL)
  // ===================================================================
  const origGetMuscle = window.getMuscleForExercise;
  if (typeof origGetMuscle === 'function') {
    window.getMuscleForExercise = function (exerciseName) {
      const canon = canonicalName(exerciseName);
      const t = norm(canon);
      if (t.includes('antebrazo') || t.includes('muneca') || t.includes('curl inverso')) {
        return 'Antebrazo';
      }
      return origGetMuscle.call(this, canon);
    };
  }

  window.computeExerciseStats = function (exerciseName) {
    const canon = canonicalName(exerciseName);
    const logs = (typeof trainingLogs !== 'undefined' ? trainingLogs : [])
      .filter(l => sameExercise(l.exercise, canon))
      .sort((a, b) => a.date.localeCompare(b.date));
    const bwOnly = typeof isBodyweightOnlyExercise === 'function' ? isBodyweightOnlyExercise(canon) : false;
    let bestVol = 0, best1RM = 0;
    const points = logs.map(l => {
      let vol = 0, max1RM = 0;
      (l.sets || []).forEach(s => {
        const w = parseFloat(s.weight) || 0;
        const r = s.unilateral
          ? (Math.min(parseInt(s.repsR, 10) || 0, parseInt(s.repsL, 10) || 0) || Math.max(parseInt(s.repsR, 10) || 0, parseInt(s.repsL, 10) || 0))
          : (parseInt(s.reps, 10) || 0);
        vol += bwOnly ? r : calcSetVolume(s);
        const techId = normalizeTechId(s.technique);
        const exclude = Boolean(FT_TECHS[techId]?.exclude1RM);
        if (!bwOnly && !exclude && w > 0 && r > 0) {
          const est = Math.round(w * (1 + r / 30));
          if (est > max1RM) max1RM = est;
        }
      });
      const rVol = Math.round(vol);
      if (rVol > bestVol) bestVol = rVol;
      if (max1RM > best1RM) best1RM = max1RM;
      return { date: l.date, volume: rVol, est1RM: max1RM, sets: l.sets || [] };
    });
    return { logs, points, bwOnly, bestVol, best1RM };
  };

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
      const m = window.getMuscleForExercise(canonicalName(l.exercise));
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
      const m = window.getMuscleForExercise(canonicalName(l.exercise));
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
  // 9. EXPORTACIÓN E IMPORTACIÓN JSON COMPLETA (v2.2.2)
  // ===================================================================
  window.exportData = function () {
    const pid = getViewingPid();
    const data = {
      app: 'FitTracker',
      version: UPGRADE_VERSION,
      profile: pid,
      logs: typeof trainingLogs !== 'undefined' ? trainingLogs : readLS(pKey(pid, 'logs'), []),
      readiness: typeof readinessLogs !== 'undefined' ? readinessLogs : readLS(pKey(pid, 'readiness'), {}),
      swaps: typeof exerciseSwaps !== 'undefined' ? exerciseSwaps : readLS(pKey(pid, 'swaps'), {}),
      templateItems: typeof customTemplateItems !== 'undefined' ? customTemplateItems : readLS(pKey(pid, 'templateItems'), {}),
      weeklyTemplateItems: readLS(pKey(pid, 'weeklyTemplateItems'), {}),
      unilateralPrefs: readLS(pKey(pid, 'unilateralPrefs'), {}),
      setupMemos: typeof setupMemos !== 'undefined' ? setupMemos : readLS(pKey(pid, 'setupMemos'), {}),
      exerciseImages: typeof exerciseImages !== 'undefined' ? exerciseImages : readLS(pKey(pid, 'exerciseImages'), {}),
      autoRest: typeof autoRestEnabled !== 'undefined' ? autoRestEnabled : true,
      bodyLogs: typeof bodyLogs !== 'undefined' ? bodyLogs : readLS(pKey(pid, 'bodyLogs'), []),
      lissLogs: typeof lissLogs !== 'undefined' ? lissLogs : readLS(pKey(pid, 'lissLogs'), []),
      tdeeTarget: typeof tdeeTarget !== 'undefined' ? tdeeTarget : 2400,
      weeklySchedule: readLS(pKey(pid, 'weeklySchedule'), {}),
      permSchedule: readLS(pKey(pid, 'permSchedule'), null)
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FitTracker_${pid}_${getTodayLocalStr()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    const name = (typeof USER_PROFILES !== 'undefined' && USER_PROFILES[pid]?.name) || pid;
    notify(`Backup ${UPGRADE_VERSION} de ${name} descargado`);
  };

  const origImportData = window.importData;
  if (typeof origImportData === 'function') {
    window.importData = function (event) {
      const file = event?.target?.files?.[0];
      if (file) {
        const pid = getViewingPid();
        const extraReader = new FileReader();
        extraReader.onload = (ev) => {
          try {
            const d = JSON.parse(ev.target.result);
            if (d && typeof d === 'object') {
              if (d.weeklyTemplateItems && typeof d.weeklyTemplateItems === 'object') {
                writeLS(pKey(pid, 'weeklyTemplateItems'), d.weeklyTemplateItems);
              }
              if (d.unilateralPrefs && typeof d.unilateralPrefs === 'object') {
                writeLS(pKey(pid, 'unilateralPrefs'), d.unilateralPrefs);
              }
              loadUpgradeProfileState(pid);
            }
          } catch {}
        };
        extraReader.readAsText(file);
      }
      return origImportData.apply(this, arguments);
    };
  }

  // ===================================================================
  // 10. HOOKS DE PERFIL Y ARRANQUE SEGURO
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
      unifyExerciseCatalogAndRoutines();
      const res = origEnterApp.apply(this, arguments);
      injectUIElements();
      updateWeekSelectorBars();
      if (typeof renderDaySelector === 'function') renderDaySelector();
      renderSideNavArrows();
      return res;
    };
  }

  function bootUpgrade() {
    unifyExerciseCatalogAndRoutines();
    ftSelectedWeekId = getCurrentMondayYMD();
    loadUpgradeProfileState(getViewingPid());
    injectUIElements();
    updateWeekSelectorBars();
    if (typeof renderDaySelector === 'function' && document.getElementById('days-container')) {
      renderDaySelector();
    }
    if (typeof rerenderCurrentDay === 'function' && document.getElementById('exercises-list')) {
      try {
        rerenderCurrentDay();
      } catch {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootUpgrade);
  } else {
    bootUpgrade();
  }
})();
