/* =====================================================================
   FitTracker v2.1.0 - Módulo de Upgrades
   1. Arreglo definitivo de sincronización Coach -> Ariel (ambos perfiles,
      fechas semanales, cambios de ejercicios y separar superseries)
   2. Selector y edición por semanas (ej. 30 Nov – 06 Dic) tanto para
      días de entrenamiento como para ejercicios/superseries solo esa semana
   3. Analíticas "Por Zona" (Brazos, Torso, Piernas) + categoría Antebrazo
===================================================================== */
(function () {
  const V21_VERSION = 'v2.1.0';
  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';

  const hasSupabase = Boolean(window.supabase && window.supabase.createClient);
  const sb = hasSupabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  let sbUser = null;
  let sbProfile = null;
  let sbTrainee = null;
  let activeLocalPid = 'alvaro';
  let zoneChartInstance = null;

  const BODY_ZONES = {
    Brazos: ['Bíceps', 'Tríceps', 'Hombros', 'Antebrazo', 'Agarre y Core'],
    Torso: ['Pectoral', 'Espalda', 'Abdominales'],
    Piernas: ['Cuádriceps', 'Isquiosurales', 'Glúteos', 'Abductores', 'Aductores', 'Gemelos']
  };

  /* ===================================================================
     HELPERS DE STORAGE Y FECHAS SEMANALES
  =================================================================== */
  function pKey(pid, suffix) {
    return `fittracker::${pid}::${suffix}`;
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
    } catch {}
  }

  function resolveLocalPid(profile) {
    const name = String(profile?.full_name || '').toLowerCase();
    if (name.includes('ariel') || profile?.role === 'trainee') return 'ariel';
    return 'alvaro';
  }

  function computeRealCurrentWeekId() {
    const now = new Date();
    const day = now.getDay(); // 0=Dom, 1=Lun...
    const diff = day === 0 ? -6 : 1 - day;
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
    const y = mon.getFullYear();
    const m = String(mon.getMonth() + 1).padStart(2, '0');
    const d = String(mon.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  let selectedWeekId = computeRealCurrentWeekId();
  let weeklySwapScope = false;

  function shiftWeekId(weekId, deltaWeeks) {
    const [y, m, d] = weekId.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaWeeks * 7);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function formatWeekRange(weekId) {
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const [y, m, d] = weekId.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = new Date(y, m - 1, d + 6);
    const s = `${String(start.getDate()).padStart(2, '0')} ${months[start.getMonth()]}`;
    const e = `${String(end.getDate()).padStart(2, '0')} ${months[end.getMonth()]}`;
    return `${s} – ${e}`;
  }

  function isViewingCurrentWeek() {
    return selectedWeekId === computeRealCurrentWeekId();
  }

  function getWeeklySwapsMap(pid) {
    return readLS(pKey(pid, 'weeklySwaps'), {});
  }

  function setWeeklySwapsMap(pid, map) {
    writeLS(pKey(pid, 'weeklySwaps'), map || {});
  }

  function getWeeklyTplMap(pid) {
    return readLS(pKey(pid, 'weeklyTemplateItems'), {});
  }

  function setWeeklyTplMap(pid, map) {
    writeLS(pKey(pid, 'weeklyTemplateItems'), map || {});
  }

  function toast(msg, isError = false) {
    if (typeof window.showToast === 'function') window.showToast(msg, isError);
    else console.log('[FitTracker v2.1]', msg);
  }

  /* ===================================================================
     1. SESIÓN SUPABASE Y SINCRONIZACIÓN REPARADA (COACH + ARIEL)
  =================================================================== */
  async function initCloudRefs() {
    if (!sb) return;
    try {
      const { data } = await sb.auth.getSession();
      if (!data?.session?.user) {
        sbUser = null;
        sbProfile = null;
        sbTrainee = null;
        return;
      }
      sbUser = data.session.user;
      const { data: prof } = await sb.from('profiles').select('*').eq('id', sbUser.id).single();
      sbProfile = prof || { full_name: sbUser.email, role: 'trainee' };
      activeLocalPid = resolveLocalPid(sbProfile);

      if (sbProfile.role === 'coach' || sbProfile.role === 'superadmin') {
        const { data: tr } = await sb.from('profiles').select('*').eq('coach_id', sbUser.id).limit(1);
        if (tr && tr.length > 0) sbTrainee = tr[0];
      }
    } catch (err) {
      console.warn('[v2.1] Error leyendo sesión Supabase:', err);
    }
  }

  async function ensureCloudReady() {
    if (!sbUser) await initCloudRefs();
    return Boolean(sb && sbUser && navigator.onLine);
  }

  // Sube horarios (permSchedule + TODAS las semanas de weeklySchedule) para un user_id destino
  async function pushSchedulesForTarget(targetUid, localPid) {
    if (!(await ensureCloudReady()) || !targetUid) return false;
    try {
      const permSched = readLS(pKey(localPid, 'permSchedule'), null);
      const weeklySched = readLS(pKey(localPid, 'weeklySchedule'), {});

      if (permSched) {
        await sb.from('weekly_schedules').delete().eq('user_id', targetUid).is('week_start_date', null);
        const { error } = await sb.from('weekly_schedules').insert({
          user_id: targetUid,
          week_start_date: null,
          active_days: permSched,
          updated_by: sbUser.id
        });
        if (error) throw error;
      }

      for (const [weekDate, activeDays] of Object.entries(weeklySched || {})) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(weekDate)) continue;
        await sb.from('weekly_schedules').delete().eq('user_id', targetUid).eq('week_start_date', weekDate);
        const { error } = await sb.from('weekly_schedules').insert({
          user_id: targetUid,
          week_start_date: weekDate,
          active_days: activeDays,
          updated_by: sbUser.id
        });
        if (error) throw error;
      }
      return true;
    } catch (err) {
      console.warn('[v2.1] Error subiendo horarios:', err);
      return false;
    }
  }

  // Sube plantillas permanentes + semanales + swaps permanentes + semanales para un user_id destino
  async function pushRoutineForTarget(targetUid, localPid, reasonText = '') {
    if (!(await ensureCloudReady()) || !targetUid) return false;
    try {
      const tplItems = readLS(pKey(localPid, 'templateItems'), {});
      const swaps = readLS(pKey(localPid, 'swaps'), {});
      const wSwaps = getWeeklySwapsMap(localPid);
      const wTpls = getWeeklyTplMap(localPid);
      const setCounts = readLS(pKey(localPid, 'coachSetCounts'), {});
      const nowIso = new Date().toISOString();

      const rows = Object.entries(tplItems).map(([tplId, items]) => ({
        user_id: targetUid,
        template_id: tplId,
        items: items || [],
        swaps: {},
        updated_by: sbUser.id,
        updated_at: nowIso
      }));

      rows.push({
        user_id: targetUid,
        template_id: '__swaps__',
        items: [],
        swaps: swaps || {},
        updated_by: sbUser.id,
        updated_at: nowIso
      });

      rows.push({
        user_id: targetUid,
        template_id: '__weekly_swaps__',
        items: [],
        swaps: wSwaps || {},
        updated_by: sbUser.id,
        updated_at: nowIso
      });

      rows.push({
        user_id: targetUid,
        template_id: '__weekly_tpls__',
        items: [],
        swaps: wTpls || {},
        updated_by: sbUser.id,
        updated_at: nowIso
      });

      if (targetUid !== sbUser.id) {
        rows.push({
          user_id: targetUid,
          template_id: '__coach_live__',
          items: [{ reason: reasonText || 'Actualización de rutina', ts: Date.now() }],
          swaps: setCounts || {},
          updated_by: sbUser.id,
          updated_at: nowIso
        });
      }

      const { error } = await sb.from('routine_templates').upsert(rows, {
        onConflict: 'user_id,template_id'
      });
      if (error) throw error;
      return true;
    } catch (err) {
      console.warn('[v2.1] Error subiendo rutina:', err);
      return false;
    }
  }

  // Descarga weekly_swaps y weekly_tpls desde Supabase para el usuario actual
  async function pullWeeklyExtrasForCurrentUser() {
    if (!(await ensureCloudReady())) return;
    try {
      const { data, error } = await sb
        .from('routine_templates')
        .select('template_id, swaps')
        .eq('user_id', sbUser.id)
        .in('template_id', ['__weekly_swaps__', '__weekly_tpls__']);

      if (error || !data) return;
      data.forEach(row => {
        if (row.template_id === '__weekly_swaps__' && row.swaps) {
          setWeeklySwapsMap(activeLocalPid, row.swaps);
        }
        if (row.template_id === '__weekly_tpls__' && row.swaps) {
          setWeeklyTplMap(activeLocalPid, row.swaps);
        }
      });
    } catch (err) {
      console.warn('[v2.1] Error descargando extras semanales:', err);
    }
  }

  /* ===================================================================
     2. SELECTOR DE SEMANAS (UI + MOTOR DE RUTINA Y PLANIFICADOR)
  =================================================================== */
  function injectWeekSelectorUI() {
    // A) Barra de semana en Rutina (#fixed-days-bar)
    const fixedBar = document.getElementById('fixed-days-bar');
    if (fixedBar && !document.getElementById('v21-routine-week-bar')) {
      const bar = document.createElement('div');
      bar.id = 'v21-routine-week-bar';
      bar.className = 'max-w-2xl mx-auto mb-2 flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-2 py-1';
      bar.innerHTML = `
        <button type="button" onclick="window.FitV21.changeWeek(-1)" class="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center active:scale-95 transition">
          <i class="ph ph-caret-left font-bold"></i>
        </button>
        <div class="flex items-center gap-2 min-w-0">
          <span id="v21-routine-week-label" class="text-xs font-extrabold text-white truncate"></span>
          <span id="v21-routine-week-badge" class="hidden px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold shrink-0">Editada</span>
          <button type="button" id="v21-routine-week-today" onclick="window.FitV21.jumpTodayWeek()" class="hidden px-2 py-0.5 rounded-md bg-blue-600/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold shrink-0">
            Hoy
          </button>
        </div>
        <button type="button" onclick="window.FitV21.changeWeek(1)" class="w-8 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center active:scale-95 transition">
          <i class="ph ph-caret-right font-bold"></i>
        </button>
      `;
      fixedBar.prepend(bar);
    }

    // B) Barra de semana en "Cambio de días" (#view-schedule)
    const viewSched = document.getElementById('view-schedule');
    if (viewSched && !document.getElementById('v21-schedule-week-bar')) {
      const bar = document.createElement('div');
      bar.id = 'v21-schedule-week-bar';
      bar.className = 'flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-2';
      bar.innerHTML = `
        <button type="button" onclick="window.FitV21.changeWeek(-1)" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 active:scale-95 transition">
          <i class="ph ph-caret-left font-bold"></i> Ant
        </button>
        <div class="text-center min-w-0">
          <span id="v21-schedule-week-label" class="text-xs sm:text-sm font-extrabold text-white block truncate"></span>
          <button type="button" id="v21-schedule-week-today" onclick="window.FitV21.jumpTodayWeek()" class="hidden mt-0.5 text-[10px] font-bold text-cyan-400 underline">
            Volver a semana actual
          </button>
        </div>
        <button type="button" onclick="window.FitV21.changeWeek(1)" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 active:scale-95 transition">
          Sig <i class="ph ph-caret-right font-bold"></i>
        </button>
      `;
      const firstBlock = viewSched.firstElementChild;
      if (firstBlock && firstBlock.nextSibling) {
        viewSched.insertBefore(bar, firstBlock.nextSibling);
      } else {
        viewSched.prepend(bar);
      }
    }

    // C) Check "Solo esta semana" en el modal de Super Serie (#combine-modal)
    const syncArielWrap = document.getElementById('combine-sync-ariel-wrap');
    if (syncArielWrap && !document.getElementById('v21-combine-only-week-wrap')) {
      const wrap = document.createElement('label');
      wrap.id = 'v21-combine-only-week-wrap';
      wrap.className = 'flex items-center justify-between gap-3 cursor-pointer p-3 rounded-xl bg-amber-500/10 border border-amber-500/30';
      wrap.innerHTML = `
        <div>
          <span class="text-xs font-bold text-amber-300 block">Aplicar solo esta semana</span>
          <span id="v21-combine-week-hint" class="text-[11px] text-slate-400">Las demás semanas mantienen tu rutina normal</span>
        </div>
        <input type="checkbox" id="v21-combine-only-week" class="w-5 h-5 accent-amber-500 shrink-0">
      `;
      syncArielWrap.parentNode.insertBefore(wrap, syncArielWrap);
    }

    updateWeekBarsUI();
  }

  function updateWeekBarsUI() {
    const isCur = isViewingCurrentWeek();
    const range = formatWeekRange(selectedWeekId);
    const labelText = `${range}${isCur ? ' (Actual)' : ''}`;
    const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';

    const hasWeeklySched = Boolean(readLS(pKey(pid, 'weeklySchedule'), {})[selectedWeekId]);
    const hasWeeklySwaps = Boolean(getWeeklySwapsMap(pid)[selectedWeekId] && Object.keys(getWeeklySwapsMap(pid)[selectedWeekId]).length);
    const hasWeeklyTpls = Boolean(getWeeklyTplMap(pid)[selectedWeekId] && Object.keys(getWeeklyTplMap(pid)[selectedWeekId]).length);
    const isEdited = hasWeeklySched || hasWeeklySwaps || hasWeeklyTpls;

    const rLbl = document.getElementById('v21-routine-week-label');
    const rBadge = document.getElementById('v21-routine-week-badge');
    const rBtn = document.getElementById('v21-routine-week-today');
    const sLbl = document.getElementById('v21-schedule-week-label');
    const sBtn = document.getElementById('v21-schedule-week-today');

    if (rLbl) rLbl.textContent = labelText;
    if (rBadge) rBadge.classList.toggle('hidden', !isEdited);
    if (rBtn) rBtn.classList.toggle('hidden', isCur);
    if (sLbl) sLbl.textContent = labelText;
    if (sBtn) sBtn.classList.toggle('hidden', isCur);
  }

  // Inyecta el toggle "Solo esta semana" dentro del swapper cuando está abierto
  function enhanceOpenSwappersUI() {
    const selects = document.querySelectorAll('select[onchange*="changeSlotExercise("]');
    selects.forEach(sel => {
      const box = sel.parentElement;
      if (!box || box.querySelector('.v21-swap-week-toggle')) return;
      const wrap = document.createElement('label');
      wrap.className = 'v21-swap-week-toggle flex items-center justify-between gap-2 mb-2 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 cursor-pointer';
      wrap.innerHTML = `
        <span class="text-[11px] font-bold text-amber-300">Solo semana ${formatWeekRange(selectedWeekId)}</span>
        <input type="checkbox" ${weeklySwapScope ? 'checked' : ''} onchange="window.FitV21.setSwapScope(this.checked)" class="w-4 h-4 accent-amber-500 shrink-0">
      `;
      box.insertBefore(wrap, sel);
    });
  }

  function changeWeek(delta) {
    selectedWeekId = shiftWeekId(selectedWeekId, delta);
    weeklySwapScope = !isViewingCurrentWeek();
    updateWeekBarsUI();
    if (typeof currentConsoleSection !== 'undefined' && currentConsoleSection === 'schedule') {
      if (typeof initScheduleDraft === 'function') initScheduleDraft();
      if (typeof renderScheduleView === 'function') renderScheduleView();
    } else {
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    }
  }

  function jumpTodayWeek() {
    selectedWeekId = computeRealCurrentWeekId();
    weeklySwapScope = false;
    updateWeekBarsUI();
    if (typeof currentConsoleSection !== 'undefined' && currentConsoleSection === 'schedule') {
      if (typeof initScheduleDraft === 'function') initScheduleDraft();
      if (typeof renderScheduleView === 'function') renderScheduleView();
    } else {
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    }
  }

  /* ===================================================================
     3. ANTEBRAZO + ANALÍTICAS "POR ZONA" (BRAZOS / TORSO / PIERNAS)
  =================================================================== */
  function patchForearmAndMuscleClassifier() {
    if (typeof nippardExerciseDB !== 'undefined' && !nippardExerciseDB['Antebrazo']) {
      nippardExerciseDB['Antebrazo'] = [
        { name: 'Curl de Muñeca en Polea / Barra', tier: 'S', cue: 'Flexión completa de muñeca controlando el estiramiento en los dedos' },
        { name: 'Curl Inverso con Barra EZ', tier: 'A', cue: 'Enfoque directo en braquiorradial y extensores del antebrazo' },
        { name: 'Curl Martillo con Mancuernas', tier: 'A', cue: 'Gran estímulo simultáneo de braquiorradial y braquial' }
      ];
    }

    if (typeof window.getMuscleForExercise === 'function' && !window.getMuscleForExercise.__v21Forearm) {
      const origGetMuscle = window.getMuscleForExercise;
      window.getMuscleForExercise = function (exName) {
        const norm = typeof normalizeText === 'function'
          ? normalizeText(exName)
          : String(exName || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (
          norm.includes('antebrazo') ||
          norm.includes('muneca') ||
          norm.includes('curl inverso') ||
          norm.includes('braquiorradial')
        ) {
          return 'Antebrazo';
        }
        return origGetMuscle.apply(this, arguments);
      };
      window.getMuscleForExercise.__v21Forearm = true;
    }
  }

  function injectZoneAnalyticsUI() {
    const btnEx = document.getElementById('analytics-mode-exercise');
    const btnMus = document.getElementById('analytics-mode-muscle');
    if (btnEx && btnMus && !document.getElementById('analytics-mode-zone')) {
      const parent = btnEx.parentElement;
      if (parent) {
        parent.classList.remove('grid-cols-2');
        parent.classList.add('grid-cols-3', 'gap-1.5');
        btnEx.innerHTML = `<i class="ph ph-barbell text-sm sm:text-base"></i> Ejercicio`;
        btnMus.innerHTML = `<i class="ph ph-person-arms-spread text-sm sm:text-base"></i> Músculo`;

        const btnZone = document.createElement('button');
        btnZone.id = 'analytics-mode-zone';
        btnZone.setAttribute('onclick', "setAnalyticsMode('zone')");
        btnZone.className = 'py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white';
        btnZone.innerHTML = `<i class="ph ph-person text-sm sm:text-base"></i> Por Zona`;
        parent.appendChild(btnZone);
      }
    }

    const musBox = document.getElementById('analytics-muscle-selector-box');
    if (musBox && !document.getElementById('analytics-zone-selector-box')) {
      const zBox = document.createElement('div');
      zBox.id = 'analytics-zone-selector-box';
      zBox.className = 'hidden flex-col gap-3';
      zBox.innerHTML = `
        <div class="relative">
          <select id="chart-zone-select" onchange="updateAnalyticsTab()" class="w-full rounded-2xl px-4 py-3.5 font-semibold appearance-none border border-slate-700/80 outline-none focus:border-purple-500 text-sm">
            <option value="Brazos">Brazos (Bíceps, Tríceps, Hombros, Antebrazo)</option>
            <option value="Torso">Torso (Pectoral, Espalda, Abdominales)</option>
            <option value="Piernas">Piernas (Cuádriceps, Isquios, Glúteos, Gemelos)</option>
          </select>
          <i class="ph ph-caret-down absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"></i>
        </div>
      `;
      musBox.parentNode.insertBefore(zBox, musBox.nextSibling);
    }
  }

  function renderZoneAnalytics() {
    const container = document.getElementById('analytics-tab-content');
    const sel = document.getElementById('chart-zone-select');
    if (!container || !sel || typeof trainingLogs === 'undefined') return;

    const zoneName = sel.value || 'Brazos';
    const musclesInZone = BODY_ZONES[zoneName] || [];

    const matchingLogs = trainingLogs.filter(l => {
      const m = typeof getMuscleForExercise === 'function' ? getMuscleForExercise(l.exercise) : '';
      return musclesInZone.includes(m);
    });

    if (matchingLogs.length === 0) {
      container.innerHTML = `
        <div class="bg-[#131c2e] rounded-3xl p-8 border border-slate-800 text-center space-y-2">
          <i class="ph ph-person text-3xl text-slate-600"></i>
          <p class="text-sm font-bold text-slate-300">Sin registros en ${zoneName}</p>
          <p class="text-xs text-slate-500">Músculos incluidos: ${musclesInZone.join(', ')}</p>
        </div>
      `;
      return;
    }

    // Cálculo de últimos 7 días
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;

    const byDate = {};
    const byMuscle = {};
    musclesInZone.forEach(m => {
      byMuscle[m] = { sets7d: 0, totalSets: 0, totalVol: 0, sessions: new Set(), lastDate: '' };
    });

    let totalSets7d = 0;

    matchingLogs.forEach(log => {
      const m = getMuscleForExercise(log.exercise);
      if (!byMuscle[m]) {
        byMuscle[m] = { sets7d: 0, totalSets: 0, totalVol: 0, sessions: new Set(), lastDate: '' };
      }
      const sets = Array.isArray(log.sets) ? log.sets : [];
      const setCount = sets.length;
      const vol = sets.reduce((acc, s) => {
        const w = parseFloat(s.weight) || 0;
        const r = parseFloat(s.reps) || 0;
        return acc + (w > 0 ? w * r : r);
      }, 0);

      if (log.date >= cutoffStr) {
        totalSets7d += setCount;
        byMuscle[m].sets7d += setCount;
      }
      byMuscle[m].totalSets += setCount;
      byMuscle[m].totalVol += vol;
      byMuscle[m].sessions.add(log.date);
      if (!byMuscle[m].lastDate || log.date > byMuscle[m].lastDate) {
        byMuscle[m].lastDate = log.date;
      }

      if (!byDate[log.date]) {
        byDate[log.date] = { date: log.date, vol: 0, sets: 0, muscles: new Set(), exercises: [] };
      }
      byDate[log.date].vol += vol;
      byDate[log.date].sets += setCount;
      byDate[log.date].muscles.add(m);
      byDate[log.date].exercises.push({ name: log.exercise, muscle: m, sets: setCount, vol: Math.round(vol) });
    });

    const datesSorted = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
    const labels = datesSorted.map(d => (typeof formatShortDateEs === 'function' ? formatShortDateEs(d.date) : d.date));
    const vols = datesSorted.map(d => Math.round(d.vol));

    const muscleCardsHTML = musclesInZone.map(m => {
      const st = byMuscle[m];
      const hasData = st.totalSets > 0;
      const safeM = m.replace(/'/g, "\\'");
      return `
        <button type="button" onclick="window.FitV21.jumpToMuscle('${safeM}')" class="w-full text-left p-3 rounded-2xl border transition active:scale-[0.99] ${
          hasData
            ? 'bg-[#0f172a] border-slate-800 hover:border-purple-500/40'
            : 'bg-slate-900/40 border-slate-800/50 opacity-60'
        }">
          <div class="flex items-center justify-between gap-2">
            <div>
              <span class="text-sm font-bold text-white block">${m}</span>
              <span class="text-[11px] text-slate-400">${st.sessions.size} sesiones · ${st.totalSets} series totales</span>
            </div>
            <div class="text-right shrink-0">
              <span class="inline-block px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${
                st.sets7d > 0
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                  : 'bg-slate-800 text-slate-400'
              }">${st.sets7d} series / 7d</span>
              <span class="block text-[10px] text-purple-300 font-semibold mt-1">${Math.round(st.totalVol).toLocaleString()} vol</span>
            </div>
          </div>
        </button>
      `;
    }).join('');

    const recentSessionsHTML = [...datesSorted].reverse().slice(0, 8).map(sess => `
      <div class="bg-[#0f172a] border border-slate-800 rounded-2xl p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <span class="text-xs font-extrabold text-white">${typeof formatShortDateEs === 'function' ? formatShortDateEs(sess.date) : sess.date}</span>
            <span class="text-[11px] text-slate-400 ml-1.5">(${sess.sets} series · ${[...sess.muscles].join(', ')})</span>
          </div>
          <span class="text-xs font-extrabold text-purple-300">${Math.round(sess.vol).toLocaleString()} vol</span>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${sess.exercises.map(ex => `<span class="text-[10px] px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300">${ex.name} (${ex.sets})</span>`).join('')}
        </div>
      </div>
    `).join('');

    container.innerHTML = `
      <div class="px-1 space-y-1">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 rounded-md bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[10px] font-extrabold uppercase tracking-wider">Zona Corporal</span>
          <span class="text-xs font-bold text-cyan-300">${totalSets7d} series efectivas (últimos 7 días)</span>
        </div>
        <h2 class="text-xl font-extrabold text-white tracking-tight">${zoneName}</h2>
        <p class="text-xs text-slate-400">${musclesInZone.join(' · ')}</p>
      </div>

      <div class="bg-[#0a101f] border border-slate-800/90 rounded-2xl p-3.5 sm:p-4 shadow-lg">
        <p class="text-xs font-bold text-slate-300 mb-2 text-center">Volumen Total por Sesión (${zoneName})</p>
        <div class="h-56 relative">
          <canvas id="v21-zone-chart"></canvas>
        </div>
      </div>

      <div class="space-y-2">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-400 px-1">Desglose por Músculo (toca para ver detalle)</h3>
        <div class="space-y-2">${muscleCardsHTML}</div>
      </div>

      <div class="space-y-2">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-400 px-1">Últimas Sesiones de ${zoneName}</h3>
        <div class="space-y-2">${recentSessionsHTML}</div>
      </div>
    `;

    const canvas = document.getElementById('v21-zone-chart');
    if (canvas && typeof Chart !== 'undefined') {
      if (zoneChartInstance) {
        zoneChartInstance.destroy();
        zoneChartInstance = null;
      }
      const existing = Chart.getChart(canvas);
      if (existing) existing.destroy();

      zoneChartInstance = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: `Volumen ${zoneName}`,
            data: vols,
            borderColor: '#a855f7',
            backgroundColor: 'rgba(168, 85, 247, 0.16)',
            borderWidth: 2.5,
            tension: 0.3,
            fill: true,
            pointRadius: 3.5,
            pointBackgroundColor: '#c084fc'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(51,65,85,0.25)' } },
            y: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(51,65,85,0.25)' } }
          }
        }
      });
    }
  }

  /* ===================================================================
     4. HOOKS SOBRE FUNCIONES DEL CORE (SEMANAS + SYNC ARIEL + ANALÍTICAS)
  =================================================================== */
  function attachV21Hooks() {
    // 1) Hacer que todo el motor de calendario use selectedWeekId
    window.getCurrentWeekId = function () {
      return selectedWeekId;
    };

    // 2) getActiveExerciseName respeta swaps semanales antes que permanentes
    if (typeof window.getActiveExerciseName === 'function' && !window.getActiveExerciseName.__v21) {
      const origGetActive = window.getActiveExerciseName;
      window.getActiveExerciseName = function (slot) {
        const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
        const wMap = getWeeklySwapsMap(pid);
        if (wMap[selectedWeekId] && wMap[selectedWeekId][slot.id]) {
          return wMap[selectedWeekId][slot.id];
        }
        return origGetActive.apply(this, arguments);
      };
      window.getActiveExerciseName.__v21 = true;
    }

    // 3) getDayItemsByTemplate respeta plantillas semanales antes que permanentes
    if (typeof window.getDayItemsByTemplate === 'function' && !window.getDayItemsByTemplate.__v21) {
      const origGetItems = window.getDayItemsByTemplate;
      window.getDayItemsByTemplate = function (pid, templateId) {
        if (templateId) {
          const wTpls = getWeeklyTplMap(pid);
          if (wTpls[selectedWeekId] && wTpls[selectedWeekId][templateId]) {
            return JSON.parse(JSON.stringify(wTpls[selectedWeekId][templateId]));
          }
        }
        return origGetItems.apply(this, arguments);
      };
      window.getDayItemsByTemplate.__v21 = true;
    }

    // 4) Actualizar etiquetas de semana al renderizar el planificador
    if (typeof window.renderScheduleView === 'function' && !window.renderScheduleView.__v21) {
      const origRenderSched = window.renderScheduleView;
      window.renderScheduleView = function () {
        const res = origRenderSched.apply(this, arguments);
        updateWeekBarsUI();
        const lbl = document.getElementById('schedule-week-label');
        if (lbl && typeof PROFILES !== 'undefined' && typeof viewingProfileId !== 'undefined') {
          const prof = PROFILES[viewingProfileId];
          lbl.innerText = `Perfil: ${prof ? prof.name : viewingProfileId} · Semana ${formatWeekRange(selectedWeekId)}`;
        }
        return res;
      };
      window.renderScheduleView.__v21 = true;
    }

    // 5) FIX DEFINITIVO DE saveScheduleChanges (funciona desde Álvaro Y desde Ariel)
    if (typeof window.saveScheduleChanges === 'function' && !window.saveScheduleChanges.__v21) {
      const origSaveSched = window.saveScheduleChanges;
      window.saveScheduleChanges = function (scope) {
        const pidBefore = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
        const syncCb = document.getElementById('schedule-sync-ariel');
        const shouldSyncAriel = pidBefore === 'ariel' || (pidBefore === 'alvaro' && (!syncCb || syncCb.checked));

        const res = origSaveSched.apply(this, arguments);
        updateWeekBarsUI();

        (async () => {
          if (!(await ensureCloudReady())) return;
          if (pidBefore === 'alvaro') {
            await pushSchedulesForTarget(sbUser.id, 'alvaro');
          }
          if (shouldSyncAriel && sbTrainee) {
            const ok = await pushSchedulesForTarget(sbTrainee.id, 'ariel');
            if (ok && pidBefore === 'ariel') {
              toast(`Semana ${formatWeekRange(selectedWeekId)} enviada a Ariel en la nube`);
            }
          }
        })();

        return res;
      };
      window.saveScheduleChanges.__v21 = true;
    }

    // 6) changeSlotExercise: soporta "Solo esta semana" + sync a Ariel desde ambos perfiles
    if (typeof window.changeSlotExercise === 'function' && !window.changeSlotExercise.__v21) {
      const origSwap = window.changeSlotExercise;
      window.changeSlotExercise = function (slotId, newName) {
        const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';

        if (weeklySwapScope) {
          const wMap = getWeeklySwapsMap(pid);
          if (!wMap[selectedWeekId]) wMap[selectedWeekId] = {};
          wMap[selectedWeekId][slotId] = newName;
          setWeeklySwapsMap(pid, wMap);
          if (typeof openSwappers !== 'undefined') openSwappers[slotId] = false;
          if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
          updateWeekBarsUI();
          toast(`Solo semana ${formatWeekRange(selectedWeekId)}: ${newName}`);
        } else {
          origSwap.apply(this, arguments);
        }

        (async () => {
          if (!(await ensureCloudReady())) return;
          if (pid === 'ariel' && sbTrainee) {
            await pushRoutineForTarget(sbTrainee.id, 'ariel', `Ejercicio cambiado a ${newName}`);
          } else {
            await pushRoutineForTarget(sbUser.id, activeLocalPid);
            if (sbTrainee && pid === 'alvaro' && weeklySwapScope) {
              // Si también existe un slot equivalente en Ariel, replicar en esa semana
              const aWMap = getWeeklySwapsMap('ariel');
              const aItems = typeof BASE_ROUTINES !== 'undefined' ? BASE_ROUTINES.ariel : [];
              const { dayInfo } = typeof getCurrentDayResolved === 'function' ? getCurrentDayResolved() : {};
              const myItems = dayInfo ? getDayItemsByTemplate('alvaro', dayInfo.templateId) : [];
              let myBaseName = '';
              myItems.forEach(it => {
                if (it.id === slotId) myBaseName = it.name;
                if (it.isSuperset && it.subExercises) {
                  it.subExercises.forEach(s => { if (s.id === slotId) myBaseName = s.name; });
                }
              });
              if (myBaseName) {
                const normTarget = typeof normalizeText === 'function' ? normalizeText(myBaseName) : myBaseName.toLowerCase();
                let foundArielSlot = null;
                aItems.forEach(r => r.items.forEach(it => {
                  const n = typeof normalizeText === 'function' ? normalizeText(it.name) : it.name.toLowerCase();
                  if (n === normTarget) foundArielSlot = it.id;
                }));
                if (foundArielSlot) {
                  if (!aWMap[selectedWeekId]) aWMap[selectedWeekId] = {};
                  aWMap[selectedWeekId][foundArielSlot] = newName;
                  setWeeklySwapsMap('ariel', aWMap);
                  await pushRoutineForTarget(sbTrainee.id, 'ariel', `Cambio semanal: ${newName}`);
                }
              }
            }
          }
        })();
      };
      window.changeSlotExercise.__v21 = true;
    }

    // 7) resetExerciseSwap: limpia semanal si existe y sincroniza con Ariel
    if (typeof window.resetExerciseSwap === 'function' && !window.resetExerciseSwap.__v21) {
      const origResetSwap = window.resetExerciseSwap;
      window.resetExerciseSwap = function (slotId) {
        const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
        const wMap = getWeeklySwapsMap(pid);
        if (wMap[selectedWeekId] && wMap[selectedWeekId][slotId]) {
          delete wMap[selectedWeekId][slotId];
          if (Object.keys(wMap[selectedWeekId]).length === 0) delete wMap[selectedWeekId];
          setWeeklySwapsMap(pid, wMap);
        }
        origResetSwap.apply(this, arguments);
        updateWeekBarsUI();

        (async () => {
          if (!(await ensureCloudReady())) return;
          if (pid === 'ariel' && sbTrainee) {
            await pushRoutineForTarget(sbTrainee.id, 'ariel', 'Ejercicio restaurado');
          } else {
            await pushRoutineForTarget(sbUser.id, activeLocalPid);
          }
        })();
      };
      window.resetExerciseSwap.__v21 = true;
    }

    // 8) openCombineModal: pre-marca "Solo esta semana" si no estás en la semana actual
    if (typeof window.openCombineModal === 'function' && !window.openCombineModal.__v21) {
      const origOpenComb = window.openCombineModal;
      window.openCombineModal = function () {
        const res = origOpenComb.apply(this, arguments);
        const cb = document.getElementById('v21-combine-only-week');
        const hint = document.getElementById('v21-combine-week-hint');
        if (cb) cb.checked = !isViewingCurrentWeek();
        if (hint) hint.textContent = `Semana ${formatWeekRange(selectedWeekId)} (las demás siguen igual)`;
        return res;
      };
      window.openCombineModal.__v21 = true;
    }

    // 9) confirmCombineExercises: soporta "Solo esta semana" + sync a Ariel desde ambos perfiles
    if (typeof window.confirmCombineExercises === 'function' && !window.confirmCombineExercises.__v21) {
      const origComb = window.confirmCombineExercises;
      window.confirmCombineExercises = function () {
        const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
        const onlyWeek = Boolean(document.getElementById('v21-combine-only-week')?.checked);

        if (onlyWeek && typeof getCurrentDayResolved === 'function') {
          const { dayInfo } = getCurrentDayResolved();
          const items = getDayItemsByTemplate(pid, dayInfo.templateId);
          const slotAId = document.getElementById('combine-slot-a').value;
          const idxA = items.findIndex(i => i.id === slotAId && !i.isSuperset);
          if (idxA === -1) return;
          const slotA = items[idxA];
          let slotBObj = null;
          if (typeof combineMode !== 'undefined' && combineMode === 'today') {
            const slotBId = document.getElementById('combine-slot-b-today').value;
            const idxB = items.findIndex(i => i.id === slotBId && !i.isSuperset);
            if (idxB === -1) return;
            slotBObj = { ...items[idxB], label: 'b' };
            items.splice(idxB, 1);
          } else {
            const muscleB = document.getElementById('combine-b-muscle').value;
            const nameB = document.getElementById('combine-b-exercise').value;
            slotBObj = { id: `custom-b-${Date.now()}`, label: 'b', muscle: muscleB, name: nameB };
          }
          const newIdxA = items.findIndex(i => i.id === slotAId);
          const title = document.getElementById('combine-title').value.trim() || `Super Serie ${slotA.muscle}`;
          items.splice(newIdxA, 1, {
            id: `ss-w-${Date.now()}`,
            isSuperset: true,
            title,
            subExercises: [{ ...slotA, label: 'a' }, slotBObj]
          });
          const wTpls = getWeeklyTplMap(pid);
          if (!wTpls[selectedWeekId]) wTpls[selectedWeekId] = {};
          wTpls[selectedWeekId][dayInfo.templateId] = items;
          setWeeklyTplMap(pid, wTpls);
          if (typeof closeCombineModal === 'function') closeCombineModal();
          if (typeof currentExerciseIdx !== 'undefined') currentExerciseIdx = newIdxA;
          if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
          updateWeekBarsUI();
          toast(`¡Super Serie creada solo para ${formatWeekRange(selectedWeekId)}!`);
        } else {
          origComb.apply(this, arguments);
        }

        (async () => {
          if (!(await ensureCloudReady())) return;
          if (pid === 'ariel' && sbTrainee) {
            await pushRoutineForTarget(sbTrainee.id, 'ariel', 'Nueva Super Serie');
          } else {
            await pushRoutineForTarget(sbUser.id, activeLocalPid);
            if (pid === 'alvaro' && sbTrainee && document.getElementById('combine-sync-ariel')?.checked) {
              await pushRoutineForTarget(sbTrainee.id, 'ariel', 'Nueva Super Serie');
            }
          }
        })();
      };
      window.confirmCombineExercises.__v21 = true;
    }

    // 10) ungroupSuperset: soporta semanal + ahora SÍ sincroniza con Ariel en Supabase
    if (typeof window.ungroupSuperset === 'function' && !window.ungroupSuperset.__v21) {
      const origUngroup = window.ungroupSuperset;
      window.ungroupSuperset = function (ssId) {
        const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
        const { dayInfo } = typeof getCurrentDayResolved === 'function' ? getCurrentDayResolved() : {};
        const wTpls = getWeeklyTplMap(pid);

        if (dayInfo && wTpls[selectedWeekId] && wTpls[selectedWeekId][dayInfo.templateId]) {
          const items = JSON.parse(JSON.stringify(wTpls[selectedWeekId][dayInfo.templateId]));
          const idx = items.findIndex(i => i.id === ssId && i.isSuperset);
          if (idx !== -1) {
            const subs = items[idx].subExercises.map(s => {
              const c = { ...s };
              delete c.label;
              return c;
            });
            items.splice(idx, 1, ...subs);
            wTpls[selectedWeekId][dayInfo.templateId] = items;
            setWeeklyTplMap(pid, wTpls);
            if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
            toast('Super Serie separada (solo esta semana)');
          }
        } else {
          origUngroup.apply(this, arguments);
        }

        (async () => {
          if (!(await ensureCloudReady())) return;
          if (pid === 'ariel' && sbTrainee) {
            await pushRoutineForTarget(sbTrainee.id, 'ariel', 'Super Serie separada');
          } else {
            await pushRoutineForTarget(sbUser.id, activeLocalPid);
          }
        })();
      };
      window.ungroupSuperset.__v21 = true;
    }

    // 11) Inyectar toggle semanal en swappers cada vez que se renderiza el día
    ['rerenderCurrentDay', 'transitionExerciseStage', 'adminSwitchViewingProfile'].forEach(fnName => {
      if (typeof window[fnName] === 'function' && !window[fnName].__v21UI) {
        const orig = window[fnName];
        window[fnName] = function () {
          const res = orig.apply(this, arguments);
          updateWeekBarsUI();
          enhanceOpenSwappersUI();
          return res;
        };
        window[fnName].__v21UI = true;
      }
    });

    // 12) Analíticas "Por Zona" (setAnalyticsMode + updateAnalyticsTab)
    if (typeof window.setAnalyticsMode === 'function' && !window.setAnalyticsMode.__v21) {
      const origSetMode = window.setAnalyticsMode;
      window.setAnalyticsMode = function (mode) {
        injectZoneAnalyticsUI();
        const btnEx = document.getElementById('analytics-mode-exercise');
        const btnMus = document.getElementById('analytics-mode-muscle');
        const btnZone = document.getElementById('analytics-mode-zone');
        const boxEx = document.getElementById('analytics-exercise-selector-box');
        const boxMus = document.getElementById('analytics-muscle-selector-box');
        const boxZone = document.getElementById('analytics-zone-selector-box');

        const activeCls = 'py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1 bg-blue-600 text-white shadow';
        const idleCls = 'py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1 text-slate-400 hover:text-white';

        if (mode === 'zone') {
          if (typeof analyticsMode !== 'undefined') analyticsMode = 'zone';
          if (btnEx) btnEx.className = idleCls;
          if (btnMus) btnMus.className = idleCls;
          if (btnZone) btnZone.className = activeCls;
          if (boxEx) { boxEx.classList.add('hidden'); boxEx.classList.remove('flex'); }
          if (boxMus) { boxMus.classList.add('hidden'); boxMus.classList.remove('flex'); }
          if (boxZone) { boxZone.classList.remove('hidden'); boxZone.classList.add('flex'); }
          renderZoneAnalytics();
          return;
        }

        if (btnZone) btnZone.className = idleCls;
        if (boxZone) { boxZone.classList.add('hidden'); boxZone.classList.remove('flex'); }
        origSetMode.apply(this, arguments);
      };
      window.setAnalyticsMode.__v21 = true;
    }

    if (typeof window.updateAnalyticsTab === 'function' && !window.updateAnalyticsTab.__v21) {
      const origUpdAnalytics = window.updateAnalyticsTab;
      window.updateAnalyticsTab = function () {
        if (typeof analyticsMode !== 'undefined' && analyticsMode === 'zone') {
          renderZoneAnalytics();
          return;
        }
        return origUpdAnalytics.apply(this, arguments);
      };
      window.updateAnalyticsTab.__v21 = true;
    }

    // 13) Integrar extras semanales con window.FitCloud (applyCoachUpdate, pullFromCloud, pushLocalToCloud)
    if (window.FitCloud) {
      if (typeof window.FitCloud.applyCoachUpdate === 'function' && !window.FitCloud.applyCoachUpdate.__v21) {
        const origApply = window.FitCloud.applyCoachUpdate;
        window.FitCloud.applyCoachUpdate = async function () {
          await origApply.apply(this, arguments);
          await pullWeeklyExtrasForCurrentUser();
          updateWeekBarsUI();
          if (typeof renderDaySelector === 'function') renderDaySelector();
          if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
        };
        window.FitCloud.applyCoachUpdate.__v21 = true;
      }

      if (typeof window.FitCloud.pullFromCloud === 'function' && !window.FitCloud.pullFromCloud.__v21) {
        const origPull = window.FitCloud.pullFromCloud;
        window.FitCloud.pullFromCloud = async function () {
          await pullWeeklyExtrasForCurrentUser();
          return origPull.apply(this, arguments);
        };
        window.FitCloud.pullFromCloud.__v21 = true;
      }

      if (typeof window.FitCloud.pushLocalToCloud === 'function' && !window.FitCloud.pushLocalToCloud.__v21) {
        const origPush = window.FitCloud.pushLocalToCloud;
        window.FitCloud.pushLocalToCloud = async function () {
          const res = await origPush.apply(this, arguments);
          if (await ensureCloudReady()) {
            await pushSchedulesForTarget(sbUser.id, activeLocalPid);
            await pushRoutineForTarget(sbUser.id, activeLocalPid);
          }
          return res;
        };
        window.FitCloud.pushLocalToCloud.__v21 = true;
      }
    }
  }

  /* ===================================================================
     5. API PÚBLICA Y ARRANQUE
  =================================================================== */
  window.FitV21 = {
    changeWeek,
    jumpTodayWeek,
    setSwapScope(val) {
      weeklySwapScope = Boolean(val);
    },
    jumpToMuscle(muscleName) {
      const musSel = document.getElementById('chart-muscle-select');
      if (musSel) {
        const exists = [...musSel.options].some(o => o.value === muscleName);
        if (!exists) {
          const opt = document.createElement('option');
          opt.value = muscleName;
          opt.textContent = muscleName;
          musSel.appendChild(opt);
        }
        musSel.value = muscleName;
      }
      if (typeof setAnalyticsMode === 'function') setAnalyticsMode('muscle');
    }
  };

  function updateVersionFooter() {
    const verEl = document.getElementById('fittracker-real-version');
    if (verEl) verEl.textContent = `FitTracker ${V21_VERSION}`;
  }

  function startV21() {
    patchForearmAndMuscleClassifier();
    injectWeekSelectorUI();
    injectZoneAnalyticsUI();
    attachV21Hooks();
    updateVersionFooter();
    setTimeout(updateVersionFooter, 800);

    initCloudRefs();
    if (sb) {
      sb.auth.onAuthStateChange(() => {
        initCloudRefs();
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startV21);
  } else {
    startV21();
  }
})();
