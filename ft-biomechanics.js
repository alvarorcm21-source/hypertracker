/* =====================================================================
   FITTRACKER BIOMECHANICS — v3.1.0 (Semáforo Nippard)
   Módulo Plug & Play:
   1. Clasifica ejercicios por Músculo + Subregión + Patrón biomecánico
   2. Semáforo en vivo al Agregar ejercicio (#add-exercise-modal)
   3. Semáforo en vivo al Cambiar ejercicio (#ft-full-swap-modal)
   4. Validación de Superseries (#combine-modal) según regla Nippard
   5. Alerta discreta en el día actual si hay 2+ ejercicios redundantes
===================================================================== */
(function () {
  'use strict';

  const BIO_VERSION = 'v3.1.0';

  function norm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getPid() {
    return typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
  }

  function getCurrentDayItems() {
    if (typeof window.getCurrentDayResolved !== 'function') return [];
    const res = window.getCurrentDayResolved();
    const dayInfo = res && res.dayInfo;
    if (!dayInfo || !dayInfo.templateId) return [];
    if (typeof window.getDayItemsByTemplate === 'function') {
      const list = window.getDayItemsByTemplate(getPid(), dayInfo.templateId);
      if (Array.isArray(list)) return list;
    }
    return Array.isArray(dayInfo.items) ? dayInfo.items : [];
  }

  function flattenDaySlots(items) {
    const out = [];
    (items || []).forEach(item => {
      if (!item) return;
      if (item.isSuperset && Array.isArray(item.subExercises)) {
        item.subExercises.forEach(sub => {
          const name = typeof window.getActiveExerciseName === 'function'
            ? window.getActiveExerciseName(sub)
            : sub.name;
          out.push({ id: sub.id, parentId: item.id, name, muscle: sub.muscle || '' });
        });
      } else {
        const name = typeof window.getActiveExerciseName === 'function'
          ? window.getActiveExerciseName(item)
          : item.name;
        out.push({ id: item.id, parentId: item.id, name, muscle: item.muscle || '' });
      }
    });
    return out;
  }

  // ---------------- 1. CLASIFICADOR BIOMECÁNICO NIPPARD ----------------
  function classifyExercise(rawName, fallbackMuscle = '') {
    const canon = typeof window.canonicalExerciseName === 'function'
      ? window.canonicalExerciseName(rawName)
      : String(rawName || '').trim();
    const t = norm(canon);
    const detectedMuscle = fallbackMuscle ||
      (typeof window.getMuscleForExercise === 'function' ? window.getMuscleForExercise(canon) : '') ||
      'General';
    const mNorm = norm(detectedMuscle);

    // --- PECTORAL ---
    if (!mNorm.includes('tricep') && (mNorm.includes('pectoral') || mNorm.includes('pecho') || t.includes('pecho') || t.includes('banca') || t.includes('pec-deck') || t.includes('pec deck') || t.includes('fondos') || t.includes('cruces') || t.includes('cruce de poleas') || t.includes('aperturas'))) {
      if (t.includes('inclinad')) {
        return { muscle: 'Pectoral', key: 'pec_incline', region: 'Porción Clavicular (Superior)', pattern: 'Empuje Inclinado', suggest: 'un empuje plano, fondos o aislamiento (Pec-Deck / Cruces)' };
      }
      if (t.includes('fondos') || t.includes('dip') || t.includes('declinad')) {
        return { muscle: 'Pectoral', key: 'pec_lower', region: 'Porción Esternal Baja', pattern: 'Empuje Descendente', suggest: 'un press inclinado (superior) o aperturas en estiramiento' };
      }
      if (t.includes('pec-deck') || t.includes('pec deck') || t.includes('cruce') || t.includes('apertura') || t.includes('fly')) {
        return { muscle: 'Pectoral', key: 'pec_fly', region: 'Aducción Horizontal', pattern: 'Aislamiento en Estiramiento', suggest: 'un press compuesto (inclinado o plano)' };
      }
      if (t.includes('banca') || t.includes('press de pecho') || t.includes('press plano') || t.includes('flexion')) {
        return { muscle: 'Pectoral', key: 'pec_flat', region: 'Porción Esternal (Media)', pattern: 'Empuje Horizontal', suggest: 'un press inclinado (superior) o Pec-Deck / Cruces' };
      }
    }

    // --- CUÁDRICEPS ---
    if (mNorm.includes('cuadricep') || t.includes('cuadricep') || t.includes('sentadilla') || t.includes('prensa') || t.includes('zancada') || t.includes('lunge') || t.includes('step-up') || t.includes('sissy') || t.includes('nordic invers')) {
      if (t.includes('extension') || t.includes('sissy') || t.includes('reverse nordic')) {
        return { muscle: 'Cuádriceps', key: 'quad_rf_iso', region: 'Recto Femoral', pattern: 'Aislamiento de Rodilla', suggest: 'un patrón sentadilla/prensa (compuesto para los 3 vastos)' };
      }
      if (t.includes('bulgara') || t.includes('zancada') || t.includes('lunge') || t.includes('step-up') || t.includes('una pierna')) {
        return { muscle: 'Cuádriceps', key: 'quad_uni', region: 'Cuádriceps y Glúteo', pattern: 'Sentadilla Unilateral', suggest: 'extensión de cuádriceps (recto femoral) o un patrón bisagra' };
      }
      return { muscle: 'Cuádriceps', key: 'quad_squat', region: 'Vastos (Compuesto)', pattern: 'Patrón Sentadilla / Prensa', suggest: 'extensión de cuádriceps (aísla el recto femoral sin fatiga sistémica)' };
    }

    // --- ISQUIOSURALES ---
    if (mNorm.includes('isquio') || mNorm.includes('femoral') || t.includes('isquio') || t.includes('rdl') || t.includes('peso muerto') || t.includes('buenos dias') || t.includes('nordico') || t.includes('pull-through')) {
      if (t.includes('rdl') || t.includes('peso muerto') || t.includes('buenos dias') || t.includes('pull-through')) {
        return { muscle: 'Isquiosurales', key: 'ham_hinge', region: 'Extensión de Cadera', pattern: 'Bisagra de Cadera', suggest: 'curl de isquios sentado (flexión de rodilla en estiramiento)' };
      }
      if (t.includes('sentado')) {
        return { muscle: 'Isquiosurales', key: 'ham_curl_seated', region: 'Flexión de Rodilla (Estirado)', pattern: 'Curl Sentado', suggest: 'una bisagra de cadera (RDL) para estimular la inserción proximal' };
      }
      return { muscle: 'Isquiosurales', key: 'ham_curl_neutral', region: 'Flexión de Rodilla (Cadera Neutra)', pattern: 'Curl Acostado / Nórdico / Puente', suggest: 'curl sentado o RDL para cubrir estiramiento completo' };
    }

    // --- GLÚTEOS ---
    if (mNorm.includes('gluteo') || mNorm.includes('abductor') || t.includes('hip thrust') || t.includes('gluteo') || t.includes('abduc')) {
      if (t.includes('abduc')) {
        return { muscle: 'Glúteos', key: 'glute_med', region: 'Glúteo Medio', pattern: 'Abducción de Cadera', suggest: 'Hip Thrust o sentadilla búlgara (glúteo mayor)' };
      }
      if (t.includes('patada')) {
        return { muscle: 'Glúteos', key: 'glute_kick', region: 'Glúteo Mayor', pattern: 'Aislamiento Unilateral', suggest: 'Hip Thrust o abducción de cadera' };
      }
      return { muscle: 'Glúteos', key: 'glute_thrust', region: 'Glúteo Mayor (Acortado)', pattern: 'Puente / Hip Thrust', suggest: 'abducción de cadera (glúteo medio) o RDL / búlgara (estirado)' };
    }

    // --- ESPALDA ---
    if (mNorm.includes('espalda') || mNorm.includes('dorsal') || t.includes('dominada') || t.includes('jalon') || t.includes('remo') || t.includes('pull-over') || t.includes('pullover') || t.includes('kelso') || t.includes('encogim')) {
      if (t.includes('dominada') || t.includes('jalon')) {
        return { muscle: 'Espalda', key: 'back_vpull', region: 'Dorsal Ancho (Amplitud)', pattern: 'Tracción Vertical', suggest: 'un remo horizontal (Remo en T o en polea baja)' };
      }
      if (t.includes('pull-over') || t.includes('pullover')) {
        return { muscle: 'Espalda', key: 'back_pullover', region: 'Dorsal Ancho', pattern: 'Aislamiento (Extensión Hombro)', suggest: 'un remo horizontal para espalda alta y romboides' };
      }
      if (t.includes('kelso') || t.includes('encogim') || t.includes('shrug')) {
        return { muscle: 'Espalda', key: 'back_shrug', region: 'Trapecio Medio / Superior', pattern: 'Retracción / Elevación Escapular', suggest: 'tracción vertical (jalón/dominadas) o remo completo' };
      }
      if (t.includes('polea baja') || t.includes('iliac') || t.includes('unilateral') || t.includes('una mano') || t.includes('mancuerna')) {
        return { muscle: 'Espalda', key: 'back_hrow_lat', region: 'Dorsal (Remo Pegado)', pattern: 'Tracción Horizontal Baja', suggest: 'tracción vertical (jalón/dominadas) o Remo en T (espalda alta)' };
      }
      return { muscle: 'Espalda', key: 'back_hrow_upper', region: 'Espalda Alta / Romboides', pattern: 'Remo Horizontal', suggest: 'jalón al pecho / dominadas (tracción vertical) o pull-over' };
    }

    // --- HOMBROS ---
    if (mNorm.includes('hombro') || mNorm.includes('deltoid') || t.includes('militar') || t.includes('press de hombro') || t.includes('lateral') || t.includes('face pull') || t.includes('pajaro') || t.includes('posterior')) {
      if (t.includes('lateral')) {
        return { muscle: 'Hombros', key: 'delt_lat', region: 'Deltoides Lateral', pattern: 'Abducción de Hombro', suggest: 'deltoides posterior (Face Pull / Pájaros) o press vertical' };
      }
      if (t.includes('posterior') || t.includes('pajaro') || t.includes('inverso') || t.includes('face pull')) {
        return { muscle: 'Hombros', key: 'delt_rear', region: 'Deltoides Posterior', pattern: 'Abducción Horizontal', suggest: 'elevaciones laterales (cabeza lateral)' };
      }
      return { muscle: 'Hombros', key: 'delt_front', region: 'Deltoides Anterior', pattern: 'Empuje Vertical', suggest: 'elevaciones laterales o pájaros (el anterior ya trabaja en presses de pecho)' };
    }

    // --- BÍCEPS ---
    if (mNorm.includes('bicep') || t.includes('curl')) {
      if (t.includes('muneca') || t.includes('antebrazo') || t.includes('inverso')) {
        return { muscle: 'Antebrazo', key: 'forearm_iso', region: 'Antebrazo / Braquiorradial', pattern: 'Aislamiento Muñeca', suggest: 'curl de bíceps en estiramiento (Bayesiano o Inclinado)' };
      }
      if (t.includes('bayesiano') || t.includes('inclinad')) {
        return { muscle: 'Bíceps', key: 'bicep_stretch', region: 'Cabeza Larga (Estirado)', pattern: 'Hombro Extendido', suggest: 'curl predicador (acortado) o curl martillo (braquial)' };
      }
      if (t.includes('predicador') || t.includes('concentrad') || t.includes('arana') || t.includes('scott')) {
        return { muscle: 'Bíceps', key: 'bicep_short', region: 'Posición Acortada / Estable', pattern: 'Hombro Flexionado', suggest: 'curl bayesiano o inclinado (estirado)' };
      }
      if (t.includes('martillo')) {
        return { muscle: 'Bíceps', key: 'bicep_brach', region: 'Braquial y Braquiorradial', pattern: 'Agarre Neutro', suggest: 'curl supino (Bayesiano, Inclinado o Predicador)' };
      }
      return { muscle: 'Bíceps', key: 'bicep_mid', region: 'Rango Medio', pattern: 'Flexión de Codo Supina', suggest: 'curl bayesiano/inclinado (estirado) o curl martillo' };
    }

    // --- TRÍCEPS ---
    if (mNorm.includes('tricep') || t.includes('tricep') || t.includes('frances') || t.includes('katana') || t.includes('rompecraneos')) {
      if (t.includes('sobre la cabeza') || t.includes('overhead') || t.includes('frances') || t.includes('katana') || t.includes('rompecraneos')) {
        return { muscle: 'Tríceps', key: 'tricep_overhead', region: 'Cabeza Larga (Estirado)', pattern: 'Extensión Sobre la Cabeza', suggest: 'extensión en polea (pushdown) para cabezas lateral y medial' };
      }
      return { muscle: 'Tríceps', key: 'tricep_pushdown', region: 'Cabeza Lateral y Medial', pattern: 'Extensión en Polea (Pushdown)', suggest: 'extensión sobre la cabeza o press francés (estira la cabeza larga)' };
    }

    // --- GEMELOS ---
    if (mNorm.includes('gemelo') || t.includes('gemelo')) {
      if (t.includes('sentado')) {
        return { muscle: 'Gemelos', key: 'calf_seated', region: 'Sóleo', pattern: 'Rodilla Flexionada', suggest: 'gemelos de pie o en prensa (gastrocnemio)' };
      }
      return { muscle: 'Gemelos', key: 'calf_standing', region: 'Gastrocnemio', pattern: 'Rodilla Extendida', suggest: 'gemelos sentado si buscas trabajo específico de sóleo' };
    }

    // --- ABDOMINALES / CORE ---
    if (mNorm.includes('abdom') || mNorm.includes('core') || t.includes('crunch') || t.includes('plancha') || t.includes('dead bug') || t.includes('maleta') || t.includes('pallof') || t.includes('piernas colgado') || t.includes('silla romana')) {
      if (t.includes('plancha') || t.includes('dead bug') || t.includes('maleta') || t.includes('pallof') || t.includes('copenhagen')) {
        return { muscle: 'Abdominales', key: 'core_anti', region: 'Estabilidad / Oblicuos', pattern: 'Anti-rotación / Isométrico', suggest: 'crunches en polea o elevaciones de piernas (flexión espinal)' };
      }
      return { muscle: 'Abdominales', key: 'core_flex', region: 'Recto Abdominal', pattern: 'Flexión Espinal', suggest: 'plancha lateral o paseo de la maleta (estabilidad)' };
    }

    // --- ADUCTORES ---
    if (mNorm.includes('aductor') || t.includes('aduc')) {
      return { muscle: 'Aductores', key: 'adductor_iso', region: 'Aductor Mayor', pattern: 'Aducción de Cadera', suggest: 'abductores o patrón sentadilla' };
    }

    return {
      muscle: detectedMuscle,
      key: `generic_${mNorm || 'other'}`,
      region: detectedMuscle,
      pattern: 'Patrón General',
      suggest: 'otro ángulo o grupo muscular distinto'
    };
  }

  // ---------------- 2. EVALUACIÓN DEL SEMÁFORO ----------------
  function evaluateAgainstDay(candidateName, fallbackMuscle = '', excludeSlotId = null) {
    if (!candidateName) return null;
    const cand = classifyExercise(candidateName, fallbackMuscle);
    const daySlots = flattenDaySlots(getCurrentDayItems())
      .filter(s => !excludeSlotId || (String(s.id) !== String(excludeSlotId) && String(s.parentId) !== String(excludeSlotId)));

    const samePattern = daySlots.filter(s => classifyExercise(s.name, s.muscle).key === cand.key);
    if (samePattern.length > 0) {
      return {
        status: 'redundant',
        cand,
        matches: samePattern.map(s => s.name)
      };
    }

    const sameMuscle = daySlots.filter(s => norm(classifyExercise(s.name, s.muscle).muscle) === norm(cand.muscle));
    if (sameMuscle.length > 0) {
      return {
        status: 'complementary',
        cand,
        matches: sameMuscle.map(s => s.name)
      };
    }

    return {
      status: 'fresh',
      cand,
      matches: []
    };
  }

  function renderTrafficLightHTML(evalRes) {
    if (!evalRes) return '';
    const { status, cand, matches } = evalRes;

    if (status === 'redundant') {
      return `
        <div class="p-3 rounded-xl bg-amber-500/15 border border-amber-400/45 text-xs space-y-1">
          <div class="flex items-center gap-2 font-extrabold text-amber-300">
            <span class="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 shadow-[0_0_8px_rgba(251,191,36,0.8)]"></span>
            <span>Posible redundancia · ${escHtml(cand.region)}</span>
          </div>
          <p class="text-[11px] text-amber-100/90 leading-snug">
            Ya tienes <strong>${escHtml(matches.join(', '))}</strong> hoy en el mismo patrón (<em>${escHtml(cand.pattern)}</em>).
            Según Nippard, suele rendir más variar ángulo o elegir ${escHtml(cand.suggest)}.
          </p>
        </div>
      `;
    }

    if (status === 'complementary') {
      return `
        <div class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs space-y-1">
          <div class="flex items-center gap-2 font-extrabold text-emerald-300">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0 shadow-[0_0_8px_rgba(52,211,153,0.8)]"></span>
            <span>Complementario · ${escHtml(cand.region)}</span>
          </div>
          <p class="text-[11px] text-emerald-100/85 leading-snug">
            Buen complemento junto a <strong>${escHtml(matches.join(', '))}</strong>: ataca un ángulo/patrón distinto (<em>${escHtml(cand.pattern)}</em>) sin duplicar el estímulo.
          </p>
        </div>
      `;
    }

    return `
      <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-700/80 text-xs flex items-center gap-2 text-slate-300">
        <span class="w-2.5 h-2.5 rounded-full bg-cyan-400 shrink-0"></span>
        <span><strong>${escHtml(cand.muscle)}</strong> · ${escHtml(cand.region)} <span class="text-slate-400">(${escHtml(cand.pattern)})</span></span>
      </div>
    `;
  }

  // ---------------- 3. HOOKS EN MODALES (AGREGAR, CAMBIAR, COMBINAR) ----------------
  function updateAddModalLight() {
    const modal = document.getElementById('add-exercise-modal');
    if (!modal) return;
    const sel = document.getElementById('add-ex-select');
    const custom = document.getElementById('add-ex-custom');
    const muscle = document.getElementById('add-ex-muscle')?.value || '';
    const candidate = (custom?.value || '').trim() || sel?.value || '';

    let box = document.getElementById('ft-bio-add-box');
    if (!box && sel && sel.parentElement) {
      box = document.createElement('div');
      box.id = 'ft-bio-add-box';
      box.className = 'mt-2';
      const customWrap = custom?.parentElement || sel.parentElement;
      customWrap.insertAdjacentElement('afterend', box);
    }
    if (!box) return;
    box.innerHTML = renderTrafficLightHTML(evaluateAgainstDay(candidate, muscle, null));
  }

  function updateSwapModalLight() {
    const modal = document.getElementById('ft-full-swap-modal');
    if (!modal) return;
    const sel = document.getElementById('ft-full-swap-ex');
    const muscle = document.getElementById('ft-full-swap-muscle')?.value || '';
    const slotId = modal.dataset.slotId || null;
    const candidate = sel?.value || '';

    let box = document.getElementById('ft-bio-swap-box');
    if (!box && sel && sel.parentElement) {
      box = document.createElement('div');
      box.id = 'ft-bio-swap-box';
      box.className = 'mt-2';
      sel.parentElement.insertAdjacentElement('afterend', box);
    }
    if (!box) return;
    box.innerHTML = renderTrafficLightHTML(evaluateAgainstDay(candidate, muscle, slotId));
  }

  function updateCombineModalLight() {
    const modal = document.getElementById('combine-modal');
    if (!modal) return;
    const selects = [...modal.querySelectorAll('select')];
    if (selects.length < 2) return;

    let box = document.getElementById('ft-bio-combine-box');
    if (!box) {
      const confirmBtn = modal.querySelector('button[onclick*="confirmCombineExercises"]');
      box = document.createElement('div');
      box.id = 'ft-bio-combine-box';
      if (confirmBtn && confirmBtn.parentElement) {
        confirmBtn.parentElement.insertBefore(box, confirmBtn);
      } else {
        modal.appendChild(box);
      }
    }

    const optText = (s) => (s.options[s.selectedIndex]?.text || s.value || '').replace(/^[A-Z0-9#.\-\s]+:\s*/i, '').trim();
    const nameA = optText(selects[0]);
    const nameB = optText(selects[1]);
    if (!nameA || !nameB || selects[0].value === selects[1].value) {
      box.innerHTML = '';
      return;
    }

    const cA = classifyExercise(nameA);
    const cB = classifyExercise(nameB);
    const sameMuscle = norm(cA.muscle) === norm(cB.muscle) && cA.muscle !== 'General';

    if (sameMuscle) {
      box.innerHTML = `
        <div class="p-3 rounded-xl bg-rose-500/15 border border-rose-500/45 text-xs space-y-1">
          <div class="flex items-center gap-2 font-extrabold text-rose-300">
            <span class="w-2.5 h-2.5 rounded-full bg-rose-400 shrink-0 shadow-[0_0_8px_rgba(251,113,133,0.8)]"></span>
            <span>Super Serie del mismo músculo (${escHtml(cA.muscle)})</span>
          </div>
          <p class="text-[11px] text-rose-100/90 leading-snug">
            Nippard desaconseja encadenar el mismo músculo porque la fatiga local desploma la fuerza.
            Mejor empareja músculos opuestos o independientes (ej. Pecho + Espalda o Bíceps + Tríceps).
          </p>
        </div>
      `;
    } else {
      box.innerHTML = `
        <div class="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs flex items-center gap-2 text-emerald-200">
          <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0"></span>
          <span><strong>Super Serie inteligente:</strong> ${escHtml(cA.muscle)} + ${escHtml(cB.muscle)} (sin fatiga cruzada).</span>
        </div>
      `;
    }
  }

  // ---------------- 4. AUDITORÍA DISCRETA DEL DÍA ACTUAL ----------------
  function renderDayBiomechanicsAlert() {
    const listEl = document.getElementById('exercises-list');
    if (!listEl || !listEl.parentNode) return;

    const existing = document.getElementById('ft-bio-day-alert');
    const slots = flattenDaySlots(getCurrentDayItems());
    if (slots.length < 2) {
      if (existing) existing.remove();
      return;
    }

    const groups = {};
    slots.forEach(s => {
      const c = classifyExercise(s.name, s.muscle);
      if (c.key.startsWith('generic_')) return;
      if (!groups[c.key]) groups[c.key] = { meta: c, names: [] };
      groups[c.key].names.push(s.name);
    });

    const overlaps = Object.values(groups).filter(g => g.names.length >= 2);
    if (overlaps.length === 0) {
      if (existing) existing.remove();
      return;
    }

    let box = existing;
    if (!box) {
      box = document.createElement('div');
      box.id = 'ft-bio-day-alert';
      box.className = 'mb-3';
      listEl.parentNode.insertBefore(box, listEl);
    }

    const rowsHTML = overlaps.map(g => `
      <li class="text-[11px] text-amber-100/90 leading-snug">
        <strong class="text-amber-300">${escHtml(g.meta.muscle)} (${escHtml(g.meta.region)}):</strong>
        ${escHtml(g.names.join(' + '))} comparten el patrón <em>${escHtml(g.meta.pattern)}</em>.
        <span class="text-amber-200/75">Sugerencia: cambiar uno por ${escHtml(g.meta.suggest)}.</span>
      </li>
    `).join('');

    box.innerHTML = `
      <details class="rounded-2xl bg-amber-500/10 border border-amber-400/35 px-3.5 py-2.5 text-xs">
        <summary class="cursor-pointer list-none flex items-center justify-between gap-2 font-extrabold text-amber-300 select-none">
          <span class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0 shadow-[0_0_8px_rgba(251,191,36,0.75)]"></span>
            Semáforo Nippard: ${overlaps.length === 1 ? '1 solapamiento detectado hoy' : `${overlaps.length} solapamientos detectados hoy`}
          </span>
          <span class="text-[10px] font-bold text-amber-200/80 underline">Ver detalle</span>
        </summary>
        <ul class="mt-2 pt-2 border-t border-amber-400/20 space-y-1.5 list-disc pl-4">
          ${rowsHTML}
        </ul>
      </details>
    `;
  }

  // ---------------- 5. INICIALIZACIÓN Y EVENTOS ----------------
  function hookBiomechanics() {
    const origOpenAdd = window.openAddExerciseModal;
    if (typeof origOpenAdd === 'function' && !origOpenAdd.__ftBioHooked) {
      window.openAddExerciseModal = function () {
        const res = origOpenAdd.apply(this, arguments);
        setTimeout(updateAddModalLight, 20);
        return res;
      };
      window.openAddExerciseModal.__ftBioHooked = true;
    }

    const origPopAdd = window.populateAddExerciseOptions;
    if (typeof origPopAdd === 'function' && !origPopAdd.__ftBioHooked) {
      window.populateAddExerciseOptions = function () {
        const res = origPopAdd.apply(this, arguments);
        setTimeout(updateAddModalLight, 10);
        return res;
      };
      window.populateAddExerciseOptions.__ftBioHooked = true;
    }

    const origOpenSwap = window.ftOpenFullNippardSwap;
    if (typeof origOpenSwap === 'function' && !origOpenSwap.__ftBioHooked) {
      window.ftOpenFullNippardSwap = function () {
        const res = origOpenSwap.apply(this, arguments);
        setTimeout(updateSwapModalLight, 20);
        return res;
      };
      window.ftOpenFullNippardSwap.__ftBioHooked = true;
    }

    const origPopSwap = window.ftPopulateFullSwapExercises;
    if (typeof origPopSwap === 'function' && !origPopSwap.__ftBioHooked) {
      window.ftPopulateFullSwapExercises = function () {
        const res = origPopSwap.apply(this, arguments);
        setTimeout(updateSwapModalLight, 10);
        return res;
      };
      window.ftPopulateFullSwapExercises.__ftBioHooked = true;
    }

    const origOpenCombine = window.openCombineModal;
    if (typeof origOpenCombine === 'function' && !origOpenCombine.__ftBioHooked) {
      window.openCombineModal = function () {
        const res = origOpenCombine.apply(this, arguments);
        setTimeout(updateCombineModalLight, 30);
        return res;
      };
      window.openCombineModal.__ftBioHooked = true;
    }

    const origRerender = window.rerenderCurrentDay;
    if (typeof origRerender === 'function' && !origRerender.__ftBioHooked) {
      window.rerenderCurrentDay = function () {
        const res = origRerender.apply(this, arguments);
        renderDayBiomechanicsAlert();
        return res;
      };
      window.rerenderCurrentDay.__ftBioHooked = true;
    }

    document.addEventListener('change', (e) => {
      const id = e.target?.id || '';
      if (id === 'add-ex-select' || id === 'add-ex-muscle') updateAddModalLight();
      if (id === 'ft-full-swap-ex' || id === 'ft-full-swap-muscle') updateSwapModalLight();
      if (e.target?.closest && e.target.closest('#combine-modal')) updateCombineModalLight();
    });

    document.addEventListener('input', (e) => {
      if (e.target?.id === 'add-ex-custom') updateAddModalLight();
    });

    renderDayBiomechanicsAlert();
    window.FT_BIOMECHANICS = { version: BIO_VERSION, classifyExercise, evaluateAgainstDay };
    console.log(`[FitTracker] Semáforo Biomecánico ${BIO_VERSION} activo`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(hookBiomechanics, 120));
  } else {
    setTimeout(hookBiomechanics, 120);
  }
})();