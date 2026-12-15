/* =====================================================================
   FITTRACKER PROGRESO 360° — v2.7.1 (Fase 4)
   1. Habilita pestaña Peso & Kcal (Progreso 360°) para Álvaro y Ariel
   2. Promedio móvil semanal (7 días) + Gráfica Peso Diario vs Tendencia
   3. Compresión WebP en cliente (~150 KB) + Storage privado en Supabase
   4. Comparador Antes vs. Después con enlaces firmados + botón Eliminar foto
   5. Triangulación 360° (Fuerza + Peso + Fotos · 5 Escenarios)
===================================================================== */
(function () {
  'use strict';

  const P360_VERSION = 'v2.7.1';
  window.FITTRACKER_VERSION = P360_VERSION;

  const SUPABASE_URL = 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';
  const PHOTO_BUCKET = 'progress-photos';

  const hasSupabase = Boolean(window.supabase && window.supabase.createClient);
  const sb = hasSupabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

  let weightTrendChart = null;
  const signedUrlCache = {}; // { path: { url, exp } }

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

  function getToday() {
    if (typeof window.getTodayStr === 'function') return window.getTodayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getBodyLogs() {
    if (typeof bodyLogs !== 'undefined' && Array.isArray(bodyLogs)) return bodyLogs;
    return readLS(pKey(getPid(), 'bodyLogs'), []);
  }

  function getPhotoIndex(pid = getPid()) {
    return readLS(pKey(pid, 'progressPhotos'), []);
  }

  function savePhotoIndex(pid, list) {
    const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
    writeLS(pKey(pid, 'progressPhotos'), sorted);
    return sorted;
  }

  function getMondayOfDate(ymd) {
    const d = new Date(`${ymd}T00:00:00`);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  // ---------------- 1. HABILITAR PESTAÑA PESO & KCAL PARA TODOS ----------------
  function enableBodyTabForAll() {
    if (typeof USER_PROFILES !== 'undefined' && USER_PROFILES) {
      Object.keys(USER_PROFILES).forEach(k => {
        if (USER_PROFILES[k]) USER_PROFILES[k].hasBodyTab = true;
      });
    }
    const tabBtn = document.getElementById('tab-body');
    if (tabBtn) {
      tabBtn.classList.remove('hidden');
      tabBtn.classList.add('flex');
    }
  }

  // ---------------- 2. PROMEDIO MÓVIL SEMANAL Y TENDENCIA ----------------
  function computeWeightMetrics(logs) {
    const valid = [...logs]
      .filter(b => b && b.date && Number.isFinite(parseFloat(b.weight)) && parseFloat(b.weight) > 20)
      .map(b => ({ date: b.date, weight: parseFloat(b.weight), kcal: parseInt(b.kcal, 10) || 0 }))
      .sort((a, b) => a.date.localeCompare(b.date));

    if (!valid.length) {
      return { valid: [], trendSeries: [], weeklyBuckets: [], currentWeekAvg: null, prevWeekAvg: null, weekDeltaKg: null, weekDeltaPct: null, weighInsThisWeek: 0 };
    }

    const trendSeries = valid.map(entry => {
      const targetTs = new Date(`${entry.date}T00:00:00`).getTime();
      const windowVals = valid.filter(v => {
        const diffDays = (targetTs - new Date(`${v.date}T00:00:00`).getTime()) / 86400000;
        return diffDays >= 0 && diffDays < 7;
      });
      const avg = windowVals.reduce((s, x) => s + x.weight, 0) / windowVals.length;
      return { date: entry.date, weight: entry.weight, trend: Math.round(avg * 100) / 100 };
    });

    const byWeek = {};
    valid.forEach(v => {
      const wk = getMondayOfDate(v.date);
      if (!byWeek[wk]) byWeek[wk] = [];
      byWeek[wk].push(v.weight);
    });

    const weeklyBuckets = Object.keys(byWeek)
      .sort()
      .map(wk => {
        const arr = byWeek[wk];
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        return { week: wk, count: arr.length, avg: Math.round(avg * 100) / 100 };
      });

    const cur = weeklyBuckets[weeklyBuckets.length - 1] || null;
    const prev = weeklyBuckets.length >= 2 ? weeklyBuckets[weeklyBuckets.length - 2] : null;
    const weekDeltaKg = cur && prev ? Math.round((cur.avg - prev.avg) * 100) / 100 : null;
    const weekDeltaPct = cur && prev && prev.avg > 0 ? Math.round(((cur.avg - prev.avg) / prev.avg) * 1000) / 10 : null;

    return {
      valid,
      trendSeries,
      weeklyBuckets,
      currentWeekAvg: cur ? cur.avg : null,
      prevWeekAvg: prev ? prev.avg : null,
      weekDeltaKg,
      weekDeltaPct,
      weighInsThisWeek: cur ? cur.count : 0
    };
  }

  // ---------------- 3. TENDENCIA DE FUERZA (1RM COMPUESTOS) ----------------
  function computeStrengthTrend() {
    const logs = typeof trainingLogs !== 'undefined' && Array.isArray(trainingLogs) ? trainingLogs : [];
    if (logs.length < 2) return { dir: 'flat', label: 'Sin suficientes datos', deltaPct: 0 };

    const byEx = {};
    logs.forEach(l => {
      if (!l || !l.exercise || !Array.isArray(l.sets)) return;
      let best = 0;
      l.sets.forEach(s => {
        const w = parseFloat(s.weight) || 0;
        const r = s.unilateral
          ? Math.min(parseInt(s.repsR, 10) || 0, parseInt(s.repsL, 10) || 0)
          : (parseInt(s.reps, 10) || 0);
        if (w > 0 && r > 0) {
          const e1rm = r === 1 ? w : w * (1 + r / 30);
          if (e1rm > best) best = e1rm;
        }
      });
      if (best > 0) {
        if (!byEx[l.exercise]) byEx[l.exercise] = [];
        byEx[l.exercise].push({ date: l.date, e1rm: best });
      }
    });

    const deltas = [];
    Object.values(byEx).forEach(arr => {
      if (arr.length < 2) return;
      arr.sort((a, b) => a.date.localeCompare(b.date));
      const recent = arr.slice(-4);
      const first = recent[0].e1rm;
      const last = recent[recent.length - 1].e1rm;
      if (first > 0) deltas.push(((last - first) / first) * 100);
    });

    if (!deltas.length) return { dir: 'flat', label: 'Estable (0%)', deltaPct: 0 };
    const avgPct = Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10) / 10;

    if (avgPct >= 1.5) return { dir: 'up', label: `Subiendo (+${avgPct}%)`, deltaPct: avgPct };
    if (avgPct <= -1.5) return { dir: 'down', label: `Bajando (${avgPct}%)`, deltaPct: avgPct };
    return { dir: 'flat', label: `Estable (${avgPct >= 0 ? '+' : ''}${avgPct}%)`, deltaPct: avgPct };
  }

  // ---------------- 4. COMPRESIÓN WEBP (~150 KB) + SUPABASE STORAGE ----------------
  function compressImageToWebP(file, maxDim = 1080, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Formato de imagen inválido.'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);

          canvas.toBlob(
            blob => {
              if (!blob) return reject(new Error('No se pudo comprimir a WebP.'));
              resolve(blob);
            },
            'image/webp',
            quality
          );
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function getSignedPhotoUrl(path) {
    if (!path) return '';
    if (path.startsWith('data:') || path.startsWith('http')) return path;
    const now = Date.now();
    if (signedUrlCache[path] && signedUrlCache[path].exp > now) {
      return signedUrlCache[path].url;
    }
    if (!sb || !navigator.onLine) return '';
    try {
      const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrl(path, 3600);
      if (error || !data?.signedUrl) return '';
      signedUrlCache[path] = { url: data.signedUrl, exp: now + 3500 * 1000 };
      return data.signedUrl;
    } catch {
      return '';
    }
  }

  async function syncPhotosFromStorage() {
    if (!sb || !navigator.onLine) return;
    try {
      const { data: sess } = await sb.auth.getSession();
      const uid = sess?.session?.user?.id;
      if (!uid) return;

      const { data: files, error } = await sb.storage.from(PHOTO_BUCKET).list(uid, {
        limit: 100,
        sortBy: { column: 'name', order: 'desc' }
      });
      if (error || !Array.isArray(files)) return;

      const pid = getPid();
      const cloudList = [];

      files.forEach(f => {
        if (!f.name || !f.name.endsWith('.webp')) return;
        const m = f.name.match(/^(\d{4}-\d{2}-\d{2})_([a-z]+)\.webp$/i);
        const date = m ? m[1] : getToday();
        const pose = m ? m[2] : 'front';
        cloudList.push({ date, pose, path: `${uid}/${f.name}` });
      });

      savePhotoIndex(pid, cloudList);
    } catch (err) {
      console.warn('[Progreso 360] Error listando fotos privadas:', err);
    }
  }

  window.ftP360UploadPhoto = async function () {
    const fileInput = document.getElementById('p360-photo-file');
    const poseSel = document.getElementById('p360-photo-pose');
    const dateInput = document.getElementById('p360-photo-date');
    const btn = document.getElementById('p360-upload-btn');

    const file = fileInput?.files?.[0];
    if (!file) {
      notify('Selecciona una foto primero', true);
      return;
    }

    const pose = poseSel?.value || 'front';
    const dateStr = dateInput?.value || getToday();
    const pid = getPid();

    btn.disabled = true;
    const prevHtml = btn.innerHTML;
    btn.innerHTML = '<i class="ph ph-spinner-gap animate-spin"></i> Comprimiendo WebP...';

    try {
      const webpBlob = await compressImageToWebP(file, 1080, 0.78);
      const kb = Math.round(webpBlob.size / 1024);

      if (!sb || !navigator.onLine) {
        throw new Error('Necesitas conexión e iniciar sesión para subir fotos privadas a la nube.');
      }

      const { data: sess } = await sb.auth.getSession();
      const uid = sess?.session?.user?.id;
      if (!uid) throw new Error('Inicia sesión en tu cuenta para subir fotos.');

      const storagePath = `${uid}/${dateStr}_${pose}.webp`;
      const { error: upErr } = await sb.storage
        .from(PHOTO_BUCKET)
        .upload(storagePath, webpBlob, { contentType: 'image/webp', upsert: true });

      if (upErr) throw upErr;

      delete signedUrlCache[storagePath];
      const list = getPhotoIndex(pid).filter(p => p.path !== storagePath);
      list.push({ date: dateStr, pose, path: storagePath, kb });
      savePhotoIndex(pid, list);

      const curLogs = getBodyLogs();
      const existingLog = curLogs.find(b => b.date === dateStr);
      if (existingLog) {
        existingLog.photoUrl = storagePath;
        writeLS(pKey(pid, 'bodyLogs'), curLogs);
      }

      if (fileInput) fileInput.value = '';
      notify(`Foto guardada en privado (${kb} KB WebP)`);
      await renderPhotoComparator();
    } catch (err) {
      notify(err?.message || 'Error al subir foto', true);
    } finally {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  };

  window.ftP360DeletePhoto = async function (selectId) {
    const sel = document.getElementById(selectId);
    const path = sel?.value;
    if (!path) return;

    const label = sel.options[sel.selectedIndex]?.text || 'esta foto';
    if (!window.confirm(`¿Eliminar definitivamente ${label} de tu nube privada?`)) return;

    const pid = getPid();
    try {
      if (sb && navigator.onLine) {
        const { error } = await sb.storage.from(PHOTO_BUCKET).remove([path]);
        if (error) throw error;
      }
      delete signedUrlCache[path];

      const nextList = getPhotoIndex(pid).filter(p => p.path !== path);
      savePhotoIndex(pid, nextList);

      const curLogs = getBodyLogs();
      let touched = false;
      curLogs.forEach(b => {
        if (b && b.photoUrl === path) {
          b.photoUrl = null;
          touched = true;
        }
      });
      if (touched) writeLS(pKey(pid, 'bodyLogs'), curLogs);

      notify('Foto eliminada de forma permanente');
      await renderPhotoComparator();
    } catch (err) {
      notify(err?.message || 'No se pudo eliminar la foto', true);
    }
  };

  window.ftP360RefreshCompare = async function () {
    const selA = document.getElementById('p360-compare-a');
    const selB = document.getElementById('p360-compare-b');
    const imgA = document.getElementById('p360-img-a');
    const imgB = document.getElementById('p360-img-b');
    const capA = document.getElementById('p360-cap-a');
    const capB = document.getElementById('p360-cap-b');
    if (!selA || !selB || !imgA || !imgB) return;

    const pathA = selA.value;
    const pathB = selB.value;

    const [urlA, urlB] = await Promise.all([getSignedPhotoUrl(pathA), getSignedPhotoUrl(pathB)]);

    if (urlA) {
      imgA.src = urlA;
      imgA.classList.remove('hidden');
      if (capA) capA.textContent = selA.options[selA.selectedIndex]?.text || '';
    } else {
      imgA.classList.add('hidden');
    }

    if (urlB) {
      imgB.src = urlB;
      imgB.classList.remove('hidden');
      if (capB) capB.textContent = selB.options[selB.selectedIndex]?.text || '';
    } else {
      imgB.classList.add('hidden');
    }
  };

  async function renderPhotoComparator() {
    const wrap = document.getElementById('p360-compare-wrap');
    if (!wrap) return;

    const photos = getPhotoIndex(getPid());
    if (!photos.length) {
      wrap.innerHTML = `
        <p class="text-xs text-slate-500 text-center py-4">
          Aún no tienes fotos privadas guardadas. Sube tu primera foto (Frente, Perfil o Espalda) con la misma luz y distancia.
        </p>
      `;
      return;
    }

    const poseLabel = { front: 'Frente', side: 'Perfil', back: 'Espalda' };
    const options = photos.map(p =>
      `<option value="${escAttr(p.path)}">${escHtml(p.date)} · ${escHtml(poseLabel[p.pose] || p.pose)}</option>`
    ).join('');

    wrap.innerHTML = `
      <div class="grid grid-cols-2 gap-2.5">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-1">
            <label class="text-[10px] font-bold uppercase text-slate-400">Antes (Foto A)</label>
            <button type="button" onclick="ftP360DeletePhoto('p360-compare-a')" title="Eliminar Foto A"
              class="px-1.5 py-0.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[10px] font-bold flex items-center gap-1 transition">
              <i class="ph ph-trash"></i> Borrar
            </button>
          </div>
          <select id="p360-compare-a" onchange="ftP360RefreshCompare()"
            class="w-full text-[11px] font-semibold rounded-xl px-2.5 py-2 bg-slate-900 border border-slate-700 text-white outline-none">
            ${options}
          </select>
          <div class="aspect-[3/4] rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
            <img id="p360-img-a" class="w-full h-full object-cover hidden" alt="Antes">
          </div>
          <p id="p360-cap-a" class="text-[10px] text-center text-slate-400 truncate"></p>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-1">
            <label class="text-[10px] font-bold uppercase text-slate-400">Después (Foto B)</label>
            <button type="button" onclick="ftP360DeletePhoto('p360-compare-b')" title="Eliminar Foto B"
              class="px-1.5 py-0.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-[10px] font-bold flex items-center gap-1 transition">
              <i class="ph ph-trash"></i> Borrar
            </button>
          </div>
          <select id="p360-compare-b" onchange="ftP360RefreshCompare()"
            class="w-full text-[11px] font-semibold rounded-xl px-2.5 py-2 bg-slate-900 border border-slate-700 text-white outline-none">
            ${options}
          </select>
          <div class="aspect-[3/4] rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
            <img id="p360-img-b" class="w-full h-full object-cover hidden" alt="Después">
          </div>
          <p id="p360-cap-b" class="text-[10px] text-center text-slate-400 truncate"></p>
        </div>
      </div>
    `;

    const selA = document.getElementById('p360-compare-a');
    const selB = document.getElementById('p360-compare-b');
    if (selA && photos.length > 1) selA.selectedIndex = photos.length - 1;
    if (selB) selB.selectedIndex = 0;

    await window.ftP360RefreshCompare();
  }

  // ---------------- 5. TRIANGULACIÓN 360° (5 ESCENARIOS) ----------------
  function diagnoseScenario(strengthDir, weekDeltaPct, visualChoice) {
    if (visualChoice === 'leaner_less_muscle' || (strengthDir === 'down' && weekDeltaPct !== null && weekDeltaPct <= -1.0)) {
      return {
        tone: 'rose',
        title: 'Escenario 5 · Posible pérdida de músculo',
        text: 'Tu peso baja demasiado rápido o la fuerza está cayendo. Reduce el déficit calórico (~200–300 kcal más al día), sube proteína y revisa tu descanso.'
      };
    }
    if (visualChoice === 'bigger_less_lean' || (strengthDir === 'up' && weekDeltaPct !== null && weekDeltaPct >= 0.7)) {
      return {
        tone: 'amber',
        title: 'Escenario 4 · Volumen algo rápido (exceso de grasa)',
        text: 'Estás ganando fuerza, pero el peso sube más rápido de lo ideal. Recorta ligeramente el superávit (~150–250 kcal) para construir músculo más limpio.'
      };
    }
    if (visualChoice === 'leaner_more_muscular' || (strengthDir === 'up' && (weekDeltaPct === null || Math.abs(weekDeltaPct) <= 0.25))) {
      return {
        tone: 'emerald',
        title: 'Escenario 3 · Recomposición corporal real',
        text: 'Tu peso se mantiene estable mientras sube tu fuerza y mejoras visualmente: estás perdiendo grasa y ganando músculo al mismo tiempo. Mantén el plan.'
      };
    }
    if (visualChoice === 'leaner' || (weekDeltaPct !== null && weekDeltaPct < -0.25 && strengthDir !== 'down')) {
      return {
        tone: 'cyan',
        title: 'Escenario 2 · Definición efectiva (grasa ↓, músculo estable)',
        text: 'Estás bajando peso a buen ritmo sin perder fuerza. Tu déficit y estímulo de entrenamiento están bien calibrados.'
      };
    }
    return {
      tone: 'emerald',
      title: 'Escenario 1 · Hipertrofia limpia (Fuerza ↑, Peso controlado)',
      text: 'Estás construyendo masa muscular con mínima ganancia de grasa. Sigue empujando tu progresión semana a semana.'
    };
  }

  window.ftP360UpdateTriangulation = function () {
    const sel = document.getElementById('p360-visual-select');
    const out = document.getElementById('p360-triangulation-out');
    if (!sel || !out) return;

    const pid = getPid();
    writeLS(pKey(pid, 'p360VisualEval'), sel.value);

    const wMetrics = computeWeightMetrics(getBodyLogs());
    const sTrend = computeStrengthTrend();
    const diag = diagnoseScenario(sTrend.dir, wMetrics.weekDeltaPct, sel.value);

    const toneCls = {
      emerald: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200',
      cyan: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200',
      amber: 'bg-amber-500/15 border-amber-500/40 text-amber-200',
      rose: 'bg-rose-500/15 border-rose-500/40 text-rose-200'
    }[diag.tone] || 'bg-slate-900 border-slate-700 text-slate-200';

    const weightLabel = wMetrics.weekDeltaKg !== null
      ? `${wMetrics.weekDeltaKg > 0 ? '+' : ''}${wMetrics.weekDeltaKg} kg (${wMetrics.weekDeltaPct > 0 ? '+' : ''}${wMetrics.weekDeltaPct}%/sem)`
      : 'Registra al menos 2 semanas';

    out.innerHTML = `
      <div class="grid grid-cols-2 gap-2 mb-2.5 text-[11px]">
        <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
          <span class="text-slate-400 block text-[10px]">Tendencia Fuerza (1RM)</span>
          <strong class="text-white">${escHtml(sTrend.label)}</strong>
        </div>
        <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
          <span class="text-slate-400 block text-[10px]">Ritmo Peso Semanal</span>
          <strong class="text-white">${escHtml(weightLabel)}</strong>
        </div>
      </div>
      <div class="p-3 rounded-2xl border ${toneCls} space-y-1">
        <p class="text-xs font-extrabold">${escHtml(diag.title)}</p>
        <p class="text-[11px] leading-snug opacity-90">${escHtml(diag.text)}</p>
      </div>
    `;
  };

  // ---------------- 6. RENDER DEL PANEL PROGRESO 360° EN #view-body ----------------
  function renderWeightTrendChart(trendSeries) {
    const canvas = document.getElementById('p360-weight-chart');
    if (!canvas || typeof Chart === 'undefined') return;

    if (weightTrendChart) {
      weightTrendChart.destroy();
      weightTrendChart = null;
    }

    if (!trendSeries.length) return;
    const recent = trendSeries.slice(-30);

    weightTrendChart = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: recent.map(p => p.date.slice(5)),
        datasets: [
          {
            label: 'Peso diario (kg)',
            data: recent.map(p => p.weight),
            borderColor: 'rgba(250, 204, 21, 0.75)',
            backgroundColor: 'rgba(250, 204, 21, 0.12)',
            borderWidth: 1.5,
            pointRadius: 2.5,
            tension: 0.25
          },
          {
            label: 'Tendencia móvil 7d (kg)',
            data: recent.map(p => p.trend),
            borderColor: '#34d399',
            borderWidth: 2.5,
            borderDash: [5, 4],
            pointRadius: 0,
            tension: 0.35
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#cbd5e1', font: { size: 11 } } }
        },
        scales: {
          x: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
          y: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: 'rgba(148,163,184,0.08)' } }
        }
      }
    });
  }

  async function renderProgress360Section() {
    const bodyView = document.getElementById('view-body');
    if (!bodyView) return;

    let section = document.getElementById('ft-progress360-container');
    if (!section) {
      section = document.createElement('div');
      section.id = 'ft-progress360-container';
      section.className = 'space-y-4 mt-4';
      bodyView.appendChild(section);
    }

    const wMetrics = computeWeightMetrics(getBodyLogs());
    const savedVisual = readLS(pKey(getPid(), 'p360VisualEval'), 'more_muscular');

    const deltaTxt = wMetrics.weekDeltaKg !== null
      ? `${wMetrics.weekDeltaKg > 0 ? '+' : ''}${wMetrics.weekDeltaKg} kg (${wMetrics.weekDeltaPct > 0 ? '+' : ''}${wMetrics.weekDeltaPct}%)`
      : '--';

    section.innerHTML = `
      <!-- A. PROMEDIO MÓVIL SEMANAL + GRÁFICA -->
      <div class="bg-[#131c2e] rounded-3xl p-4 border border-emerald-500/30 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Progreso 360° · Tendencia Real</span>
            <h3 class="text-sm font-extrabold text-white">Promedio Móvil Semanal</h3>
          </div>
          <span class="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300">
            ${wMetrics.weighInsThisWeek}/7 pesajes esta sem
          </span>
        </div>

        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="p-2.5 rounded-2xl bg-slate-900/90 border border-slate-800">
            <span class="text-[10px] text-slate-400 block">Prom. Semana</span>
            <strong class="text-sm text-emerald-300">${wMetrics.currentWeekAvg !== null ? wMetrics.currentWeekAvg + ' kg' : '--'}</strong>
          </div>
          <div class="p-2.5 rounded-2xl bg-slate-900/90 border border-slate-800">
            <span class="text-[10px] text-slate-400 block">Sem. Anterior</span>
            <strong class="text-sm text-white">${wMetrics.prevWeekAvg !== null ? wMetrics.prevWeekAvg + ' kg' : '--'}</strong>
          </div>
          <div class="p-2.5 rounded-2xl bg-slate-900/90 border border-slate-800">
            <span class="text-[10px] text-slate-400 block">Cambio Sem.</span>
            <strong class="text-xs text-cyan-300">${escHtml(deltaTxt)}</strong>
          </div>
        </div>

        ${wMetrics.trendSeries.length >= 2
          ? `<div class="h-48 bg-slate-950/70 rounded-2xl p-2.5 border border-slate-800/80"><canvas id="p360-weight-chart"></canvas></div>`
          : `<p class="text-xs text-slate-500 text-center py-3">Registra al menos 2 pesajes en días distintos para ver tu línea de tendencia móvil.</p>`}
      </div>

      <!-- B. TRIANGULACIÓN 360° (FUERZA + PESO + FOTOS) -->
      <div class="bg-[#131c2e] rounded-3xl p-4 border border-cyan-500/30 space-y-3">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-cyan-400">Diagnóstico Científico</span>
          <h3 class="text-sm font-extrabold text-white">Triangulación 360° (Fuerza + Peso + Fotos)</h3>
        </div>
        <div>
          <label class="text-[11px] font-semibold text-slate-400 block mb-1">¿Qué ves al comparar tus fotos recientes?</label>
          <select id="p360-visual-select" onchange="ftP360UpdateTriangulation()"
            class="w-full text-xs font-semibold rounded-xl px-3 py-2.5 bg-slate-900 border border-slate-700 text-white outline-none focus:border-cyan-500">
            <option value="more_muscular" ${savedVisual === 'more_muscular' ? 'selected' : ''}>Me veo más musculoso (volumen limpio)</option>
            <option value="leaner" ${savedVisual === 'leaner' ? 'selected' : ''}>Me veo más definido manteniendo músculo</option>
            <option value="leaner_more_muscular" ${savedVisual === 'leaner_more_muscular' ? 'selected' : ''}>Me veo más definido y más musculoso</option>
            <option value="bigger_less_lean" ${savedVisual === 'bigger_less_lean' ? 'selected' : ''}>Me veo más grande pero bastante menos definido</option>
            <option value="leaner_less_muscle" ${savedVisual === 'leaner_less_muscle' ? 'selected' : ''}>Me veo más definido pero con menos músculo</option>
          </select>
        </div>
        <div id="p360-triangulation-out"></div>
      </div>

      <!-- C. COMPARADOR PRIVADO DE FOTOS (WEBP EN SUPABASE STORAGE) -->
      <div class="bg-[#131c2e] rounded-3xl p-4 border border-purple-500/30 space-y-3">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-purple-400">Storage Privado · WebP ~150 KB</span>
          <h3 class="text-sm font-extrabold text-white">Fotos de Progreso (Antes / Después)</h3>
          <p class="text-[11px] text-slate-400 mt-0.5">Tip: usa siempre la misma luz frontal, mismo fondo y cuerpo completo (Frente, Perfil, Espalda).</p>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="text-[10px] text-slate-400 block mb-1">Fecha</label>
            <input id="p360-photo-date" type="date" value="${escAttr(getToday())}"
              class="w-full text-xs font-semibold rounded-xl px-2.5 py-2 bg-slate-900 border border-slate-700 text-white outline-none">
          </div>
          <div>
            <label class="text-[10px] text-slate-400 block mb-1">Ángulo / Pose</label>
            <select id="p360-photo-pose"
              class="w-full text-xs font-semibold rounded-xl px-2.5 py-2 bg-slate-900 border border-slate-700 text-white outline-none">
              <option value="front">Frente</option>
              <option value="side">Perfil</option>
              <option value="back">Espalda</option>
            </select>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row gap-2">
          <input id="p360-photo-file" type="file" accept="image/*"
            class="flex-1 text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-slate-800 file:text-purple-300 hover:file:bg-slate-700">
          <button id="p360-upload-btn" type="button" onclick="ftP360UploadPhoto()"
            class="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold shadow active:scale-95 transition flex items-center justify-center gap-1.5">
            <i class="ph ph-cloud-arrow-up text-base"></i> Subir foto privada
          </button>
        </div>

        <div id="p360-compare-wrap" class="pt-2 border-t border-slate-800/80"></div>
      </div>
    `;

    renderWeightTrendChart(wMetrics.trendSeries);
    window.ftP360UpdateTriangulation();
    await syncPhotosFromStorage();
    await renderPhotoComparator();
  }

  // ---------------- HOOKS DE CICLO DE VIDA ----------------
  function hookProgress360() {
    enableBodyTabForAll();

    const origInitBody = window.initBodyTab;
    if (typeof origInitBody === 'function' && !origInitBody.__ftP360Hooked) {
      window.initBodyTab = function () {
        const res = origInitBody.apply(this, arguments);
        renderProgress360Section();
        return res;
      };
      window.initBodyTab.__ftP360Hooked = true;
    }

    const origRenderBody = window.renderBodyStats;
    if (typeof origRenderBody === 'function' && !origRenderBody.__ftP360Hooked) {
      window.renderBodyStats = function () {
        const res = origRenderBody.apply(this, arguments);
        renderProgress360Section();
        return res;
      };
      window.renderBodyStats.__ftP360Hooked = true;
    }

    ['enterApp', 'adminSwitchViewingProfile', 'updateHeaderAndTabsForProfile'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftP360TabHooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        enableBodyTabForAll();
        const verEl = document.getElementById('fittracker-real-version');
        if (verEl) verEl.textContent = `FitTracker ${window.FITTRACKER_VERSION || P360_VERSION} · Progreso 360°`
        return res;
      };
      window[fnName].__ftP360TabHooked = true;
    });
  }

  function init() {
    hookProgress360();
    console.log(`[FitTracker] Progreso 360° ${P360_VERSION} activo`);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();