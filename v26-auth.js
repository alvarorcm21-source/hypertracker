/* =====================================================================
   FITTRACKER NEXUS AUTH — v2.6.1 (Fase 3C)
   1. Reemplaza selector manual Álvaro/Ariel y PIN 030693 por Login/SignUp real
   2. Botón de ojo (ver/ocultar contraseña) en todos los campos de clave
   3. Recuperación de contraseña completa (correo + pantalla de nueva clave)
   4. Usa Supabase Auth con correo, contraseña y "Recordar sesión"
   5. Carga directa por rol (coach / trainee) conservando 100% del historial
   6. Sincroniza athlete_profile (Copiloto) con public.profiles en Supabase
===================================================================== */
(function () {
  'use strict';

  const AUTH_VERSION = 'v2.6.1';
  window.FITTRACKER_VERSION = AUTH_VERSION;

  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';
  const SESSION_KEY = 'fittracker_v1_session';
  const REMEMBER_PREF_KEY = 'fittracker::auth::remember';
  const SESSION_ALIVE_KEY = 'fittracker::auth::tab_alive';

  const hasSupabase = Boolean(window.supabase && window.supabase.createClient);
  const sb = hasSupabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  let authMode = 'login'; // 'login' | 'signup' | 'forgot' | 'reset'
  let isRecoveryFlow =
    window.location.hash.includes('type=recovery') ||
    window.location.search.includes('type=recovery');

  // Si el usuario desmarcó "Recordar sesión" y cerró el navegador, limpia sesión al reabrir
  function enforceRememberPreferenceSync() {
    if (isRecoveryFlow) return;
    const remember = localStorage.getItem(REMEMBER_PREF_KEY);
    if (remember === 'false' && !sessionStorage.getItem(SESSION_ALIVE_KEY)) {
      localStorage.removeItem(SESSION_KEY);
      Object.keys(localStorage).forEach(k => {
        if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
          localStorage.removeItem(k);
        }
      });
    }
  }

  function hasStoredSupabaseToken() {
    return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
  }

  enforceRememberPreferenceSync();
  if (!hasStoredSupabaseToken() || isRecoveryFlow) {
    localStorage.removeItem(SESSION_KEY);
  }

  // ---------------- HELPERS ----------------
  function notify(msg, isError = false) {
    if (typeof window.showToast === 'function') window.showToast(msg, isError);
    else alert(msg);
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

  function resolveAppProfile(user, prof) {
    const role = String(prof?.role || 'trainee').toLowerCase();
    const fullName = String(prof?.full_name || user?.user_metadata?.full_name || user?.email || 'Atleta').trim();
    const lowerName = fullName.toLowerCase();

    if (role === 'coach' || role === 'superadmin' || role === 'admin') {
      return { pid: 'alvaro', isAdmin: true, fullName, role: 'coach' };
    }
    if (lowerName.includes('ariel') || role === 'trainee') {
      return { pid: 'ariel', isAdmin: false, fullName, role: 'trainee' };
    }
    return { pid: 'ariel', isAdmin: false, fullName, role: 'trainee' };
  }

  // ---------------- SINCRONIZACIÓN DE athlete_profile EN SUPABASE ----------------
  async function syncAthleteProfileFromCloud(userId, pid, profRow) {
    if (!profRow || !profRow.athlete_profile || typeof profRow.athlete_profile !== 'object') return;
    const keys = Object.keys(profRow.athlete_profile);
    if (keys.length === 0) return;
    const localKey = pKey(pid, 'athleteProfile');
    const localProf = readLS(localKey, {});
    writeLS(localKey, { ...localProf, ...profRow.athlete_profile });
  }

  async function pushAthleteProfileToCloud(pid) {
    if (!sb || !navigator.onLine) return;
    try {
      const { data } = await sb.auth.getSession();
      const user = data?.session?.user;
      if (!user) return;
      const localProf = readLS(pKey(pid, 'athleteProfile'), null);
      if (!localProf || typeof localProf !== 'object') return;
      await sb.from('profiles').update({ athlete_profile: localProf }).eq('id', user.id);
    } catch (err) {
      console.warn('[FitTracker Auth] No se pudo respaldar athlete_profile:', err);
    }
  }

  // ---------------- VER / OCULTAR CONTRASEÑA ----------------
  window.ftNexusTogglePass = function (inputId, iconId) {
    const inp = document.getElementById(inputId);
    const icon = document.getElementById(iconId);
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    if (icon) {
      icon.className = show ? 'ph ph-eye-slash text-lg' : 'ph ph-eye text-lg';
    }
  };

  // ---------------- INTERFAZ NEXUS AUTH (REEMPLAZA #user-select-screen) ----------------
  function renderNexusAuthScreen() {
    const screen = document.getElementById('user-select-screen');
    if (!screen) return;

    const pinModal = document.getElementById('pin-modal');
    if (pinModal) {
      pinModal.classList.add('hidden');
      pinModal.classList.remove('flex');
    }

    screen.innerHTML = `
      <div class="w-full max-w-md space-y-5 fade-in">
        <div class="text-center space-y-2">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600/25 to-purple-600/25 border border-cyan-500/35 flex items-center justify-center overflow-hidden shadow-lg shadow-cyan-950/40">
            <img src="./icon-192x192.png" alt="FitTracker" class="w-full h-full object-cover"
              onerror="this.style.display='none'; this.nextElementSibling.classList.remove('hidden');">
            <i class="ph-fill ph-barbell text-3xl text-cyan-400 hidden"></i>
          </div>
          <h2 class="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">FitTracker</h2>
          <p id="nexus-subtitle" class="text-xs sm:text-sm text-slate-400">
            Inicia sesión con tu cuenta para cargar tu rutina y progreso.
          </p>
        </div>

        <div class="bg-[#0f172a] border border-slate-800 rounded-3xl p-5 shadow-2xl space-y-4">
          <!-- Selector Login / Registro -->
          <div id="nexus-tabs" class="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-800">
            <button type="button" id="nexus-tab-login" onclick="ftNexusSetMode('login')"
              class="py-2 rounded-xl text-xs font-extrabold transition bg-blue-600 text-white shadow">
              Iniciar sesión
            </button>
            <button type="button" id="nexus-tab-signup" onclick="ftNexusSetMode('signup')"
              class="py-2 rounded-xl text-xs font-extrabold transition text-slate-400 hover:text-white">
              Crear cuenta
            </button>
          </div>

          <form id="nexus-auth-form" onsubmit="ftNexusSubmit(event)" class="space-y-3">
            <!-- Nombre (solo Sign Up) -->
            <div id="nexus-name-wrap" class="hidden">
              <label class="text-[11px] font-semibold text-slate-400 block mb-1">Nombre completo</label>
              <input id="nexus-fullname" type="text" autocomplete="name" placeholder="Ej. Álvaro / Ariel"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500">
            </div>

            <!-- Correo (Login, Sign Up, Forgot) -->
            <div id="nexus-email-wrap">
              <label class="text-[11px] font-semibold text-slate-400 block mb-1">Correo electrónico</label>
              <input id="nexus-email" type="email" required autocomplete="email" placeholder="tu@correo.com"
                class="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500">
            </div>

            <!-- Contraseña (Login y Sign Up) -->
            <div id="nexus-pass-wrap">
              <div class="flex items-center justify-between mb-1">
                <label class="text-[11px] font-semibold text-slate-400">Contraseña</label>
                <button type="button" id="nexus-forgot-link" onclick="ftNexusSetMode('forgot')"
                  class="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 transition">
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <div class="relative">
                <input id="nexus-password" type="password" required minlength="6" autocomplete="current-password" placeholder="••••••••"
                  class="w-full pl-3.5 pr-11 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500">
                <button type="button" onclick="ftNexusTogglePass('nexus-password', 'nexus-pass-eye')"
                  aria-label="Mostrar u ocultar contraseña"
                  class="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-white flex items-center justify-center transition">
                  <i id="nexus-pass-eye" class="ph ph-eye text-lg"></i>
                </button>
              </div>
            </div>

            <!-- Nueva contraseña (solo modo Reset tras abrir enlace del correo) -->
            <div id="nexus-reset-wrap" class="hidden space-y-3">
              <div>
                <label class="text-[11px] font-semibold text-slate-400 block mb-1">Nueva contraseña</label>
                <div class="relative">
                  <input id="nexus-new-password" type="password" minlength="6" autocomplete="new-password" placeholder="Mínimo 6 caracteres"
                    class="w-full pl-3.5 pr-11 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500">
                  <button type="button" onclick="ftNexusTogglePass('nexus-new-password', 'nexus-new-eye')"
                    aria-label="Mostrar u ocultar nueva contraseña"
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-white flex items-center justify-center transition">
                    <i id="nexus-new-eye" class="ph ph-eye text-lg"></i>
                  </button>
                </div>
              </div>
              <div>
                <label class="text-[11px] font-semibold text-slate-400 block mb-1">Confirmar nueva contraseña</label>
                <div class="relative">
                  <input id="nexus-confirm-password" type="password" minlength="6" autocomplete="new-password" placeholder="Repite tu contraseña"
                    class="w-full pl-3.5 pr-11 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500">
                  <button type="button" onclick="ftNexusTogglePass('nexus-confirm-password', 'nexus-confirm-eye')"
                    aria-label="Mostrar u ocultar confirmación"
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-white flex items-center justify-center transition">
                    <i id="nexus-confirm-eye" class="ph ph-eye text-lg"></i>
                  </button>
                </div>
              </div>
            </div>

            <!-- Recordar sesión -->
            <label id="nexus-remember-wrap" class="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
              <input id="nexus-remember" type="checkbox" checked class="w-4 h-4 accent-cyan-500 rounded">
              <span class="text-xs text-slate-300">Recordar sesión en este dispositivo</span>
            </label>

            <p id="nexus-error" class="hidden text-xs text-rose-300 bg-rose-500/15 border border-rose-500/35 rounded-xl px-3 py-2"></p>
            <p id="nexus-ok" class="hidden text-xs text-emerald-300 bg-emerald-500/15 border border-emerald-500/35 rounded-xl px-3 py-2"></p>

            <button id="nexus-submit-btn" type="submit"
              class="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-sm font-extrabold shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-2">
              <i class="ph ph-sign-in text-base"></i> Entrar a FitTracker
            </button>

            <button type="button" id="nexus-back-login" onclick="ftNexusSetMode('login')"
              class="hidden w-full py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 text-xs font-bold transition">
              ← Volver a Iniciar sesión
            </button>
          </form>
        </div>

        <p class="text-center text-[11px] text-slate-500">
          FitTracker ${AUTH_VERSION} · Nexus Auth · Sincronizado con Supabase
        </p>
      </div>
    `;
  }

  window.ftNexusSetMode = function (mode) {
    authMode = ['login', 'signup', 'forgot', 'reset'].includes(mode) ? mode : 'login';

    const tabs = document.getElementById('nexus-tabs');
    const tabLogin = document.getElementById('nexus-tab-login');
    const tabSignup = document.getElementById('nexus-tab-signup');
    const nameWrap = document.getElementById('nexus-name-wrap');
    const emailWrap = document.getElementById('nexus-email-wrap');
    const passWrap = document.getElementById('nexus-pass-wrap');
    const resetWrap = document.getElementById('nexus-reset-wrap');
    const rememberWrap = document.getElementById('nexus-remember-wrap');
    const forgotLink = document.getElementById('nexus-forgot-link');
    const backBtn = document.getElementById('nexus-back-login');
    const submitBtn = document.getElementById('nexus-submit-btn');
    const sub = document.getElementById('nexus-subtitle');

    const emailInp = document.getElementById('nexus-email');
    const passInp = document.getElementById('nexus-password');
    const newPassInp = document.getElementById('nexus-new-password');
    const confPassInp = document.getElementById('nexus-confirm-password');

    const errEl = document.getElementById('nexus-error');
    const okEl = document.getElementById('nexus-ok');
    if (errEl) errEl.classList.add('hidden');
    if (okEl) okEl.classList.add('hidden');

    // Reset visibilidad y requeridos
    if (tabs) tabs.classList.toggle('hidden', authMode === 'forgot' || authMode === 'reset');
    if (nameWrap) nameWrap.classList.toggle('hidden', authMode !== 'signup');
    if (emailWrap) emailWrap.classList.toggle('hidden', authMode === 'reset');
    if (passWrap) passWrap.classList.toggle('hidden', authMode === 'forgot' || authMode === 'reset');
    if (resetWrap) resetWrap.classList.toggle('hidden', authMode !== 'reset');
    if (rememberWrap) rememberWrap.classList.toggle('hidden', authMode === 'forgot' || authMode === 'reset');
    if (forgotLink) forgotLink.classList.toggle('hidden', authMode !== 'login');
    if (backBtn) backBtn.classList.toggle('hidden', authMode !== 'forgot' && authMode !== 'reset');

    if (emailInp) emailInp.required = authMode !== 'reset';
    if (passInp) passInp.required = authMode === 'login' || authMode === 'signup';
    if (newPassInp) newPassInp.required = authMode === 'reset';
    if (confPassInp) confPassInp.required = authMode === 'reset';

    if (authMode === 'signup') {
      tabSignup.className = 'py-2 rounded-xl text-xs font-extrabold transition bg-emerald-600 text-white shadow';
      tabLogin.className = 'py-2 rounded-xl text-xs font-extrabold transition text-slate-400 hover:text-white';
      if (passInp) passInp.setAttribute('autocomplete', 'new-password');
      submitBtn.className = 'w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white text-sm font-extrabold shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-2';
      submitBtn.innerHTML = '<i class="ph ph-user-plus text-base"></i> Crear cuenta nueva';
      if (sub) sub.textContent = 'Crea tu cuenta personal para guardar tus entrenamientos en la nube.';
    } else if (authMode === 'forgot') {
      submitBtn.className = 'w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-sm font-extrabold shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-2';
      submitBtn.innerHTML = '<i class="ph ph-envelope-simple text-base"></i> Enviar enlace de recuperación';
      if (sub) sub.textContent = 'Ingresa tu correo y te enviaremos un enlace para crear una nueva contraseña.';
    } else if (authMode === 'reset') {
      submitBtn.className = 'w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-500 hover:from-emerald-500 hover:to-cyan-400 text-white text-sm font-extrabold shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-2';
      submitBtn.innerHTML = '<i class="ph ph-lock-key-open text-base"></i> Guardar nueva contraseña';
      if (sub) sub.textContent = 'Define tu nueva contraseña para volver a entrar a FitTracker.';
    } else {
      tabLogin.className = 'py-2 rounded-xl text-xs font-extrabold transition bg-blue-600 text-white shadow';
      tabSignup.className = 'py-2 rounded-xl text-xs font-extrabold transition text-slate-400 hover:text-white';
      if (passInp) passInp.setAttribute('autocomplete', 'current-password');
      submitBtn.className = 'w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-sm font-extrabold shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-2';
      submitBtn.innerHTML = '<i class="ph ph-sign-in text-base"></i> Entrar a FitTracker';
      if (sub) sub.textContent = 'Inicia sesión con tu cuenta para cargar tu rutina y progreso.';
    }
  };

  async function enterFromSupabaseSession(session, isFreshLogin = false) {
    if (!session || !session.user) return false;
    const user = session.user;
    let profRow = null;

    if (sb && navigator.onLine) {
      const { data } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
      profRow = data;

      if (!profRow) {
        const fallbackName = String(user.user_metadata?.full_name || user.email?.split('@')[0] || 'Atleta').trim();
        const { data: created } = await sb.from('profiles').upsert({
          id: user.id,
          full_name: fallbackName,
          role: 'trainee',
          athlete_profile: {}
        }).select().maybeSingle();
        profRow = created || { id: user.id, full_name: fallbackName, role: 'trainee' };
      }
    } else {
      const cached = readLS(SESSION_KEY, null);
      if (cached && cached.userId) {
        profRow = {
          full_name: cached.fullName || (cached.userId === 'alvaro' ? 'Álvaro' : 'Ariel'),
          role: cached.isAdminVerified ? 'coach' : 'trainee'
        };
      }
    }

    const mapped = resolveAppProfile(user, profRow);

    if (profRow) {
      await syncAthleteProfileFromCloud(user.id, mapped.pid, profRow);
    }

    writeLS(SESSION_KEY, {
      userId: mapped.pid,
      isAdminVerified: mapped.isAdmin,
      fullName: mapped.fullName,
      email: user.email,
      authUid: user.id
    });
    sessionStorage.setItem(SESSION_ALIVE_KEY, '1');

    if (typeof window.enterApp === 'function') {
      window.enterApp(mapped.pid, mapped.isAdmin);
    }

    if (isFreshLogin) {
      notify(`¡Bienvenido, ${mapped.fullName}!`);
      const localLogs = readLS(pKey(mapped.pid, 'logs'), []);
      if (localLogs.length === 0 && window.FitCloud && typeof window.FitCloud.pullFromCloud === 'function') {
        window.FitCloud.pullFromCloud(true);
      }
    }
    return true;
  }

  window.ftNexusSubmit = async function (event) {
    event.preventDefault();
    if (!sb) {
      notify('No se pudo conectar con Supabase. Revisa tu conexión.', true);
      return;
    }

    const email = (document.getElementById('nexus-email')?.value || '').trim();
    const password = document.getElementById('nexus-password')?.value || '';
    const fullName = (document.getElementById('nexus-fullname')?.value || '').trim();
    const newPass = document.getElementById('nexus-new-password')?.value || '';
    const confPass = document.getElementById('nexus-confirm-password')?.value || '';
    const remember = Boolean(document.getElementById('nexus-remember')?.checked);

    const errEl = document.getElementById('nexus-error');
    const okEl = document.getElementById('nexus-ok');
    const btn = document.getElementById('nexus-submit-btn');

    errEl.classList.add('hidden');
    okEl.classList.add('hidden');

    btn.disabled = true;
    const prevHtml = btn.innerHTML;
    btn.innerHTML = '<i class="ph ph-spinner-gap animate-spin text-base"></i> Procesando...';

    try {
      if (authMode === 'forgot') {
        if (!email) throw new Error('Escribe el correo con el que te registraste.');
        const redirectTo = `${window.location.origin}${window.location.pathname}`;
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        okEl.textContent = `¡Listo! Revisa tu correo (${email}) y abre el enlace de recuperación. Revisa también Spam/Promociones.`;
        okEl.classList.remove('hidden');
      } else if (authMode === 'reset') {
        if (newPass.length < 6) throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
        if (newPass !== confPass) throw new Error('Las contraseñas no coinciden.');
        const { data, error } = await sb.auth.updateUser({ password: newPass });
        if (error) throw error;

        isRecoveryFlow = false;
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', window.location.pathname);
        }
        notify('¡Contraseña actualizada con éxito!');
        const sessRes = await sb.auth.getSession();
        if (sessRes?.data?.session) {
          await enterFromSupabaseSession(sessRes.data.session, true);
        } else {
          window.ftNexusSetMode('login');
          okEl.textContent = 'Contraseña actualizada. Ya puedes iniciar sesión.';
          okEl.classList.remove('hidden');
        }
      } else if (authMode === 'signup') {
        if (!email || !password) throw new Error('Completa tu correo y contraseña.');
        if (!fullName) throw new Error('Escribe tu nombre para crear tu perfil.');
        localStorage.setItem(REMEMBER_PREF_KEY, remember ? 'true' : 'false');
        sessionStorage.setItem(SESSION_ALIVE_KEY, '1');

        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } }
        });
        if (error) throw error;

        if (data?.session) {
          await enterFromSupabaseSession(data.session, true);
        } else {
          okEl.textContent = 'Cuenta creada. Revisa tu correo para confirmarla y luego inicia sesión.';
          okEl.classList.remove('hidden');
          window.ftNexusSetMode('login');
        }
      } else {
        if (!email || !password) throw new Error('Completa tu correo y contraseña.');
        localStorage.setItem(REMEMBER_PREF_KEY, remember ? 'true' : 'false');
        sessionStorage.setItem(SESSION_ALIVE_KEY, '1');

        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await enterFromSupabaseSession(data.session, true);
      }
    } catch (err) {
      const msg = String(err?.message || 'No se pudo completar la operación.');
      if (msg.includes('Invalid login credentials')) {
        errEl.textContent = 'Correo o contraseña incorrectos.';
      } else if (msg.toLowerCase().includes('rate limit')) {
        errEl.textContent = 'Demasiados intentos seguidos. Espera 1 minuto antes de volver a enviar el correo.';
      } else {
        errEl.textContent = msg;
      }
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  };

  // ---------------- HOOKS DE CIERRE DE SESIÓN Y COPILOTO ----------------
  function hookAuthLifecycle() {
    const origLogout = window.logoutToUserSelect;
    window.logoutToUserSelect = async function () {
      if (typeof window.closeConsoleDrawer === 'function') window.closeConsoleDrawer();
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_ALIVE_KEY);
      if (sb) {
        try { await sb.auth.signOut(); } catch {}
      }
      if (window.FitCloud && typeof window.FitCloud.logout === 'function') {
        try { await window.FitCloud.logout(); } catch {}
      }
      if (typeof origLogout === 'function') {
        origLogout.apply(this, arguments);
      } else if (typeof window.showUserSelectScreen === 'function') {
        window.showUserSelectScreen();
      }
      renderNexusAuthScreen();
      window.ftNexusSetMode('login');
    };

    window.openPinModal = function () {
      if (typeof window.showUserSelectScreen === 'function') window.showUserSelectScreen();
    };

    const origSaveCopilot = window.ftSaveCopilotProfile;
    if (typeof origSaveCopilot === 'function' && !origSaveCopilot.__ftAuthHooked) {
      window.ftSaveCopilotProfile = function () {
        const res = origSaveCopilot.apply(this, arguments);
        const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';
        pushAthleteProfileToCloud(pid);
        return res;
      };
      window.ftSaveCopilotProfile.__ftAuthHooked = true;
    }

    const verEl = document.getElementById('fittracker-real-version');
    if (verEl) {
      verEl.textContent = `FitTracker ${AUTH_VERSION} · Nexus Auth`;
    }
  }

  async function bootNexusAuth() {
    renderNexusAuthScreen();
    hookAuthLifecycle();

    if (!sb) return;

    // Escucha el evento cuando el usuario vuelve desde el enlace de recuperación del correo
    sb.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        isRecoveryFlow = true;
        if (typeof window.showUserSelectScreen === 'function') {
          window.showUserSelectScreen();
        }
        window.ftNexusSetMode('reset');
      }
    });

    if (isRecoveryFlow) {
      if (typeof window.showUserSelectScreen === 'function') {
        window.showUserSelectScreen();
      }
      window.ftNexusSetMode('reset');
      return;
    }

    try {
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) {
        await enterFromSupabaseSession(data.session, false);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch (err) {
      console.warn('[FitTracker Auth] Error revisando sesión:', err);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootNexusAuth);
  } else {
    bootNexusAuth();
  }
})();