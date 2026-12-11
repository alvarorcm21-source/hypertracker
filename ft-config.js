/* =====================================================================
   FITTRACKER CORE CONFIG — v3.0.0
   1. Fuente única de versión global (v3.0.0)
   2. Cliente único de Supabase compartido por todos los módulos
===================================================================== */
(function () {
  'use strict';

  const VERSION = 'v3.0.0';
  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';

  window.FT_SUPABASE_URL = SUPABASE_URL;
  window.FT_SUPABASE_KEY = SUPABASE_KEY;

  // Bloquea sobrescrituras de módulos legacy sin lanzar errores en strict mode
  Object.defineProperty(window, 'FITTRACKER_VERSION', {
    get() { return VERSION; },
    set() {},
    configurable: true
  });

  // Unifica todas las llamadas a supabase.createClient en una sola instancia
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    const origCreateClient = window.supabase.createClient.bind(window.supabase);
    let sharedClient = null;

    window.supabase.createClient = function (url, key, options) {
      if (url === SUPABASE_URL && sharedClient) {
        return sharedClient;
      }
      const client = origCreateClient(url, key, options);
      if (url === SUPABASE_URL) {
        sharedClient = client;
      }
      return client;
    };

    window.ftSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  function syncVersionBadge() {
    const el = document.getElementById('fittracker-real-version');
    if (el) el.textContent = `FitTracker ${VERSION}`;
  }

  document.addEventListener('DOMContentLoaded', () => {
    syncVersionBadge();
    setTimeout(syncVersionBadge, 600);
  });

  console.log(`[FitTracker] Core Config ${VERSION} inicializado (Supabase singleton ON)`);
})();