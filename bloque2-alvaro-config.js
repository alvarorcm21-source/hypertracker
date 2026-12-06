/* =====================================================================
   FITTRACKER — MÓDULO BLOQUE 2 (v2.3.3)
   - Rutina Bloque 2 Álvaro (L–X, V–S) con listado único de nombres
   - Calentamientos compartidos (Álvaro + Ariel) en verde neón suave
   - Tarjetas de ejercicios en tono ámbar/naranjo (modo oscuro)
   - Bloqueo al completar + navegación ◀ ▶ solo entre pendientes
   - Sin alterar historial previo ni ejercicios de Ariel
===================================================================== */
(function () {
  'use strict';

  const B2_VERSION = 'v2.3.3';

  // ===================================================================
  // 1. HELPERS SEGUROS
  // ===================================================================
  function norm(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escAttr(str) {
    return String(str ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '&quot;');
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
      console.warn('[FitTracker B2] Error escribiendo localStorage:', e);
    }
  }

  function getPid() {
    return typeof viewingProfileId !== 'undefined' && viewingProfileId ? viewingProfileId : 'alvaro';
  }

  function pKey(pid, suffix) {
    if (typeof profileKey === 'function') return profileKey(pid, suffix);
    return `fittracker::${pid}::${suffix}`;
  }

  function getActiveDateStr() {
    if (typeof window.getSelectedDateStr === 'function') {
      try {
        return window.getSelectedDateStr();
      } catch {}
    }
    if (typeof getTodayStr === 'function') {
      try {
        return getTodayStr();
      } catch {}
    }
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function notify(msg, isError = false) {
    if (typeof showToast === 'function') showToast(msg, isError);
    else console.log('[FitTracker B2]', msg);
  }

  function stampVersionLabel() {
    const verEl = document.getElementById('fittracker-real-version');
    if (verEl) verEl.textContent = `FitTracker ${B2_VERSION} · Bloque 2`;
  }

  // ===================================================================
  // 2. CALENTAMIENTOS COMPARTIDOS (NO SUMAN A ANALÍTICAS)
  // ===================================================================
  const WARMUP_PUSH = {
    id: 'b2-w-push',
    isWarmup: true,
    muscle: 'Calentamiento',
    name: 'Calentamiento Push + McGill',
    warmupSteps: [
      'Bici suave 5 min para elevar temperatura.',
      'McGill Big 3 (6-4-2): curl-up, plancha lateral y bird dog sobre puños.',
      '2 vueltas: extensión torácica en foam ×10, wall slides ×10 y rot. externa banda ×12.',
      'Aproximación: 2 series ligeras de tu primer press.'
    ],
    discreetPower: {
      original: 'Balón medicinal contra pared (3×5 → 4×4 máx. intención).',
      alt: 'Opción discreta: 2×5 flexiones rápidas inclinadas en banco o pasar directo a aproximación.'
    }
  };

  const WARMUP_PULL = {
    id: 'b2-w-pull',
    isWarmup: true,
    muscle: 'Calentamiento',
    name: 'Calentamiento Pull + Escápulas',
    warmupSteps: [
      'Bici suave 5 min.',
      'McGill Big 3 (6-4-2) sobre puños.',
      '2 vueltas: extensión torácica ×10, rot. externa con banda ×12 y retracciones escapulares ×10.',
      'Aproximación: 1–2 series suaves de jalón o dominada asistida.'
    ]
  };

  const WARMUP_LEGS1 = {
    id: 'b2-w-legs1',
    isWarmup: true,
    muscle: 'Calentamiento',
    name: 'Calentamiento Legs + Activación Glúteo',
    warmupSteps: [
      'Bici 5 min a ritmo suave.',
      'McGill Big 3 (6-4-2): curl-up, plancha lateral y bird dog sobre puños.',
      'Puente de glúteo en suelo 2×10 + Monster walk con banda 2×10 pasos/lado.',
      'Aproximación: 2 series progresivas de tu primer ejercicio antes de la carga efectiva.'
    ],
    discreetPower: {
      original: 'Salto al cajón (3×4 → 4×3, caída suave).',
      alt: 'Sin cajón (discreto): 2 sprints de 10 s en bici o 2×6 sentadillas rápidas sin salto.'
    }
  };

  const WARMUP_UPPER = {
    id: 'b2-w-upper',
    isWarmup: true,
    muscle: 'Calentamiento',
    name: 'Calentamiento Upper + Movilidad',
    warmupSteps: [
      'Bici suave 5 min.',
      'McGill Big 3 (6-4-2) sobre puños.',
      '2 vueltas: extensión torácica ×10, wall slides ×10 y rot. externa banda ×12.',
      'Aproximación: 2 series ligeras de Press de Pecho en máquina.'
    ]
  };

  const WARMUP_LEGS2 = {
    id: 'b2-w-legs2',
    isWarmup: true,
    muscle: 'Calentamiento',
    name: 'Calentamiento Legs 2 + Cadera',
    warmupSteps: [
      'Bici suave 5 min.',
      'McGill Big 3 (6-4-2) sobre puños.',
      'Puente de glúteo 2×10 + Monster walk con banda 2×10 pasos/lado.',
      'Bisagra con barra vacía ×10 para preparar el RDL a una pierna.'
    ],
    discreetPower: {
      original: 'Salto horizontal (3×3 → 5×3, aterriza estable 2 s).',
      alt: 'Sin saltos (discreto): 2×8 kettlebell swing ligero o 2×10 s bici explosiva.'
    }
  };

  function resolveArielWarmupForTemplate(templateId, dayIndex) {
    const id = norm(templateId || '');
    if (id.includes('push') || dayIndex === 1) return { ...WARMUP_PUSH, id: 'ari-w-push' };
    if (id.includes('pull') || dayIndex === 2) return { ...WARMUP_PULL, id: 'ari-w-pull' };
    if (id.includes('leg') || dayIndex === 3) return { ...WARMUP_LEGS1, id: 'ari-w-legs' };
    if (id.includes('upper') || dayIndex === 5) return { ...WARMUP_UPPER, id: 'ari-w-upper' };
    return null;
  }

  // ===================================================================
  // 3. RUTINA BLOQUE 2 ÁLVARO (L–X, V–S · LISTADO ÚNICO DE NOMBRES)
  // ===================================================================
  const ALVARO_BLOQUE2_ROUTINE = [
    {
      dayIndex: 1,
      defaultDay: 1,
      templateId: 'alv-b2-push',
      name: 'Push (Bloque 2)',
      focus: 'Empuje neutro (muñeca/hombro), Landmine y deltoides lateral',
      items: [
        WARMUP_PUSH,
        { id: 'b2-p1', muscle: 'Pectoral', name: 'Press Plano con Mancuernas', sets: 4, repTarget: '6–8 reps (Neutro · RIR 2–3)' },
        { id: 'b2-p2', muscle: 'Pectoral', name: 'Press Inclinado con Mancuernas', sets: 3, repTarget: '8–10 reps (30° Neutro)' },
        { id: 'b2-p3', muscle: 'Hombros', name: 'Press Landmine a Una Mano (Media Rodilla)', sets: 3, repTarget: '8–10/lado (RIR 2–3)' },
        { id: 'b2-p4', muscle: 'Hombros', name: 'Elevaciones Laterales en Polea', sets: 3, repTarget: '12–15 reps (Nippard S-Tier)' },
        { id: 'b2-p5', muscle: 'Tríceps', name: 'Extensión Tríceps en polea', sets: 3, repTarget: '10–12 reps (Cuerda)' },
        { id: 'b2-p6', muscle: 'Abdominales', name: 'Rueda Abdominal (Ab Wheel)', sets: 3, repTarget: '6–10 reps (Controlado)' }
      ]
    },
    {
      dayIndex: 2,
      defaultDay: 2,
      templateId: 'alv-b2-pull',
      name: 'Pull + Postura',
      focus: 'Tracción en neutro, espalda alta y superset de core lateral',
      items: [
        WARMUP_PULL,
        { id: 'b2-pl1', muscle: 'Espalda', name: 'Dominadas / Jalón al pecho', sets: 4, repTarget: '6–8 reps (Agarre neutro)' },
        { id: 'b2-pl2', muscle: 'Espalda', name: 'Remo con Mancuerna a Una Mano', sets: 3, repTarget: '10–12/lado (Pecho apoyado)' },
        { id: 'b2-pl3', muscle: 'Espalda', name: 'Remo en polea baja apoyado', sets: 3, repTarget: '10–12 reps (Pausa 2")' },
        { id: 'b2-pl4', muscle: 'Hombros', name: 'Face Pulls', sets: 3, repTarget: '12–15 reps (Pausa 1")' },
        { id: 'b2-pl5', muscle: 'Bíceps', name: 'Curl Martillo', sets: 3, repTarget: '10–12 reps (Neutro)' },
        {
          id: 'b2-pl-ss',
          isSuperset: true,
          title: 'Superset Core Lateral',
          subExercises: [
            { id: 'b2-pl6', muscle: 'Agarre y Core', name: 'Paseo de la Maleta (Unilateral)', sets: 3, repTarget: '30–40m/lado (Pesado)' },
            { id: 'b2-pl7', muscle: 'Agarre y Core', name: 'Plancha Lateral', sets: 3, repTarget: '30–35"/lado (Antebrazo)' }
          ]
        }
      ]
    },
    {
      dayIndex: 3,
      defaultDay: 3,
      templateId: 'alv-b2-legs1',
      name: 'Legs 1: Glúteo + Bisagra',
      focus: 'Hip Thrust, única bisagra pesada (Trap Bar) y Curl Nórdico',
      items: [
        WARMUP_LEGS1,
        { id: 'b2-l1-1', muscle: 'Glúteos', name: 'Hip Thrust', sets: 4, repTarget: '6–10 reps (Pausa 1" arriba)' },
        { id: 'b2-l1-2', muscle: 'Isquiosurales', name: 'Peso Muerto Trap Bar', sets: 4, repTarget: '4–6 reps (Asas altas · ≥ RIR 2)' },
        { id: 'b2-l1-3', muscle: 'Cuádriceps', name: 'Sentadilla Hack / Pendular', sets: 3, repTarget: '8–10 reps (Pies altos)' },
        { id: 'b2-l1-4', muscle: 'Isquiosurales', name: 'Curl Nórdico Excéntrico (Asistido)', sets: 3, repTarget: '4–6 reps (Bajada 3–5")' },
        { id: 'b2-l1-5', muscle: 'Abductores', name: 'Máquina Abductores', sets: 3, repTarget: '12–15 reps (Pausa 1")' },
        { id: 'b2-l1-6', muscle: 'Aductores', name: 'Plancha Copenhagen', sets: 3, repTarget: '20–30"/lado (Rodilla apoyada)' },
        { id: 'b2-l1-7', muscle: 'Agarre y Core', name: 'Pallof Press en Polea', sets: 3, repTarget: '12/lado (Anti-rotación)' }
      ]
    },
    {
      dayIndex: 5,
      defaultDay: 5,
      templateId: 'alv-b2-upper',
      name: 'Upper Hipertrofia',
      focus: 'Torso completo en neutro, espalda alta y superset de brazos',
      items: [
        WARMUP_UPPER,
        { id: 'b2-u1', muscle: 'Pectoral', name: 'Press de Pecho en máquina', sets: 3, repTarget: '8–10 reps (Agarre neutro)' },
        { id: 'b2-u2', muscle: 'Espalda', name: 'Jalón al Pecho Agarre Neutro', sets: 3, repTarget: '10–12 reps (RIR 2–3)' },
        { id: 'b2-u3', muscle: 'Espalda', name: 'Remo en polea baja apoyado', sets: 3, repTarget: '10–12 reps (Pausa 2")' },
        { id: 'b2-u4', muscle: 'Hombros', name: 'Y-T-W en Banco Inclinado', sets: 3, repTarget: '6–8 c/u (1–2.5 kg)' },
        {
          id: 'b2-u-ss',
          isSuperset: true,
          title: 'Superset Brazos Neutro',
          subExercises: [
            { id: 'b2-u5', muscle: 'Bíceps', name: 'Curl Martillo', sets: 3, repTarget: '10–12 reps (Neutro)' },
            { id: 'b2-u6', muscle: 'Tríceps', name: 'Extensión Tríceps en polea', sets: 3, repTarget: '10–12 reps (Cuerda)' }
          ]
        },
        { id: 'b2-u7', muscle: 'Abdominales', name: 'Chop en Polea (Media Rodilla)', sets: 3, repTarget: '10–12/lado (Rotación)' }
      ]
    },
    {
      dayIndex: 6,
      defaultDay: 6,
      templateId: 'alv-b2-legs2',
      name: 'Legs 2: Unilateral',
      focus: 'Glúteo e isquios a una pierna (72 h después de Legs 1)',
      items: [
        WARMUP_LEGS2,
        { id: 'b2-l2-1', muscle: 'Glúteos', name: 'Sentadilla Búlgara (Enfoque Glúteo)', sets: 3, repTarget: '8–10/lado (Paso largo)' },
        { id: 'b2-l2-2', muscle: 'Isquiosurales', name: 'Peso Muerto Rumano a Una Pierna', sets: 3, repTarget: '8–10/lado (RIR 2–3)' },
        { id: 'b2-l2-3', muscle: 'Glúteos', name: 'Hip Thrust a Una Pierna (Banco)', sets: 3, repTarget: '10–12/lado (+ Manc. S2+)' },
        { id: 'b2-l2-4', muscle: 'Isquiosurales', name: 'Curl de Isquios sentado', sets: 3, repTarget: '10–12 reps (1s sube / 3s baja)' },
        { id: 'b2-l2-5', muscle: 'Isquiosurales', name: 'Puente de Isquios a Una Pierna (Banco)', sets: 3, repTarget: '10–15/lado (Controlado)' },
        { id: 'b2-l2-6', muscle: 'Gemelos', name: 'Elevaciones de gemelos de pie', sets: 3, repTarget: '10–12 reps (1s arriba / 3s baja)' },
        { id: 'b2-l2-7', muscle: 'Abdominales', name: 'Dead Bug con Banda', sets: 3, repTarget: '10–12/lado (Lumbar pegada)' }
      ]
    }
  ];

  // ===================================================================
  // 4. SOLO EJERCICIOS NUEVOS PARA nippardExerciseDB + GUÍAS + UNILATERALES
  // ===================================================================
  const NEW_NIPPARD_ENTRIES = {
    'Espalda': [
      { name: 'Jalón al Pecho Agarre Neutro', tier: 'S', cue: 'Pecho alto, codos hacia los bolsillos y estiramiento completo arriba.' }
    ],
    'Hombros': [
      { name: 'Press Landmine a Una Mano (Media Rodilla)', tier: 'A', cue: 'Empuje diagonal seguro para el hombro; aprieta el glúteo trasero.' },
      { name: 'Y-T-W en Banco Inclinado', tier: 'A', cue: 'Discos de 1–2.5 kg, pulgares arriba; trabaja espalda alta sin encoger el cuello.' }
    ],
    'Isquiosurales': [
      { name: 'Curl Nórdico Excéntrico (Asistido)', tier: 'S', cue: 'Baja lo más lento posible frenando con isquios; cadera extendida.' },
      { name: 'Puente de Isquios a Una Pierna (Banco)', tier: 'A', cue: 'Talón en banco, cadera arriba sin arquear lumbar; baja lento.' },
      { name: 'Peso Muerto Rumano a Una Pierna', tier: 'S', cue: 'Mancuerna en mano contraria, pelvis nivelada sin girar.' }
    ],
    'Glúteos': [
      { name: 'Hip Thrust a Una Pierna (Banco)', tier: 'S', cue: 'Cadera nivelada y pausa de 1 s arriba; suma mancuerna desde S2.' },
      { name: 'Sentadilla Búlgara (Enfoque Glúteo)', tier: 'S', cue: 'Tronco inclinado y paso largo para enfatizar glúteo mayor.' },
      { name: 'Pull-Through en Polea', tier: 'A', cue: 'Bisagra de cadera con polea entre piernas; pausa breve en estiramiento.' },
      { name: 'Step-Up Alto con Mancuernas', tier: 'A', cue: 'Cajón a altura de rodilla; sube sin impulsarte con la pierna de abajo.' }
    ],
    'Aductores': [
      { name: 'Plancha Copenhagen', tier: 'A', cue: 'Rodilla apoyada y sobre antebrazo para proteger ingle y muñeca.' }
    ],
    'Agarre y Core': [
      { name: 'Paseo de la Maleta (Unilateral)', tier: 'A', cue: 'Tronco recto, pasos cortos y straps si la muñeca molesta.' },
      { name: 'Plancha Lateral', tier: 'A', cue: 'Sobre antebrazo, cadera alta y cuerpo alineado.' },
      { name: 'Pallof Press en Polea', tier: 'A', cue: 'Core anti-rotación: brazos al frente sin dejar que la polea gire el tronco.' }
    ],
    'Abdominales': [
      { name: 'Chop en Polea (Media Rodilla)', tier: 'A', cue: 'De arriba hacia cadera contraria; pelvis quieta, gira el tórax.' },
      { name: 'Dead Bug con Banda', tier: 'A', cue: 'Lumbar pegada al suelo durante toda la extensión.' }
    ]
  };

  const NEW_GUIDES = {
    'Press Landmine a Una Mano (Media Rodilla)': [
      'En media rodilla, aprieta el glúteo de la pierna de atrás para bloquear la lumbar.',
      'Empuje diagonal seguro para el hombro (cero carga vertical sobre la cabeza).'
    ],
    'Jalón al Pecho Agarre Neutro': [
      'Agarre neutro cuidando la muñeca izquierda; pecho alto y codos a los bolsillos.'
    ],
    'Y-T-W en Banco Inclinado': [
      'Discos de 1–2.5 kg con pulgares arriba; trabaja espalda alta, no el cuello.'
    ],
    'Curl Nórdico Excéntrico (Asistido)': [
      'Baja lo más lento posible (3–5 s) frenando con los isquios y sube con ayuda de manos.',
      'No dobles la cadera para acortar la caída.'
    ],
    'Puente de Isquios a Una Pierna (Banco)': [
      'Talón apoyado en el banco, sube la cadera sin arquear la lumbar y baja controlado.'
    ],
    'Peso Muerto Rumano a Una Pierna': [
      'Mancuerna en mano contraria a la pierna de apoyo; pelvis nivelada sin rotar.'
    ],
    'Hip Thrust a Una Pierna (Banco)': [
      'Espalda alta en banco, cadera nivelada sin girar y pausa de 1 s arriba.'
    ],
    'Sentadilla Búlgara (Enfoque Glúteo)': [
      'Tronco algo inclinado y paso largo para enfatizar glúteo; rodilla en línea con el pie.'
    ],
    'Plancha Copenhagen': [
      'Rodilla apoyada y sobre el antebrazo para cuidar aductores y muñeca.'
    ],
    'Paseo de la Maleta (Unilateral)': [
      'Tronco recto, pasos cortos y straps si la muñeca izquierda molesta.'
    ],
    'Plancha Lateral': [
      'Sobre el antebrazo, cadera alta y cuerpo totalmente alineado.'
    ],
    'Pallof Press en Polea': [
      'Brazos al frente a la altura del pecho resistiendo la rotación de la polea.'
    ],
    'Chop en Polea (Media Rodilla)': [
      'De arriba hacia la cadera contraria manteniendo la pelvis quieta.'
    ],
    'Dead Bug con Banda': [
      'Core anti-extensión: mantén la zona lumbar pegada al suelo todo el recorrido.'
    ]
  };

  const BW_KEYWORDS = [
    'curl nordico',
    'plancha lateral',
    'plancha copenhagen',
    'puente de isquios',
    'rueda abdominal',
    'ab wheel',
    'dead bug'
  ];

  const DEFAULT_UNILATERAL_EXERCISES = [
    'Press Plano con Mancuernas',
    'Press Inclinado con Mancuernas',
    'Press Landmine a Una Mano (Media Rodilla)',
    'Elevaciones Laterales en Polea',
    'Remo con Mancuerna a Una Mano',
    'Curl Martillo',
    'Paseo de la Maleta (Unilateral)',
    'Pallof Press en Polea',
    'Chop en Polea (Media Rodilla)',
    'Sentadilla Búlgara (Enfoque Glúteo)',
    'Peso Muerto Rumano a Una Pierna',
    'Hip Thrust a Una Pierna (Banco)',
    'Step-Up Alto con Mancuernas'
  ];

  // ===================================================================
  // 5. ESTADO DE CALENTAMIENTOS (AISLADO DE trainingLogs)
  // ===================================================================
  const warmupState = {
    checks: {},
    useAlt: {},
    unlocked: {}
  };

  function warmupKey(itemId) {
    return `${getPid()}::${getActiveDateStr()}::${itemId}`;
  }

  function isWarmupDoneToday(itemId) {
    const pid = getPid();
    const map = readLS(pKey(pid, 'warmupsDone'), {});
    return Boolean(map[`${getActiveDateStr()}::${itemId}`]);
  }

  function setWarmupDoneToday(itemId, done) {
    const pid = getPid();
    const map = readLS(pKey(pid, 'warmupsDone'), {});
    const k = `${getActiveDateStr()}::${itemId}`;
    if (done) map[k] = true;
    else delete map[k];
    writeLS(pKey(pid, 'warmupsDone'), map);
  }

  window.ftToggleWarmupCheck = function (itemId, stepIdx) {
    const k = warmupKey(itemId);
    if (!warmupState.checks[k]) warmupState.checks[k] = {};
    warmupState.checks[k][stepIdx] = !warmupState.checks[k][stepIdx];
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  window.ftToggleWarmupPowerAlt = function (itemId) {
    const k = warmupKey(itemId);
    const cur = warmupState.useAlt[k] !== false;
    warmupState.useAlt[k] = !cur;
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  window.ftUnlockWarmup = function (itemId) {
    warmupState.unlocked[warmupKey(itemId)] = true;
    notify('Calentamiento desbloqueado');
    if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
  };

  window.ftCompleteWarmup = function (itemId) {
    setWarmupDoneToday(itemId, true);
    delete warmupState.unlocked[warmupKey(itemId)];
    notify('Calentamiento listo · ¡A entrenar!');
    if (typeof window.advanceAfterSave === 'function') {
      window.advanceAfterSave();
    } else if (typeof rerenderCurrentDay === 'function') {
      rerenderCurrentDay();
    }
  };

  // ===================================================================
  // 6. ESTILOS: CALENTAMIENTO VERDE NEÓN SUAVE · EJERCICIOS ÁMBAR
  // ===================================================================
  function injectBloque2ThemeStyles() {
    if (document.getElementById('ft-b2-theme-styles')) return;
    const style = document.createElement('style');
    style.id = 'ft-b2-theme-styles';
    style.textContent = `
      /* Tarjetas de ejercicios en tono ámbar / naranjo integrado al dark mode */
      #exercises-list .exercise-slide-item:not(.ft-warmup-slide) > div.rounded-3xl {
        border: 2px solid rgba(245, 158, 11, 0.45) !important;
        background: linear-gradient(180deg, rgba(245, 158, 11, 0.12) 0%, rgba(124, 45, 18, 0.16) 42%, #131c2e 100%) !important;
        box-shadow: 0 14px 32px -16px rgba(120, 53, 15, 0.55) !important;
      }
      #exercises-list .exercise-slide-item:not(.ft-warmup-slide) input[type="number"],
      #exercises-list .exercise-slide-item:not(.ft-warmup-slide) input[type="text"] {
        border-color: rgba(245, 158, 11, 0.28);
      }
      #exercises-list .exercise-slide-item:not(.ft-warmup-slide) input:focus {
        border-color: rgba(251, 191, 36, 0.85) !important;
      }
    `;
    document.head.appendChild(style);
  }

  // ===================================================================
  // 7. CONSTRUCCIÓN DE TARJETA DE CALENTAMIENTO (VERDE NEÓN SUAVE)
  // ===================================================================
  function buildWarmupCardElement(item) {
    const k = warmupKey(item.id);
    const done = isWarmupDoneToday(item.id);
    const locked = done && !warmupState.unlocked[k];
    const checks = warmupState.checks[k] || {};
    const useAlt = warmupState.useAlt[k] !== false;

    const stepsHtml = (item.warmupSteps || []).map((step, idx) => {
      const checked = Boolean(checks[idx]);
      return `
        <button type="button" onclick="ftToggleWarmupCheck('${escAttr(item.id)}', ${idx})"
          class="w-full text-left p-3 rounded-2xl border transition flex items-start gap-2.5 ${
            checked
              ? 'bg-emerald-400/20 border-emerald-400/50 text-emerald-100'
              : 'bg-slate-950/60 border-emerald-500/25 text-slate-200 hover:border-emerald-400/45'
          }">
          <span class="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
            checked ? 'bg-emerald-400 border-emerald-300 text-slate-950' : 'border-emerald-500/50 text-transparent'
          }"><i class="ph-bold ph-check text-xs"></i></span>
          <span class="text-xs leading-relaxed ${checked ? 'line-through opacity-80' : ''}">${escHtml(step)}</span>
        </button>
      `;
    }).join('');

    const powerHtml = item.discreetPower ? `
      <div class="p-3 rounded-2xl bg-teal-500/10 border border-teal-400/35 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-extrabold text-teal-300 uppercase tracking-wider">Bloque Potencia (Opcional)</span>
          <button type="button" onclick="ftToggleWarmupPowerAlt('${escAttr(item.id)}')"
            class="px-2 py-0.5 rounded-lg bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/40 text-teal-200 text-[10px] font-bold">
            ${useAlt ? 'Ver original (Papá)' : 'Usar opción discreta'}
          </button>
        </div>
        <p class="text-xs text-teal-100 leading-relaxed">${escHtml(useAlt ? item.discreetPower.alt : item.discreetPower.original)}</p>
      </div>
    ` : '';

    const wrapper = document.createElement('div');
    wrapper.className = 'exercise-slide-item ft-warmup-slide';
    wrapper.innerHTML = `
      <div class="rounded-3xl p-4 sm:p-5 border-2 border-emerald-400/50 bg-gradient-to-b from-emerald-500/[0.15] via-teal-950/25 to-[#131c2e] shadow-xl shadow-emerald-950/35 space-y-3.5">
        ${locked ? `
          <div class="ft-lock-banner p-2.5 rounded-2xl bg-emerald-400/15 border border-emerald-400/45 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-xs font-bold text-emerald-200">
              <i class="ph-fill ph-lock-simple text-base text-emerald-400"></i>
              <span>Calentamiento completado · Bloqueado</span>
            </div>
            <button type="button" onclick="ftUnlockWarmup('${escAttr(item.id)}')"
              class="px-2.5 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-100 text-[11px] font-bold">
              Desbloquear
            </button>
          </div>
        ` : ''}

        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
              <i class="ph-fill ph-flame"></i> Calentamiento · 10–12 min
            </span>
            <span class="px-2 py-0.5 rounded-lg bg-emerald-400/15 text-emerald-200 border border-emerald-400/35 text-[10px] font-bold">No suma a analíticas</span>
          </div>
          <h3 class="text-lg font-extrabold text-emerald-50 leading-snug">${escHtml(item.name)}</h3>
        </div>

        <div class="space-y-2 ${locked ? 'opacity-60 pointer-events-none select-none' : ''}">
          ${stepsHtml}
          ${powerHtml}
        </div>

        ${!locked ? `
          <button type="button" onclick="ftCompleteWarmup('${escAttr(item.id)}')"
            class="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 text-sm font-black shadow-lg shadow-emerald-950/40 active:scale-[0.98] transition flex items-center justify-center gap-2">
            <i class="ph-bold ph-check-circle text-lg"></i>
            Completar Calentamiento y Empezar
          </button>
        ` : ''}
      </div>
    `;
    return wrapper;
  }

  // ===================================================================
  // 8. NAVEGACIÓN INTELIGENTE (SOLO PENDIENTES CON ◀ ▶) + HOOKS
  // ===================================================================
  function getCurrentDayItemsSafe() {
    try {
      const pid = getPid();
      if (typeof getCurrentDayResolved === 'function' && typeof window.getDayItemsByTemplate === 'function') {
        const resolved = getCurrentDayResolved();
        const dayInfo = resolved && resolved.dayInfo ? resolved.dayInfo : null;
        if (dayInfo && dayInfo.templateId) {
          return window.getDayItemsByTemplate(pid, dayInfo.templateId) || [];
        }
      }
      if (typeof resolveWeekSchedule === 'function' && typeof window.getDayItemsByTemplate === 'function') {
        const sched = resolveWeekSchedule(pid);
        const daysArr = Array.isArray(sched) ? sched : (sched && Array.isArray(sched.days) ? sched.days : []);
        const dayIdx = typeof activeDayIndex !== 'undefined' ? activeDayIndex : new Date().getDay();
        const dayInfo = daysArr.find(d => d.dayIndex === dayIdx);
        if (dayInfo && dayInfo.templateId) {
          return window.getDayItemsByTemplate(pid, dayInfo.templateId) || [];
        }
      }
      if (typeof getDayItems === 'function' && typeof activeDayIndex !== 'undefined') {
        return getDayItems(activeDayIndex) || [];
      }
    } catch (e) {
      console.warn('[FitTracker B2] Error leyendo ejercicios del día:', e);
    }
    return [];
  }

  function isItemDoneSafe(item) {
    if (!item) return false;
    if (item.isWarmup) return isWarmupDoneToday(item.id);
    if (typeof window.isItemLoggedToday === 'function') return Boolean(window.isItemLoggedToday(item));
    return false;
  }

  function findPendingIdx(items, fromIdx, delta) {
    if (!Array.isArray(items) || !items.length) return -1;
    if (delta > 0) {
      for (let i = fromIdx + 1; i < items.length; i++) {
        if (!isItemDoneSafe(items[i])) return i;
      }
      return -1;
    }
    for (let i = fromIdx - 1; i >= 0; i--) {
      if (!isItemDoneSafe(items[i])) return i;
    }
    return -1;
  }

  function installSmartNavAndWarmupHooks() {
    // 0. Asegurar calentamiento compartido en Ariel incluso si tiene plantillas personalizadas
    if (typeof window.getDayItemsByTemplate === 'function' && !window.getDayItemsByTemplate.__ftB2) {
      const origGetTpl = window.getDayItemsByTemplate;
      window.getDayItemsByTemplate = function (pid, templateId) {
        const list = origGetTpl.apply(this, arguments);
        if (pid === 'ariel' && Array.isArray(list) && list.length > 0 && !list.some(it => it && it.isWarmup)) {
          const w = resolveArielWarmupForTemplate(templateId, -1);
          if (w) return [JSON.parse(JSON.stringify(w)), ...list];
        }
        return list;
      };
      window.getDayItemsByTemplate.__ftB2 = true;
    }

    // 1. Reconocer ejercicios de peso corporal / isométricos nuevos
    if (typeof window.isBodyweightOnlyExercise === 'function' && !window.isBodyweightOnlyExercise.__ftB2) {
      const origBw = window.isBodyweightOnlyExercise;
      window.isBodyweightOnlyExercise = function (name) {
        const n = norm(name);
        if (BW_KEYWORDS.some(k => n.includes(k))) return true;
        return origBw.apply(this, arguments);
      };
      window.isBodyweightOnlyExercise.__ftB2 = true;
    }

    // 2. isItemLoggedToday compatible con tarjetas de calentamiento
    if (typeof window.isItemLoggedToday === 'function' && !window.isItemLoggedToday.__ftB2) {
      const origLogged = window.isItemLoggedToday;
      window.isItemLoggedToday = function (item) {
        if (item && item.isWarmup) return isWarmupDoneToday(item.id);
        return origLogged.apply(this, arguments);
      };
      window.isItemLoggedToday.__ftB2 = true;
    }

    // 3. Renderizado de tarjeta de calentamiento en buildExerciseCardElement
    if (typeof window.buildExerciseCardElement === 'function' && !window.buildExerciseCardElement.__ftB2) {
      const origBuild = window.buildExerciseCardElement;
      window.buildExerciseCardElement = function (item) {
        if (item && item.isWarmup) return buildWarmupCardElement(item);
        return origBuild.apply(this, arguments);
      };
      window.buildExerciseCardElement.__ftB2 = true;
    }

    // 4. Navegación ◀ ▶ que omite completados (solo pendientes)
    if (typeof window.navigateExercise === 'function' && !window.navigateExercise.__ftB2) {
      window.navigateExercise = function (delta) {
        const items = getCurrentDayItemsSafe();
        if (!items.length) return;
        const isDoneScreen = typeof showCompletedScreen !== 'undefined' && showCompletedScreen;
        const curIdx = typeof currentExerciseIdx !== 'undefined' ? currentExerciseIdx : 0;

        if (isDoneScreen && delta < 0) {
          let lastPend = -1;
          for (let i = items.length - 1; i >= 0; i--) {
            if (!isItemDoneSafe(items[i])) { lastPend = i; break; }
          }
          if (lastPend !== -1 && typeof transitionExerciseStage === 'function') {
            transitionExerciseStage(lastPend, 'backward', false);
          }
          return;
        }

        const nextPend = findPendingIdx(items, curIdx, delta);
        if (nextPend !== -1) {
          if (typeof transitionExerciseStage === 'function') {
            transitionExerciseStage(nextPend, delta > 0 ? 'forward' : 'backward', false);
          } else {
            currentExerciseIdx = nextPend;
            showCompletedScreen = false;
            if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
          }
        } else {
          notify('No hay más ejercicios pendientes en esa dirección');
        }
      };
      window.navigateExercise.__ftB2 = true;
    }

    // 5. Al guardar, saltar siempre al siguiente ejercicio PENDIENTE
    if (typeof window.advanceAfterSave === 'function' && !window.advanceAfterSave.__ftB2) {
      window.advanceAfterSave = function () {
        const items = getCurrentDayItemsSafe();
        if (!items.length) return;
        const curIdx = typeof currentExerciseIdx !== 'undefined' ? currentExerciseIdx : 0;
        let target = findPendingIdx(items, curIdx, 1);
        if (target === -1) {
          target = items.findIndex(it => !isItemDoneSafe(it));
        }
        if (target !== -1) {
          if (typeof transitionExerciseStage === 'function') {
            transitionExerciseStage(target, 'forward', false);
          } else {
            currentExerciseIdx = target;
            showCompletedScreen = false;
            if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
          }
        } else {
          if (typeof transitionExerciseStage === 'function') {
            transitionExerciseStage(curIdx, 'forward', true);
          } else {
            showCompletedScreen = true;
            if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
          }
        }
      };
      window.advanceAfterSave.__ftB2 = true;
    }

    // 6. Stepper superior: botones clicables para volver a completados + contador limpio
    if (typeof window.updateExerciseStepper === 'function' && !window.updateExerciseStepper.__ftB2) {
      const origStepper = window.updateExerciseStepper;
      window.updateExerciseStepper = function (items) {
        const res = origStepper.apply(this, arguments);
        if (!Array.isArray(items) || !items.length) return res;

        const isDoneScreen = typeof showCompletedScreen !== 'undefined' && showCompletedScreen;
        const idx = typeof currentExerciseIdx !== 'undefined' ? currentExerciseIdx : 0;

        const prevBtn = document.getElementById('btn-prev-exercise');
        const nextBtn = document.getElementById('btn-next-exercise');
        if (prevBtn) {
          prevBtn.disabled = isDoneScreen
            ? !items.some(it => !isItemDoneSafe(it))
            : findPendingIdx(items, idx, -1) === -1;
        }
        if (nextBtn) {
          nextBtn.disabled = isDoneScreen || findPendingIdx(items, idx, 1) === -1;
        }

        const counterEl = document.getElementById('stepper-counter');
        if (counterEl && !isDoneScreen && items[idx]) {
          if (items[idx].isWarmup) {
            counterEl.innerText = 'Calentamiento (Paso inicial)';
          } else {
            const hasWarmup = items[0] && items[0].isWarmup;
            const exNum = hasWarmup ? idx : idx + 1;
            const exTotal = hasWarmup ? items.length - 1 : items.length;
            counterEl.innerText = `Ejercicio ${exNum} de ${exTotal}`;
          }
        }

        const dotsEl = document.getElementById('stepper-dots');
        if (dotsEl) {
          const btns = dotsEl.querySelectorAll('button');
          btns.forEach((btn, i) => {
            const it = items[i];
            if (!it) return;
            if (it.isWarmup) {
              btn.title = it.name;
              btn.style.background = (!isDoneScreen && i === idx)
                ? 'linear-gradient(90deg, #34d399, #2dd4bf)'
                : (isItemDoneSafe(it) ? 'rgba(16,185,129,0.55)' : 'rgba(52,211,153,0.3)');
            } else if (!isDoneScreen && i === idx) {
              btn.style.background = 'linear-gradient(90deg, #f59e0b, #f97316)';
            } else if (isItemDoneSafe(it)) {
              btn.style.background = 'rgba(245,158,11,0.45)';
            }
          });
        }
        return res;
      };
      window.updateExerciseStepper.__ftB2 = true;
    }

    // 7. Mantener etiqueta de versión tras login o cambio de perfil Álv/Ari
    ['enterApp', 'adminSwitchViewingProfile', 'updateRoleAndDrawerUI'].forEach(fnName => {
      if (typeof window[fnName] === 'function' && !window[fnName].__ftB2Ver) {
        const orig = window[fnName];
        window[fnName] = function () {
          const res = orig.apply(this, arguments);
          stampVersionLabel();
          return res;
        };
        window[fnName].__ftB2Ver = true;
      }
    });
  }

  // ===================================================================
  // 9. INYECCIÓN PRINCIPAL EN FITTRACKER
  // ===================================================================
  function applyBloque2Alvaro() {
    try {
      injectBloque2ThemeStyles();

      if (typeof BASE_ROUTINES !== 'undefined' && BASE_ROUTINES) {
        BASE_ROUTINES.alvaro = JSON.parse(JSON.stringify(ALVARO_BLOQUE2_ROUTINE));

        if (Array.isArray(BASE_ROUTINES.ariel)) {
          BASE_ROUTINES.ariel.forEach(day => {
            if (!day || !Array.isArray(day.items) || day.items.length === 0) return;
            if (day.items.some(it => it && it.isWarmup)) return;
            const w = resolveArielWarmupForTemplate(day.templateId || day.name, day.dayIndex ?? day.defaultDay);
            if (w) day.items.unshift(JSON.parse(JSON.stringify(w)));
          });
        }
      }

      if (typeof nippardExerciseDB !== 'undefined' && nippardExerciseDB) {
        Object.entries(NEW_NIPPARD_ENTRIES).forEach(([muscle, list]) => {
          if (!Array.isArray(nippardExerciseDB[muscle])) nippardExerciseDB[muscle] = [];
          list.forEach(entry => {
            const exists = nippardExerciseDB[muscle].some(e => norm(e.name) === norm(entry.name));
            if (!exists) nippardExerciseDB[muscle].push(entry);
          });
        });
      }

      if (typeof exerciseGuidesDB !== 'undefined' && exerciseGuidesDB) {
        Object.entries(NEW_GUIDES).forEach(([name, steps]) => {
          if (!exerciseGuidesDB[name]) exerciseGuidesDB[name] = steps;
        });
      }

      const uniKey = pKey('alvaro', 'unilateralPrefs');
      const uniPrefs = readLS(uniKey, {});
      let uniChanged = false;
      DEFAULT_UNILATERAL_EXERCISES.forEach(exName => {
        if (uniPrefs[exName] === undefined) {
          uniPrefs[exName] = true;
          uniChanged = true;
        }
      });
      if (uniChanged) {
        writeLS(uniKey, uniPrefs);
        if (typeof window.reloadUpgradeProfileState === 'function') {
          window.reloadUpgradeProfileState(getPid());
        }
      }

      installSmartNavAndWarmupHooks();
      stampVersionLabel();

      if (typeof renderDaySelector === 'function' && document.getElementById('days-container')) {
        renderDaySelector();
      }
      if (typeof rerenderCurrentDay === 'function' && document.getElementById('exercises-list')) {
        rerenderCurrentDay();
      }

      console.info(`[FitTracker ${B2_VERSION}] Bloque 2 cargado correctamente.`);
    } catch (err) {
      console.error('[FitTracker B2] Error al aplicar Bloque 2:', err);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyBloque2Alvaro);
  } else {
    applyBloque2Alvaro();
  }
  window.addEventListener('load', () => {
    installSmartNavAndWarmupHooks();
    stampVersionLabel();
  });
})();
