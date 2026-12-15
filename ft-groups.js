/* =====================================================================
   FITTRACKER GROUPS — v2.9.0 (Entrega 3: Grupos de Entrenamiento)
   1. Grupos con nombre libre para 2, 3 o más personas
   2. Código de invitación corto (ej. FT-4K9P) + confirmación antes de unir
   3. Sugerencias bidireccionales de rutina y días (Solo esta semana / Permanente)
   4. Aceptar y aplicar (sin borrar pesos ni historial) o Rechazar
   5. Badge de sugerencias pendientes en el menú lateral
===================================================================== */
(function () {
  'use strict';

  const GROUPS_VERSION = 'v2.9.0';
  window.FITTRACKER_VERSION = GROUPS_VERSION;

  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';
  const sb = window.supabase && window.supabase.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

  let cachedGroups = [];
  let cachedPending = [];
  let pendingLookupGroup = null;
  let pollTimer = null;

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

  function getDisplayName() {
    if (window.FT_AUTH_USER?.fullName) return window.FT_AUTH_USER.fullName;
    const sess = readLS('fittracker_v1_session', null);
    return sess?.fullName || 'Atleta';
  }

  function generateInviteCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'FT-';
    for (let i = 0; i < 4; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  async function getAuthUser() {
    if (!sb) return null;
    try {
      const { data } = await sb.auth.getSession();
      return data?.session?.user || null;
    } catch {
      return null;
    }
  }

  // ---------------- CARGA DE GRUPOS Y SUGERENCIAS DESDE SUPABASE ----------------
  async function fetchGroupsAndPending() {
    if (!sb || !navigator.onLine) return;
    const user = await getAuthUser();
    if (!user) return;

    try {
      const { data: myMem, error: memErr } = await sb
        .from('group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memErr || !Array.isArray(myMem) || !myMem.length) {
        cachedGroups = [];
        cachedPending = [];
        updateDrawerBadge();
        return;
      }

      const gIds = myMem.map(m => m.group_id);
      const [grpRes, allMemRes, sugRes, respRes] = await Promise.all([
        sb.from('training_groups').select('*').in('id', gIds).order('created_at', { ascending: false }),
        sb.from('group_members').select('group_id, user_id, display_name').in('group_id', gIds),
        sb.from('group_suggestions').select('*').in('group_id', gIds).order('created_at', { ascending: false }).limit(30),
        sb.from('group_suggestion_responses').select('suggestion_id, status').eq('user_id', user.id)
      ]);

      const membersByGroup = {};
      (allMemRes.data || []).forEach(m => {
        if (!membersByGroup[m.group_id]) membersByGroup[m.group_id] = [];
        membersByGroup[m.group_id].push(m);
      });

      cachedGroups = (grpRes.data || []).map(g => ({
        ...g,
        members: membersByGroup[g.id] || []
      }));

      const respondedSet = new Set((respRes.data || []).map(r => r.suggestion_id));
      const groupNameMap = new Map(cachedGroups.map(g => [g.id, g.name]));

      cachedPending = (sugRes.data || [])
        .filter(s => s.sender_id !== user.id && !respondedSet.has(s.id))
        .map(s => ({ ...s, groupName: groupNameMap.get(s.group_id) || 'Grupo' }));

      updateDrawerBadge();
    } catch (err) {
      console.warn('[FitTracker Groups] Error sincronizando grupos:', err);
    }
  }

  function updateDrawerBadge() {
    const badge = document.getElementById('ft-groups-badge');
    if (!badge) return;
    const n = cachedPending.length;
    if (n > 0) {
      badge.textContent = String(n);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  // ---------------- ACCIONES DE GRUPO ----------------
  window.ftGroupCreate = async function () {
    const inp = document.getElementById('ft-grp-create-name');
    const name = (inp?.value || '').trim();
    if (name.length < 2) {
      notify('Escribe un nombre para tu grupo (mínimo 2 letras)', true);
      return;
    }
    const user = await getAuthUser();
    if (!sb || !user) {
      notify('Inicia sesión y verifica tu conexión para crear un grupo', true);
      return;
    }

    try {
      const code = generateInviteCode();
      const { data: grp, error: gErr } = await sb
        .from('training_groups')
        .insert({ name, invite_code: code, created_by: user.id })
        .select()
        .single();
      if (gErr) throw gErr;

      const { error: mErr } = await sb
        .from('group_members')
        .insert({ group_id: grp.id, user_id: user.id, display_name: getDisplayName() });
      if (mErr) throw mErr;

      if (inp) inp.value = '';
      notify(`Grupo "${name}" creado · Código: ${code}`);
      await fetchGroupsAndPending();
      renderGroupsModalContent();
    } catch (err) {
      notify(err?.message || 'No se pudo crear el grupo', true);
    }
  };

  window.ftGroupLookupCode = async function () {
    const inp = document.getElementById('ft-grp-join-code');
    const code = (inp?.value || '').trim().toUpperCase();
    const box = document.getElementById('ft-grp-lookup-confirm');
    if (!code) {
      notify('Ingresa un código de invitación (ej. FT-4K9P)', true);
      return;
    }
    if (!sb || !navigator.onLine) {
      notify('Necesitas conexión a internet', true);
      return;
    }

    try {
      const { data, error } = await sb.rpc('lookup_group_by_code', { p_code: code });
      if (error) throw error;
      const found = Array.isArray(data) ? data[0] : data;
      if (!found) {
        pendingLookupGroup = null;
        if (box) box.classList.add('hidden');
        notify('Código no encontrado. Revísalo con tu compañero.', true);
        return;
      }

      pendingLookupGroup = found;
      if (box) {
        box.classList.remove('hidden');
        box.innerHTML = `
          <div class="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 space-y-2">
            <p class="text-xs text-emerald-100">
              ¿Guardar y unirte al grupo <strong>${escHtml(found.name)}</strong>? (${found.member_count} integrante${found.member_count === 1 ? '' : 's'})
            </p>
            <div class="flex gap-2">
              <button type="button" onclick="ftGroupConfirmJoin()"
                class="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition">
                Sí, unirme al grupo
              </button>
              <button type="button" onclick="ftGroupCancelJoin()"
                class="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold">
                Cancelar
              </button>
            </div>
          </div>
        `;
      }
    } catch (err) {
      notify(err?.message || 'Error buscando código', true);
    }
  };

  window.ftGroupCancelJoin = function () {
    pendingLookupGroup = null;
    const box = document.getElementById('ft-grp-lookup-confirm');
    if (box) box.classList.add('hidden');
  };

  window.ftGroupConfirmJoin = async function () {
    if (!pendingLookupGroup || !sb) return;
    try {
      const { error } = await sb.rpc('join_group_by_code', {
        p_code: pendingLookupGroup.invite_code,
        p_display_name: getDisplayName()
      });
      if (error) throw error;

      const joinedName = pendingLookupGroup.name;
      pendingLookupGroup = null;
      const inp = document.getElementById('ft-grp-join-code');
      if (inp) inp.value = '';
      const box = document.getElementById('ft-grp-lookup-confirm');
      if (box) box.classList.add('hidden');

      notify(`¡Te uniste a "${joinedName}"!`);
      await fetchGroupsAndPending();
      renderGroupsModalContent();
    } catch (err) {
      notify(err?.message || 'No se pudo completar el ingreso', true);
    }
  };

  window.ftGroupCopyCode = async function (code, groupName) {
    const text = `¡Entrenemos juntos en FitTracker! Únete a mi grupo "${groupName}" con el código: ${code}`;
    try {
      await navigator.clipboard.writeText(text);
      notify(`Invitación copiada (${code})`);
    } catch {
      notify(`Código: ${code}`);
    }
  };

  window.ftGroupLeave = async function (groupId, groupName) {
    if (!window.confirm(`¿Salir del grupo "${groupName}"? Tu rutina y tu historial no se borran.`)) return;
    const user = await getAuthUser();
    if (!sb || !user) return;
    try {
      const { error } = await sb
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('user_id', user.id);
      if (error) throw error;
      notify(`Saliste de "${groupName}"`);
      await fetchGroupsAndPending();
      renderGroupsModalContent();
    } catch (err) {
      notify(err?.message || 'No se pudo salir del grupo', true);
    }
  };

  // ---------------- SUGERIR CAMBIOS AL GRUPO ----------------
  window.ftGroupSendSuggestion = async function (groupId, groupName) {
    const user = await getAuthUser();
    if (!sb || !user) {
      notify('Inicia sesión para sugerir cambios', true);
      return;
    }

    const noteInp = document.getElementById(`ft-sug-note-${groupId}`);
    const scopeSel = document.getElementById(`ft-sug-scope-${groupId}`);
    const scope = scopeSel?.value === 'week' ? 'week' : 'permanent';
    const note = (noteInp?.value || '').trim() ||
      (scope === 'week' ? 'Ajuste de rutina y días para esta semana' : 'Actualización de rutina y días de entrenamiento');

    const pid = getPid();
    const weekId = typeof window.getSelectedWeekId === 'function' ? window.getSelectedWeekId() : null;

    const payload = {
      scope,
      weekId,
      templateItems: readLS(pKey(pid, 'templateItems'), {}),
      weeklyTemplateItems: readLS(pKey(pid, 'weeklyTemplateItems'), {}),
      swaps: readLS(pKey(pid, 'swaps'), {}),
      permSchedule: readLS(pKey(pid, 'permSchedule'), null),
      weeklySchedule: readLS(pKey(pid, 'weeklySchedule'), null),
      wizardRoutine: readLS(pKey(pid, 'wizardRoutine'), null)
    };

    try {
      const { error } = await sb.from('group_suggestions').insert({
        group_id: groupId,
        sender_id: user.id,
        sender_name: getDisplayName(),
        summary: note,
        payload
      });
      if (error) throw error;

      if (noteInp) noteInp.value = '';
      notify(`Sugerencia enviada a "${groupName}"`);
    } catch (err) {
      notify(err?.message || 'No se pudo enviar la sugerencia', true);
    }
  };

  // ---------------- ACEPTAR O RECHAZAR SUGERENCIA ----------------
  window.ftGroupRespondSuggestion = async function (suggestionId, decision) {
    const user = await getAuthUser();
    if (!sb || !user) return;

    const sug = cachedPending.find(s => s.id === suggestionId);
    if (!sug) return;

    try {
      if (decision === 'accepted') {
        const pid = getPid();
        const p = sug.payload || {};

        if (Array.isArray(p.wizardRoutine) && p.wizardRoutine.length) {
          writeLS(pKey(pid, 'wizardRoutine'), p.wizardRoutine);
          if (typeof BASE_ROUTINES !== 'undefined' && BASE_ROUTINES) {
            BASE_ROUTINES[pid] = p.wizardRoutine;
          }
        }

        if (p.scope === 'week') {
          const curWT = readLS(pKey(pid, 'weeklyTemplateItems'), {});
          writeLS(pKey(pid, 'weeklyTemplateItems'), { ...curWT, ...(p.weeklyTemplateItems || {}) });

          if (p.weeklySchedule && typeof p.weeklySchedule === 'object') {
            const curWS = readLS(pKey(pid, 'weeklySchedule'), {});
            writeLS(pKey(pid, 'weeklySchedule'), {
              ...curWS,
              weeks: { ...(curWS.weeks || {}), ...(p.weeklySchedule.weeks || {}) }
            });
          }
        } else {
          if (p.templateItems && typeof p.templateItems === 'object') {
            writeLS(pKey(pid, 'templateItems'), p.templateItems);
            if (typeof customTemplateItems !== 'undefined') customTemplateItems = p.templateItems;
          }
          if (p.weeklyTemplateItems && typeof p.weeklyTemplateItems === 'object') {
            writeLS(pKey(pid, 'weeklyTemplateItems'), p.weeklyTemplateItems);
          }
          if (p.swaps && typeof p.swaps === 'object') {
            writeLS(pKey(pid, 'swaps'), p.swaps);
            if (typeof exerciseSwaps !== 'undefined') exerciseSwaps = p.swaps;
          }
          if (p.permSchedule) writeLS(pKey(pid, 'permSchedule'), p.permSchedule);
          if (p.weeklySchedule) writeLS(pKey(pid, 'weeklySchedule'), p.weeklySchedule);
        }

        if (typeof window.reloadUpgradeProfileState === 'function') window.reloadUpgradeProfileState(pid);
        if (typeof window.renderDaySelector === 'function') window.renderDaySelector();
        if (typeof window.rerenderCurrentDay === 'function') window.rerenderCurrentDay();
        if (window.FitCloud && typeof window.FitCloud.syncOwnCloud === 'function') {
          window.FitCloud.syncOwnCloud(400);
        }
      }

      const { error } = await sb.from('group_suggestion_responses').upsert({
        suggestion_id: suggestionId,
        user_id: user.id,
        status: decision
      });
      if (error) throw error;

      notify(decision === 'accepted'
        ? 'Cambios aplicados (tus pesos e historial se conservan intactos)'
        : 'Sugerencia rechazada');

      await fetchGroupsAndPending();
      renderGroupsModalContent();
    } catch (err) {
      notify(err?.message || 'Error procesando respuesta', true);
    }
  };

  // ---------------- MODAL DE GRUPOS DE ENTRENAMIENTO ----------------
  function ensureGroupsModal() {
    if (document.getElementById('ft-groups-modal')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div id="ft-groups-modal" class="fixed inset-0 bg-slate-950/90 backdrop-blur-sm z-[96] hidden items-end sm:items-center justify-center p-3 sm:p-4">
        <div class="bg-[#0f172a] w-full max-w-lg max-h-[92vh] rounded-3xl border border-cyan-500/35 shadow-2xl flex flex-col overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-[#0b1222]">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-cyan-400">Entrenamiento Compartido</span>
              <h3 class="text-base font-extrabold text-white">Grupos de Entrenamiento</h3>
            </div>
            <button type="button" onclick="ftCloseGroupsModal()" class="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>
          <div id="ft-groups-modal-body" class="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs"></div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
  }

  function renderGroupsModalContent() {
    const body = document.getElementById('ft-groups-modal-body');
    if (!body) return;

    const pendingHTML = cachedPending.length
      ? `
        <div class="space-y-2">
          <p class="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <i class="ph ph-bell-ringing text-sm"></i> Sugerencias pendientes (${cachedPending.length})
          </p>
          ${cachedPending.map(s => `
            <div class="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="text-[10px] font-bold uppercase text-amber-300">${escHtml(s.groupName)} · ${s.payload?.scope === 'week' ? 'Solo esta semana' : 'Permanente'}</span>
                  <p class="text-xs font-extrabold text-white mt-0.5">${escHtml(s.sender_name)} sugiere un cambio</p>
                  <p class="text-[11px] text-slate-300 mt-0.5">${escHtml(s.summary)}</p>
                </div>
              </div>
              <p class="text-[10px] text-slate-400">Si aceptas, se actualizan tus ejercicios y días sin borrar tus pesos ni historial.</p>
              <div class="grid grid-cols-2 gap-2">
                <button type="button" onclick="ftGroupRespondSuggestion('${escAttr(s.id)}', 'accepted')"
                  class="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs transition">
                  Aceptar y aplicar
                </button>
                <button type="button" onclick="ftGroupRespondSuggestion('${escAttr(s.id)}', 'rejected')"
                  class="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition">
                  Rechazar
                </button>
              </div>
            </div>
          `).join('')}
        </div>
      `
      : '';

    const groupsHTML = cachedGroups.length
      ? cachedGroups.map(g => `
        <div class="p-4 rounded-2xl bg-[#131c2e] border border-slate-800 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-white">${escHtml(g.name)}</h4>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Integrantes (${g.members.length}): ${g.members.map(m => escHtml(m.display_name)).join(', ')}
              </p>
            </div>
            <button type="button" onclick="ftGroupLeave('${escAttr(g.id)}', '${escAttr(g.name)}')"
              class="text-[10px] font-bold text-rose-400 hover:text-rose-300 px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 shrink-0">
              Salir
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div>
              <span class="text-[10px] text-slate-400 block">Código de invitación</span>
              <strong class="text-sm font-mono tracking-widest text-cyan-300">${escHtml(g.invite_code)}</strong>
            </div>
            <button type="button" onclick="ftGroupCopyCode('${escAttr(g.invite_code)}', '${escAttr(g.name)}')"
              class="px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/35 text-cyan-200 text-xs font-bold flex items-center gap-1.5">
              <i class="ph ph-copy"></i> Copiar invitación
            </button>
          </div>

          <div class="pt-2 border-t border-slate-800/80 space-y-2">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Sugerir mis cambios de rutina/días al grupo</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input id="ft-sug-note-${escAttr(g.id)}" type="text" placeholder="Ej: Movimos Legs al jueves..."
                class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-cyan-500">
              <select id="ft-sug-scope-${escAttr(g.id)}"
                class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-semibold outline-none">
                <option value="week">Solo esta semana</option>
                <option value="permanent">Cambio permanente</option>
              </select>
            </div>
            <button type="button" onclick="ftGroupSendSuggestion('${escAttr(g.id)}', '${escAttr(g.name)}')"
              class="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold transition flex items-center justify-center gap-1.5">
              <i class="ph ph-paper-plane-tilt text-sm"></i> Sugerir cambios a ${escHtml(g.name)}
            </button>
          </div>
        </div>
      `).join('')
      : `<p class="text-slate-400 text-center py-2">Aún no perteneces a ningún grupo. Crea uno con el nombre que quieras o únete con un código.</p>`;

    body.innerHTML = `
      ${pendingHTML}

      <div class="space-y-2.5">
        <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Mis Grupos</p>
        ${groupsHTML}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
        <div class="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2">
          <p class="text-xs font-extrabold text-white">Crear grupo nuevo</p>
          <input id="ft-grp-create-name" type="text" placeholder="Ej: Team Gym, Los 3..."
            class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white outline-none focus:border-cyan-500">
          <button type="button" onclick="ftGroupCreate()"
            class="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold transition">
            Crear y generar código
          </button>
        </div>

        <div class="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2">
          <p class="text-xs font-extrabold text-white">Unirme con código</p>
          <input id="ft-grp-join-code" type="text" placeholder="Ej: FT-4K9P"
            class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white uppercase font-mono outline-none focus:border-emerald-500">
          <button type="button" onclick="ftGroupLookupCode()"
            class="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition">
            Buscar grupo
          </button>
        </div>
      </div>

      <div id="ft-grp-lookup-confirm" class="hidden"></div>
    `;
  }

  window.ftOpenGroupsModal = async function () {
    if (typeof window.closeConsoleDrawer === 'function') window.closeConsoleDrawer();
    ensureGroupsModal();
    const modal = document.getElementById('ft-groups-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    renderGroupsModalContent();
    await fetchGroupsAndPending();
    renderGroupsModalContent();
  };

  window.ftCloseGroupsModal = function () {
    const modal = document.getElementById('ft-groups-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  // ---------------- BOTÓN EN MENÚ LATERAL ----------------
  function injectGroupsDrawerButton() {
    const drawerNav = document.querySelector('#console-drawer nav');
    if (!drawerNav || document.getElementById('ft-groups-drawer-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'ft-groups-drawer-btn';
    btn.type = 'button';
    btn.setAttribute('onclick', 'ftOpenGroupsModal()');
    btn.className = 'w-full px-3.5 py-3 rounded-2xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-200 text-sm font-bold flex items-center justify-between gap-2 transition text-left mt-1.5';
    btn.innerHTML = `
      <span class="flex items-center gap-3 min-w-0">
        <i class="ph ph-users-three text-xl text-cyan-300 shrink-0"></i>
        <span class="min-w-0">
          <span class="block leading-tight">Grupos de Entrenamiento</span>
          <span class="text-[11px] font-normal text-cyan-200/75 block truncate">Invitar y sugerir cambios</span>
        </span>
      </span>
      <span id="ft-groups-badge" class="hidden px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black shrink-0">0</span>
    `;

    const wizBtn = document.getElementById('ft-wizard-drawer-btn') || document.getElementById('ft-copilot-drawer-btn');
    if (wizBtn && wizBtn.parentElement === drawerNav) {
      wizBtn.insertAdjacentElement('afterend', btn);
    } else {
      drawerNav.appendChild(btn);
    }

    updateDrawerBadge();
  }

  function initGroups() {
    injectGroupsDrawerButton();

    window.addEventListener('ft:auth-ready', () => {
      injectGroupsDrawerButton();
      fetchGroupsAndPending();
    });
    if (window.FT_AUTH_USER) fetchGroupsAndPending();

    ['enterApp', 'openConsoleDrawer'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftGroupsHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        injectGroupsDrawerButton();
        const verEl = document.getElementById('fittracker-real-version');
        if (verEl) verEl.textContent = `FitTracker ${window.FITTRACKER_VERSION || GROUPS_VERSION} · Beta Abierta`;
        return res;
      };
      window[fnName].__ftGroupsHooked = true;
    });

    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (!document.hidden && navigator.onLine) fetchGroupsAndPending();
      }, 30000);
    }

    console.log(`[FitTracker] Groups ${GROUPS_VERSION} activo`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGroups);
  } else {
    initGroups();
  }
})();