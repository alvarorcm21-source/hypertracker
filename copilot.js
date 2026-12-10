/* =====================================================================
   FITTRACKER COPILOT — v2.5.0
   1. Ficha de Perfil y Objetivos (Modo Copiloto / Variables / Nutrición)
   2. Motor de Progresión (Readiness, Doble Progresión, Salto Opcional)
   3. Regulador de Series Semanales (+1 / -1 serie con botón Aplicar)
   4. Detector de Deload y Estancamiento (estrictamente desde la 4ª sesión)
      con rotación segura filtrada por cuidados articulares (Guía Nippard)
===================================================================== */
(function () {
  'use strict';

  const COPILOT_VERSION = 'v2.5.2';

  const ALL_MUSCLES = [
    'Pectoral', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps',
    'Cuádriceps', 'Isquiosurales', 'Glúteos', 'Gemelos', 'Abdominales'
  ];

  const JOINT_OPTIONS = [
    { id: 'lumbar', label: 'Lumbar' },
    { id: 'hombros', label: 'Hombros' },
    { id: 'rodillas', label: 'Rodillas' },
    { id: 'munecas', label: 'Muñecas' }
  ];

  // Palabras clave a evitar al proponer reemplazos según cuidado articular
  const JOINT_AVOID_KEYWORDS = {
    lumbar: ['peso muerto convencional', 'barra baja', 'remo con barra', 'buenos dias', 'good morning', 'sentadilla trasera'],
    hombros: ['trasnuca', 'press militar barra', 'fondos profundos', 'remo al menton', 'upright row'],
    rodillas: ['sissy', 'sentadilla profunda', 'zancada con salto', 'salto al cajon'],
    munecas: ['barra recta', 'curl con barra recta', 'press con barra recta']
  };

  const DEFAULT_PROFILES = {
    alvaro: {
      mode: 'copilot',
      goal: 'hypertrophy',
      level: 'intermediate',
      daysPerWeek: 5,
      sessionMinutes: 70,
      priorityMuscles: ['Pectoral', 'Espalda'],
      jointCares: ['munecas', 'hombros', 'lumbar'],
      equipment: 'commercial',
      suggestWeightStep: false,
      sex: 'male',
      age: 30,
      heightCm: 175,
      weightKg: 78,
      nutritionPhase: 'maintenance',
      sleepTarget: 7.5
    },
    ariel: {
      mode: 'copilot',
      goal: 'recomp',
      level: 'intermediate',
      daysPerWeek: 4,
      sessionMinutes: 70,
      priorityMuscles: ['Espalda', 'Cuádriceps'],
      jointCares: ['lumbar'],
      equipment: 'commercial',
      suggestWeightStep: false,
      sex: 'male',
      age: 30,
      heightCm: 178,
      weightKg: 88,
      nutritionPhase: 'deficit',
      sleepTarget: 7.5
    }
  };

  // ---------------- HELPERS GENERALES ----------------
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

  function normText(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function notify(msg, isError = false) {
    if (typeof window.showToast === 'function') window.showToast(msg, isError);
    else alert(msg);
  }

  function getPid() {
    return typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
  }

  function getKey(pid, suffix) {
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

  function getToday() {
    if (typeof window.getTodayStr === 'function') return window.getTodayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getWeekId() {
    if (typeof window.getSelectedWeekId === 'function') return window.getSelectedWeekId();
    if (typeof window.getCurrentWeekId === 'function') return window.getCurrentWeekId();
    return getToday();
  }

  function daysBetween(ymdA, ymdB) {
    const a = new Date(`${ymdA}T00:00:00`);
    const b = new Date(`${ymdB}T00:00:00`);
    return Math.round((b - a) / 86400000);
  }

  function getLogs() {
    return typeof trainingLogs !== 'undefined' && Array.isArray(trainingLogs) ? trainingLogs : [];
  }

  function getReadinessMap() {
    return typeof readinessLogs !== 'undefined' && readinessLogs ? readinessLogs : {};
  }

  function isSameExercise(a, b) {
    if (typeof window.sameExercise === 'function') return window.sameExercise(a, b);
    return normText(a) === normText(b);
  }

  function isWarmupItem(item) {
    return Boolean(item?.isWarmup || normText(item?.id).includes('warmup') || normText(item?.name).includes('calentamiento'));
  }

  function isBeyondFailureSet(set) {
    const tech = String(set?.technique || 'normal').toLowerCase();
    if (['lp', 'ds', 'myo', 'partials', 'dropset'].includes(tech)) return true;
    if (typeof SET_TECHNIQUES !== 'undefined' && SET_TECHNIQUES[tech]?.beyondFailure) return true;
    return false;
  }

  function getEffectiveSetReps(set) {
    if (!set) return 0;
    if (set.unilateral) {
      const r = parseInt(set.repsR, 10) || 0;
      const l = parseInt(set.repsL, 10) || 0;
      if (r > 0 && l > 0) return Math.min(r, l);
      return Math.max(r, l);
    }
    return parseInt(set.reps, 10) || 0;
  }

  function getCleanSets(log) {
    if (!log || !Array.isArray(log.sets)) return [];
    return log.sets
      .filter(s => !isBeyondFailureSet(s))
      .map(s => ({
        weight: parseFloat(s.weight) || 0,
        reps: getEffectiveSetReps(s),
        rir: s.rir !== '' && s.rir !== undefined && s.rir !== null ? parseFloat(s.rir) : null
      }))
      .filter(s => s.reps > 0);
  }

  function estimate1RM(w, r) {
    if (!w || w <= 0 || !r || r <= 0) return 0;
    if (r === 1) return w;
    return w * (1 + r / 30);
  }

  // ---------------- PERFIL DE ATLETA (FICHA DE OBJETIVOS) ----------------
  function getAthleteProfile(pid = getPid()) {
    const base = DEFAULT_PROFILES[pid] || DEFAULT_PROFILES.alvaro;
    const saved = readLS(getKey(pid, 'athleteProfile'), null);
    return saved && typeof saved === 'object' ? { ...base, ...saved } : { ...base };
  }

  function saveAthleteProfile(pid, profileObj) {
    writeLS(getKey(pid, 'athleteProfile'), profileObj);
    if (window.FitCloud && typeof window.FitCloud.syncOwnCloud === 'function') {
      window.FitCloud.syncOwnCloud(400);
    }
  }

  function getDismissedMap(pid = getPid()) {
    return readLS(getKey(pid, 'copilotDismissed'), {});
  }

  function isDismissedThisWeek(tag) {
    const map = getDismissedMap();
    return map[tag] === getWeekId();
  }

  window.ftCopilotDismiss = function (tag) {
    const pid = getPid();
    const map = getDismissedMap(pid);
    map[tag] = getWeekId();
    writeLS(getKey(pid, 'copilotDismissed'), map);
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
    notify('Sugerencia oculta por esta semana');
  };

  // ---------------- CLASIFICACIÓN DE EJERCICIOS Y RANGOS ----------------
  function classifyExercise(exName) {
    const t = normText(exName);
    const primaryKeys = [
      'sentadilla', 'press de banca', 'banca', 'hip thrust', 'peso muerto',
      'rdl', 'hexagonal', 'press militar', 'dominadas'
    ];
    if (primaryKeys.some(k => t.includes(k))) return 'primary';

    const secondaryKeys = [
      'remo', 'jalon', 'prensa', 'hack', 'bulgara', 'zancada', 'lunge',
      'press inclinado', 'press de pecho', 'press de hombros', 'fondos', 'step-up'
    ];
    if (secondaryKeys.some(k => t.includes(k))) return 'secondary';

    return 'isolation';
  }

  function parseRepTarget(repTargetStr) {
    if (!repTargetStr) return null;
    const m = String(repTargetStr).match(/(\d+)\s*[-–]\s*(\d+)/);
    if (m) return { min: parseInt(m[1], 10), max: parseInt(m[2], 10) };
    const single = String(repTargetStr).match(/(\d+)/);
    if (single) {
      const v = parseInt(single[1], 10);
      return { min: Math.max(1, v - 1), max: v + 1 };
    }
    return null;
  }

  function getExerciseTargets(item, exName, profile) {
    const kind = classifyExercise(exName);
    const isStrength = profile.goal === 'strength';
    let min = 8, max = 12, targetRir = 1, stepKg = 2.5;

    if (kind === 'primary') {
      min = isStrength ? 4 : 6;
      max = isStrength ? 6 : 8;
      targetRir = 2;
      stepKg = 2.5;
    } else if (kind === 'secondary') {
      min = isStrength ? 6 : 8;
      max = isStrength ? 10 : 12;
      targetRir = 1;
      stepKg = 2.5;
    } else {
      min = isStrength ? 10 : 12;
      max = isStrength ? 12 : 15;
      targetRir = 1;
      stepKg = 1.25;
    }

    const parsed = parseRepTarget(item?.repTarget);
    if (parsed) {
      min = parsed.min;
      max = parsed.max;
    }

    return { kind, min, max, targetRir, stepKg };
  }

  // ---------------- MÉTRICAS DE READINESS, VOLUMEN Y ESTANCAMIENTO ----------------
  function getAvgReadiness(days = 7) {
    const rMap = getReadinessMap();
    const today = getToday();
    const scores = [];
    Object.entries(rMap).forEach(([date, entry]) => {
      const diff = daysBetween(date, today);
      if (diff >= 0 && diff < days && entry && Number.isFinite(Number(entry.score))) {
        scores.push(Number(entry.score));
      }
    });
    if (!scores.length) return null;
    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }

  function getMuscleWeeklySets(muscleName, offsetDaysStart = 0, spanDays = 7) {
    if (!muscleName) return 0;
    const today = getToday();
    const targetM = normText(muscleName);
    let total = 0;

    getLogs().forEach(l => {
      const diff = daysBetween(l.date, today);
      if (diff < offsetDaysStart || diff >= offsetDaysStart + spanDays) return;
      const m = typeof window.getMuscleForExercise === 'function' ? window.getMuscleForExercise(l.exercise) : '';
      if (normText(m) === targetM) {
        total += getCleanSets(l).length;
      }
    });
    return total;
  }

  function getConsecutiveTrainingWeeks() {
    const dates = [...new Set(getLogs().map(l => l.date))].sort();
    if (!dates.length) return 0;
    const today = getToday();
    let weeks = 0;
    for (let w = 0; w < 12; w++) {
      const hasLogInWeek = dates.some(d => {
        const diff = daysBetween(d, today);
        return diff >= w * 7 && diff < (w + 1) * 7;
      });
      if (hasLogInWeek) weeks++;
      else break;
    }
    return weeks;
  }

  function getSessionSummary(log) {
    const sets = getCleanSets(log);
    if (!sets.length) return null;
    const maxWeight = Math.max(...sets.map(s => s.weight));
    const maxReps = Math.max(...sets.map(s => s.reps));
    const totalReps = sets.reduce((acc, s) => acc + s.reps, 0);
    const best1RM = Math.max(...sets.map(s => estimate1RM(s.weight, s.reps)));
    const avgRirList = sets.map(s => s.rir).filter(v => v !== null);
    const minRir = avgRirList.length ? Math.min(...avgRirList) : null;
    return { date: log.date, sets, setCount: sets.length, maxWeight, maxReps, totalReps, best1RM, minRir };
  }

  function getExerciseHistory(exName, excludeToday = true) {
    const today = getToday();
    const filtered = getLogs()
      .filter(l => isSameExercise(l.exercise, exName) && (!excludeToday || l.date !== today))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Agrupar por fecha (si hay duplicado el mismo día, conserva el último)
    const byDate = new Map();
    filtered.forEach(l => byDate.set(l.date, l));
    return [...byDate.values()].map(getSessionSummary).filter(Boolean);
  }

  // ---------------- CAPA 4A: DETECTOR DE DELOAD ----------------
  function evaluateDeloadSignal(profile) {
    if (localStorage.getItem('fittracker::deloadMode') === 'true') return null;
    if (isDismissedThisWeek('deload')) return null;

    const rMap = getReadinessMap();
    const recentReadiness = Object.entries(rMap)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 3)
      .map(([, v]) => Number(v?.score))
      .filter(Number.isFinite);

    // Reactivo: 3 sesiones seguidas con Readiness < 65
    if (recentReadiness.length === 3 && recentReadiness.every(s => s < 65)) {
      return {
        reason: 'reactivo',
        title: 'Fatiga acumulada detectada',
        detail: 'Llevas 3 registros seguidos con Readiness bajo 65. Conviene activar 1 semana de Deload (volumen −30/50%, RIR 3–4).'
      };
    }

    // Preventivo: 5–6 semanas (4–5 en déficit)
    const threshold = profile.nutritionPhase === 'deficit' ? 4 : 5;
    const weeks = getConsecutiveTrainingWeeks();
    if (weeks >= threshold) {
      return {
        reason: 'preventivo',
        title: `Semana ${weeks} de carga consecutiva`,
        detail: `Tu bloque ya acumula ${weeks} semanas seguidas${profile.nutritionPhase === 'deficit' ? ' en déficit' : ''}. Puedes activar 1 semana de Deload para limpiar fatiga.`
      };
    }

    return null;
  }

  window.ftCopilotEnableDeload = function () {
    localStorage.setItem('fittracker::deloadMode', 'true');
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
    notify('Modo Deload activado (recorta 1–2 series y trabaja en RIR 3–4)');
  };

  // ---------------- CAPA 4B: ESTANCAMIENTO (ESTRICTAMENTE 4ª SESIÓN) ----------------
  function getSafeReplacements(exName, muscleName, profile) {
    if (typeof nippardExerciseDB === 'undefined') return [];
    const muscleKey = (muscleName && nippardExerciseDB[muscleName])
      ? muscleName
      : (typeof window.getMuscleForExercise === 'function' ? window.getMuscleForExercise(exName) : '');
    const pool = nippardExerciseDB[muscleKey] || [];
    const cares = Array.isArray(profile.jointCares) ? profile.jointCares : [];

    const avoidList = [];
    cares.forEach(c => {
      if (JOINT_AVOID_KEYWORDS[c]) avoidList.push(...JOINT_AVOID_KEYWORDS[c]);
    });

    const filtered = pool.filter(opt => {
      if (isSameExercise(opt.name, exName)) return false;
      const n = normText(opt.name);
      if (avoidList.some(k => n.includes(k))) return false;
      return true;
    });

    // Priorizar S-Tier primero, luego A-Tier
    filtered.sort((a, b) => (a.tier === 'S' ? 0 : 1) - (b.tier === 'S' ? 0 : 1));
    return filtered.slice(0, 2);
  }

  function detectPlateau4thSession(exName, history, rMap) {
    // Estrictamente a partir de la 4ª sesión consecutiva sin progreso
    if (history.length < 4) return false;
    const last4 = history.slice(-4);

    // Excluir si alguna de las 4 tuvo Readiness < 65 (fatiga puntual, no estancamiento real)
    const hasLowReadiness = last4.some(s => {
      const r = rMap[s.date];
      return r && Number(r.score) < 65;
    });
    if (hasLowReadiness) return false;

    const first = last4[0];
    const last = last4[3];
    // Verifica que no haya subido ni peso máximo ni repeticiones totales ni 1RM estimado
    const noWeightGain = last.maxWeight <= first.maxWeight;
    const noRepGain = last.totalReps <= first.totalReps && last.maxReps <= first.maxReps;
    const no1RMGain = last.best1RM <= first.best1RM * 1.01;

    return noWeightGain && noRepGain && no1RMGain;
  }

  // ---------------- MOTOR PRINCIPAL POR EJERCICIO ----------------
  function evaluateExerciseCopilot(item, exName, profile) {
    const today = getToday();
    const rMap = getReadinessMap();
    const todayReadiness = rMap[today];
    const bwOnly = typeof window.isBodyweightOnlyExercise === 'function' ? window.isBodyweightOnlyExercise(exName) : false;
    const targets = getExerciseTargets(item, exName, profile);
    const history = getExerciseHistory(exName, true);

    const result = {
      badge: null,         // { tone: 'emerald'|'cyan'|'amber', icon, text }
      volumeAction: null,  // { type: 'add'|'sub'|'reset', text }
      plateau: null        // { replacements: [...], canAddSet: bool }
    };

    // 1. Modo Deload activo
    if (localStorage.getItem('fittracker::deloadMode') === 'true') {
      result.badge = {
        tone: 'amber',
        icon: 'ph-battery-charging',
        text: `Deload activo: haz 1–2 series menos y mantén RIR 3–4${targets.kind === 'primary' ? ' (−5/10% carga)' : ''}`
      };
      return result;
    }

    // 2. Freno diario por Readiness < 65
    if (todayReadiness && Number(todayReadiness.score) < 65) {
      result.badge = {
        tone: 'amber',
        icon: 'ph-warning-circle',
        text: `Readiness ${todayReadiness.score}/100: mantén el peso anterior y trabaja en RIR 2–3`
      };
      return result;
    }

    // 3. Primera sesión (Calibración)
    if (!history.length) {
      result.badge = {
        tone: 'cyan',
        icon: 'ph-compass',
        text: `Calibración: busca un peso sólido para ${targets.min}–${targets.max} reps (RIR ${targets.targetRir})`
      };
      return result;
    }

    const last = history[history.length - 1];
    const prev = history.length >= 2 ? history[history.length - 2] : null;
    const allHitTop = last.sets.every(s => s.reps >= targets.max);
    const avgRirOk = last.sets.every(s => s.rir === null || s.rir >= targets.targetRir);

    // 4. Árbol de decisión Carga / Reps
    if (bwOnly) {
      result.badge = {
        tone: 'emerald',
        icon: 'ph-trend-up',
        text: `Peso corporal: intenta superar ${last.maxReps} reps en tu mejor serie (RIR ${targets.targetRir})`
      };
    } else if (prev && last.maxWeight > prev.maxWeight && last.maxReps <= targets.min - 2) {
      // Plan B para saltos grandes de mancuernas/placas
      result.badge = {
        tone: 'amber',
        icon: 'ph-arrow-counter-clockwise',
        text: `Salto exigente (${last.maxWeight} kg): vuelve a ${prev.maxWeight} kg y empuja ${targets.max + 1}–${targets.max + 2} reps antes de reintentar`
      };
    } else if (profile.level === 'beginner' && targets.kind === 'primary' && last.sets.every(s => s.reps >= targets.min) && avgRirOk) {
      const nextStepTxt = profile.suggestWeightStep
        ? `+${targets.stepKg} kg (a ${last.maxWeight + targets.stepKg} kg)`
        : 'al siguiente peso disponible';
      result.badge = {
        tone: 'emerald',
        icon: 'ph-arrow-circle-up',
        text: `Progresión lineal: sube ${nextStepTxt} manteniendo ${targets.min}–${targets.max} reps`
      };
    } else if (allHitTop && avgRirOk) {
      const nextStepTxt = profile.suggestWeightStep
        ? `+${targets.stepKg} kg (a ${last.maxWeight + targets.stepKg} kg)`
        : '(siguiente disponible en el gym)';
      result.badge = {
        tone: 'emerald',
        icon: 'ph-arrow-circle-up',
        text: `Listo para subir peso ${nextStepTxt} y volver a ${targets.min} reps`
      };
    } else if ((targets.kind === 'primary' && last.minRir !== null && last.minRir === 0) || (prev && last.maxWeight > prev.maxWeight && last.maxReps < targets.min)) {
      result.badge = {
        tone: 'cyan',
        icon: 'ph-shield-check',
        text: `Consolida ${last.maxWeight} kg con técnica limpia hasta dominar ${targets.min}–${targets.max} reps (RIR ${targets.targetRir})`
      };
    } else {
      result.badge = {
        tone: 'cyan',
        icon: 'ph-plus-circle',
        text: `Mantén ${last.maxWeight} kg y busca +1 rep en al menos una serie (meta ${targets.min}–${targets.max})`
      };
    }

    // 5. Regulador de Series Semanales (cada 2 semanas)
    const muscle = item.muscle || (typeof window.getMuscleForExercise === 'function' ? window.getMuscleForExercise(exName) : '');
    const isPriority = Array.isArray(profile.priorityMuscles) && profile.priorityMuscles.some(m => normText(m) === normText(muscle));
    const maxWeekly = profile.level === 'beginner' ? 12 : (isPriority ? 20 : 14);
    const setsW1 = getMuscleWeeklySets(muscle, 0, 7);
    const setsW2 = getMuscleWeeklySets(muscle, 7, 7);
    const avgReadiness = getAvgReadiness(7);

    // Si subió de peso y venía haciendo > 3 series, sugerir volver a base
    if (prev && last.maxWeight > prev.maxWeight && last.setCount > 3 && !isDismissedThisWeek(`vol_${item.id}`)) {
      result.volumeAction = {
        type: 'reset',
        text: `Subiste carga con ${last.setCount} series. Puedes volver a 3 series base con este nuevo peso.`
      };
    }
    // Caída de rendimiento 2 sesiones seguidas con buen Readiness -> recorte preventivo -1 serie
    else if (history.length >= 3 && !isDismissedThisWeek(`vol_${item.id}`)) {
      const s1 = history[history.length - 3];
      const s2 = history[history.length - 2];
      const s3 = history[history.length - 1];
      const dropTwo = s3.best1RM < s2.best1RM && s2.best1RM < s1.best1RM;
      if (dropTwo && (avgReadiness === null || avgReadiness >= 65) && last.setCount > 2) {
        result.volumeAction = {
          type: 'sub',
          text: `Rendimiento a la baja 2 sesiones seguidas en ${muscle || exName}. Sugerencia: recortar −1 serie hoy.`
        };
      }
    }

    // Margen para +1 serie (2 semanas estables + Readiness >= 72 + no déficit + bajo techo)
    if (
      !result.volumeAction &&
      setsW1 > 0 && setsW2 > 0 &&
      setsW1 < maxWeekly &&
      profile.nutritionPhase !== 'deficit' &&
      (avgReadiness === null || avgReadiness >= 72) &&
      profile.sessionMinutes >= 60 &&
      last.setCount < 5 &&
      !isDismissedThisWeek(`vol_${item.id}`)
    ) {
      result.volumeAction = {
        type: 'add',
        text: `${muscle}: ${setsW1} series esta semana (techo ${maxWeekly}) y buena recuperación. Puedes sumar +1 serie.`
      };
    }

    // 6. Detector de Estancamiento (4ª sesión consecutiva)
    if (detectPlateau4thSession(exName, history, rMap) && !isDismissedThisWeek(`plat_${item.id}`)) {
      const replacements = getSafeReplacements(exName, muscle, profile);
      const canAddSet = profile.nutritionPhase !== 'deficit' && setsW1 < maxWeekly && last.setCount < 5;
      result.plateau = { replacements, canAddSet };
    }

    return result;
  }

  // ---------------- ACCIONES DEL COPILOTO SOBRE LA TARJETA ----------------
  window.ftCopilotAddOneSet = function (slotId) {
    const card = document.querySelector(`[data-ft-copilot-slot="${slotId}"]`);
    const addBtn = card?.querySelector('button[onclick^="addSet("]');
    if (addBtn) {
      addBtn.click();
      notify('Copiloto: +1 serie agregada a este ejercicio');
    } else {
      notify('Usa el botón + Agregar Serie de la tarjeta para sumar la serie');
    }
  };

  window.ftCopilotSubOneSet = function (slotId) {
    const card = document.querySelector(`[data-ft-copilot-slot="${slotId}"]`);
    const remBtns = card?.querySelectorAll('button[onclick^="removeSet("]');
    if (remBtns && remBtns.length > 1) {
      remBtns[remBtns.length - 1].click();
      notify('Copiloto: −1 serie recortada para cuidar recuperación');
    } else {
      notify('Quita la última serie manualmente desde la tabla');
    }
  };

  window.ftCopilotApplySwap = function (slotId, newExName) {
    if (typeof window.changeSlotExercise === 'function') {
      window.changeSlotExercise(slotId, newExName);
      notify(`Copiloto: ejercicio rotado a ${newExName}`);
    }
  };

  // ---------------- MODAL FICHA DE PERFIL Y OBJETIVOS ----------------
  function ensureProfileModal() {
    if (document.getElementById('ft-copilot-profile-modal')) return;

    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div id="ft-copilot-profile-modal" class="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-[92] hidden items-end sm:items-center justify-center p-3 sm:p-4">
        <div class="bg-[#0f172a] w-full max-w-lg max-h-[90vh] rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0b1222]">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Copiloto · FitTracker ${COPILOT_VERSION}</span>
              <h3 class="text-base font-extrabold text-white">Perfil y Objetivos</h3>
            </div>
            <button type="button" onclick="ftCloseCopilotProfile()" class="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <div class="p-5 overflow-y-auto space-y-5 text-xs">
            <!-- BLOQUE A: MODO -->
            <div class="space-y-2">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">A. Modo de Trabajo</p>
              <div class="grid grid-cols-1 gap-2">
                <label class="flex items-start gap-3 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 cursor-pointer">
                  <input type="radio" name="cp-mode" value="copilot" class="mt-0.5 accent-emerald-500">
                  <div>
                    <span class="font-bold text-emerald-300 block">Conservar mi rutina actual (Copiloto)</span>
                    <span class="text-[11px] text-slate-400">Sugiere cargas, series, descargas y rotaciones sobre lo que ya entrenas.</span>
                  </div>
                </label>
                <label class="flex items-start gap-3 p-3 rounded-2xl bg-slate-900 border border-slate-800 opacity-75 cursor-pointer">
                  <input type="radio" name="cp-mode" value="wizard" class="mt-0.5 accent-purple-500">
                  <div>
                    <span class="font-bold text-slate-200 block">Generador desde cero (Wizard · Fase 3D)</span>
                    <span class="text-[11px] text-slate-400">Dejará tus datos listos para cuando quieras generar un bloque nuevo desde cero.</span>
                  </div>
                </label>
              </div>
            </div>

            <!-- BLOQUE B: ENTRENAMIENTO -->
            <div class="space-y-3 pt-2 border-t border-slate-800">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">B. Variables de Entrenamiento</p>

              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="text-[11px] text-slate-400 font-semibold block mb-1">Meta principal</label>
                  <select id="cp-goal" class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="hypertrophy">Hipertrofia</option>
                    <option value="strength">Fuerza</option>
                    <option value="recomp">Recomposición / Grasa</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] text-slate-400 font-semibold block mb-1">Nivel</label>
                  <select id="cp-level" class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="beginner">Principiante</option>
                    <option value="intermediate">Intermedio</option>
                    <option value="advanced">Avanzado</option>
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-2.5">
                <div>
                  <label class="text-[11px] text-slate-400 font-semibold block mb-1">Días / sem</label>
                  <select id="cp-days" class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="2">2 días</option>
                    <option value="3">3 días</option>
                    <option value="4">4 días</option>
                    <option value="5">5 días</option>
                    <option value="6">6 días</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] text-slate-400 font-semibold block mb-1">Duración</label>
                  <select id="cp-mins" class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="45">40–45 min</option>
                    <option value="70">60–75 min</option>
                    <option value="90">80–90 min</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] text-slate-400 font-semibold block mb-1">Equipo</label>
                  <select id="cp-equip" class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="commercial">Gym full</option>
                    <option value="basic">Gym básico</option>
                    <option value="home">Casa</option>
                  </select>
                </div>
              </div>

              <div>
                <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">Prioridad muscular (máx. 2)</label>
                <div id="cp-priority-wrap" class="flex flex-wrap gap-1.5"></div>
              </div>

              <div>
                <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">Cuidados articulares</label>
                <div id="cp-joints-wrap" class="flex flex-wrap gap-1.5"></div>
              </div>

              <label class="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900 border border-slate-800 cursor-pointer">
                <div>
                  <span class="font-bold text-slate-200 block">Sugerir salto exacto en kg (opcional)</span>
                  <span class="text-[11px] text-slate-400">Apagado: solo avisa cuándo subir al siguiente peso disponible del gym.</span>
                </div>
                <input type="checkbox" id="cp-step-kg" class="w-5 h-5 accent-cyan-500 shrink-0">
              </label>
            </div>

            <!-- BLOQUE C: NUTRICIÓN Y RECUPERACIÓN -->
            <div class="space-y-3 pt-2 border-t border-slate-800">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">C. Nutrición y Recuperación</p>

              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="text-[11px] text-slate-400 font-semibold block mb-1">Fase nutricional</label>
                  <select id="cp-phase" class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="deficit">Déficit (protege fatiga)</option>
                    <option value="maintenance">Mantenimiento</option>
                    <option value="surplus">Superávit</option>
                  </select>
                </div>
                <div>
                  <label class="text-[11px] text-slate-400 font-semibold block mb-1">Sueño objetivo (h)</label>
                  <input type="number" step="0.5" min="5" max="10" id="cp-sleep" class="w-full rounded-xl px-3 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                </div>
              </div>

              <div class="grid grid-cols-4 gap-2">
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Sexo</label>
                  <select id="cp-sex" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="male">H</option>
                    <option value="female">M</option>
                  </select>
                </div>
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Edad</label>
                  <input type="number" id="cp-age" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold text-center outline-none">
                </div>
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Altura cm</label>
                  <input type="number" id="cp-height" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold text-center outline-none">
                </div>
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Peso kg</label>
                  <input type="number" step="0.1" id="cp-weight" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold text-center outline-none">
                </div>
              </div>

              <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                <span id="cp-tdee-preview" class="text-[11px] text-slate-300">TDEE estimado: — kcal</span>
                <button type="button" onclick="ftCopilotApplyTdee()" class="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                  Usar en Peso &amp; Kcal
                </button>
              </div>
            </div>
          </div>

          <div class="p-4 border-t border-slate-800 bg-[#0b1222]">
            <button type="button" onclick="ftSaveCopilotProfile()" class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-lg active:scale-95 transition">
              Guardar Perfil Copiloto
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
  }

  function calcEstimatedTdeeFromForm() {
    const sex = document.getElementById('cp-sex')?.value || 'male';
    const age = parseFloat(document.getElementById('cp-age')?.value) || 30;
    const h = parseFloat(document.getElementById('cp-height')?.value) || 175;
    const w = parseFloat(document.getElementById('cp-weight')?.value) || 75;
    const days = parseInt(document.getElementById('cp-days')?.value, 10) || 4;
    const phase = document.getElementById('cp-phase')?.value || 'maintenance';

    const bmr = (10 * w) + (6.25 * h) - (5 * age) + (sex === 'male' ? 5 : -161);
    const mult = days <= 2 ? 1.375 : (days <= 4 ? 1.55 : 1.65);
    let tdee = Math.round((bmr * mult) / 50) * 50;
    if (phase === 'deficit') tdee -= 350;
    if (phase === 'surplus') tdee += 250;
    return Math.max(1400, tdee);
  }

  function refreshTdeePreview() {
    const el = document.getElementById('cp-tdee-preview');
    if (el) el.innerHTML = `Meta estimada: <strong class="text-emerald-300">${calcEstimatedTdeeFromForm()} kcal/día</strong>`;
  }

  window.ftCopilotApplyTdee = function () {
    const kcal = calcEstimatedTdeeFromForm();
    if (typeof window.saveTdeeTarget === 'function') {
      window.saveTdeeTarget(kcal);
    } else {
      writeLS(getKey(getPid(), 'tdeeTarget'), kcal);
    }
    notify(`Meta calórica actualizada a ${kcal} kcal`);
  };

  window.ftToggleCopilotChip = function (btn, group) {
    const isActive = btn.dataset.active === '1';
    if (!isActive && group === 'priority') {
      const activeCount = document.querySelectorAll('#cp-priority-wrap button[data-active="1"]').length;
      if (activeCount >= 2) {
        notify('Puedes elegir máximo 2 grupos musculares prioritarios', true);
        return;
      }
    }
    btn.dataset.active = isActive ? '0' : '1';
    btn.className = isActive
      ? 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-900 text-slate-400 border border-slate-700 transition'
      : (group === 'priority'
          ? 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 transition'
          : 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/50 transition');
  };

  window.ftOpenCopilotProfile = function () {
    if (typeof window.closeConsoleDrawer === 'function') window.closeConsoleDrawer();
    ensureProfileModal();
    const prof = getAthleteProfile();

    document.querySelectorAll('input[name="cp-mode"]').forEach(r => {
      r.checked = r.value === (prof.mode || 'copilot');
    });
    document.getElementById('cp-goal').value = prof.goal || 'hypertrophy';
    document.getElementById('cp-level').value = prof.level || 'intermediate';
    document.getElementById('cp-days').value = String(prof.daysPerWeek || 4);
    document.getElementById('cp-mins').value = String(prof.sessionMinutes || 70);
    document.getElementById('cp-equip').value = prof.equipment || 'commercial';
    document.getElementById('cp-step-kg').checked = Boolean(prof.suggestWeightStep);
    document.getElementById('cp-phase').value = prof.nutritionPhase || 'maintenance';
    document.getElementById('cp-sleep').value = prof.sleepTarget ?? 7.5;
    document.getElementById('cp-sex').value = prof.sex || 'male';
    document.getElementById('cp-age').value = prof.age ?? 30;
    document.getElementById('cp-height').value = prof.heightCm ?? 175;
    document.getElementById('cp-weight').value = prof.weightKg ?? 78;

    const prioWrap = document.getElementById('cp-priority-wrap');
    prioWrap.innerHTML = ALL_MUSCLES.map(m => {
      const on = (prof.priorityMuscles || []).includes(m);
      return `<button type="button" data-val="${escAttr(m)}" data-active="${on ? '1' : '0'}" onclick="ftToggleCopilotChip(this, 'priority')"
        class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${on ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50' : 'bg-slate-900 text-slate-400 border border-slate-700'} transition">${escHtml(m)}</button>`;
    }).join('');

    const jointWrap = document.getElementById('cp-joints-wrap');
    jointWrap.innerHTML = JOINT_OPTIONS.map(j => {
      const on = (prof.jointCares || []).includes(j.id);
      return `<button type="button" data-val="${escAttr(j.id)}" data-active="${on ? '1' : '0'}" onclick="ftToggleCopilotChip(this, 'joint')"
        class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${on ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50' : 'bg-slate-900 text-slate-400 border border-slate-700'} transition">${escHtml(j.label)}</button>`;
    }).join('');

    ['cp-sex', 'cp-age', 'cp-height', 'cp-weight', 'cp-days', 'cp-phase'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.oninput = refreshTdeePreview;
    });
    refreshTdeePreview();

    const m = document.getElementById('ft-copilot-profile-modal');
    m.classList.remove('hidden');
    m.classList.add('flex');
  };

  window.ftCloseCopilotProfile = function () {
    const m = document.getElementById('ft-copilot-profile-modal');
    if (m) {
      m.classList.add('hidden');
      m.classList.remove('flex');
    }
  };

  window.ftSaveCopilotProfile = function () {
    const pid = getPid();
    const modeRadio = document.querySelector('input[name="cp-mode"]:checked');
    const priorityMuscles = [...document.querySelectorAll('#cp-priority-wrap button[data-active="1"]')].map(b => b.dataset.val);
    const jointCares = [...document.querySelectorAll('#cp-joints-wrap button[data-active="1"]')].map(b => b.dataset.val);

    const updated = {
      mode: modeRadio ? modeRadio.value : 'copilot',
      goal: document.getElementById('cp-goal').value,
      level: document.getElementById('cp-level').value,
      daysPerWeek: parseInt(document.getElementById('cp-days').value, 10) || 4,
      sessionMinutes: parseInt(document.getElementById('cp-mins').value, 10) || 70,
      equipment: document.getElementById('cp-equip').value,
      suggestWeightStep: document.getElementById('cp-step-kg').checked,
      priorityMuscles,
      jointCares,
      nutritionPhase: document.getElementById('cp-phase').value,
      sleepTarget: parseFloat(document.getElementById('cp-sleep').value) || 7.5,
      sex: document.getElementById('cp-sex').value,
      age: parseInt(document.getElementById('cp-age').value, 10) || 30,
      heightCm: parseInt(document.getElementById('cp-height').value, 10) || 175,
      weightKg: parseFloat(document.getElementById('cp-weight').value) || 75
    };

    saveAthleteProfile(pid, updated);
    window.ftCloseCopilotProfile();
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
    notify('Perfil Copiloto guardado');
  };

  // ---------------- INYECCIÓN EN MENÚ LATERAL Y VERSIÓN ----------------
  function injectDrawerButton() {
    if (document.getElementById('ft-copilot-drawer-btn')) return;
    const anchor = document.getElementById('btn-coach-export-plan') || document.getElementById('btn-trainee-import-plan');
    if (!anchor || !anchor.parentElement) return;

    const btn = document.createElement('button');
    btn.id = 'ft-copilot-drawer-btn';
    btn.type = 'button';
    btn.setAttribute('onclick', 'ftOpenCopilotProfile()');
    btn.className = 'w-full px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-2.5 transition mb-2';
    btn.innerHTML = '<i class="ph ph-sliders-horizontal text-base"></i> Perfil y Objetivos (Copiloto)';

    anchor.parentElement.insertBefore(btn, anchor);
  }

  function updateVersionLabel() {
    const verEl = document.getElementById('fittracker-real-version');
    if (verEl) verEl.textContent = `FitTracker ${COPILOT_VERSION} · Copiloto`;
  }

  // ---------------- RENDER DEL COPILOTO EN TARJETAS Y BANNER DELOAD ----------------
  function renderDeloadBanner() {
    const host = document.getElementById('view-workout');
    if (!host) return;
    const old = document.getElementById('ft-copilot-deload-banner');
    if (old) old.remove();

    const signal = evaluateDeloadSignal(getAthleteProfile());
    if (!signal) return;

    const box = document.createElement('div');
    box.id = 'ft-copilot-deload-banner';
    box.className = 'p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/35 space-y-2.5';
    box.innerHTML = `
      <div class="flex items-start gap-2.5">
        <i class="ph ph-battery-warning text-lg text-amber-400 shrink-0 mt-0.5"></i>
        <div class="min-w-0">
          <p class="text-xs font-extrabold text-amber-200">${escHtml(signal.title)}</p>
          <p class="text-[11px] text-slate-300 leading-snug mt-0.5">${escHtml(signal.detail)}</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" onclick="ftCopilotEnableDeload()" class="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold active:scale-95 transition">
          Activar Deload (1 sem)
        </button>
        <button type="button" onclick="ftCopilotDismiss('deload')" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold">
          Ignorar
        </button>
      </div>
    `;

    const listEl = document.getElementById('exercises-list');
    if (listEl && listEl.parentNode) listEl.parentNode.insertBefore(box, listEl);
  }

  function hookCopilotIntoCards() {
    const origBuild = window.buildExerciseCardElement;
    if (typeof origBuild !== 'function' || origBuild.__ftCopilotHooked) return;

    window.buildExerciseCardElement = function (item) {
      const el = origBuild.apply(this, arguments);
      if (!el || !item || isWarmupItem(item) || item.isSuperset) return el;

      el.setAttribute('data-ft-copilot-slot', item.id);
      const exName = typeof window.getActiveExerciseName === 'function' ? window.getActiveExerciseName(item) : item.name;
      const profile = getAthleteProfile();
      const evalRes = evaluateExerciseCopilot(item, exName, profile);

      const container = document.createElement('div');
      container.dataset.ftCopilotPanel = '1';
      container.className = 'mt-2.5 space-y-2';

      // 1. Badge compacto de carga/reps
      if (evalRes.badge) {
        const toneMap = {
          emerald: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35',
          cyan: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/35',
          amber: 'bg-amber-500/15 text-amber-200 border-amber-500/35'
        };
        const cls = toneMap[evalRes.badge.tone] || toneMap.cyan;
        container.innerHTML += `
          <div class="px-3 py-2 rounded-xl border ${cls} text-[11px] font-semibold flex items-start gap-2 leading-snug">
            <i class="ph ${evalRes.badge.icon} text-sm shrink-0 mt-0.5"></i>
            <span>${escHtml(evalRes.badge.text)}</span>
          </div>
        `;
      }

      // 2. Sugerencia estructural de series (+1 / -1 / reset)
      if (evalRes.volumeAction) {
        const va = evalRes.volumeAction;
        const actionBtn = va.type === 'add'
          ? `<button type="button" onclick="ftCopilotAddOneSet('${escAttr(item.id)}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold">Aplicar +1 serie</button>`
          : `<button type="button" onclick="ftCopilotSubOneSet('${escAttr(item.id)}')" class="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold">Aplicar −1 serie</button>`;

        container.innerHTML += `
          <div class="p-3 rounded-xl bg-slate-900/90 border border-slate-700/80 space-y-2">
            <p class="text-[11px] text-slate-200 leading-snug"><strong class="text-cyan-300">Copiloto · Series:</strong> ${escHtml(va.text)}</p>
            <div class="flex items-center gap-2">
              ${actionBtn}
              <button type="button" onclick="ftCopilotDismiss('vol_${escAttr(item.id)}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white text-[11px] font-semibold">Ignorar</button>
            </div>
          </div>
        `;
      }

      // 3. Tarjeta de estancamiento (4ª sesión consecutiva)
      if (evalRes.plateau) {
        const repBtns = (evalRes.plateau.replacements || []).map(rep => `
          <button type="button" onclick="ftCopilotApplySwap('${escAttr(item.id)}', '${escAttr(rep.name)}')"
            class="px-2.5 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 text-purple-200 border border-purple-400/40 text-[11px] font-bold">
            Rotar → [${rep.tier || 'A'}] ${escHtml(rep.name)}
          </button>
        `).join('');

        const addSetBtn = evalRes.plateau.canAddSet
          ? `<button type="button" onclick="ftCopilotAddOneSet('${escAttr(item.id)}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-400/40 text-[11px] font-bold">+1 serie</button>`
          : '';

        container.innerHTML += `
          <div class="p-3 rounded-xl bg-purple-500/12 border border-purple-500/35 space-y-2">
            <p class="text-[11px] text-purple-100 leading-snug">
              <strong class="text-purple-300">Estancamiento (4 sesiones):</strong> Sin subida de carga ni reps. Elige una opción o continúa igual:
            </p>
            <div class="flex flex-wrap gap-1.5">
              ${addSetBtn}
              ${repBtns}
              <button type="button" onclick="ftCopilotDismiss('plat_${escAttr(item.id)}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white text-[11px] font-semibold">Ignorar esta semana</button>
            </div>
          </div>
        `;
      }

      if (container.innerHTML.trim()) {
        const controlsBar = el.querySelector('[data-ft-controls-bar="1"]');
        if (controlsBar && controlsBar.parentNode) {
          controlsBar.insertAdjacentElement('afterend', container);
        } else {
          el.prepend(container);
        }
      }

      return el;
    };

    window.buildExerciseCardElement.__ftCopilotHooked = true;
  }

  function hookLifecycle() {
    const origRerender = window.rerenderCurrentDay;
    if (typeof origRerender === 'function' && !origRerender.__ftCopilotRenderHooked) {
      window.rerenderCurrentDay = function () {
        const res = origRerender.apply(this, arguments);
        renderDeloadBanner();
        return res;
      };
      window.rerenderCurrentDay.__ftCopilotRenderHooked = true;
    }

    ['enterApp', 'adminSwitchViewingProfile', 'updateRoleAndDrawerUI', 'openConsoleDrawer'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftCopilotVerHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        injectDrawerButton();
        updateVersionLabel();
        setTimeout(updateVersionLabel, 100);
        return res;
      };
      window[fnName].__ftCopilotVerHooked = true;
    });
  }

  function init() {
    hookCopilotIntoCards();
    hookLifecycle();
    injectDrawerButton();
    updateVersionLabel();
    renderDeloadBanner();
    setTimeout(() => {
      injectDrawerButton();
      updateVersionLabel();
    }, 450);
    console.log(`[FitTracker] Copilot ${COPILOT_VERSION} activo`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 90));
  } else {
    setTimeout(init, 90);
  }
})();
