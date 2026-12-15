/* =====================================================================
   FITTRACKER PROGRESO 360° — v3.4.1 (Clean Bento UI)
   1. Promedio Móvil Semanal (7 días) + Gráfica Chart.js en fondo claro
   2. Triangulación 360° (1RM estimado + Ritmo Peso + Evaluación Visual)
   3. Comparador Privado de Fotos (Supabase Storage · WebP ~150 KB)
   4. Fix layout Clean Bento en Fotos de Progreso (sin desbordes)
===================================================================== */
(function () {
  'use strict';

  const SUPABASE_URL = window.FT_SUPABASE_URL || 'https://ljshdeexouqbartlrumx.supabase.co';
  const SUPABASE_KEY = window.FT_SUPABASE_KEY || 'sb_publishable_mKFA1FH6TKLm4vUgDrI94Q_wrtw98XC';
  const BUCKET_NAME = 'progress-photos';

  const sb = window.ftSupabase || window.FT_SUPABASE || (
    window.supabase && window.supabase.createClient
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
      : null
  );

  let movingAvgChart = null;
  let cachedPhotos = [];
  let pendingDeletePhotoId = null;

  // ---------------- HELPERS SEGUROS ----------------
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
    else console.warn('[Progreso 360]', msg);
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

  function getTodayStrLocal() {
    if (typeof window.getTodayStr === 'function') return window.getTodayStr();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatShortDate(ymd) {
    if (!ymd) return '--';
    const [y, m, d] = String(ymd).split('-');
    return d && m ? `${d}/${m}` : ymd;
  }

  function formatFullDate(ymd) {
    if (!ymd) return '--';
    const [y, m, d] = String(ymd).split('-');
    return d && m && y ? `${d}/${m}/${y}` : ymd;
  }

  // ---------------- CÁLCULOS DE PESO Y PROMEDIO MÓVIL ----------------
  function getWeightSeries() {
    const pid = getPid();
    const rawLogs = readLS(pKey(pid, 'bodyLogs'), []);
    const arr = Array.isArray(rawLogs) ? rawLogs : [];
    const byDate = {};

    arr.forEach(entry => {
      if (!entry || !entry.date) return;
      const w = parseFloat(entry.weight);
      if (!isNaN(w) && w > 20 && w < 350) {
        byDate[entry.date] = w;
      }
    });

    const dates = Object.keys(byDate).sort();
    return dates.map((date, idx) => {
      const slice = dates.slice(Math.max(0, idx - 6), idx + 1);
      const sum = slice.reduce((acc, d) => acc + byDate[d], 0);
      return {
        date,
        weight: byDate[date],
        avg7: Number((sum / slice.length).toFixed(2))
      };
    });
  }

  function getWeeklyWeightStats(series) {
    const today = new Date(`${getTodayStrLocal()}T12:00:00`);
    const msDay = 86400000;
    const thisWeek = [];
    const prevWeek = [];

    series.forEach(pt => {
      const d = new Date(`${pt.date}T12:00:00`);
      const diffDays = Math.floor((today - d) / msDay);
      if (diffDays >= 0 && diffDays < 7) thisWeek.push(pt.weight);
      else if (diffDays >= 7 && diffDays < 14) prevWeek.push(pt.weight);
    });

    const avgThis = thisWeek.length
      ? Number((thisWeek.reduce((a, b) => a + b, 0) / thisWeek.length).toFixed(2))
      : null;
    const avgPrev = prevWeek.length
      ? Number((prevWeek.reduce((a, b) => a + b, 0) / prevWeek.length).toFixed(2))
      : null;
    const delta = (avgThis !== null && avgPrev !== null)
      ? Number((avgThis - avgPrev).toFixed(2))
      : null;

    return {
      countThisWeek: thisWeek.length,
      avgThis,
      avgPrev,
      delta
    };
  }

  // ---------------- CÁLCULO DE TENDENCIA 1RM ----------------
  function getStrengthTrend1RM() {
    const pid = getPid();
    const logs = readLS(pKey(pid, 'logs'), []);
    if (!Array.isArray(logs) || logs.length < 4) {
      return { pct: null, label: 'Sin datos suficientes', dir: 'flat' };
    }

    const byExercise = {};
    logs.forEach(log => {
      if (!log || !log.exercise || !log.date || !Array.isArray(log.sets)) return;
      let best1RM = 0;
      log.sets.forEach(s => {
        const w = parseFloat(s.weight) || 0;
        const r = parseInt(s.reps, 10) || 0;
        if (w > 0 && r > 0 && r <= 20) {
          const est = w * (1 + r / 30);
          if (est > best1RM) best1RM = est;
        }
      });
      if (best1RM > 0) {
        if (!byExercise[log.exercise]) byExercise[log.exercise] = [];
        byExercise[log.exercise].push({ date: log.date, rm: best1RM });
      }
    });

    const deltas = [];
    Object.values(byExercise).forEach(list => {
      if (list.length < 2) return;
      list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const recent = list.slice(-4);
      const first = recent[0].rm;
      const last = recent[recent.length - 1].rm;
      if (first > 0) {
        deltas.push(((last - first) / first) * 100);
      }
    });

    if (!deltas.length) {
      return { pct: null, label: 'Sin datos suficientes', dir: 'flat' };
    }

    const avgPct = Number((deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(1));
    if (avgPct >= 1.5) return { pct: avgPct, label: `Subiendo (+${avgPct}%)`, dir: 'up' };
    if (avgPct <= -1.5) return { pct: avgPct, label: `Bajando (${avgPct}%)`, dir: 'down' };
    return { pct: avgPct, label: `Estable (${avgPct >= 0 ? '+' : ''}${avgPct}%)`, dir: 'flat' };
  }

  // ---------------- DIAGNÓSTICO TRIANGULACIÓN 360° ----------------
  function buildTriangulationDiagnosis(visualChoice, strength, weightStats) {
    const wDir = weightStats.delta === null
      ? 'flat'
      : (weightStats.delta >= 0.2 ? 'up' : (weightStats.delta <= -0.2 ? 'down' : 'flat'));

    if (visualChoice === 'leaner' && strength.dir !== 'down') {
      return {
        tone: 'emerald',
        title: 'Escenario 1 · Definición limpia y óptima',
        text: 'Te ves más definido manteniendo o subiendo tu fuerza: estás perdiendo grasa y preservando masa muscular. Mantén tu déficit actual.'
      };
    }
    if (visualChoice === 'muscular' && wDir === 'up' && strength.dir === 'up') {
      return {
        tone: 'blue',
        title: 'Escenario 2 · Volumen limpio eficiente',
        text: 'Peso, fuerza y aspecto muscular avanzan en sintonía. Sigue con este superávit controlado (+0.2 a +0.4 kg/semana).'
      };
    }
    if ((visualChoice === 'muscular' || visualChoice === 'leaner') && wDir === 'flat' && strength.dir === 'up') {
      return {
        tone: 'emerald',
        title: 'Escenario 3 · Recomposición corporal real',
        text: 'Tu peso se mantiene estable mientras sube tu fuerza y mejoras visualmente: estás perdiendo grasa y ganando músculo al mismo tiempo. Mantén el plan.'
      };
    }
    if (visualChoice === 'softer' && wDir === 'up') {
      return {
        tone: 'amber',
        title: 'Escenario 4 · Superávit algo rápido',
        text: 'El peso sube más rápido que la ganancia magra. Recorta ~150–200 kcal diarias o suma 2,000 pasos al día para limpiar el ritmo.'
      };
    }
    if (strength.dir === 'down' && wDir === 'down') {
      return {
        tone: 'rose',
        title: 'Escenario 5 · Fatiga o déficit muy agresivo',
        text: 'Peso y fuerza caen a la vez. Revisa sueño, proteína diaria (1.8–2.2 g/kg) y considera subir +150 kcal o activar 1 semana de Deload.'
      };
    }
    return {
      tone: 'slate',
      title: 'Fase de consolidación y lectura',
      text: 'Sigue registrando tu peso 4–7 veces por semana y tus series principales para afinar el diagnóstico en los próximos 14 días.'
    };
  }

  // ---------------- COMPRESIÓN WEBP Y STORAGE PRIVADO ----------------
  function compressImageToWebP(file, maxWidth = 1080, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Archivo de imagen inválido'));
        img.onload = () => {
          const scale = img.width > maxWidth ? (maxWidth / img.width) : 1;
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob(
            blob => {
              if (blob) resolve(blob);
              else reject(new Error('No se pudo comprimir a WebP'));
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

  async function getAuthUserId() {
    if (!sb) return null;
    try {
      const { data } = await sb.auth.getSession();
      return data?.session?.user?.id || null;
    } catch {
      return null;
    }
  }

  async function fetchPrivatePhotos() {
    const uid = await getAuthUserId();
    if (!sb || !uid) {
      cachedPhotos = [];
      return [];
    }
    try {
      const { data, error } = await sb.storage.from(BUCKET_NAME).list(uid, {
        limit: 100,
        sortBy: { column: 'name', order: 'desc' }
      });
      if (error || !Array.isArray(data)) {
        cachedPhotos = [];
        return [];
      }
      cachedPhotos = data
        .filter(f => f && f.name && !f.name.startsWith('.'))
        .map(f => {
          const parts = f.name.replace(/\.webp$/i, '').split('__');
          return {
            id: `${uid}/${f.name}`,
            name: f.name,
            date: parts[0] || '',
            pose: parts[1] || 'Frente'
          };
        })
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return cachedPhotos;
    } catch {
      cachedPhotos = [];
      return [];
    }
  }

  async function getSignedPhotoUrl(path) {
    if (!sb || !path) return null;
    try {
      const { data, error } = await sb.storage.from(BUCKET_NAME).createSignedUrl(path, 3600);
      if (error) return null;
      return data?.signedUrl || null;
    } catch {
      return null;
    }
  }

  // ---------------- ACCIONES GLOBALES ----------------
  window.ftP360UpdateTriangulation = function (val) {
    const pid = getPid();
    writeLS(pKey(pid, 'p360Visual'), val);
    renderTriangulationBox();
  };

  window.ftP360UploadPhoto = async function () {
    const fileInp = document.getElementById('p360-photo-file');
    const dateInp = document.getElementById('p360-photo-date');
    const poseInp = document.getElementById('p360-photo-pose');
    const btn = document.getElementById('p360-upload-btn');

    const file = fileInp?.files?.[0];
    if (!file) {
      notify('Selecciona primero una foto de tu galería', true);
      return;
    }
    const uid = await getAuthUserId();
    if (!sb || !uid) {
      notify('Inicia sesión con tu cuenta para guardar fotos privadas en la nube', true);
      return;
    }

    const prevHtml = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="ph ph-spinner-gap animate-spin text-sm"></i> Comprimiendo WebP...';
    }

    try {
      const webpBlob = await compressImageToWebP(file);
      const photoDate = dateInp?.value || getTodayStrLocal();
      const pose = (poseInp?.value || 'Frente').replace(/[^a-zA-Z0-9_-]/g, '');
      const filePath = `${uid}/${photoDate}__${pose}__${Date.now()}.webp`;

      const { error } = await sb.storage.from(BUCKET_NAME).upload(filePath, webpBlob, {
        contentType: 'image/webp',
        upsert: false
      });
      if (error) throw error;

      if (fileInp) fileInp.value = '';
      notify('Foto privada guardada en WebP');
      await fetchPrivatePhotos();
      renderPhotosSection();
    } catch (err) {
      notify(err?.message || 'No se pudo subir la foto', true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = prevHtml;
      }
    }
  };

  window.ftP360RefreshCompare = async function () {
    const selA = document.getElementById('p360-select-a');
    const selB = document.getElementById('p360-select-b');
    const imgA = document.getElementById('p360-img-a');
    const imgB = document.getElementById('p360-img-b');
    const loadA = document.getElementById('p360-load-a');
    const loadB = document.getElementById('p360-load-b');

    const pathA = selA?.value || '';
    const pathB = selB?.value || '';

    if (loadA) loadA.classList.remove('hidden');
    if (loadB) loadB.classList.remove('hidden');

    const [urlA, urlB] = await Promise.all([
      pathA ? getSignedPhotoUrl(pathA) : Promise.resolve(null),
      pathB ? getSignedPhotoUrl(pathB) : Promise.resolve(null)
    ]);

    if (imgA) {
      if (urlA) {
        imgA.src = urlA;
        imgA.classList.remove('hidden');
      } else {
        imgA.classList.add('hidden');
      }
    }
    if (imgB) {
      if (urlB) {
        imgB.src = urlB;
        imgB.classList.remove('hidden');
      } else {
        imgB.classList.add('hidden');
      }
    }

    if (loadA) loadA.classList.add('hidden');
    if (loadB) loadB.classList.add('hidden');
  };

  window.ftP360DeletePhoto = function (slot) {
    const sel = document.getElementById(slot === 'a' ? 'p360-select-a' : 'p360-select-b');
    if (!sel || !sel.value) return;
    pendingDeletePhotoId = sel.value;
    ensureDeleteModal();
    const modal = document.getElementById('p360-delete-modal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  };

  window.ftP360CloseDeleteModal = function () {
    pendingDeletePhotoId = null;
    const modal = document.getElementById('p360-delete-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.ftP360ConfirmDelete = async function () {
    if (!sb || !pendingDeletePhotoId) {
      window.ftP360CloseDeleteModal();
      return;
    }
    try {
      const { error } = await sb.storage.from(BUCKET_NAME).remove([pendingDeletePhotoId]);
      if (error) throw error;
      notify('Foto eliminada del almacenamiento privado');
      window.ftP360CloseDeleteModal();
      await fetchPrivatePhotos();
      renderPhotosSection();
    } catch (err) {
      notify(err?.message || 'No se pudo eliminar la foto', true);
    }
  };

  // ---------------- MODAL CLEAN BENTO PARA BORRAR FOTO ----------------
  function ensureDeleteModal() {
    if (document.getElementById('p360-delete-modal')) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = `
      <div id="p360-delete-modal" data-ui-style="clean-bento" class="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[95] hidden items-end sm:items-center justify-center p-4">
        <div class="bg-white w-full max-w-sm rounded-3xl p-5 border border-[#E2E8F0] shadow-2xl space-y-4">
          <div class="flex items-center justify-between">
            <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">Storage Privado</span>
            <button type="button" onclick="ftP360CloseDeleteModal()" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center">
              <i class="ph ph-x font-bold"></i>
            </button>
          </div>
          <div>
            <h4 class="text-base font-extrabold text-slate-900">¿Eliminar esta foto?</h4>
            <p class="text-xs text-slate-500 mt-1 leading-relaxed">Se borrará permanentemente de tu carpeta privada en Supabase. Esta acción no se puede deshacer.</p>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="ftP360CloseDeleteModal()" class="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">Cancelar</button>
            <button type="button" onclick="ftP360ConfirmDelete()" class="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold">Sí, eliminar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
  }

  // ---------------- RENDER DE LAS 3 CAJAS CLEAN BENTO ----------------
  function renderMovingAverageChart(series) {
    const canvas = document.getElementById('p360-weight-chart');
    if (!canvas || typeof Chart === 'undefined') return;

    if (movingAvgChart) {
      movingAvgChart.destroy();
      movingAvgChart = null;
    }

    const recent = series.slice(-28);
    const ctx = canvas.getContext('2d');
    movingAvgChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: recent.map(p => formatShortDate(p.date)),
        datasets: [
          {
            label: 'Peso diario (kg)',
            data: recent.map(p => p.weight),
            borderColor: '#3B82F6',
            backgroundColor: 'rgba(59, 130, 246, 0.10)',
            borderWidth: 2,
            pointRadius: 3,
            pointBackgroundColor: '#3B82F6',
            tension: 0.3,
            fill: false
          },
          {
            label: 'Promedio móvil 7d',
            data: recent.map(p => p.avg7),
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.12)',
            borderWidth: 2.5,
            borderDash: [5, 4],
            pointRadius: 0,
            tension: 0.35,
            fill: true
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              color: '#475569',
              font: { size: 11, weight: '600' },
              boxWidth: 12,
              usePointStyle: true
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748B', font: { size: 10 } }
          },
          y: {
            grid: { color: '#E2E8F0' },
            ticks: { color: '#64748B', font: { size: 10 } }
          }
        }
      }
    });
  }

  function renderTriangulationBox() {
    const box = document.getElementById('p360-triangulation-body');
    if (!box) return;

    const pid = getPid();
    const series = getWeightSeries();
    const stats = getWeeklyWeightStats(series);
    const strength = getStrengthTrend1RM();
    const visual = readLS(pKey(pid, 'p360Visual'), 'same');
    const diag = buildTriangulationDiagnosis(visual, strength, stats);

    const toneMap = {
      emerald: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      blue: 'bg-blue-50 border-blue-200 text-blue-900',
      amber: 'bg-amber-50 border-amber-200 text-amber-900',
      rose: 'bg-rose-50 border-rose-200 text-rose-900',
      slate: 'bg-slate-50 border-slate-200 text-slate-800'
    };
    const dotMap = {
      emerald: 'bg-emerald-500',
      blue: 'bg-blue-500',
      amber: 'bg-amber-500',
      rose: 'bg-rose-500',
      slate: 'bg-slate-400'
    };

    const weightTrendTxt = stats.delta === null
      ? 'Registra al menos 2 semanas'
      : `${stats.delta > 0 ? '+' : ''}${stats.delta} kg/sem`;

    box.innerHTML = `
      <div class="space-y-3">
        <div>
          <label for="p360-visual-select" class="text-[11px] font-bold text-slate-600 block mb-1.5">¿Qué ves al comparar tus fotos recientes?</label>
          <select id="p360-visual-select" onchange="ftP360UpdateTriangulation(this.value)"
            class="w-full text-xs font-semibold rounded-2xl px-3 py-2.5 bg-[#F8FAFC] border border-[#CBD5E1] text-slate-800 outline-none focus:border-blue-500">
            <option value="same" ${visual === 'same' ? 'selected' : ''}>Me veo similar / sin cambios claros</option>
            <option value="leaner" ${visual === 'leaner' ? 'selected' : ''}>Me veo más definido / menos grasa</option>
            <option value="muscular" ${visual === 'muscular' ? 'selected' : ''}>Me veo más musculoso (volumen limpio)</option>
            <option value="softer" ${visual === 'softer' ? 'selected' : ''}>Me veo algo más tapado / retenido</option>
          </select>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div class="p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span class="text-[10px] font-semibold text-slate-500 block">Tendencia Fuerza (1RM)</span>
            <span class="text-xs font-extrabold text-slate-900 tabular-nums mt-1 block">${escHtml(strength.label)}</span>
          </div>
          <div class="p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span class="text-[10px] font-semibold text-slate-500 block">Ritmo Peso Semanal</span>
            <span class="text-xs font-extrabold text-slate-900 tabular-nums mt-1 block">${escHtml(weightTrendTxt)}</span>
          </div>
        </div>

        <div class="p-3.5 rounded-2xl border ${toneMap[diag.tone] || toneMap.slate}">
          <div class="flex items-start gap-2">
            <span class="w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotMap[diag.tone] || dotMap.slate}"></span>
            <div class="min-w-0">
              <p class="text-xs font-extrabold leading-snug">${escHtml(diag.title)}</p>
              <p class="text-[11px] opacity-85 mt-1 leading-relaxed">${escHtml(diag.text)}</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPhotosSection() {
    const body = document.getElementById('p360-photos-body');
    if (!body) return;

    if (!cachedPhotos.length) {
      body.innerHTML = `
        <div class="p-5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-center space-y-2">
          <div class="w-10 h-10 mx-auto rounded-2xl bg-purple-50 text-purple-600 border border-purple-100 flex items-center justify-center">
            <i class="ph ph-images text-xl"></i>
          </div>
          <p class="text-xs font-extrabold text-slate-800">Sin fotos privadas todavía</p>
          <p class="text-[11px] text-slate-500 leading-relaxed">
            Sube tu primera foto (Frente, Perfil o Espalda) con la misma luz y distancia para activar el comparador Antes / Después.
          </p>
        </div>
      `;
      return;
    }

    const optsA = cachedPhotos.map((p, idx) =>
      `<option value="${escAttr(p.id)}" ${idx === cachedPhotos.length - 1 ? 'selected' : ''}>${escHtml(formatFullDate(p.date))} · ${escHtml(p.pose)}</option>`
    ).join('');

    const optsB = cachedPhotos.map((p, idx) =>
      `<option value="${escAttr(p.id)}" ${idx === 0 ? 'selected' : ''}>${escHtml(formatFullDate(p.date))} · ${escHtml(p.pose)}</option>`
    ).join('');

    body.innerHTML = `
      <div class="grid grid-cols-2 gap-2.5">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-1">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Antes (A)</span>
            <button type="button" onclick="ftP360DeletePhoto('a')" class="text-[10px] font-bold text-rose-600 hover:underline">Borrar</button>
          </div>
          <select id="p360-select-a" onchange="ftP360RefreshCompare()" class="w-full text-[11px] font-semibold rounded-xl px-2 py-1.5 bg-[#F8FAFC] border border-[#CBD5E1] text-slate-800 outline-none">${optsA}</select>
          <div class="relative aspect-[3/4] rounded-2xl overflow-hidden bg-slate-100 border border-[#E2E8F0] flex items-center justify-center">
            <span id="p360-load-a" class="text-[11px] font-semibold text-slate-400">Cargando...</span>
            <img id="p360-img-a" alt="Foto Antes" class="hidden w-full h-full object-cover">
          </div>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-1">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Después (B)</span>
            <button type="button" onclick="ftP360DeletePhoto('b')" class="text-[10px] font-bold text-rose-600 hover:underline">Borrar</button>
          </div>
          <select id="p360-select-b" onchange="ftP360RefreshCompare()" class="w-full text-[11px] font-semibold rounded-xl px-2 py-1.5 bg-[#F8FAFC] border border-[#CBD5E1] text-slate-800 outline-none">${optsB}</select>
          <div class="relative aspect-[3/4] rounded-2xl overflow-hidden bg-slate-100 border border-[#E2E8F0] flex items-center justify-center">
            <span id="p360-load-b" class="text-[11px] font-semibold text-slate-400">Cargando...</span>
            <img id="p360-img-b" alt="Foto Después" class="hidden w-full h-full object-cover">
          </div>
        </div>
      </div>
    `;

    window.ftP360RefreshCompare();
  }

  async function renderProgress360() {
    const bodyView = document.getElementById('view-body');
    if (!bodyView) return;

    let container = document.getElementById('ft-progress360-container');
    if (!container) {
      container = document.createElement('section');
      container.id = 'ft-progress360-container';
      container.className = 'mt-5';
      bodyView.appendChild(container);
    }

    container.setAttribute('data-ui-style', 'clean-bento');

    const series = getWeightSeries();
    const stats = getWeeklyWeightStats(series);
    const deltaStr = stats.delta === null
      ? '--'
      : `${stats.delta > 0 ? '+' : ''}${stats.delta} kg`;

    container.innerHTML = `
      <div class="ft-bento-grid grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- BOX 1: Promedio Móvil Semanal -->
        <div class="ft-box ft-box--2x1 md:col-span-2 bg-white border border-[#E2E8F0] rounded-3xl p-5 shadow-sm space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">Progreso 360° · Tendencia Real</span>
              <h3 class="text-base font-extrabold text-slate-900 mt-1.5">Promedio Móvil Semanal</h3>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 tabular-nums shrink-0">${stats.countThisWeek}/7 pesajes</span>
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div class="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-center">
              <span class="text-[10px] font-bold text-emerald-700 block">Prom. Semana</span>
              <span class="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 block">${stats.avgThis !== null ? `${stats.avgThis} kg` : '--'}</span>
            </div>
            <div class="p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-center">
              <span class="text-[10px] font-bold text-slate-500 block">Sem. Anterior</span>
              <span class="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 block">${stats.avgPrev !== null ? `${stats.avgPrev} kg` : '--'}</span>
            </div>
            <div class="p-3 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-center">
              <span class="text-[10px] font-bold text-blue-700 block">Cambio Sem.</span>
              <span class="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 block">${escHtml(deltaStr)}</span>
            </div>
          </div>

          ${series.length >= 2
            ? `<div class="h-52 w-full pt-1"><canvas id="p360-weight-chart"></canvas></div>`
            : `<div class="p-5 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-center">
                 <p class="text-xs font-extrabold text-slate-800">Aún sin línea de tendencia</p>
                 <p class="text-[11px] text-slate-500 mt-1">Registra al menos 2 pesajes en días distintos para graficar tu promedio móvil de 7 días.</p>
               </div>`
          }
        </div>

        <!-- BOX 2: Triangulación 360° -->
        <div class="ft-box bg-white border border-[#E2E8F0] rounded-3xl p-5 shadow-sm space-y-3">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">Diagnóstico Científico</span>
            <h3 class="text-base font-extrabold text-slate-900 mt-1.5">Triangulación 360°</h3>
            <p class="text-[11px] text-slate-500 mt-0.5 leading-relaxed">Cruza tu 1RM estimado, tendencia de peso y evaluación visual.</p>
          </div>
          <div id="p360-triangulation-body"></div>
        </div>

        <!-- BOX 3: Fotos de Progreso -->
        <div class="ft-box bg-white border border-[#E2E8F0] rounded-3xl p-5 shadow-sm space-y-3.5 overflow-hidden">
          <div>
            <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200">Storage Privado · WebP ~150 KB</span>
            <h3 class="text-base font-extrabold text-slate-900 mt-1.5">Fotos de Progreso</h3>
            <p class="text-[11px] text-slate-500 mt-0.5 leading-relaxed">Usa siempre la misma luz frontal, mismo fondo y cuerpo completo (Frente, Perfil, Espalda).</p>
          </div>

          <!-- Sub-caja de subida (sin desbordes) -->
          <div class="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div class="min-w-0">
                <label for="p360-photo-date" class="text-[10px] font-bold text-slate-500 block mb-1">Fecha</label>
                <input id="p360-photo-date" type="date" value="${escAttr(getTodayStrLocal())}"
                  class="w-full text-xs font-semibold rounded-xl px-2.5 py-2 bg-white border border-[#CBD5E1] text-slate-800 outline-none focus:border-purple-500">
              </div>
              <div class="min-w-0">
                <label for="p360-photo-pose" class="text-[10px] font-bold text-slate-500 block mb-1">Ángulo / Pose</label>
                <select id="p360-photo-pose"
                  class="w-full text-xs font-semibold rounded-xl px-2.5 py-2 bg-white border border-[#CBD5E1] text-slate-800 outline-none focus:border-purple-500">
                  <option value="Frente">Frente</option>
                  <option value="Perfil">Perfil</option>
                  <option value="Espalda">Espalda</option>
                </select>
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <input id="p360-photo-file" type="file" accept="image/*"
                style="background-color:#ffffff !important; color:#475569 !important; border:1px solid #cbd5e1 !important;"
                class="w-full max-w-full min-w-0 text-xs rounded-xl p-1.5 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100 cursor-pointer">
              <button type="button" id="p360-upload-btn" onclick="ftP360UploadPhoto()"
                class="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm active:scale-[0.98] transition flex items-center justify-center gap-2">
                <i class="ph ph-cloud-arrow-up text-base"></i> Subir foto privada
              </button>
            </div>
          </div>

          <div id="p360-photos-body"></div>
        </div>
      </div>
    `;

    if (series.length >= 2) {
      renderMovingAverageChart(series);
    }
    renderTriangulationBox();
    await fetchPrivatePhotos();
    renderPhotosSection();
  }

  // ---------------- HOOKS DE CICLO DE VIDA ----------------
  function hookLifecycle() {
    ['renderBodyTab', 'saveBodyLog', 'enterApp', 'adminSwitchViewingProfile'].forEach(fnName => {
      const orig = window[fnName];
      if (typeof orig !== 'function' || orig.__ftP360Hooked) return;
      window[fnName] = function () {
        const res = orig.apply(this, arguments);
        setTimeout(renderProgress360, 40);
        return res;
      };
      window[fnName].__ftP360Hooked = true;
    });
  }

  function init() {
    hookLifecycle();
    setTimeout(renderProgress360, 120);
    console.log('[FitTracker] Progreso 360° (Clean Bento UI) activo');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();