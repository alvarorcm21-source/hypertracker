/* =====================================================================
   FITTRACKER CONTROLS — v2.5.4
   1. Homogenización total de nombres (Title Case español + siglas RDL/Smith)
      + perfiles de descanso SNC sincronizados (sin tocar v21-upgrades.js)
   2. Bloqueo de registro en fechas distintas a "Hoy" (con Analíticas activas)
   3. Swapper completo con toda la Guía Nippard (sin botón duplicado)
   4. Sustraer cualquier ejercicio del día (semanal o permanente)
   5. Mover ejercicios con desplazamiento en cadena
   6. Parche anti-autocompletado de tarjetas + sync completo con Ariel y v21
===================================================================== */
(function () {
  'use strict';

  const CONTROLS_VERSION = 'v2.5.4';
  window.FITTRACKER_VERSION = CONTROLS_VERSION;

  // ---------------- ALIAS HOMOGÉNEOS (TITLE CASE ESTÁNDAR) ----------------
  const EXERCISE_NAME_ALIASES = {
    // Espalda y remos
    'remo con apoyo en pecho': 'Remo en T',
    'remo en t con apoyo al pecho': 'Remo en T',
    'remo en polea baja': 'Remo en Polea Baja Apoyado',
    'remo en polea baja apoyado': 'Remo en Polea Baja Apoyado',
    'remo unilateral en polea (iliac row)': 'Remo Unilateral en Polea (Iliac Row)',
    'dominadas lastradas / jalon pesado': 'Dominadas / Jalón al Pecho',
    'dominadas / jalon al pecho': 'Dominadas / Jalón al Pecho',

    // Piernas y glúteos
    'sentadilla barra baja / prensa pesada': 'Sentadilla con Barra',
    'sentadilla con barra': 'Sentadilla con Barra',
    'prensa de piernas / bulgara': 'Prensa con Pies Arriba',
    'prensa pesada': 'Prensa con Pies Arriba',
    'curl de isquios acostado': 'Curl de Isquios Sentado',
    'curl de isquios sentado': 'Curl de Isquios Sentado',
    'peso muerto rumano (rdl)': 'Peso Muerto Rumano (RDL)',
    'sentadilla bulgara (enfoque gluteo)': 'Sentadilla Búlgara (Enfoque Glúteo)',
    'zancadas caminando (lunges)': 'Zancadas Caminando (Lunges)',
    'patada de gluteo en polea': 'Patada de Glúteo en Polea',
    'abduccion de cadera en polea': 'Abducción de Cadera en Polea',
    'abduccion en polea con tobillera': 'Abducción en Polea con Tobillera',
    'aduccion de cadera en polea': 'Aducción de Cadera en Polea',
    'aduccion en polea / copenhagen plank': 'Aducción en Polea / Copenhagen Plank',

    // Gemelos (estandarizado a plural "Elevaciones")
    'elevacion gemelos sentado': 'Elevaciones de Gemelos Sentado',
    'elevaciones de gemelos sentado': 'Elevaciones de Gemelos Sentado',
    'elevaciones de gemelos de pie': 'Elevaciones de Gemelos de Pie',
    'elevaciones de gemelos en prensa': 'Elevaciones de Gemelos en Prensa',
    'elevaciones de gemelos a una pierna': 'Elevaciones de Gemelos a Una Pierna',

    // Pectoral, hombros y brazos
    'press de pecho en maquina': 'Press de Pecho en Máquina',
    'press inclinado en multipower (smith)': 'Press Inclinado en Multipower (Smith)',
    'press de hombros con mancuernas sentado': 'Press de Hombros con Mancuernas Sentado',
    'curl de biceps inclinado': 'Curl de Bíceps Inclinado',
    'extension triceps en polea': 'Extensión de Tríceps en Polea',
    'extension de triceps en polea': 'Extensión de Tríceps en Polea',
    'extension katana en polea': 'Extensión Katana en Polea',

    // Core y antebrazo
    'crunches abdominales': 'Crunches en Máquina',
    'elevaciones de piernas colgado': 'Elevaciones de Piernas Colgado',
    'elevaciones de rodillas en silla romana': 'Elevaciones de Rodillas en Silla Romana',
    'paseo de la maleta (unilateral)': 'Paseo de la Maleta (Unilateral)'
  };

  function normText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function canonicalName(name) {
    const raw = String(name || '').trim();
    if (!raw) return '';
    return EXERCISE_NAME_ALIASES[normText(raw)] || raw;
  }

  function sameExercise(a, b) {
    return normText(canonicalName(a)) === normText(canonicalName(b));
  }

  function normalizeItemsArray(items) {
    if (!Array.isArray(items)) return items;
    items.forEach(item => {
      if (!item) return;
      if (item.isSuperset && Array.isArray(item.subExercises)) {
        item.subExercises.forEach(sub => {
          if (sub && sub.name) sub.name = canonicalName(sub.name);
        });
      } else if (item.name) {
        item.name = canonicalName(item.name);
      }
    });
    return items;
  }

  function homogenizeAllExerciseNames() {
    // 1. Limpiar y unificar nippardExerciseDB (sin duplicados)
    if (typeof nippardExerciseDB !== 'undefined' && nippardExerciseDB) {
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
          if (!entry || !entry.name) return;
          const canon = canonicalName(entry.name);
          const key = normText(canon);
          if (seen.has(key)) return;
          seen.add(key);
          cleaned.push({ ...entry, name: canon });
        });
        nippardExerciseDB[muscle] = cleaned;
      });
    }

    // 2. Normalizar routineData y BASE_ROUTINES (Álvaro y Ariel)
    if (typeof routineData !== 'undefined' && Array.isArray(routineData)) {
      routineData.forEach(day => normalizeItemsArray(day?.items));
    }

    if (typeof BASE_ROUTINES !== 'undefined' && BASE_ROUTINES) {
      Object.keys(BASE_ROUTINES).forEach(pid => {
        (BASE_ROUTINES[pid] || []).forEach(day => normalizeItemsArray(day?.items));
      });
    }

    // 3. Re-sincronizar reglas de descanso SNC y compuestos pesados
    window.isHeavyBarbellCompound = function (exerciseName) {
      const t = normText(canonicalName(exerciseName));
      return [
        'sentadilla con barra',
        'sentadilla sumo',
        'peso muerto',
        'rdl',
        'press de banca',
        'press militar',
        'remo con barra',
        'buenos dias'
      ].some(k => t.includes(k));
    };

    window.getRestProfile = function (exerciseName) {
      const t = normText(canonicalName(exerciseName));
      if ([
        'sentadilla con barra',
        'peso muerto',
        'rdl',
        'buenos dias',
        'sentadilla sumo',
        'prensa con pies arriba'
      ].some(k => t.includes(k))) {
        return { seconds: 240, label: '4m', desc: 'Compuesto pesado inferior' };
      }
      if ([
        'press de banca',
        'press inclinado',
        'press militar',
        'dominadas / jalon al pecho',
        'remo con barra',
        'hip thrust',
        'prensa',
        'bulgara',
        'sentadilla hack',
        'sentadilla pendular'
      ].some(k => t.includes(k))) {
        return { seconds: 180, label: '3m', desc: 'Compuesto pesado' };
      }
      if ([
        'remo',
        'jalon',
        'press de pecho',
        'press de hombros',
        'fondos',
        'zancadas',
        'step-up'
      ].some(k => t.includes(k))) {
        return { seconds: 120, label: '2m', desc: 'Compuesto máquina / ligero' };
      }
      return { seconds: 90, label: '90s', desc: 'Aislamiento / Core' };
    };
  }

  function hookNameHomogenization() {
    window.canonicalExerciseName = canonicalName;
    window.sameExerciseName = sameExercise;

    const origGetActive = window.getActiveExerciseName;
    if (typeof origGetActive === 'function' && !origGetActive.__ftCanonHooked) {
      window.getActiveExerciseName = function () {
        return canonicalName(origGetActive.apply(this, arguments));
      };
      window.getActiveExerciseName.__ftCanonHooked = true;
    }

    const origFindToday = window.findTodayLogForSlot;
    if (typeof origFindToday === 'function' && !origFindToday.__ftCanonHooked) {
      window.findTodayLogForSlot = function (slotId, exerciseName, dateStr) {
        const targetDate = dateStr || getSelectedDate();
        const logs = typeof trainingLogs !== 'undefined' && Array.isArray(trainingLogs) ? trainingLogs : [];
        const bySlot = logs.find(l => l.date === targetDate && l.slotId === slotId && sameExercise(l.exercise, exerciseName));
        if (bySlot) return bySlot;
        return logs.find(l => l.date === targetDate && (!l.slotId || l.slotId === slotId) && sameExercise(l.exercise, exerciseName)) || null;
      };
      window.findTodayLogForSlot.__ftCanonHooked = true;
    }

    homogenizeAllExerciseNames();
  }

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
      const found = days.find(d => d && d.dayIndex === activeDayIndex);
      if (found) return found;
    }
    return null;
  }

  function getItemsForCurrentDay() {
    const dayInfo = getCurrentDayInfo();
    if (!dayInfo) return [];
    if (dayInfo.templateId && typeof window.getDayItemsByTemplate === 'function') {
      const list = window.getDayItemsByTemplate(getPid(), dayInfo.templateId);
      if (Array.isArray(list)) return normalizeItemsArray(list.map(it => ({ ...it })));
    }
    return Array.isArray(dayInfo.items) ? normalizeItemsArray(dayInfo.items.map(it => ({ ...it }))) : [];
  }

  function saveItemsForDay(templateId, newItems, onlyThisWeek) {
    const pid = getPid();
    const weekId = getWeek();
    const cleanItems = normalizeItemsArray(newItems);

    if (onlyThisWeek) {
      const key = pKey(pid, 'weeklyTemplateItems');
      const store = readLS(key, {});
      if (!store[weekId]) store[weekId] = {};
      store[weekId][templateId] = cleanItems;
      writeLS(key, store);
    } else {
      const key = pKey(pid, 'templateItems');
      const store = readLS(key, {});
      store[templateId] = cleanItems;
      writeLS(key, store);
      if (typeof customTemplateItems !== 'undefined') {
        customTemplateItems[templateId] = cleanItems;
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
          return normalizeItemsArray(wStore[weekId][templateId]);
        }

        const pStore = readLS(pKey(usePid, 'templateItems'), {});
        if (Array.isArray(pStore[templateId])) {
          return normalizeItemsArray(pStore[templateId]);
        }

        return normalizeItemsArray(origGet.apply(this, arguments));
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
    ['enterApp', 'adminSwitchViewingProfile', 'updateRoleAndDrawerUI', 'openConsoleDrawer'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftVerHooked) return;
      window[fnName] = function () {
        if (fnName === 'enterApp' || fnName === 'adminSwitchViewingProfile') {
          homogenizeAllExerciseNames();
        }
        const res = orig.apply(this, arguments);
        if (fnName === 'enterApp') {
          homogenizeAllExerciseNames();
        }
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
    homogenizeAllExerciseNames();
    ensureModals();
    const modal = document.getElementById('ft-full-swap-modal');
    const muscleSel = document.getElementById('ft-full-swap-muscle');
    const exSel = document.getElementById('ft-full-swap-ex');
    const titleEl = document.getElementById('ft-full-swap-current');
    if (!modal || !muscleSel || !exSel || typeof nippardExerciseDB === 'undefined') return;

    const canonCurrent = canonicalName(currentName);
    modal.dataset.slotId = slotId;
    if (titleEl) titleEl.innerText = canonCurrent || '';

    const muscles = Object.keys(nippardExerciseDB);
    let detected = typeof getMuscleForExercise === 'function' ? getMuscleForExercise(canonCurrent) : '';
    if (!nippardExerciseDB[detected]) detected = muscles[0] || '';

    muscleSel.innerHTML = muscles
      .map(m => `<option value="${escAttr(m)}" ${m === detected ? 'selected' : ''}>${escHtml(m)}</option>`)
      .join('');

    window.ftPopulateFullSwapExercises(detected, canonCurrent);
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  window.ftPopulateFullSwapExercises = function (muscle, currentName = '') {
    const exSel = document.getElementById('ft-full-swap-ex');
    if (!exSel || typeof nippardExerciseDB === 'undefined') return;
    const list = nippardExerciseDB[muscle] || [];
    exSel.innerHTML = list
      .map(opt => {
        const canonOpt = canonicalName(opt.name);
        return `<option value="${escAttr(canonOpt)}" ${sameExercise(canonOpt, currentName) ? 'selected' : ''}>[${opt.tier || 'A'}-Tier] ${escHtml(canonOpt)}</option>`;
      })
      .join('');
  };

  window.ftConfirmFullSwap = function () {
    const modal = document.getElementById('ft-full-swap-modal');
    const exSel = document.getElementById('ft-full-swap-ex');
    if (!modal || !exSel || !exSel.value) return;
    const slotId = modal.dataset.slotId;
    if (typeof window.changeSlotExercise === 'function') {
      window.changeSlotExercise(slotId, canonicalName(exSel.value));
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
    if (nameEl) nameEl.innerText = canonicalName(exName) || 'este ejercicio';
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

    const filtered = items.filter(it => String(it.id) !== String(slotId));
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
    const fromIdx = items.findIndex(it => String(it.id) === String(slotId));
    if (fromIdx === -1) {
      notify('No se pudo ubicar este ejercicio para moverlo', true);
      return;
    }

    const currentItem = items[fromIdx];
    const currentLabel = currentItem.isSuperset
      ? (currentItem.title || 'Super Serie')
      : canonicalName(typeof getActiveExerciseName === 'function' ? getActiveExerciseName(currentItem) : currentItem.name);

    modal.dataset.fromIdx = String(fromIdx);
    if (nameEl) nameEl.innerText = currentLabel;
    if (posEl) posEl.innerText = `#${fromIdx + 1}`;
    if (weekCheck) weekCheck.checked = true;

    selectEl.innerHTML = items.map((it, idx) => {
      const label = it.isSuperset
        ? (it.title || 'Super Serie')
        : canonicalName(typeof getActiveExerciseName === 'function' ? getActiveExerciseName(it) : it.name);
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
      : canonicalName(typeof getActiveExerciseName === 'function' ? getActiveExerciseName(moved) : moved.name);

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
        : canonicalName(typeof getActiveExerciseName === 'function' ? getActiveExerciseName(item) : item.name);

      // Blindaje de Title Case y siglas (RDL, Smith, etc.) en el encabezado
      if (!item.isSuperset && exName) {
        const titleEl = el.querySelector('h3');
        if (titleEl) {
          titleEl.classList.remove('capitalize');
          titleEl.textContent = exName;
        }
      }

      // Oculta el swapper duplicado de la cabecera (se usa el botón Cambiar de la barra compacta)
      const swapBtn = el.querySelector('button[onclick^="toggleSwapper("]');
      if (swapBtn && !item.isSuperset) {
        swapBtn.classList.add('hidden');
      }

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
    hookNameHomogenization();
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
