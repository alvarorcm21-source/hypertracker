/* =====================================================================
   FITTRACKER WIZARD — v2.8.1 (Fase 3D: Generador de Rutinas)
   1. Onboarding automático para usuarios nuevos sin historial ni rutina
   2. Botón "Generador de Rutina (Wizard)" en el menú lateral para todos
   3. Splits científicos según días (2-3 Full Body, 4 U/L, 5 U/L+PPL, 6 PPL)
   4. Filtra ejercicios por equipo y cuidados articulares (Guía Nippard)
   5. Calcula TDEE (Mifflin-St. Jeor), guarda en athlete_profile y sincroniza
===================================================================== */
(function () {
  'use strict';

  const WIZARD_VERSION = 'v2.8.1';
  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';
  const sb = window.supabase && window.supabase.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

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

  const JOINT_AVOID = {
    lumbar: ['peso muerto convencional', 'barra baja', 'remo con barra', 'good morning', 'sentadilla trasera'],
    hombros: ['trasnuca', 'press militar barra', 'fondos profundos', 'remo al menton'],
    rodillas: ['sissy', 'salto al cajon', 'sentadilla profunda', 'zancada con salto'],
    munecas: ['barra recta', 'curl con barra recta']
  };

  // Banco curado por músculo (se complementa con nippardExerciseDB si está disponible)
  const CURATED_EXERCISES = {
    Pectoral: [
      { name: 'Press Inclinado con Mancuernas', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Press de Pecho en Máquina', kind: 'compound', equip: ['commercial', 'basic'] },
      { name: 'Press de Banca con Barra', kind: 'compound', equip: ['commercial', 'basic'] },
      { name: 'Cruces en Polea (Cruce de Cables)', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Flexiones con Sobrecarga / Inclinadas', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Aperturas con Mancuernas en Banco', kind: 'isolation', equip: ['commercial', 'basic', 'home'] }
    ],
    Espalda: [
      { name: 'Jalón al Pecho en Polea', kind: 'compound', equip: ['commercial', 'basic'] },
      { name: 'Remo en Máquina con Apoyo al Pecho', kind: 'compound', equip: ['commercial', 'basic'] },
      { name: 'Remo Unilateral con Mancuerna', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Dominadas Asistidas / Libres', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Remo en Polea Baja (Agarre Neutro)', kind: 'compound', equip: ['commercial', 'basic'] },
      { name: 'Pull-over en Polea Alta', kind: 'isolation', equip: ['commercial', 'basic'] }
    ],
    Hombros: [
      { name: 'Elevaciones Laterales en Polea', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Elevaciones Laterales con Mancuernas', kind: 'isolation', equip: ['commercial', 'basic', 'home'] },
      { name: 'Press de Hombros con Mancuernas (Sentado)', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Face Pull en Polea', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Pájaros en Máquina (Pec Deck Invertido)', kind: 'isolation', equip: ['commercial'] },
      { name: 'Pájaros con Mancuernas (Inclinado)', kind: 'isolation', equip: ['commercial', 'basic', 'home'] }
    ],
    Bíceps: [
      { name: 'Curl Bayesiano en Polea', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Curl Inclinado con Mancuernas', kind: 'isolation', equip: ['commercial', 'basic', 'home'] },
      { name: 'Curl Martillo con Mancuernas', kind: 'isolation', equip: ['commercial', 'basic', 'home'] },
      { name: 'Curl Predicador en Máquina / Barra Z', kind: 'isolation', equip: ['commercial', 'basic'] }
    ],
    Tríceps: [
      { name: 'Extensión de Tríceps sobre la Cabeza en Polea', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Extensión de Tríceps en Polea (Cuerda)', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Extensión de Tríceps con Mancuerna sobre la Cabeza', kind: 'isolation', equip: ['commercial', 'basic', 'home'] },
      { name: 'Press Francés con Mancuernas (Agarre Neutro)', kind: 'isolation', equip: ['commercial', 'basic', 'home'] }
    ],
    Cuádriceps: [
      { name: 'Prensa de Piernas 45°', kind: 'compound', equip: ['commercial', 'basic'] },
      { name: 'Sentadilla Hack en Máquina', kind: 'compound', equip: ['commercial'] },
      { name: 'Sentadilla Búlgara con Mancuernas', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Sentadilla Goblet con Mancuerna', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Extensión de Cuádriceps en Máquina', kind: 'isolation', equip: ['commercial', 'basic'] }
    ],
    Isquiosurales: [
      { name: 'Curl de Isquios Sentado en Máquina', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Peso Muerto Rumano (RDL) con Mancuernas', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Curl de Isquios Tumbado en Máquina', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Puente de Isquios a Una Pierna', kind: 'isolation', equip: ['commercial', 'basic', 'home'] }
    ],
    Glúteos: [
      { name: 'Hip Thrust en Máquina o Barra', kind: 'compound', equip: ['commercial', 'basic'] },
      { name: 'Hip Thrust a Una Pierna con Mancuerna', kind: 'compound', equip: ['commercial', 'basic', 'home'] },
      { name: 'Abducción de Cadera en Máquina', kind: 'isolation', equip: ['commercial'] }
    ],
    Gemelos: [
      { name: 'Elevación de Gemelos de Pie', kind: 'isolation', equip: ['commercial', 'basic', 'home'] },
      { name: 'Elevación de Gemelos en Prensa', kind: 'isolation', equip: ['commercial', 'basic'] }
    ],
    Abdominales: [
      { name: 'Crunch en Polea Alta', kind: 'isolation', equip: ['commercial', 'basic'] },
      { name: 'Dead Bug Controlado', kind: 'isolation', equip: ['commercial', 'basic', 'home'] },
      { name: 'Plancha Lateral (Side Plank)', kind: 'isolation', equip: ['commercial', 'basic', 'home'] },
      { name: 'Elevación de Piernas Colgado / Apoyado', kind: 'isolation', equip: ['commercial', 'basic'] }
    ]
  };

  // Plantillas de splits según días disponibles
  const SPLIT_TEMPLATES = {
    2: [
      { defaultDay: 1, title: 'Día 1: Full Body A', subtitle: 'Compuestos base + tren superior e inferior', muscles: ['Cuádriceps', 'Pectoral', 'Espalda', 'Isquiosurales', 'Hombros', 'Abdominales'] },
      { defaultDay: 4, title: 'Día 2: Full Body B', subtitle: 'Bisagra de cadera + tracción, empuje y brazos', muscles: ['Isquiosurales', 'Espalda', 'Pectoral', 'Cuádriceps', 'Bíceps', 'Tríceps'] }
    ],
    3: [
      { defaultDay: 1, title: 'Día 1: Full Body A', subtitle: 'Foco Cuádriceps, Empuje y Tracción', muscles: ['Cuádriceps', 'Pectoral', 'Espalda', 'Hombros', 'Bíceps', 'Abdominales'] },
      { defaultDay: 3, title: 'Día 2: Full Body B', subtitle: 'Foco Cadena Posterior, Espalda y Tríceps', muscles: ['Isquiosurales', 'Espalda', 'Pectoral', 'Glúteos', 'Tríceps', 'Gemelos'] },
      { defaultDay: 5, title: 'Día 3: Full Body C', subtitle: 'Equilibrio general y accesorios', muscles: ['Cuádriceps', 'Pectoral', 'Espalda', 'Hombros', 'Bíceps', 'Abdominales'] }
    ],
    4: [
      { defaultDay: 1, title: 'Día 1: Upper A', subtitle: 'Pectoral, Espalda, Hombros y Brazos', muscles: ['Pectoral', 'Espalda', 'Hombros', 'Pectoral', 'Bíceps', 'Tríceps'] },
      { defaultDay: 2, title: 'Día 2: Lower A', subtitle: 'Cuádriceps, Isquios, Glúteos y Core', muscles: ['Cuádriceps', 'Isquiosurales', 'Cuádriceps', 'Glúteos', 'Gemelos', 'Abdominales'] },
      { defaultDay: 4, title: 'Día 3: Upper B', subtitle: 'Espalda, Pectoral, Deltoides y Brazos', muscles: ['Espalda', 'Pectoral', 'Espalda', 'Hombros', 'Tríceps', 'Bíceps'] },
      { defaultDay: 5, title: 'Día 4: Lower B', subtitle: 'Cadena Posterior, Cuádriceps y Core', muscles: ['Isquiosurales', 'Cuádriceps', 'Glúteos', 'Isquiosurales', 'Gemelos', 'Abdominales'] }
    ],
    5: [
      { defaultDay: 1, title: 'Día 1: Upper', subtitle: 'Torso completo (Empuje + Tracción)', muscles: ['Pectoral', 'Espalda', 'Hombros', 'Espalda', 'Bíceps', 'Tríceps'] },
      { defaultDay: 2, title: 'Día 2: Lower', subtitle: 'Pierna completa + Core', muscles: ['Cuádriceps', 'Isquiosurales', 'Glúteos', 'Cuádriceps', 'Gemelos', 'Abdominales'] },
      { defaultDay: 4, title: 'Día 3: Push', subtitle: 'Pectoral, Hombros y Tríceps', muscles: ['Pectoral', 'Pectoral', 'Hombros', 'Hombros', 'Tríceps', 'Tríceps'] },
      { defaultDay: 5, title: 'Día 4: Pull', subtitle: 'Espalda, Deltoides Posterior y Bíceps', muscles: ['Espalda', 'Espalda', 'Hombros', 'Bíceps', 'Bíceps', 'Abdominales'] },
      { defaultDay: 6, title: 'Día 5: Legs', subtitle: 'Pierna completa + Gemelos', muscles: ['Isquiosurales', 'Cuádriceps', 'Glúteos', 'Isquiosurales', 'Cuádriceps', 'Gemelos'] }
    ],
    6: [
      { defaultDay: 1, title: 'Día 1: Push A', subtitle: 'Pectoral, Hombros y Tríceps', muscles: ['Pectoral', 'Pectoral', 'Hombros', 'Hombros', 'Tríceps'] },
      { defaultDay: 2, title: 'Día 2: Pull A', subtitle: 'Espalda, Posterior y Bíceps', muscles: ['Espalda', 'Espalda', 'Hombros', 'Bíceps', 'Bíceps'] },
      { defaultDay: 3, title: 'Día 3: Legs A', subtitle: 'Cuádriceps, Isquios y Gemelos', muscles: ['Cuádriceps', 'Isquiosurales', 'Cuádriceps', 'Gemelos', 'Abdominales'] },
      { defaultDay: 4, title: 'Día 4: Push B', subtitle: 'Empuje inclinado, Lateral y Tríceps', muscles: ['Pectoral', 'Hombros', 'Pectoral', 'Tríceps', 'Hombros'] },
      { defaultDay: 5, title: 'Día 5: Pull B', subtitle: 'Densidad de Espalda y Brazos', muscles: ['Espalda', 'Espalda', 'Hombros', 'Bíceps', 'Abdominales'] },
      { defaultDay: 6, title: 'Día 6: Legs B', subtitle: 'Cadena Posterior, Glúteos y Gemelos', muscles: ['Isquiosurales', 'Glúteos', 'Cuádriceps', 'Isquiosurales', 'Gemelos'] }
    ]
  };

  // ---------------- HELPERS ----------------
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

  function norm(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  function notify(msg, isError = false) {
    if (typeof window.showToast === 'function') window.showToast(msg, isError);
    else alert(msg);
  }

  function getPid() {
    return typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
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

  // ---------------- MOTOR GENERADOR DE RUTINAS ----------------
  function pickExerciseForMuscle(muscle, equip, jointCares, usedSet) {
    const avoidWords = [];
    (jointCares || []).forEach(j => {
      if (JOINT_AVOID[j]) avoidWords.push(...JOINT_AVOID[j]);
    });

    const pool = (CURATED_EXERCISES[muscle] || []).filter(ex => {
      const n = norm(ex.name);
      if (avoidWords.some(w => n.includes(w))) return false;
      if (equip && Array.isArray(ex.equip) && !ex.equip.includes(equip)) return false;
      return true;
    });

    const fallbackPool = (CURATED_EXERCISES[muscle] || []).filter(ex => {
      const n = norm(ex.name);
      return !avoidWords.some(w => n.includes(w));
    });

    const candidates = pool.length ? pool : (fallbackPool.length ? fallbackPool : (CURATED_EXERCISES[muscle] || []));
    const fresh = candidates.find(c => !usedSet.has(norm(c.name)));
    const chosen = fresh || candidates[0] || { name: `Ejercicio de ${muscle}`, kind: 'isolation' };
    usedSet.add(norm(chosen.name));
    return chosen;
  }

  function repRangeFor(kind, goal) {
    if (goal === 'strength') return kind === 'compound' ? '4–6 reps' : '8–10 reps';
    if (goal === 'recomp') return kind === 'compound' ? '8–12 reps' : '12–15 reps';
    return kind === 'compound' ? '6–10 reps' : '10–15 reps';
  }

  function buildWizardRoutine(cfg) {
    const days = Math.min(6, Math.max(2, parseInt(cfg.daysPerWeek, 10) || 4));
    const mins = parseInt(cfg.sessionMinutes, 10) || 70;
    const maxItems = mins <= 45 ? 4 : (mins >= 85 ? 6 : 5);
    const split = SPLIT_TEMPLATES[days] || SPLIT_TEMPLATES[4];
    const prio = Array.isArray(cfg.priorityMuscles) ? cfg.priorityMuscles : [];
    const usedGlobal = new Set();

    return split.map((dayDef, dIdx) => {
      const usedToday = new Set();
      let musclesList = [...dayDef.muscles];

      // Si el usuario tiene músculos prioritarios y hay espacio, prioriza uno que encaje en el día
      if (prio.length && mins >= 65) {
        const extraPrio = prio[dIdx % prio.length];
        if (!musclesList.includes(extraPrio) && musclesList.length < maxItems) {
          musclesList.push(extraPrio);
        }
      }

      musclesList = musclesList.slice(0, maxItems);

      const items = musclesList.map((muscle, iIdx) => {
        const chosen = pickExerciseForMuscle(muscle, cfg.equipment, cfg.jointCares, usedToday.size < 2 ? usedGlobal : usedToday);
        usedToday.add(norm(chosen.name));
        return {
          id: `wiz-d${dIdx + 1}-${iIdx + 1}`,
          muscle,
          name: chosen.name,
          repTarget: repRangeFor(chosen.kind, cfg.goal)
        };
      });

      return {
        templateId: `wiz-day-${dIdx + 1}`,
        defaultDay: dayDef.defaultDay,
        title: dayDef.title,
        subtitle: dayDef.subtitle,
        hasLiss: cfg.goal === 'recomp' && dIdx % 2 === 1,
        items
      };
    });
  }

  function calcTdee(cfg) {
    const bmr = (10 * cfg.weightKg) + (6.25 * cfg.heightCm) - (5 * cfg.age) + (cfg.sex === 'male' ? 5 : -161);
    const mult = cfg.daysPerWeek <= 2 ? 1.375 : (cfg.daysPerWeek <= 4 ? 1.55 : 1.65);
    let kcal = Math.round((bmr * mult) / 50) * 50;
    if (cfg.goal === 'recomp' || cfg.nutritionPhase === 'deficit') kcal -= 350;
    if (cfg.nutritionPhase === 'surplus') kcal += 250;
    return Math.max(1400, kcal);
  }

  // ---------------- APLICAR RUTINA GENERADA A LA APP ----------------
  function applyStoredWizardRoutine(pid = getPid()) {
    if (typeof BASE_ROUTINES === 'undefined' || !BASE_ROUTINES) return false;
    const saved = readLS(pKey(pid, 'wizardRoutine'), null);
    if (!Array.isArray(saved) || !saved.length) return false;

    // Respalda plantilla original una sola vez por si el usuario quiere restaurarla
    if (!window.__ftOriginalBaseRoutines) window.__ftOriginalBaseRoutines = {};
    if (!window.__ftOriginalBaseRoutines[pid] && Array.isArray(BASE_ROUTINES[pid])) {
      window.__ftOriginalBaseRoutines[pid] = JSON.parse(JSON.stringify(BASE_ROUTINES[pid]));
    }

    BASE_ROUTINES[pid] = saved;
    if (typeof USER_PROFILES !== 'undefined' && USER_PROFILES[pid]) {
      USER_PROFILES[pid].hasBodyTab = true;
      USER_PROFILES[pid].hasLissModule = saved.some(d => d.hasLiss);
    }
    return true;
  }

  async function saveWizardToCloud(pid, athleteProfile) {
    if (!sb || !navigator.onLine) return;
    try {
      const { data } = await sb.auth.getSession();
      const uid = data?.session?.user?.id;
      if (!uid) return;
      await sb.from('profiles').update({ athlete_profile: athleteProfile }).eq('id', uid);
    } catch (err) {
      console.warn('[FitTracker Wizard] No se pudo respaldar en Supabase:', err);
    }
  }

  // ---------------- MODAL WIZARD DE BIENVENIDA / GENERADOR ----------------
  function ensureWizardModal() {
    if (document.getElementById('ft-wizard-modal')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div id="ft-wizard-modal" class="fixed inset-0 bg-slate-950/90 backdrop-blur-sm z-[96] hidden items-end sm:items-center justify-center p-3 sm:p-4">
        <div class="bg-[#0f172a] w-full max-w-lg max-h-[92vh] rounded-3xl border border-cyan-500/35 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0b1222]">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-cyan-400">Fase 3D · Generador Científico</span>
              <h3 id="ft-wiz-title" class="text-base font-extrabold text-white">Crea tu Rutina Personalizada</h3>
            </div>
            <button type="button" onclick="ftCloseRoutineWizard()" class="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>

          <div class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
            <p id="ft-wiz-intro" class="text-slate-300 leading-relaxed">
              Responde estas preguntas rápidas y FitTracker armará tu split semanal, ejercicios seguros según tus articulaciones y tu meta calórica diaria.
            </p>

            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="text-[11px] text-slate-400 font-semibold block mb-1">1. Días por semana</label>
                <select id="wiz-days" onchange="ftWizardPreviewSplit()" class="w-full rounded-xl px-3 py-2.5 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                  <option value="2">2 días (Full Body)</option>
                  <option value="3">3 días (Full Body)</option>
                  <option value="4" selected>4 días (Upper / Lower)</option>
                  <option value="5">5 días (U/L + PPL)</option>
                  <option value="6">6 días (Push / Pull / Legs)</option>
                </select>
              </div>
              <div>
                <label class="text-[11px] text-slate-400 font-semibold block mb-1">2. Objetivo principal</label>
                <select id="wiz-goal" onchange="ftWizardPreviewSplit()" class="w-full rounded-xl px-3 py-2.5 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                  <option value="hypertrophy">Ganar músculo (Hipertrofia)</option>
                  <option value="strength">Fuerza</option>
                  <option value="recomp">Bajar grasa / Recomposición</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-2">
              <div>
                <label class="text-[11px] text-slate-400 font-semibold block mb-1">3. Nivel</label>
                <select id="wiz-level" class="w-full rounded-xl px-2.5 py-2.5 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                  <option value="beginner">Principiante</option>
                  <option value="intermediate" selected>Intermedio</option>
                  <option value="advanced">Avanzado</option>
                </select>
              </div>
              <div>
                <label class="text-[11px] text-slate-400 font-semibold block mb-1">4. Duración</label>
                <select id="wiz-mins" onchange="ftWizardPreviewSplit()" class="w-full rounded-xl px-2.5 py-2.5 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                  <option value="45">40–45 min</option>
                  <option value="70" selected>60–75 min</option>
                  <option value="90">80–90 min</option>
                </select>
              </div>
              <div>
                <label class="text-[11px] text-slate-400 font-semibold block mb-1">5. Equipo</label>
                <select id="wiz-equip" class="w-full rounded-xl px-2.5 py-2.5 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                  <option value="commercial" selected>Gym full</option>
                  <option value="basic">Gym básico</option>
                  <option value="home">Casa / Manc.</option>
                </select>
              </div>
            </div>

            <div>
              <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">6. Músculos prioritarios (opcional, máx. 2)</label>
              <div id="wiz-priority-wrap" class="flex flex-wrap gap-1.5"></div>
            </div>

            <div>
              <label class="text-[11px] text-slate-400 font-semibold block mb-1.5">7. Cuidados articulares (filtrar ejercicios riesgosos)</label>
              <div id="wiz-joints-wrap" class="flex flex-wrap gap-1.5"></div>
            </div>

            <div class="pt-2 border-t border-slate-800 space-y-2">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Datos para calcular tu Meta Kcal (Mifflin-St. Jeor)</p>
              <div class="grid grid-cols-4 gap-2">
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Sexo</label>
                  <select id="wiz-sex" onchange="ftWizardPreviewSplit()" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                    <option value="male">Hombre</option>
                    <option value="female">Mujer</option>
                  </select>
                </div>
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Edad</label>
                  <input id="wiz-age" type="number" value="28" oninput="ftWizardPreviewSplit()" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                </div>
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Altura cm</label>
                  <input id="wiz-height" type="number" value="175" oninput="ftWizardPreviewSplit()" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                </div>
                <div>
                  <label class="text-[10px] text-slate-400 block mb-1">Peso kg</label>
                  <input id="wiz-weight" type="number" step="0.5" value="75" oninput="ftWizardPreviewSplit()" class="w-full rounded-xl px-2 py-2 bg-slate-900 border border-slate-700 text-white font-semibold outline-none">
                </div>
              </div>
            </div>

            <div id="wiz-preview-box" class="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-[11px] text-cyan-100 space-y-1"></div>
          </div>

          <div class="p-4 border-t border-slate-800 bg-[#0b1222] space-y-2">
            <button type="button" onclick="ftWizardGenerateAndApply()"
              class="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-500 hover:from-cyan-500 hover:to-emerald-400 text-white text-sm font-extrabold shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-2">
              <i class="ph ph-sparkle text-base"></i> Generar y activar mi rutina
            </button>
            <button type="button" id="wiz-restore-btn" onclick="ftWizardRestoreDefault()"
              class="hidden w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition">
              Restaurar rutina anterior
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
  }

  window.ftWizardToggleChip = function (btn, group) {
    const active = btn.dataset.active === '1';
    if (!active && group === 'priority') {
      const count = document.querySelectorAll('#wiz-priority-wrap button[data-active="1"]').length;
      if (count >= 2) {
        notify('Máximo 2 grupos prioritarios', true);
        return;
      }
    }
    btn.dataset.active = active ? '0' : '1';
    btn.className = active
      ? 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-900 text-slate-400 border border-slate-700 transition'
      : (group === 'priority'
        ? 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-400/50 transition'
        : 'px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/50 transition');
  };

  window.ftWizardPreviewSplit = function () {
    const box = document.getElementById('wiz-preview-box');
    if (!box) return;
    const days = parseInt(document.getElementById('wiz-days')?.value, 10) || 4;
    const mins = parseInt(document.getElementById('wiz-mins')?.value, 10) || 70;
    const goal = document.getElementById('wiz-goal')?.value || 'hypertrophy';
    const split = SPLIT_TEMPLATES[days] || SPLIT_TEMPLATES[4];
    const exCount = mins <= 45 ? 4 : (mins >= 85 ? 6 : 5);
    const kcal = calcTdee({
      sex: document.getElementById('wiz-sex')?.value || 'male',
      age: parseFloat(document.getElementById('wiz-age')?.value) || 28,
      heightCm: parseFloat(document.getElementById('wiz-height')?.value) || 175,
      weightKg: parseFloat(document.getElementById('wiz-weight')?.value) || 75,
      daysPerWeek: days,
      goal,
      nutritionPhase: goal === 'recomp' ? 'deficit' : 'maintenance'
    });

    box.innerHTML = `
      <p class="font-extrabold text-cyan-300">Vista previa: ${days} días · ${exCount} ejercicios/sesión · Meta ${kcal} kcal/día</p>
      <p class="text-slate-300">${split.map(d => d.title.replace(/^Día \d+:\s*/, '')).join(' · ')}${goal === 'recomp' ? ' + Cardio LISS' : ''}</p>
    `;
  };

  window.ftOpenRoutineWizard = function (isOnboarding = false) {
    if (typeof window.closeConsoleDrawer === 'function') window.closeConsoleDrawer();
    ensureWizardModal();

    const pid = getPid();
    const prof = readLS(pKey(pid, 'athleteProfile'), {});
    const hasCustom = Boolean(readLS(pKey(pid, 'wizardRoutine'), null));

    const titleEl = document.getElementById('ft-wiz-title');
    if (titleEl) titleEl.textContent = isOnboarding ? '¡Bienvenido! Armemos tu rutina' : 'Generador de Rutina (Wizard)';

    const restoreBtn = document.getElementById('wiz-restore-btn');
    if (restoreBtn) restoreBtn.classList.toggle('hidden', !hasCustom);

    if (prof.daysPerWeek) document.getElementById('wiz-days').value = String(prof.daysPerWeek);
    if (prof.goal) document.getElementById('wiz-goal').value = prof.goal;
    if (prof.level) document.getElementById('wiz-level').value = prof.level;
    if (prof.sessionMinutes) document.getElementById('wiz-mins').value = String(prof.sessionMinutes);
    if (prof.equipment) document.getElementById('wiz-equip').value = prof.equipment;
    if (prof.sex) document.getElementById('wiz-sex').value = prof.sex;
    if (prof.age) document.getElementById('wiz-age').value = prof.age;
    if (prof.heightCm) document.getElementById('wiz-height').value = prof.heightCm;
    if (prof.weightKg) document.getElementById('wiz-weight').value = prof.weightKg;

    const prioWrap = document.getElementById('wiz-priority-wrap');
    prioWrap.innerHTML = ALL_MUSCLES.map(m => {
      const on = (prof.priorityMuscles || []).includes(m);
      return `<button type="button" data-val="${escAttr(m)}" data-active="${on ? '1' : '0'}"
        onclick="ftWizardToggleChip(this, 'priority')"
        class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${on ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50' : 'bg-slate-900 text-slate-400 border border-slate-700'} transition">${escHtml(m)}</button>`;
    }).join('');

    const jointWrap = document.getElementById('wiz-joints-wrap');
    jointWrap.innerHTML = JOINT_OPTIONS.map(j => {
      const on = (prof.jointCares || []).includes(j.id);
      return `<button type="button" data-val="${escAttr(j.id)}" data-active="${on ? '1' : '0'}"
        onclick="ftWizardToggleChip(this, 'joint')"
        class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${on ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50' : 'bg-slate-900 text-slate-400 border border-slate-700'} transition">${escHtml(j.label)}</button>`;
    }).join('');

    window.ftWizardPreviewSplit();
    const modal = document.getElementById('ft-wizard-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  };

  window.ftCloseRoutineWizard = function () {
    const modal = document.getElementById('ft-wizard-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.ftWizardGenerateAndApply = async function () {
    const pid = getPid();
    const cfg = {
      mode: 'copilot',
      daysPerWeek: parseInt(document.getElementById('wiz-days').value, 10) || 4,
      goal: document.getElementById('wiz-goal').value || 'hypertrophy',
      level: document.getElementById('wiz-level').value || 'intermediate',
      sessionMinutes: parseInt(document.getElementById('wiz-mins').value, 10) || 70,
      equipment: document.getElementById('wiz-equip').value || 'commercial',
      priorityMuscles: [...document.querySelectorAll('#wiz-priority-wrap button[data-active="1"]')].map(b => b.dataset.val),
      jointCares: [...document.querySelectorAll('#wiz-joints-wrap button[data-active="1"]')].map(b => b.dataset.val),
      sex: document.getElementById('wiz-sex').value || 'male',
      age: parseInt(document.getElementById('wiz-age').value, 10) || 28,
      heightCm: parseInt(document.getElementById('wiz-height').value, 10) || 175,
      weightKg: parseFloat(document.getElementById('wiz-weight').value) || 75,
      nutritionPhase: document.getElementById('wiz-goal').value === 'recomp' ? 'deficit' : 'maintenance',
      sleepTarget: 7.5
    };

    const generatedRoutine = buildWizardRoutine(cfg);
    const kcal = calcTdee(cfg);

    // Guarda rutina generada + limpia plantillas previas para arrancar limpio
    writeLS(pKey(pid, 'wizardRoutine'), generatedRoutine);
    writeLS(pKey(pid, 'templateItems'), {});
    writeLS(pKey(pid, 'weeklyTemplateItems'), {});
    writeLS(pKey(pid, 'swaps'), {});
    if (typeof customTemplateItems !== 'undefined') customTemplateItems = {};
    if (typeof exerciseSwaps !== 'undefined') exerciseSwaps = {};

    // Actualiza días activos permanentes según el split generado
    const activeMap = { 0: false, 1: false, 2: false, 3: false, 4: false, 5: false, 6: false };
    generatedRoutine.forEach(d => { activeMap[d.defaultDay] = true; });
    writeLS(pKey(pid, 'weeklySchedule'), { permanentActiveDays: activeMap, weeks: {} });

    // Actualiza perfil Copiloto + TDEE
    const prevProf = readLS(pKey(pid, 'athleteProfile'), {});
    const nextProf = { ...prevProf, ...cfg, wizardRoutine: generatedRoutine, onboarded: true };
    writeLS(pKey(pid, 'athleteProfile'), nextProf);

    if (typeof window.saveTdeeTarget === 'function') window.saveTdeeTarget(kcal);
    else writeLS(pKey(pid, 'tdeeTarget'), kcal);

    applyStoredWizardRoutine(pid);

    if (typeof window.reloadUpgradeProfileState === 'function') window.reloadUpgradeProfileState(pid);
    if (typeof window.renderDaySelector === 'function') window.renderDaySelector();
    if (typeof window.selectDay === 'function') window.selectDay(generatedRoutine[0].defaultDay);

    await saveWizardToCloud(pid, nextProf);
    if (window.FitCloud && typeof window.FitCloud.syncOwnCloud === 'function') {
      window.FitCloud.syncOwnCloud(400);
    }

    window.ftCloseRoutineWizard();
    notify(`¡Rutina de ${cfg.daysPerWeek} días creada! Meta: ${kcal} kcal`);
  };

  window.ftWizardRestoreDefault = async function () {
    const pid = getPid();
    if (!window.confirm('¿Restaurar tu rutina base anterior? Tu historial de pesos en Analíticas no se borra.')) return;
    localStorage.removeItem(pKey(pid, 'wizardRoutine'));
    if (window.__ftOriginalBaseRoutines && window.__ftOriginalBaseRoutines[pid] && typeof BASE_ROUTINES !== 'undefined') {
      BASE_ROUTINES[pid] = JSON.parse(JSON.stringify(window.__ftOriginalBaseRoutines[pid]));
    }
    const prof = readLS(pKey(pid, 'athleteProfile'), {});
    delete prof.wizardRoutine;
    writeLS(pKey(pid, 'athleteProfile'), prof);
    await saveWizardToCloud(pid, prof);

    if (typeof window.renderDaySelector === 'function') window.renderDaySelector();
    if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
    window.ftCloseRoutineWizard();
    notify('Rutina base restaurada');
  };

  // ---------------- BOTÓN EN MENÚ LATERAL + ONBOARDING AUTOMÁTICO ----------------
  function injectWizardDrawerButton() {
    const drawerNav = document.querySelector('#console-drawer nav');
    if (!drawerNav || document.getElementById('ft-wizard-drawer-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'ft-wizard-drawer-btn';
    btn.type = 'button';
    btn.setAttribute('onclick', 'ftOpenRoutineWizard(false)');
    btn.className = 'w-full px-3.5 py-3 rounded-2xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 text-purple-200 text-sm font-bold flex items-center gap-3 transition text-left mt-1.5';
    btn.innerHTML = '<i class="ph ph-sparkle text-xl text-purple-300"></i><div><span class="block leading-tight">Generador de Rutina</span><span class="text-[11px] font-normal text-purple-200/75">Crea o renueva tu split (Wizard)</span></div>';

    const copilotBtn = document.getElementById('ft-copilot-drawer-btn');
    if (copilotBtn && copilotBtn.parentElement === drawerNav) {
      copilotBtn.insertAdjacentElement('afterend', btn);
    } else {
      drawerNav.appendChild(btn);
    }
  }

  function handleAuthReady(detail) {
    const pid = detail?.pid || getPid();
    const cloudWiz = detail?.profile?.athlete_profile?.wizardRoutine;
    if (Array.isArray(cloudWiz) && cloudWiz.length) {
      writeLS(pKey(pid, 'wizardRoutine'), cloudWiz);
    }

    const applied = applyStoredWizardRoutine(pid);
    if (applied) {
      if (typeof window.renderDaySelector === 'function') window.renderDaySelector();
      if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
    }

    injectWizardDrawerButton();

    // Auto-lanza el Wizard solo para usuarios nuevos (sin logs, sin rutina wizard y que no sean Álvaro/Ariel)
    const lowerName = norm(detail?.fullName || '');
    const isFoundingTester = lowerName.includes('alvaro') || lowerName.includes('ariel');
    const localLogs = readLS(pKey(pid, 'logs'), []);
    const alreadyOnboarded = Boolean(readLS(pKey(pid, 'athleteProfile'), {})?.onboarded);

    if (!isFoundingTester && !applied && !alreadyOnboarded && localLogs.length === 0) {
      setTimeout(() => window.ftOpenRoutineWizard(true), 450);
    }
  }

  function initWizard() {
    applyStoredWizardRoutine(getPid());
    injectWizardDrawerButton();

    window.addEventListener('ft:auth-ready', (e) => handleAuthReady(e.detail));
    if (window.FT_AUTH_USER) handleAuthReady(window.FT_AUTH_USER);

    ['enterApp', 'openConsoleDrawer'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftWizHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        applyStoredWizardRoutine(getPid());
        injectWizardDrawerButton();
        return res;
      };
      window[fnName].__ftWizHooked = true;
    });

    console.log(`[FitTracker] Wizard ${WIZARD_VERSION} activo`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWizard);
  } else {
    initWizard();
  }
})();