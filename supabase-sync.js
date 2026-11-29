/* =====================================================================
   FitTracker v2.0.4 - Módulo Cloud (Supabase) + Limpieza UX Consolidada
   - Limpieza total de etiquetas "v1.0.0" + versión real al final del menú
   - Guía Nippard movida al menú lateral (cabecera despejada)
   - Botón "Cargar" manual eliminado; Importar JSON oculto para entrenado
   - Botón flotante de nube movido al tope del menú lateral
   - Alerta unificada: círculo rojo "!" sobre menú (☰) + tarjeta roja
     "Modificación recibida" con botón "Actualizar" + chequeo al desbloquear
   - Conserva: Enviar Cambios (fechas), Realtime Coach->Entrenado sin borrar
     pesos, Analíticas ordenadas, Deload, Bitácora Beta, One-Hand y Candado
   ===================================================================== */
(function () {
  const APP_VERSION = 'v2.0.4';
  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';

  const hasSupabaseSDK = Boolean(window.supabase && window.supabase.createClient);
  const sb = hasSupabaseSDK ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  let currentUser = null;
  let currentProfile = null;
  let traineeProfile = null;
  let activeLocalPid = 'alvaro';
  let realtimeChannel = null;
  let isSyncing = false;

  // Estado local de upgrades UX
  let lastWorkoutIdx = 0;
  let unlockedSlotsToday = {};
  let pendingCoachUpdate = false;
  let pendingUpdateMessage = 'Modificación recibida del Coach. Tus pesos y registros de hoy se conservan.';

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
  function isDeloadActive() {
    return Boolean(readLS('fittracker::deloadMode', false));
  }
  function getCoachSetCounts(pid) {
    return readLS(pKey(pid, 'coachSetCounts'), {});
  }
  function setCoachSetCounts(pid, map) {
    writeLS(pKey(pid, 'coachSetCounts'), map || {});
  }
  function getLastCoachSyncTs(pid) {
    return Number(readLS(pKey(pid, 'lastCoachSyncTs'), 0)) || 0;
  }
  function setLastCoachSyncTs(pid, ts) {
    writeLS(pKey(pid, 'lastCoachSyncTs'), ts || Date.now());
  }
  function notify(msg, isError = false) {
    const box = document.getElementById('fc-sync-msg');
    if (box) {
      box.textContent = msg;
      box.classList.remove('hidden');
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
  // 1. LIMPIEZA TOTAL DE "v1.0.0" + VERSIÓN REAL AL FINAL DEL MENÚ
  // ===================================================================
  function cleanAllVersionLabels() {
    document.title = 'FitTracker';
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement && node.parentElement.id === 'fittracker-real-version') continue;
      if (/v1\.0\.\d+/i.test(node.nodeValue)) {
        node.nodeValue = node.nodeValue
          .replace(/v1\.0\.\d+\s*·\s*/gi, '')
          .replace(/·\s*v1\.0\.\d+/gi, '')
          .replace(/Consola[\s\r\n]+v1\.0\.\d+/gi, 'Consola')
          .replace(/FitTracker[\s\r\n]+v1\.0\.\d+/gi, 'FitTracker')
          .replace(/\bv1\.0\.\d+\b/gi, '')
          .replace(/[ \t]{2,}/g, ' ')
          .trim();
      }
    }

    // Agregar versión real al final del menú lateral (debajo de Cerrar sesión)
    const drawer = document.getElementById('console-drawer');
    if (drawer && !document.getElementById('fittracker-real-version')) {
      const footer = document.createElement('div');
      footer.id = 'fittracker-real-version';
      footer.className = 'px-4 py-3 text-center text-[10px] font-bold tracking-wider uppercase text-slate-500 border-t border-slate-800/60';
      footer.textContent = `FitTracker ${APP_VERSION}`;
      const drawerPanel = drawer.querySelector('.bg-\\[\\#0d1424\\], aside, .h-full') || drawer;
      drawerPanel.appendChild(footer);
    }
  }

  // ===================================================================
  // 2. MODALES (FITCLOUD + BITÁCORA BETA) SIN BOTÓN FLOTANTE INFERIOR
  // ===================================================================
  function injectModalsOnly() {
    if (document.getElementById('fitcloud-modal')) return;

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <!-- Modal FitCloud -->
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

      <!-- Modal Bitácora Beta Test -->
      <div id="beta-notes-modal" class="fixed inset-0 z-[95] bg-slate-950/85 backdrop-blur-sm hidden items-center justify-center p-4">
        <div class="w-full max-w-md bg-[#0d1424] border border-slate-800 rounded-3xl p-5 shadow-2xl space-y-4">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 class="text-base font-extrabold text-white">Bitácora Beta Test</h3>
              <p class="text-[11px] text-slate-400">Anota bugs o ideas rápidas entre series</p>
            </div>
            <button onclick="window.FitCloud.closeBetaModal()" class="w-8 h-8 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center">✕</button>
          </div>
          <div class="flex gap-2">
            <select id="beta-note-cat" class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white outline-none">
              <option value="Bug">🐛 Bug</option>
              <option value="UX">✨ UX</option>
              <option value="Idea">💡 Idea</option>
            </select>
            <input id="beta-note-input" type="text" placeholder="Ej: Botón de descanso muy pequeño..."
              class="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-cyan-500" />
            <button onclick="window.FitCloud.addBetaNote()" class="px-3.5 py-2 rounded-xl bg-cyan-600 text-white text-xs font-bold active:scale-95">
              +
            </button>
          </div>
          <div id="beta-notes-list" class="max-h-56 overflow-y-auto space-y-2 text-xs"></div>
          <div class="flex gap-2 pt-1">
            <button onclick="window.FitCloud.copyBetaNotes()" class="flex-1 py-2.5 rounded-xl bg-blue-600/20 border border-blue-500/40 text-blue-300 text-xs font-bold">
              Copiar todas
            </button>
            <button onclick="window.FitCloud.clearBetaNotes()" class="py-2.5 px-3 rounded-xl bg-slate-800 text-slate-400 text-xs font-bold">
              Limpiar
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrapper);
  }

  // ===================================================================
  // 3. CABECERA LIMPIA + TARJETA CLOUD EN TOPE DEL MENÚ + BADGE "!" ROJO
  // ===================================================================
  function injectDrawerAndHeaderUpgrades() {
    // 1) Colocar badge rojo "!" sobre el ícono del menú (☰) arriba a la izquierda
    const menuBtn = document.querySelector('header button[onclick*="openConsoleDrawer"]');
    if (menuBtn && !document.getElementById('fitcloud-menu-badge')) {
      menuBtn.classList.add('relative');
      const badge = document.createElement('span');
      badge.id = 'fitcloud-menu-badge';
      badge.className = 'hidden absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-black items-center justify-center shadow-md shadow-rose-900/80 ring-2 ring-[#0b1120] animate-pulse';
      badge.textContent = '!';
      menuBtn.appendChild(badge);
    }

    // 2) Mover Guía Nippard fuera de la cabecera principal hacia el menú lateral
    let nippardTriggerFn = null;
    const headerButtons = document.querySelectorAll('#app-shell header button');
    headerButtons.forEach(btn => {
      const oc = btn.getAttribute('onclick') || '';
      const txt = (btn.textContent || '').toLowerCase();
      if (oc.toLowerCase().includes('nippard') || oc.toLowerCase().includes('guide') || txt.includes('guía') || txt.includes('nippard')) {
        btn.classList.add('hidden');
        nippardTriggerFn = () => btn.click();
      }
    });

    // 3) Eliminar botón "Cargar" (códigos manuales del Coach) en el menú lateral
    const drawer = document.getElementById('console-drawer');
    if (drawer) {
      const importBtns = drawer.querySelectorAll('button');
      importBtns.forEach(b => {
        const oc = b.getAttribute('onclick') || '';
        const txt = (b.textContent || '').toLowerCase();
        if (oc.includes("openCoachSyncModal('import')") || (txt.includes('cargar') && txt.includes('coach'))) {
          b.classList.add('hidden');
        }
      });
    }

    // 4) Renombrar botón del menú lateral a "Enviar Cambios" (solo fechas)
    const exportBtn = document.getElementById('btn-coach-export-plan');
    if (exportBtn) {
      exportBtn.innerHTML = `<i class="ph ph-calendar-check text-base"></i> Enviar Cambios`;
    }

    // 5) Insertar Tarjeta de Nube + Alerta Roja "Modificación recibida" ARRIBA DE TODO en el menú lateral
    const drawerNav = document.querySelector('#console-drawer nav');
    if (drawer && !document.getElementById('fitcloud-drawer-card')) {
      const cardWrap = document.createElement('div');
      cardWrap.className = 'px-4 pt-3 pb-1';
      cardWrap.innerHTML = `
        <div id="fitcloud-drawer-card" class="rounded-2xl p-3 border border-slate-700/80 bg-slate-900/90 space-y-2.5 transition-colors">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span id="fitcloud-dot" class="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0"></span>
              <div class="min-w-0">
                <p id="fitcloud-label" class="text-xs font-extrabold text-white truncate">Conectar a la nube</p>
                <p id="fitcloud-sub-status" class="text-[10px] text-slate-400 truncate">Sin sesión activa</p>
              </div>
            </div>
            <button id="fitcloud-open-btn" onclick="window.FitCloud.openModal()"
              class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 border border-slate-700 shrink-0 active:scale-95 transition">
              Conectar
            </button>
          </div>

          <!-- Alerta roja cuando el Coach envía una modificación -->
          <div id="fitcloud-update-alert-box" class="hidden pt-2 border-t border-rose-500/35 space-y-2">
            <p id="fc-update-desc" class="text-[11px] font-semibold text-rose-200 leading-snug">
              Modificación recibida del Coach. Tus pesos y registros de hoy se conservan.
            </p>
            <button id="fc-apply-update-btn" onclick="window.FitCloud.applyCoachUpdate()"
              class="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg shadow-rose-950/60 active:scale-95 transition flex items-center justify-center gap-1.5">
              <i class="ph ph-arrows-clockwise text-sm"></i> Actualizar
            </button>
          </div>
        </div>
      `;

      // Insertar justo después de la cabecera del drawer (antes de la tarjeta de usuario/nav)
      const drawerHeader = drawer.querySelector('.border-b');
      if (drawerHeader && drawerHeader.parentElement) {
        drawerHeader.parentElement.insertBefore(cardWrap, drawerHeader.nextSibling);
      } else if (drawerNav && drawerNav.parentElement) {
        drawerNav.parentElement.insertBefore(cardWrap, drawerNav);
      }
    }

    // 6) Agregar Guía Nippard + Modo Deload + Bitácora Beta en el menú lateral
    if (drawerNav && !document.getElementById('ft-upgrades-drawer-box')) {
      const box = document.createElement('div');
      box.id = 'ft-upgrades-drawer-box';
      box.className = 'pt-3 mt-2 border-t border-slate-800/80 space-y-2';
      box.innerHTML = `
        <button id="btn-drawer-nippard-guide"
          class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-bold flex items-center gap-2.5 transition">
          <i class="ph ph-book-open-text text-purple-400 text-base"></i> Guía Nippard (Biblioteca)
        </button>
        <button id="btn-toggle-deload" onclick="window.FitCloud.toggleDeload()"
          class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-bold flex items-center justify-between gap-2 transition">
          <span class="flex items-center gap-2 text-slate-200"><i class="ph ph-battery-medium text-amber-400 text-base"></i> Modo Deload (RIR 3–4)</span>
          <span id="deload-pill" class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-slate-800 text-slate-400">OFF</span>
        </button>
        <button onclick="window.FitCloud.openBetaModal()"
          class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-bold flex items-center gap-2.5 transition">
          <i class="ph ph-notebook text-cyan-400 text-base"></i> Bitácora Beta Test
        </button>
      `;
      drawerNav.appendChild(box);

      const nippardBtn = document.getElementById('btn-drawer-nippard-guide');
      if (nippardBtn) {
        nippardBtn.addEventListener('click', () => {
          if (typeof closeConsoleDrawer === 'function') closeConsoleDrawer();
          if (nippardTriggerFn) {
            nippardTriggerFn();
          } else if (typeof openNippardModal === 'function') {
            openNippardModal();
          } else if (typeof openGuideModal === 'function') {
            openGuideModal();
          }
        });
      }
      updateDeloadUI();
    }

    // 7) Atajo de Coach en la cabecera (Álv / Ari)
    const headerRight = document.querySelector('#app-shell header .flex.items-center.gap-1\\.5.shrink-0');
    if (headerRight && !document.getElementById('header-coach-quick-switch')) {
      const sw = document.createElement('div');
      sw.id = 'header-coach-quick-switch';
      sw.className = 'hidden items-center bg-slate-900 border border-slate-700/80 rounded-xl p-0.5';
      sw.innerHTML = `
        <button id="hq-alv" onclick="adminSwitchViewingProfile('alvaro')" class="px-2 py-1 rounded-lg text-[10px] font-extrabold transition">Álv</button>
        <button id="hq-ari" onclick="adminSwitchViewingProfile('ariel')" class="px-2 py-1 rounded-lg text-[10px] font-extrabold transition">Ari</button>
      `;
      headerRight.prepend(sw);
    }

    syncRoleVisibility();
  }

  function syncRoleVisibility() {
    const isAdm = typeof isAdminSession !== 'undefined' && isAdminSession;
    const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';

    // Atajo de Coach en cabecera
    const sw = document.getElementById('header-coach-quick-switch');
    if (sw) {
      if (isAdm) {
        sw.classList.remove('hidden');
        sw.classList.add('flex');
        const bAlv = document.getElementById('hq-alv');
        const bAri = document.getElementById('hq-ari');
        if (bAlv && bAri) {
          bAlv.className = pid === 'alvaro'
            ? 'px-2 py-1 rounded-lg text-[10px] font-extrabold bg-blue-600 text-white'
            : 'px-2 py-1 rounded-lg text-[10px] font-extrabold text-slate-400';
          bAri.className = pid === 'ariel'
            ? 'px-2 py-1 rounded-lg text-[10px] font-extrabold bg-emerald-600 text-white'
            : 'px-2 py-1 rounded-lg text-[10px] font-extrabold text-slate-400';
        }
      } else {
        sw.classList.add('hidden');
        sw.classList.remove('flex');
      }
    }

    // Ocultar "Importar JSON" en Analíticas para entrenados (visible solo para Coach/Admin)
    const fileInput = document.querySelector('input[type="file"][onchange*="importData"]');
    if (fileInput) {
      const importControl = fileInput.closest('label') || fileInput.parentElement;
      if (importControl) {
        importControl.classList.toggle('hidden', !isAdm);
      }
    }
  }

  function updateDeloadUI() {
    const pill = document.getElementById('deload-pill');
    if (!pill) return;
    const on = isDeloadActive();
    pill.textContent = on ? 'ON' : 'OFF';
    pill.className = on
      ? 'px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500/25 text-amber-300 border border-amber-400/40'
      : 'px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-slate-800 text-slate-400';
  }

  function updateCloudUI() {
    const card = document.getElementById('fitcloud-drawer-card');
    const dot = document.getElementById('fitcloud-dot');
    const label = document.getElementById('fitcloud-label');
    const subStatus = document.getElementById('fitcloud-sub-status');
    const openBtn = document.getElementById('fitcloud-open-btn');
    const alertBox = document.getElementById('fitcloud-update-alert-box');
    const descEl = document.getElementById('fc-update-desc');
    const menuBadge = document.getElementById('fitcloud-menu-badge');

    const loginView = document.getElementById('fitcloud-login-view');
    const connView = document.getElementById('fitcloud-connected-view');

    if (loginView && connView) {
      if (currentUser && currentProfile) {
        loginView.classList.add('hidden');
        connView.classList.remove('hidden');
        document.getElementById('fc-user-name').textContent = `${currentProfile.full_name} (${currentUser.email})`;
        document.getElementById('fc-user-role').textContent = currentProfile.role;
      } else {
        loginView.classList.remove('hidden');
        connView.classList.add('hidden');
      }
    }

    if (!card || !dot || !label) return;

    // 1) Badge rojo "!" en el menú principal
    if (menuBadge) {
      if (pendingCoachUpdate) {
        menuBadge.classList.remove('hidden');
        menuBadge.classList.add('flex');
      } else {
        menuBadge.classList.add('hidden');
        menuBadge.classList.remove('flex');
      }
    }

    // 2) Tarjeta superior del menú lateral (Rojo si hay modificación recibida)
    if (pendingCoachUpdate) {
      card.className = 'rounded-2xl p-3 border border-rose-500/60 bg-rose-950/60 space-y-2.5 transition-colors shadow-lg shadow-rose-950/40';
      dot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0';
      label.textContent = 'Modificación recibida';
      if (subStatus) subStatus.textContent = currentProfile ? `${currentProfile.full_name} · Pendiente de aplicar` : 'Actualización del Coach';
      if (openBtn) openBtn.textContent = 'Ajustes';
      if (descEl) descEl.textContent = pendingUpdateMessage;
      if (alertBox) alertBox.classList.remove('hidden');
      return;
    }

    if (alertBox) alertBox.classList.add('hidden');

    if (currentUser && currentProfile) {
      const online = navigator.onLine;
      card.className = 'rounded-2xl p-3 border border-emerald-500/30 bg-slate-900/90 space-y-2.5 transition-colors';
      dot.className = online
        ? 'w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400 shrink-0'
        : 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0';
      label.textContent = currentProfile.full_name;
      if (subStatus) subStatus.textContent = online ? 'Nube conectada · Realtime' : 'Sin señal · Modo local';
      if (openBtn) openBtn.textContent = 'Ajustes';
    } else {
      card.className = 'rounded-2xl p-3 border border-amber-500/35 bg-slate-900/90 space-y-2.5 transition-colors';
      dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0';
      label.textContent = 'Nube desconectada';
      if (subStatus) subStatus.textContent = 'Inicia sesión para sincronizar';
      if (openBtn) openBtn.textContent = 'Conectar';
    }
  }

  function triggerCoachUpdateAlert(detailText) {
    pendingCoachUpdate = true;
    if (detailText) pendingUpdateMessage = detailText;
    updateCloudUI();
  }

  // ===================================================================
  // 4. CHEQUEO SILENCIOSO AL ABRIR O DESBLOQUEAR LA APP
  // ===================================================================
  async function checkPendingCoachUpdatesSilently() {
    if (!sb || !currentUser || !currentProfile || !navigator.onLine) return;
    if (currentProfile.role === 'coach' || currentProfile.role === 'superadmin') return;

    try {
      const uid = currentUser.id;
      const lastTs = getLastCoachSyncTs(activeLocalPid);

      const [tplRes, schedRes] = await Promise.all([
        sb.from('routine_templates').select('updated_at, updated_by').eq('user_id', uid),
        sb.from('weekly_schedules').select('updated_at, updated_by').eq('user_id', uid)
      ]);

      let newestCoachTs = 0;
      let hasTemplateChange = false;
      let hasDateChange = false;

      (tplRes.data || []).forEach(row => {
        if (row.updated_by && row.updated_by !== uid && row.updated_at) {
          const t = Date.parse(row.updated_at);
          if (!Number.isNaN(t) && t > lastTs) {
            hasTemplateChange = true;
            if (t > newestCoachTs) newestCoachTs = t;
          }
        }
      });

      (schedRes.data || []).forEach(row => {
        if (row.updated_by && row.updated_by !== uid && row.updated_at) {
          const t = Date.parse(row.updated_at);
          if (!Number.isNaN(t) && t > lastTs) {
            hasDateChange = true;
            if (t > newestCoachTs) newestCoachTs = t;
          }
        }
      });

      if (newestCoachTs > lastTs) {
        // Si nunca se había guardado marca local, inicializarla solo si no hay alerta pendiente
        if (lastTs === 0) {
          setLastCoachSyncTs(activeLocalPid, newestCoachTs);
          return;
        }
        const msg = hasTemplateChange && hasDateChange
          ? 'Tu Coach actualizó tu rutina y las fechas de la semana. Pulsa Actualizar para cargar los cambios sin perder tus pesos.'
          : hasTemplateChange
            ? 'Tu Coach modificó un ejercicio, serie o superserie. Pulsa Actualizar para aplicarlo sin perder tus pesos de hoy.'
            : 'Tu Coach actualizó los días de entrenamiento de la semana. Pulsa Actualizar para refrescar tus fechas.';
        triggerCoachUpdateAlert(msg);
      }
    } catch (err) {
      console.warn('[FitCloud] Chequeo silencioso omitido:', err);
    }
  }

  // ===================================================================
  // 5. SINCRONIZACIÓN COACH -> ARIEL (ESTRUCTURA Y FECHAS SIN BORRAR PESOS)
  // ===================================================================
  async function loadTraineeProfile() {
    if (!sb || !currentUser || !currentProfile) return;
    if (currentProfile.role !== 'coach' && currentProfile.role !== 'superadmin') return;
    try {
      const { data } = await sb
        .from('profiles')
        .select('*')
        .eq('coach_id', currentUser.id)
        .limit(1);
      if (data && data.length > 0) traineeProfile = data[0];
    } catch (e) {
      console.warn('[FitCloud] No se pudo obtener perfil de entrenado:', e);
    }
  }

  function findMatchingArielSlot(baseExerciseName) {
    if (typeof BASE_ROUTINES === 'undefined' || !BASE_ROUTINES.ariel) return null;
    const normTarget = typeof normalizeText === 'function'
      ? normalizeText(baseExerciseName)
      : String(baseExerciseName || '').toLowerCase().trim();
    const arielCustom = readLS(pKey('ariel', 'templateItems'), {});
    for (const tpl of BASE_ROUTINES.ariel) {
      const items = arielCustom[tpl.templateId] || tpl.items || [];
      for (const item of items) {
        if (item.isSuperset && item.subExercises) {
          for (const sub of item.subExercises) {
            const normSub = typeof normalizeText === 'function' ? normalizeText(sub.name) : sub.name.toLowerCase();
            if (normSub === normTarget) return sub.id;
          }
        } else if (item.name) {
          const normItem = typeof normalizeText === 'function' ? normalizeText(item.name) : item.name.toLowerCase();
          if (normItem === normTarget) return item.id;
        }
      }
    }
    return null;
  }

  async function pushArielRoutineStructureToCloud(reasonText = '') {
    if (!sb || !currentUser || !traineeProfile || !navigator.onLine) return;
    try {
      const aUid = traineeProfile.id;
      const aTplItems = readLS(pKey('ariel', 'templateItems'), {});
      const aSwaps = readLS(pKey('ariel', 'swaps'), {});
      const aSetCounts = getCoachSetCounts('ariel');

      const rows = Object.entries(aTplItems).map(([tplId, items]) => ({
        user_id: aUid,
        template_id: tplId,
        items: items || [],
        swaps: {},
        updated_by: currentUser.id,
        updated_at: new Date().toISOString()
      }));

      rows.push({
        user_id: aUid,
        template_id: '__swaps__',
        items: [],
        swaps: aSwaps || {},
        updated_by: currentUser.id,
        updated_at: new Date().toISOString()
      });

      rows.push({
        user_id: aUid,
        template_id: '__coach_live__',
        items: [{ reason: reasonText, ts: Date.now() }],
        swaps: aSetCounts || {},
        updated_by: currentUser.id,
        updated_at: new Date().toISOString()
      });

      const { error } = await sb.from('routine_templates').upsert(rows, {
        onConflict: 'user_id,template_id'
      });
      if (error) throw error;
    } catch (err) {
      console.warn('[FitCloud] Error replicando estructura a Ariel:', err);
    }
  }

  async function pushArielDatesToCloud() {
    if (!sb || !currentUser || !traineeProfile || !navigator.onLine) return false;
    try {
      const aUid = traineeProfile.id;
      const permSched = readLS(pKey('ariel', 'permSchedule'), null);
      const weeklySched = readLS(pKey('ariel', 'weeklySchedule'), {});

      if (permSched) {
        await sb.from('weekly_schedules').delete().eq('user_id', aUid).is('week_start_date', null);
        const { error } = await sb.from('weekly_schedules').insert({
          user_id: aUid,
          week_start_date: null,
          active_days: permSched,
          updated_by: currentUser.id
        });
        if (error) throw error;
      }

      const weekEntries = Object.entries(weeklySched || {});
      for (const [weekDate, activeDays] of weekEntries) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(weekDate)) continue;
        await sb.from('weekly_schedules').delete().eq('user_id', aUid).eq('week_start_date', weekDate);
        const { error } = await sb.from('weekly_schedules').insert({
          user_id: aUid,
          week_start_date: weekDate,
          active_days: activeDays,
          updated_by: currentUser.id
        });
        if (error) throw error;
      }
      return true;
    } catch (err) {
      console.warn('[FitCloud] Error enviando fechas a Ariel:', err);
      return false;
    }
  }

  function syncSetCountSafelyInMemory(exName, targetCount) {
    if (typeof activeExerciseInputs === 'undefined' || !targetCount || targetCount < 1) return;
    Object.keys(activeExerciseInputs).forEach(key => {
      const parts = key.split('::');
      if (parts[1] !== exName) return;
      const arr = activeExerciseInputs[key];
      if (!Array.isArray(arr)) return;
      while (arr.length < targetCount) {
        const last = arr[arr.length - 1] || { weight: '', reps: '', rir: '1' };
        arr.push({ weight: last.weight, reps: '', rir: last.rir, technique: 'normal', techNote: '', done: false });
      }
      while (arr.length > targetCount) {
        const tail = arr[arr.length - 1];
        if (tail && (tail.done || (tail.reps !== '' && tail.reps !== undefined))) break;
        arr.pop();
      }
    });
  }

  async function applyCoachUpdateSafely() {
    if (!sb || !currentUser || !currentProfile) return;
    const btn = document.getElementById('fc-apply-update-btn');
    if (btn) { btn.disabled = true; btn.innerHTML = `<i class="ph ph-spinner animate-spin text-sm"></i> Actualizando...`; }

    try {
      const uid = currentUser.id;
      const pid = activeLocalPid;

      const [tplRes, schedRes] = await Promise.all([
        sb.from('routine_templates').select('*').eq('user_id', uid),
        sb.from('weekly_schedules').select('*').eq('user_id', uid)
      ]);

      if (tplRes.error) throw tplRes.error;
      if (schedRes.error) throw schedRes.error;

      if (tplRes.data && tplRes.data.length > 0) {
        const newTpls = readLS(pKey(pid, 'templateItems'), {});
        let newSwaps = readLS(pKey(pid, 'swaps'), {});
        let newSetCounts = getCoachSetCounts(pid);

        tplRes.data.forEach(t => {
          if (t.template_id === '__swaps__') {
            newSwaps = { ...newSwaps, ...(t.swaps || {}) };
          } else if (t.template_id === '__coach_live__') {
            newSetCounts = { ...newSetCounts, ...(t.swaps || {}) };
          } else {
            newTpls[t.template_id] = t.items || [];
          }
        });

        writeLS(pKey(pid, 'templateItems'), newTpls);
        writeLS(pKey(pid, 'swaps'), newSwaps);
        setCoachSetCounts(pid, newSetCounts);

        if (typeof viewingProfileId !== 'undefined' && viewingProfileId === pid) {
          if (typeof customTemplateItems !== 'undefined') customTemplateItems = newTpls;
          if (typeof exerciseSwaps !== 'undefined') exerciseSwaps = newSwaps;
          Object.entries(newSetCounts).forEach(([exName, cnt]) => {
            syncSetCountSafelyInMemory(exName, parseInt(cnt, 10));
          });
        }
      }

      if (schedRes.data && schedRes.data.length > 0) {
        const weekly = readLS(pKey(pid, 'weeklySchedule'), {});
        schedRes.data.forEach(s => {
          if (s.week_start_date === null && s.active_days) {
            writeLS(pKey(pid, 'permSchedule'), s.active_days);
          } else if (s.week_start_date && s.active_days) {
            weekly[s.week_start_date] = s.active_days;
          }
        });
        writeLS(pKey(pid, 'weeklySchedule'), weekly);
      }

      pendingCoachUpdate = false;
      setLastCoachSyncTs(pid, Date.now());
      updateCloudUI();

      if (typeof closeConsoleDrawer === 'function') closeConsoleDrawer();
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();

      notify('¡Rutina actualizada! Tus pesos y series de hoy siguen intactos.');
    } catch (err) {
      console.error('[FitCloud] Error aplicando actualización del Coach:', err);
      notify(`No se pudo actualizar: ${err.message}`, true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="ph ph-arrows-clockwise text-sm"></i> Actualizar`;
      }
    }
  }

  // ===================================================================
  // 6. PUSH / PULL COMPLETO CON SUPABASE
  // ===================================================================
  async function pushLocalToCloud(showFeedback = false) {
    if (!sb || !currentUser || !currentProfile || isSyncing) return;
    isSyncing = true;
    try {
      const uid = currentUser.id;
      const pid = activeLocalPid;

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

  async function pullFromCloud(reloadAfter = false) {
    if (!sb || !currentUser || !currentProfile || isSyncing) return;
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
        writeLS(pKey(pid, 'logs'), logsRes.data.map(r => ({
          date: r.log_date,
          ...(r.slot_id ? { slotId: r.slot_id } : {}),
          exercise: r.exercise_name,
          sets: r.sets || []
        })));
      }
      if (readRes.data && readRes.data.length > 0) {
        const obj = {};
        readRes.data.forEach(r => {
          obj[r.log_date] = { sleep: Number(r.sleep), stress: r.stress, energy: r.stress, doms: r.doms, score: r.score };
        });
        writeLS(pKey(pid, 'readiness'), obj);
      }
      if (bodyRes.data && bodyRes.data.length > 0) {
        writeLS(pKey(pid, 'bodyLogs'), bodyRes.data.map(b => ({
          date: b.log_date,
          weight: b.weight_kg ? Number(b.weight_kg) : null,
          kcal: b.kcal || null
        })));
      }
      if (lissRes.data && lissRes.data.length > 0) {
        writeLS(pKey(pid, 'lissLogs'), lissRes.data.map(l => ({
          date: l.log_date,
          duration: l.duration_min,
          incline: Number(l.incline),
          speed: Number(l.speed),
          distanceKm: Number(l.distance_km)
        })));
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
        let setCounts = {};
        tplRes.data.forEach(t => {
          if (t.template_id === '__swaps__') swaps = t.swaps || {};
          else if (t.template_id === '__coach_live__') setCounts = t.swaps || {};
          else tplItems[t.template_id] = t.items || [];
        });
        if (Object.keys(tplItems).length > 0) writeLS(pKey(pid, 'templateItems'), tplItems);
        if (Object.keys(swaps).length > 0) writeLS(pKey(pid, 'swaps'), swaps);
        if (Object.keys(setCounts).length > 0) setCoachSetCounts(pid, setCounts);
      }
      if (schedRes.data && schedRes.data.length > 0) {
        const weekly = readLS(pKey(pid, 'weeklySchedule'), {});
        schedRes.data.forEach(s => {
          if (s.week_start_date === null && s.active_days) writeLS(pKey(pid, 'permSchedule'), s.active_days);
          else if (s.week_start_date && s.active_days) weekly[s.week_start_date] = s.active_days;
        });
        writeLS(pKey(pid, 'weeklySchedule'), weekly);
      }

      pendingCoachUpdate = false;
      setLastCoachSyncTs(pid, Date.now());
      updateCloudUI();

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
  // 7. REALTIME -> ENCIENDE BADGE "!" ROJO + TARJETA ROJA EN MENÚ
  // ===================================================================
  function subscribeRealtime() {
    if (!sb || realtimeChannel || !currentUser) return;
    realtimeChannel = sb
      .channel('fittracker-live-sync')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'routine_templates',
        filter: `user_id=eq.${currentUser.id}`
      }, (payload) => {
        if (payload?.new?.updated_by && payload.new.updated_by !== currentUser.id) {
          triggerCoachUpdateAlert('Tu Coach modificó un ejercicio, serie o superserie. Pulsa Actualizar para cargarlo sin perder tus pesos de hoy.');
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'weekly_schedules',
        filter: `user_id=eq.${currentUser.id}`
      }, (payload) => {
        if (payload?.new?.updated_by && payload.new.updated_by !== currentUser.id) {
          triggerCoachUpdateAlert('Tu Coach actualizó los días de entrenamiento de la semana. Pulsa Actualizar para aplicar las fechas.');
        }
      })
      .subscribe();
  }

  // ===================================================================
  // 8. ANALÍTICAS ORDENADAS (FILTRO POR MÚSCULO + DESGLOSE + SERIES SEMANALES)
  // ===================================================================
  function getLast7DaysSetsByMuscle() {
    if (typeof trainingLogs === 'undefined' || typeof getMuscleForExercise !== 'function') return {};
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    const counts = {};
    trainingLogs.forEach(l => {
      if (!l || !l.date || l.date < cutoffStr) return;
      const m = getMuscleForExercise(l.exercise);
      counts[m] = (counts[m] || 0) + (Array.isArray(l.sets) ? l.sets.length : 0);
    });
    return counts;
  }

  function patchAnalytics() {
    const exBox = document.getElementById('analytics-exercise-selector-box');
    if (exBox && !document.getElementById('chart-exercise-muscle-filter')) {
      const filterWrap = document.createElement('div');
      filterWrap.className = 'relative';
      filterWrap.innerHTML = `
        <select id="chart-exercise-muscle-filter" onchange="window.FitCloud.filterExercisesByMuscle()"
          class="w-full rounded-xl px-4 py-2.5 pr-10 text-xs font-bold border border-slate-700 bg-slate-900/90 text-cyan-300 focus:border-cyan-500 outline-none appearance-none">
          <option value="ALL">Todos los músculos</option>
        </select>
        <i class="ph ph-funnel absolute right-4 top-1/2 -translate-y-1/2 text-cyan-400 pointer-events-none"></i>
      `;
      exBox.prepend(filterWrap);
    }

    if (typeof window.initAnalyticsTab === 'function' && !window.initAnalyticsTab.__ftPatched) {
      const origInit = window.initAnalyticsTab;
      window.initAnalyticsTab = function () {
        origInit.apply(this, arguments);
        syncRoleVisibility();
        const mFilter = document.getElementById('chart-exercise-muscle-filter');
        if (!mFilter || typeof trainingLogs === 'undefined') return;
        const uniqueEx = [...new Set(trainingLogs.map(l => l.exercise))];
        const byMuscle = {};
        uniqueEx.forEach(ex => {
          const m = typeof getMuscleForExercise === 'function' ? getMuscleForExercise(ex) : 'Otros';
          if (!byMuscle[m]) byMuscle[m] = [];
          byMuscle[m].push(ex);
        });
        const sortedMuscles = Object.keys(byMuscle).sort((a, b) => a.localeCompare(b));
        const prevFilter = mFilter.value || 'ALL';
        mFilter.innerHTML = `<option value="ALL">Todos los músculos (${uniqueEx.length} ejercicios)</option>` +
          sortedMuscles.map(m => `<option value="${m.replace(/"/g, '&quot;')}">${m} (${byMuscle[m].length})</option>`).join('');
        mFilter.value = sortedMuscles.includes(prevFilter) ? prevFilter : 'ALL';
        window.FitCloud.filterExercisesByMuscle(false);
      };
      window.initAnalyticsTab.__ftPatched = true;
    }

    if (typeof window.renderMuscleAnalyticsPanel === 'function' && !window.renderMuscleAnalyticsPanel.__ftPatched) {
      window.renderMuscleAnalyticsPanel = function (muscle, containerEl) {
        const mLogs = trainingLogs.filter(l => getMuscleForExercise(l.exercise) === muscle);
        const byDate = {};
        const byExercise = {};

        mLogs.forEach(l => {
          if (!byDate[l.date]) byDate[l.date] = { volume: 0, sets: 0 };
          let logVol = 0;
          let topWeight = 0;
          let topReps = 0;
          (l.sets || []).forEach(s => {
            const w = parseFloat(s.weight) || 0;
            const r = parseInt(s.reps, 10) || 0;
            logVol += (w || 1) * r;
            byDate[l.date].sets += 1;
            if (w > topWeight || (w === topWeight && r > topReps)) {
              topWeight = w;
              topReps = r;
            }
          });
          byDate[l.date].volume += logVol;

          if (!byExercise[l.exercise]) {
            byExercise[l.exercise] = { name: l.exercise, sessions: 0, totalSets: 0, lastDate: '', lastTop: '', best1RM: 0 };
          }
          const e = byExercise[l.exercise];
          e.sessions += 1;
          e.totalSets += (l.sets || []).length;
          if (!e.lastDate || l.date >= e.lastDate) {
            e.lastDate = l.date;
            e.lastTop = topWeight > 0 ? `${topWeight} kg × ${topReps}` : `${topReps} reps`;
          }
          const est1RM = topWeight > 0 ? Math.round(topWeight * (1 + topReps / 30)) : 0;
          if (est1RM > e.best1RM) e.best1RM = est1RM;
        });

        const dates = Object.keys(byDate).sort();
        const weeklyMap = getLast7DaysSetsByMuscle();
        const weeklySets = weeklyMap[muscle] || 0;
        const pctWeekly = Math.min(100, Math.round((weeklySets / 16) * 100));
        const exList = Object.values(byExercise).sort((a, b) => b.sessions - a.sessions);

        containerEl.innerHTML = `
          <div class="bg-[#131c2e] rounded-2xl p-3.5 border border-slate-800 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold text-slate-300">Series efectivas (últimos 7 días)</span>
              <span class="font-extrabold text-cyan-400">${weeklySets} / 16 series</span>
            </div>
            <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div class="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" style="width:${pctWeekly}%"></div>
            </div>
          </div>

          <div class="bg-[#0d1424] rounded-2xl p-3 border border-slate-800">
            <canvas id="tab-ex-chart" height="180"></canvas>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between px-1">
              <h4 class="text-xs font-extrabold uppercase tracking-wider text-purple-300">
                Ejercicios en ${muscle} (${exList.length})
              </h4>
              <span class="text-[10px] text-slate-400">Toca para ver gráfica</span>
            </div>
            ${exList.map(ex => `
              <button onclick="openExerciseAnalyticsModal('${ex.name.replace(/'/g, "\\'")}')"
                class="w-full text-left bg-[#131c2e] hover:bg-slate-800/90 rounded-2xl p-3.5 border border-slate-800 flex items-center justify-between gap-3 active:scale-[0.99] transition">
                <div class="min-w-0">
                  <p class="text-sm font-extrabold text-white truncate">${ex.name}</p>
                  <p class="text-[11px] text-slate-400 mt-0.5">
                    ${ex.sessions} ${ex.sessions === 1 ? 'sesión' : 'sesiones'} · Último: <span class="text-slate-200 font-semibold">${ex.lastTop}</span> (${ex.lastDate})
                  </p>
                </div>
                <div class="text-right shrink-0">
                  <span class="block text-xs font-extrabold text-emerald-400">${ex.best1RM > 0 ? ex.best1RM + ' kg' : 'BW'}</span>
                  <span class="text-[10px] text-slate-500">1RM est.</span>
                </div>
              </button>
            `).join('')}
          </div>
        `;

        const ctx = document.getElementById('tab-ex-chart').getContext('2d');
        if (typeof tabChartInstance !== 'undefined' && tabChartInstance) tabChartInstance.destroy();
        tabChartInstance = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: dates,
            datasets: [{
              label: `Volumen Total ${muscle}`,
              data: dates.map(d => Math.round(byDate[d].volume)),
              backgroundColor: 'rgba(139,92,246,0.55)',
              borderColor: '#a78bfa',
              borderWidth: 1,
              borderRadius: 8
            }]
          },
          options: {
            responsive: true,
            plugins: { legend: { labels: { color: '#cbd5e1' } } },
            scales: {
              x: { ticks: { color: '#94a3b8', font: { size: 10 } } },
              y: { ticks: { color: '#94a3b8', font: { size: 10 } } }
            }
          }
        });
      };
      window.renderMuscleAnalyticsPanel.__ftPatched = true;
    }
  }

  // ===================================================================
  // 9. ONE-HAND CONTROLS + BLOQUEO DE COMPLETADOS HOY
  // ===================================================================
  function enhanceRenderedWorkoutCard() {
    const container = document.getElementById('exercises-list');
    if (!container || typeof getCurrentDayResolved !== 'function') return;

    const { dayInfo } = getCurrentDayResolved();
    if (!dayInfo || !dayInfo.templateId) return;
    const items = getDayItemsByTemplate(viewingProfileId, dayInfo.templateId);
    if (!items || !items.length || (typeof showCompletedScreen !== 'undefined' && showCompletedScreen)) return;

    const item = items[currentExerciseIdx];
    if (!item) return;

    const isDoneToday = typeof isItemLoggedToday === 'function' && isItemLoggedToday(item);
    if (isDoneToday && !unlockedSlotsToday[item.id]) {
      const card = container.firstElementChild;
      if (card && !card.querySelector('.ft-lock-banner')) {
        const banner = document.createElement('div');
        banner.className = 'ft-lock-banner mb-3 p-3 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 flex items-center justify-between gap-2';
        banner.innerHTML = `
          <div class="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <i class="ph ph-lock-simple text-base"></i>
            <span>Completado hoy (protegido)</span>
          </div>
          <button onclick="window.FitCloud.unlockExercise('${item.id}')"
            class="px-2.5 py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold">
            Desbloquear
          </button>
        `;
        card.prepend(banner);
        card.querySelectorAll('input, select').forEach(el => { el.disabled = true; el.classList.add('opacity-60'); });
      }
      return;
    }

    const weightInputs = container.querySelectorAll('input[placeholder="kg"]');
    weightInputs.forEach((inp) => {
      if (inp.dataset.ftOneHand) return;
      inp.dataset.ftOneHand = '1';
      const oninputStr = inp.getAttribute('oninput') || '';
      const m = oninputStr.match(/updateSetData\('([^']+)',\s*(\d+)/);
      if (!m) return;
      const key = m[1];
      const sIdx = parseInt(m[2], 10);

      const rowWrap = inp.closest('.mb-2\\.5');
      if (!rowWrap || rowWrap.querySelector('.ft-onehand-bar')) return;

      const bar = document.createElement('div');
      bar.className = 'ft-onehand-bar flex items-center gap-1.5 mt-1 pl-6';
      bar.innerHTML = `
        <button type="button" onclick="window.FitCloud.nudgeWeight('${key}', ${sIdx}, -2.5)"
          class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold border border-slate-700/70 active:scale-95">-2.5</button>
        <button type="button" onclick="window.FitCloud.nudgeWeight('${key}', ${sIdx}, 2.5)"
          class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-bold border border-slate-700/70 active:scale-95">+2.5</button>
        ${sIdx > 0 ? `<button type="button" onclick="window.FitCloud.copyPrevSet('${key}', ${sIdx})"
          class="px-2 py-0.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 text-[10px] font-bold border border-blue-500/30 active:scale-95">Ant</button>` : ''}
      `;
      rowWrap.appendChild(bar);
    });
  }

  // ===================================================================
  // 10. HOOKS GLOBALES SOBRE LA APP
  // ===================================================================
  function attachAppUpgradesAndHooks() {
    if (typeof window.openCoachSyncModal === 'function' && !window.openCoachSyncModal.__ftPatched) {
      window.openCoachSyncModal = function (mode) {
        if (typeof closeConsoleDrawer === 'function') closeConsoleDrawer();
        coachSyncMode = mode;
        const title = document.getElementById('coach-sync-title');
        const desc = document.getElementById('coach-sync-desc');
        const ta = document.getElementById('coach-sync-textarea');
        const btn = document.getElementById('coach-sync-action-btn');

        title.innerText = 'Enviar Cambios de Fechas';
        desc.innerText = 'Envía tu Cambio de días por la nube hacia Ariel (y copia un respaldo compacto por si está sin señal).';
        const payload = {
          v: 2,
          type: 'dates_only',
          target: 'ariel',
          weeklySchedule: readLS(pKey('ariel', 'weeklySchedule'), {}),
          permSchedule: readLS(pKey('ariel', 'permSchedule'), null)
        };
        ta.value = 'FTD1:' + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
        ta.readOnly = true;
        btn.innerText = 'Enviar a la nube';

        const m = document.getElementById('coach-sync-modal');
        if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
      };
      window.openCoachSyncModal.__ftPatched = true;
    }

    if (typeof window.executeCoachSyncAction === 'function' && !window.executeCoachSyncAction.__ftPatched) {
      window.executeCoachSyncAction = async function () {
        const ta = document.getElementById('coach-sync-textarea');
        const pushed = await pushArielDatesToCloud();
        try { await navigator.clipboard.writeText(ta.value); } catch {}
        if (typeof closeCoachSyncModal === 'function') closeCoachSyncModal();
        notify(pushed ? '¡Fechas enviadas a Ariel por la nube!' : 'Sin señal: respaldo copiado al portapapeles');
      };
      window.executeCoachSyncAction.__ftPatched = true;
    }

    if (typeof window.switchTab === 'function' && !window.switchTab.__ftPatched) {
      const origSwitch = window.switchTab;
      window.switchTab = function (tab) {
        if (typeof currentTab !== 'undefined' && currentTab === 'workout' && tab !== 'workout') {
          lastWorkoutIdx = typeof currentExerciseIdx !== 'undefined' ? currentExerciseIdx : 0;
        }
        origSwitch.apply(this, arguments);
        if (tab === 'workout' && typeof getCurrentDayResolved === 'function') {
          const { dayInfo } = getCurrentDayResolved();
          const items = dayInfo && dayInfo.templateId ? getDayItemsByTemplate(viewingProfileId, dayInfo.templateId) : [];
          if (items.length > 0) {
            const firstPending = items.findIndex(it => !isItemLoggedToday(it));
            if (lastWorkoutIdx < items.length && !isItemLoggedToday(items[lastWorkoutIdx])) {
              currentExerciseIdx = lastWorkoutIdx;
            } else if (firstPending !== -1) {
              currentExerciseIdx = firstPending;
            } else {
              currentExerciseIdx = Math.min(lastWorkoutIdx, items.length - 1);
            }
            rerenderCurrentDay();
          }
        }
      };
      window.switchTab.__ftPatched = true;
    }

    if (typeof window.rerenderCurrentDay === 'function' && !window.rerenderCurrentDay.__ftPatched) {
      const origRender = window.rerenderCurrentDay;
      window.rerenderCurrentDay = function () {
        const res = origRender.apply(this, arguments);
        enhanceRenderedWorkoutCard();
        return res;
      };
      window.rerenderCurrentDay.__ftPatched = true;
    }

    if (typeof window.transitionExerciseStage === 'function' && !window.transitionExerciseStage.__ftPatched) {
      const origTrans = window.transitionExerciseStage;
      window.transitionExerciseStage = function () {
        const res = origTrans.apply(this, arguments);
        setTimeout(enhanceRenderedWorkoutCard, 380);
        return res;
      };
      window.transitionExerciseStage.__ftPatched = true;
    }

    if (typeof window.ensureSlotInputs === 'function' && !window.ensureSlotInputs.__ftPatched) {
      const origEnsure = window.ensureSlotInputs;
      window.ensureSlotInputs = function (slotId, exerciseName) {
        const arr = origEnsure.apply(this, arguments);
        const counts = getCoachSetCounts(viewingProfileId);
        const target = parseInt(counts[exerciseName], 10);
        if (target && target > 0 && Array.isArray(arr)) {
          while (arr.length < target) {
            const last = arr[arr.length - 1] || { weight: '', reps: '', rir: '1' };
            arr.push({ weight: last.weight, reps: '', rir: last.rir, technique: 'normal', techNote: '', done: false });
          }
        }
        return arr;
      };
      window.ensureSlotInputs.__ftPatched = true;
    }

    if (typeof window.getOverloadSuggestion === 'function' && !window.getOverloadSuggestion.__ftPatched) {
      const origOverload = window.getOverloadSuggestion;
      window.getOverloadSuggestion = function () {
        if (isDeloadActive()) {
          return { tone: 'amber', icon: 'ph-battery-medium', text: 'Modo Deload: reduce carga ~10% y trabaja a RIR 3–4' };
        }
        return origOverload.apply(this, arguments);
      };
      window.getOverloadSuggestion.__ftPatched = true;
    }

    if (typeof window.addSet === 'function' && !window.addSet.__ftPatched) {
      const origAdd = window.addSet;
      window.addSet = function (key) {
        origAdd.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'alvaro') {
          const exName = (key || '').split('::')[1];
          const len = activeExerciseInputs[key]?.length;
          if (exName && len) {
            const aCounts = getCoachSetCounts('ariel');
            aCounts[exName] = len;
            setCoachSetCounts('ariel', aCounts);
            pushArielRoutineStructureToCloud(`+1 serie en ${exName}`);
          }
        }
      };
      window.addSet.__ftPatched = true;
    }

    if (typeof window.removeSet === 'function' && !window.removeSet.__ftPatched) {
      const origRem = window.removeSet;
      window.removeSet = function (key) {
        origRem.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'alvaro') {
          const exName = (key || '').split('::')[1];
          const len = activeExerciseInputs[key]?.length;
          if (exName && len) {
            const aCounts = getCoachSetCounts('ariel');
            aCounts[exName] = len;
            setCoachSetCounts('ariel', aCounts);
            pushArielRoutineStructureToCloud(`Ajuste de series en ${exName}`);
          }
        }
      };
      window.removeSet.__ftPatched = true;
    }

    if (typeof window.changeSlotExercise === 'function' && !window.changeSlotExercise.__ftPatched) {
      const origSwap = window.changeSlotExercise;
      window.changeSlotExercise = function (slotId, newName) {
        origSwap.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'alvaro') {
          const { dayInfo } = getCurrentDayResolved();
          const items = getDayItemsByTemplate('alvaro', dayInfo.templateId);
          let baseName = null;
          items.forEach(it => {
            if (it.id === slotId) baseName = it.name;
            if (it.isSuperset && it.subExercises) {
              it.subExercises.forEach(sub => { if (sub.id === slotId) baseName = sub.name; });
            }
          });
          if (baseName) {
            const arielSlotId = findMatchingArielSlot(baseName);
            if (arielSlotId) {
              const aSwaps = readLS(pKey('ariel', 'swaps'), {});
              aSwaps[arielSlotId] = newName;
              writeLS(pKey('ariel', 'swaps'), aSwaps);
              pushArielRoutineStructureToCloud(`Cambio a ${newName}`);
            }
          }
        }
        if (currentUser && navigator.onLine) setTimeout(() => pushLocalToCloud(false), 350);
      };
      window.changeSlotExercise.__ftPatched = true;
    }

    if (typeof window.confirmCombineExercises === 'function' && !window.confirmCombineExercises.__ftPatched) {
      const origComb = window.confirmCombineExercises;
      window.confirmCombineExercises = function () {
        origComb.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'alvaro') {
          pushArielRoutineStructureToCloud('Nueva Super Serie');
        }
        if (currentUser && navigator.onLine) setTimeout(() => pushLocalToCloud(false), 350);
      };
      window.confirmCombineExercises.__ftPatched = true;
    }

    if (typeof window.saveScheduleChanges === 'function' && !window.saveScheduleChanges.__ftPatched) {
      const origSched = window.saveScheduleChanges;
      window.saveScheduleChanges = function () {
        origSched.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'alvaro') {
          const syncCb = document.getElementById('schedule-sync-ariel');
          if (!syncCb || syncCb.checked) pushArielDatesToCloud();
        }
        if (currentUser && navigator.onLine) setTimeout(() => pushLocalToCloud(false), 350);
      };
      window.saveScheduleChanges.__ftPatched = true;
    }

    ['saveSlotData', 'saveSupersetData', 'saveBodyLog', 'saveLissLog', 'saveReadiness', 'saveSetupMemo', 'resetExerciseSwap'].forEach(name => {
      if (typeof window[name] === 'function' && !window[name].__ftAutoSync) {
        const orig = window[name];
        window[name] = function () {
          const res = orig.apply(this, arguments);
          if (currentUser && navigator.onLine) setTimeout(() => pushLocalToCloud(false), 350);
          return res;
        };
        window[name].__ftAutoSync = true;
      }
    });

    ['enterApp', 'adminSwitchViewingProfile', 'updateRoleAndDrawerUI'].forEach(name => {
      if (typeof window[name] === 'function' && !window[name].__ftRoleSync) {
        const orig = window[name];
        window[name] = function () {
          const res = orig.apply(this, arguments);
          syncRoleVisibility();
          cleanAllVersionLabels();
          return res;
        };
        window[name].__ftRoleSync = true;
      }
    });

    // Chequeo silencioso al desbloquear el celular o recuperar señal
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        updateCloudUI();
        checkPendingCoachUpdatesSilently();
      }
    });
    window.addEventListener('online', () => {
      updateCloudUI();
      checkPendingCoachUpdatesSilently();
    });
    window.addEventListener('offline', () => updateCloudUI());
  }

  // ===================================================================
  // 11. AUTENTICACIÓN Y API PÚBLICA window.FitCloud
  // ===================================================================
  async function loadUserSession() {
    if (!sb) return;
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
    await loadTraineeProfile();
    updateCloudUI();
    subscribeRealtime();
    await checkPendingCoachUpdatesSilently();
  }

  function renderBetaNotesList() {
    const el = document.getElementById('beta-notes-list');
    if (!el) return;
    const notes = readLS('fittracker::betaNotes', []);
    if (!notes.length) {
      el.innerHTML = `<p class="text-slate-500 text-center py-4">Sin notas todavía.</p>`;
      return;
    }
    el.innerHTML = notes.map((n, idx) => `
      <div class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-start justify-between gap-2">
        <div>
          <span class="text-[10px] font-extrabold text-cyan-400 uppercase">[${n.cat}]</span>
          <span class="text-slate-200 ml-1">${n.text}</span>
          <span class="block text-[10px] text-slate-500 mt-0.5">${n.date}</span>
        </div>
        <button onclick="window.FitCloud.deleteBetaNote(${idx})" class="text-slate-500 hover:text-rose-400 px-1">✕</button>
      </div>
    `).join('');
  }

  window.FitCloud = {
    openModal() {
      if (typeof closeConsoleDrawer === 'function') closeConsoleDrawer();
      const m = document.getElementById('fitcloud-modal');
      if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
    },
    closeModal() {
      const m = document.getElementById('fitcloud-modal');
      if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    },
    applyCoachUpdate: applyCoachUpdateSafely,
    async login() {
      if (!sb) return;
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
      if (!sb) return;
      await sb.auth.signOut();
      if (realtimeChannel) { sb.removeChannel(realtimeChannel); realtimeChannel = null; }
      currentUser = null;
      currentProfile = null;
      traineeProfile = null;
      pendingCoachUpdate = false;
      updateCloudUI();
      notify('Sesión en la nube cerrada');
    },
    pushLocalToCloud,
    pullFromCloud,

    toggleDeload() {
      const next = !isDeloadActive();
      writeLS('fittracker::deloadMode', next);
      updateDeloadUI();
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
      notify(next ? 'Modo Deload activado (RIR 3–4)' : 'Modo Deload desactivado');
    },
    unlockExercise(slotId) {
      unlockedSlotsToday[slotId] = true;
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    },
    nudgeWeight(key, sIdx, delta) {
      if (typeof activeExerciseInputs === 'undefined' || !activeExerciseInputs[key]?.[sIdx]) return;
      const cur = parseFloat(activeExerciseInputs[key][sIdx].weight) || 0;
      const next = Math.max(0, Math.round((cur + delta) * 10) / 10);
      activeExerciseInputs[key][sIdx].weight = String(next);
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    },
    copyPrevSet(key, sIdx) {
      if (typeof activeExerciseInputs === 'undefined' || !activeExerciseInputs[key]?.[sIdx - 1]) return;
      const prev = activeExerciseInputs[key][sIdx - 1];
      activeExerciseInputs[key][sIdx].weight = prev.weight;
      activeExerciseInputs[key][sIdx].reps = prev.reps;
      activeExerciseInputs[key][sIdx].rir = prev.rir;
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
    },
    filterExercisesByMuscle(triggerRender = true) {
      const mFilter = document.getElementById('chart-exercise-muscle-filter');
      const exSelect = document.getElementById('chart-exercise-select');
      if (!mFilter || !exSelect || typeof trainingLogs === 'undefined') return;
      const chosen = mFilter.value || 'ALL';
      const uniqueEx = [...new Set(trainingLogs.map(l => l.exercise))];
      const prevEx = exSelect.value;

      const byMuscle = {};
      uniqueEx.forEach(ex => {
        const m = typeof getMuscleForExercise === 'function' ? getMuscleForExercise(ex) : 'Otros';
        if (chosen !== 'ALL' && m !== chosen) return;
        if (!byMuscle[m]) byMuscle[m] = [];
        byMuscle[m].push(ex);
      });

      exSelect.innerHTML = '';
      Object.keys(byMuscle).sort((a, b) => a.localeCompare(b)).forEach(m => {
        const og = document.createElement('optgroup');
        og.label = m;
        byMuscle[m].sort((a, b) => a.localeCompare(b)).forEach(ex => {
          const opt = document.createElement('option');
          opt.value = ex;
          opt.innerText = ex;
          og.appendChild(opt);
        });
        exSelect.appendChild(og);
      });

      if (prevEx && [...exSelect.options].some(o => o.value === prevEx)) {
        exSelect.value = prevEx;
      }
      if (triggerRender && typeof updateAnalyticsTab === 'function') updateAnalyticsTab();
    },
    openBetaModal() {
      if (typeof closeConsoleDrawer === 'function') closeConsoleDrawer();
      renderBetaNotesList();
      const m = document.getElementById('beta-notes-modal');
      if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
    },
    closeBetaModal() {
      const m = document.getElementById('beta-notes-modal');
      if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
    },
    addBetaNote() {
      const inp = document.getElementById('beta-note-input');
      const cat = document.getElementById('beta-note-cat').value;
      const text = (inp.value || '').trim();
      if (!text) return;
      const notes = readLS('fittracker::betaNotes', []);
      notes.unshift({ cat, text, date: new Date().toLocaleString('es-CL') });
      writeLS('fittracker::betaNotes', notes);
      inp.value = '';
      renderBetaNotesList();
    },
    deleteBetaNote(idx) {
      const notes = readLS('fittracker::betaNotes', []);
      notes.splice(idx, 1);
      writeLS('fittracker::betaNotes', notes);
      renderBetaNotesList();
    },
    async copyBetaNotes() {
      const notes = readLS('fittracker::betaNotes', []);
      if (!notes.length) return;
      const txt = notes.map(n => `[${n.cat}] (${n.date}) ${n.text}`).join('\n');
      try { await navigator.clipboard.writeText(txt); notify('Notas copiadas al portapapeles'); } catch {}
    },
    clearBetaNotes() {
      writeLS('fittracker::betaNotes', []);
      renderBetaNotesList();
    }
  };

  function startFitCloud() {
    cleanAllVersionLabels();
    injectModalsOnly();
    injectDrawerAndHeaderUpgrades();
    patchAnalytics();
    attachAppUpgradesAndHooks();
    loadUserSession();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startFitCloud);
  } else {
    startFitCloud();
  }
})();
