/* =====================================================================
   FitTracker v2.0.1 - Módulo de Sincronización en la Nube (Supabase)
   Arquitectura Local-First + Realtime + Migración sin duplicados
   ===================================================================== */
(function () {
  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';

  if (!window.supabase || !window.supabase.createClient) {
    console.warn('[FitCloud] SDK de Supabase no cargó (modo 100% offline).');
    return;
  }

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  let currentUser = null;
  let currentProfile = null;
  let activeLocalPid = 'alvaro';
  let realtimeChannel = null;
  let isSyncing = false;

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
    } catch (e) {
      console.error('[FitCloud] Error escribiendo localStorage:', e);
    }
  }
  function notify(msg, isError = false) {
    const box = document.getElementById('fc-sync-msg');
    if (box) {
      box.textContent = msg;
      box.className = `text-xs text-center break-words p-2.5 rounded-xl border ${
        isError
          ? 'bg-rose-950/70 border-rose-500/40 text-rose-300'
          : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
      }`;
    }
    if (typeof window.showToast === 'function') {
      window.showToast(msg, isError);
    } else {
      console.log(`[FitCloud] ${isError ? 'ERROR: ' : ''}${msg}`);
    }
  }

  function resolveLocalPid(profile) {
    if (!profile) return 'alvaro';
    const name = (profile.full_name || '').toLowerCase();
    if (name.includes('ariel') || profile.role === 'trainee') return 'ariel';
    return 'alvaro';
  }

  // ===================================================================
  // 1. UI FLOTANTE DE NUBE + MODAL DE INICIO DE SESIÓN
  // ===================================================================
  function injectCloudUI() {
    if (document.getElementById('fitcloud-btn')) return;

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <!-- Botón flotante de estado de nube -->
      <button id="fitcloud-btn" onclick="window.FitCloud.openModal()"
        class="fixed bottom-20 right-3 z-[75] flex items-center gap-1.5 px-3 py-2 rounded-full bg-slate-900/95 border border-slate-700/80 shadow-xl text-xs font-bold text-slate-200 hover:bg-slate-800 active:scale-95 transition backdrop-blur">
        <span id="fitcloud-dot" class="w-2 h-2 rounded-full bg-slate-500"></span>
        <span id="fitcloud-label">Nube</span>
      </button>

      <!-- Modal FitCloud (z-[95] para no tapar el toast de z-[110]) -->
      <div id="fitcloud-modal" class="fixed inset-0 z-[95] bg-slate-950/80 backdrop-blur-sm hidden items-center justify-center p-4">
        <div class="w-full max-w-sm bg-[#0d1424] border border-slate-800 rounded-3xl p-5 shadow-2xl space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-extrabold text-white">FitTracker Cloud</h3>
              <p id="fitcloud-sub" class="text-[11px] text-slate-400">Sincronización Supabase</p>
            </div>
            <button onclick="window.FitCloud.closeModal()" class="w-8 h-8 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center">✕</button>
          </div>

          <!-- Vista Login -->
          <div id="fitcloud-login-view" class="space-y-3">
            <input id="fc-email" type="email" placeholder="Correo electrónico"
              class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500" />
            <input id="fc-pass" type="password" placeholder="Contraseña"
              class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500" />
            <button id="fc-login-btn" onclick="window.FitCloud.login()"
              class="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm active:scale-95 transition">
              Iniciar sesión
            </button>
            <p id="fc-error" class="text-xs text-rose-400 hidden text-center"></p>
          </div>

          <!-- Vista Conectado -->
          <div id="fitcloud-connected-view" class="hidden space-y-2.5">
            <div class="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs space-y-1">
              <div class="flex justify-between gap-2">
                <span class="text-slate-400">Usuario:</span>
                <span id="fc-user-name" class="font-bold text-white truncate">--</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-400">Rol:</span>
                <span id="fc-user-role" class="font-bold text-cyan-400 uppercase">--</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-400">Estado:</span>
                <span id="fc-sync-status" class="font-semibold text-emerald-400">En línea · Realtime</span>
              </div>
            </div>

            <button onclick="window.FitCloud.pullFromCloud(true)"
              class="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 transition">
              ↓ Descargar datos desde la nube
            </button>

            <button onclick="window.FitCloud.pushLocalToCloud(true)"
              class="w-full py-2.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 font-bold text-xs border border-blue-500/40 transition">
              ↑ Subir respaldo local a la nube (Migrar)
            </button>

            <p id="fc-sync-msg" class="text-xs text-center hidden break-words p-2.5 rounded-xl bg-slate-900 border border-slate-800"></p>

            <button onclick="window.FitCloud.logout()"
              class="w-full py-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/50 text-rose-300 font-bold text-xs border border-rose-800/50 transition">
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrapper);
  }

  function updateCloudUI() {
    const dot = document.getElementById('fitcloud-dot');
    const label = document.getElementById('fitcloud-label');
    const loginView = document.getElementById('fitcloud-login-view');
    const connView = document.getElementById('fitcloud-connected-view');
    if (!dot || !label) return;

    if (currentUser && currentProfile) {
      dot.className = 'w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400';
      label.textContent = currentProfile.full_name;
      loginView.classList.add('hidden');
      connView.classList.remove('hidden');
      document.getElementById('fc-user-name').textContent = `${currentProfile.full_name} (${currentUser.email})`;
      document.getElementById('fc-user-role').textContent = currentProfile.role;
    } else {
      dot.className = 'w-2 h-2 rounded-full bg-amber-400';
      label.textContent = 'Conectar';
      loginView.classList.remove('hidden');
      connView.classList.add('hidden');
    }
  }

  // ===================================================================
  // 2. SUBIR DATOS LOCALES -> SUPABASE (PUSH / MIGRACIÓN)
  // ===================================================================
  async function pushLocalToCloud(showFeedback = false) {
    if (!currentUser || !currentProfile || isSyncing) return;
    isSyncing = true;
    try {
      const uid = currentUser.id;
      const pid = activeLocalPid;

      // 1) Training logs (deduplicados por fecha + slot + ejercicio)
      const logs = readLS(pKey(pid, 'logs'), []);
      if (logs.length > 0) {
        const logMap = new Map();
        logs.forEach(l => {
          if (!l || !l.date || !l.exercise) return;
          const dateStr = String(l.date).trim();
          const slot = String(l.slotId || '');
          const exName = String(l.exercise).trim();
          logMap.set(`${dateStr}::${slot}::${exName}`, {
            user_id: uid,
            log_date: dateStr,
            slot_id: slot,
            exercise_name: exName,
            sets: l.sets || [],
            updated_at: new Date().toISOString()
          });
        });
        const rows = Array.from(logMap.values());
        if (rows.length > 0) {
          const { error } = await sb.from('training_logs').upsert(rows, {
            onConflict: 'user_id,log_date,slot_id,exercise_name'
          });
          if (error) throw error;
        }
      }

      // 2) Readiness logs (compatible con stress o energy)
      const readiness = readLS(pKey(pid, 'readiness'), {});
      const rEntries = Object.entries(readiness);
      if (rEntries.length > 0) {
        const rows = rEntries
          .filter(([date, r]) => date && r)
          .map(([date, r]) => ({
            user_id: uid,
            log_date: String(date).trim(),
            sleep: Number(r.sleep) || 7,
            stress: Math.min(5, Math.max(1, parseInt(r.stress ?? r.energy, 10) || 2)),
            doms: Math.min(5, Math.max(1, parseInt(r.doms, 10) || 2)),
            score: Math.min(100, Math.max(0, parseInt(r.score, 10) || 80))
          }));
        if (rows.length > 0) {
          const { error } = await sb.from('readiness_logs').upsert(rows, {
            onConflict: 'user_id,log_date'
          });
          if (error) throw error;
        }
      }

      // 3) Body logs (deduplicados por fecha)
      const bodyLogs = readLS(pKey(pid, 'bodyLogs'), []);
      if (bodyLogs.length > 0) {
        const bodyMap = new Map();
        bodyLogs.forEach(b => {
          if (!b || !b.date) return;
          const dateStr = String(b.date).trim();
          bodyMap.set(dateStr, {
            user_id: uid,
            log_date: dateStr,
            weight_kg: b.weight ? Number(b.weight) : null,
            kcal: (b.kcal || b.calories) ? parseInt(b.kcal || b.calories, 10) : null,
            photo_url: b.photoUrl || null
          });
        });
        const rows = Array.from(bodyMap.values());
        if (rows.length > 0) {
          const { error } = await sb.from('body_logs').upsert(rows, {
            onConflict: 'user_id,log_date'
          });
          if (error) throw error;
        }
      }

      // 4) LISS logs
      const lissLogs = readLS(pKey(pid, 'lissLogs'), []);
      for (const l of lissLogs) {
        if (!l || !l.date) continue;
        await sb.from('liss_logs').delete().eq('user_id', uid).eq('log_date', l.date);
        const { error } = await sb.from('liss_logs').insert({
          user_id: uid,
          log_date: l.date,
          duration_min: parseInt(l.duration, 10) || 20,
          incline: Number(l.incline) || 0,
          speed: Number(l.speed) || 0,
          distance_km: Number(l.distanceKm) || 0
        });
        if (error) throw error;
      }

      // 5) Setup memos e imágenes (user_exercise_prefs)
      const memos = readLS(pKey(pid, 'setupMemos'), {});
      const imgs = readLS(pKey(pid, 'exerciseImages'), {});
      const exNames = new Set([...Object.keys(memos), ...Object.keys(imgs)]);
      if (exNames.size > 0) {
        const rows = [...exNames].map(name => ({
          user_id: uid,
          exercise_name: name,
          setup_memo: memos[name] || '',
          custom_image_url: imgs[name] || '',
          updated_at: new Date().toISOString()
        }));
        const { error } = await sb.from('user_exercise_prefs').upsert(rows, {
          onConflict: 'user_id,exercise_name'
        });
        if (error) throw error;
      }

      // 6) Plantillas personalizadas y Swaps (routine_templates)
      const templateItems = readLS(pKey(pid, 'templateItems'), {});
      const swaps = readLS(pKey(pid, 'swaps'), {});
      const tplRows = Object.entries(templateItems).map(([tplId, items]) => ({
        user_id: uid,
        template_id: tplId,
        items: items || [],
        swaps: {},
        updated_by: uid,
        updated_at: new Date().toISOString()
      }));
      tplRows.push({
        user_id: uid,
        template_id: '__swaps__',
        items: [],
        swaps: swaps || {},
        updated_by: uid,
        updated_at: new Date().toISOString()
      });
      const { error: tplErr } = await sb.from('routine_templates').upsert(tplRows, {
        onConflict: 'user_id,template_id'
      });
      if (tplErr) throw tplErr;

      // 7) Horario semanal / permanente
      const permSched = readLS(pKey(pid, 'permSchedule'), null);
      if (permSched) {
        await sb.from('weekly_schedules').delete().eq('user_id', uid).is('week_start_date', null);
        const { error: schedErr } = await sb.from('weekly_schedules').insert({
          user_id: uid,
          week_start_date: null,
          active_days: permSched,
          updated_by: uid
        });
        if (schedErr) throw schedErr;
      }

      if (showFeedback) notify('¡Respaldo local subido a Supabase con éxito!');
    } catch (err) {
      console.error('[FitCloud] Error subiendo datos:', err);
      if (showFeedback) notify(`Error al subir: ${err.message || JSON.stringify(err)}`, true);
    } finally {
      isSyncing = false;
    }
  }

  // ===================================================================
  // 3. BAJAR DATOS SUPABASE -> LOCALSTORAGE (PULL)
  // ===================================================================
  async function pullFromCloud(reloadAfter = false) {
    if (!currentUser || !currentProfile || isSyncing) return;
    isSyncing = true;
    try {
      const uid = currentUser.id;
      const pid = activeLocalPid;

      const [logsRes, readRes, bodyRes, lissRes, prefsRes, tplRes, schedRes] = await Promise.all([
        sb.from('training_logs').select('*').eq('user_id', uid).order('log_date', { ascending: true }),
        sb.from('readiness_logs').select('*').eq('user_id', uid),
        sb.from('body_logs').select('*').eq('user_id', uid).order('log_date', { ascending: true }),
        sb.from('liss_logs').select('*').eq('user_id', uid).order('log_date', { ascending: true }),
        sb.from('user_exercise_prefs').select('*').eq('user_id', uid),
        sb.from('routine_templates').select('*').eq('user_id', uid),
        sb.from('weekly_schedules').select('*').eq('user_id', uid)
      ]);

      const firstErr = [logsRes, readRes, bodyRes, lissRes, prefsRes, tplRes, schedRes].find(r => r.error)?.error;
      if (firstErr) throw firstErr;

      if (logsRes.data && logsRes.data.length > 0) {
        const mapped = logsRes.data.map(r => ({
          date: r.log_date,
          ...(r.slot_id ? { slotId: r.slot_id } : {}),
          exercise: r.exercise_name,
          sets: r.sets || []
        }));
        writeLS(pKey(pid, 'logs'), mapped);
      }

      if (readRes.data && readRes.data.length > 0) {
        const obj = {};
        readRes.data.forEach(r => {
          obj[r.log_date] = { sleep: Number(r.sleep), stress: r.stress, energy: r.stress, doms: r.doms, score: r.score };
        });
        writeLS(pKey(pid, 'readiness'), obj);
      }

      if (bodyRes.data && bodyRes.data.length > 0) {
        const mapped = bodyRes.data.map(b => ({
          date: b.log_date,
          weight: b.weight_kg ? Number(b.weight_kg) : null,
          kcal: b.kcal || null
        }));
        writeLS(pKey(pid, 'bodyLogs'), mapped);
      }

      if (lissRes.data && lissRes.data.length > 0) {
        const mapped = lissRes.data.map(l => ({
          date: l.log_date,
          duration: l.duration_min,
          incline: Number(l.incline),
          speed: Number(l.speed),
          distanceKm: Number(l.distance_km)
        }));
        writeLS(pKey(pid, 'lissLogs'), mapped);
      }

      if (prefsRes.data && prefsRes.data.length > 0) {
        const memos = {};
        const imgs = {};
        prefsRes.data.forEach(p => {
          if (p.setup_memo) memos[p.exercise_name] = p.setup_memo;
          if (p.custom_image_url) imgs[p.exercise_name] = p.custom_image_url;
        });
        writeLS(pKey(pid, 'setupMemos'), memos);
        writeLS(pKey(pid, 'exerciseImages'), imgs);
      }

      if (tplRes.data && tplRes.data.length > 0) {
        const tplItems = {};
        let swaps = {};
        tplRes.data.forEach(t => {
          if (t.template_id === '__swaps__') {
            swaps = t.swaps || {};
          } else {
            tplItems[t.template_id] = t.items || [];
          }
        });
        if (Object.keys(tplItems).length > 0) writeLS(pKey(pid, 'templateItems'), tplItems);
        if (Object.keys(swaps).length > 0) writeLS(pKey(pid, 'swaps'), swaps);
      }

      if (schedRes.data && schedRes.data.length > 0) {
        const perm = schedRes.data.find(s => s.week_start_date === null);
        if (perm && perm.active_days) writeLS(pKey(pid, 'permSchedule'), perm.active_days);
      }

      if (reloadAfter) {
        notify('Datos descargados. Actualizando vista...');
        setTimeout(() => location.reload(), 900);
      }
    } catch (err) {
      console.error('[FitCloud] Error descargando:', err);
      if (reloadAfter) notify(`Error al descargar: ${err.message || JSON.stringify(err)}`, true);
    } finally {
      isSyncing = false;
    }
  }

  // ===================================================================
  // 4. REALTIME (CAMBIOS DE RUTINA/HORARIO EN VIVO)
  // ===================================================================
  function subscribeRealtime() {
    if (realtimeChannel || !currentUser) return;
    realtimeChannel = sb
      .channel('fittracker-live-sync')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'routine_templates',
        filter: `user_id=eq.${currentUser.id}`
      }, () => {
        notify('Rutina actualizada desde la nube 🔄');
        pullFromCloud(true);
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'weekly_schedules',
        filter: `user_id=eq.${currentUser.id}`
      }, () => {
        notify('Horario actualizado desde la nube 🔄');
        pullFromCloud(true);
      })
      .subscribe();
  }

  // ===================================================================
  // 5. HOOKS AUTOMÁTICOS SOBRE GUARDADO LOCAL
  // ===================================================================
  function attachAutoSyncHooks() {
    const fnNames = [
      'saveSlotData',
      'saveSupersetData',
      'saveBodyLog',
      'saveLissLog',
      'saveReadiness',
      'changeSlotExercise',
      'resetExerciseSwap',
      'saveSetupMemo'
    ];
    fnNames.forEach(name => {
      if (typeof window[name] === 'function' && !window[name].__fitCloudWrapped) {
        const original = window[name];
        const wrapped = function (...args) {
          const res = original.apply(this, args);
          if (currentUser && navigator.onLine) {
            setTimeout(() => pushLocalToCloud(false), 300);
          }
          return res;
        };
        wrapped.__fitCloudWrapped = true;
        window[name] = wrapped;
      }
    });
  }

  // ===================================================================
  // 6. AUTENTICACIÓN Y ARRANQUE SEGURO
  // ===================================================================
  async function loadUserSession() {
    const { data } = await sb.auth.getSession();
    if (!data?.session?.user) {
      currentUser = null;
      currentProfile = null;
      updateCloudUI();
      return;
    }
    currentUser = data.session.user;
    const { data: prof } = await sb.from('profiles').select('*').eq('id', currentUser.id).single();
    currentProfile = prof || { full_name: currentUser.email, role: 'trainee' };
    activeLocalPid = resolveLocalPid(currentProfile);
    updateCloudUI();
    subscribeRealtime();
    attachAutoSyncHooks();
  }

  window.FitCloud = {
    openModal() {
      const m = document.getElementById('fitcloud-modal');
      if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
    },
    closeModal() {
      const m = document.getElementById('fitcloud-modal');
      if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    },
    async login() {
      const email = document.getElementById('fc-email').value.trim();
      const password = document.getElementById('fc-pass').value;
      const errEl = document.getElementById('fc-error');
      errEl.classList.add('hidden');

      if (!email || !password) {
        errEl.textContent = 'Ingresa tu correo y contraseña.';
        errEl.classList.remove('hidden');
        return;
      }

      const btn = document.getElementById('fc-login-btn');
      btn.disabled = true;
      btn.textContent = 'Conectando...';

      const { error } = await sb.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      btn.textContent = 'Iniciar sesión';

      if (error) {
        errEl.textContent = 'Credenciales inválidas o usuario no confirmado.';
        errEl.classList.remove('hidden');
        return;
      }

      await loadUserSession();
      notify(`¡Bienvenido a la nube, ${currentProfile.full_name}!`);
    },
    async logout() {
      await sb.auth.signOut();
      if (realtimeChannel) {
        sb.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
      currentUser = null;
      currentProfile = null;
      updateCloudUI();
      notify('Sesión en la nube cerrada');
    },
    pushLocalToCloud,
    pullFromCloud
  };

  function startFitCloud() {
    injectCloudUI();
    loadUserSession();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startFitCloud);
  } else {
    startFitCloud();
  }
})();
