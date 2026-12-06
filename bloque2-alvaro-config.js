// ... existing code ...
    wrapper.className = 'exercise-slide-item';
    wrapper.innerHTML = `
      <div class="rounded-3xl p-4 sm:p-5 border-2 border-emerald-400/50 bg-gradient-to-b from-emerald-500/[0.15] via-teal-950/25 to-[#131c2e] shadow-xl shadow-emerald-950/35 space-y-3.5">
        ${locked ? `
          <div class="ft-lock-banner p-2.5 rounded-2xl bg-emerald-400/15 border border-emerald-400/45 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-xs font-bold text-emerald-200">
              <i class="ph-fill ph-lock-simple text-base text-emerald-400"></i>
              <span>Calentamiento listo · Bloqueado</span>
            </div>
            <button type="button" onclick="ftUnlockWarmup('${item.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-100 text-[11px] font-bold">
              Desbloquear
            </button>
          </div>
        ` : ''}
// ... existing code ...
  function installSmartNavAndWarmupHooks() {
    // 0. Asegurar calentamiento compartido en Ariel incluso si tiene plantillas personalizadas
    if (typeof window.getDayItemsByTemplate === 'function' && !window.getDayItemsByTemplate.__ftB2) {
      const origGetTpl = window.getDayItemsByTemplate;
      window.getDayItemsByTemplate = function (pid, templateId) {
        const list = origGetTpl.apply(this, arguments);
        if (pid === 'ariel' && Array.isArray(list) && ARIEL_SHARED_WARMUPS[templateId]) {
          if (!list.some(it => it && it.isWarmup)) {
            return [JSON.parse(JSON.stringify(ARIEL_SHARED_WARMUPS[templateId])), ...list];
          }
        }
        return list;
      };
      window.getDayItemsByTemplate.__ftB2 = true;
    }

    // 1. Reconocer ejercicios de peso corporal / isométricos nuevos
    if (typeof window.isBodyweightOnlyExercise === 'function' && !window.isBodyweightOnlyExercise.__ftB2) {
// ... existing code ...
        const prevBtn = document.getElementById('btn-prev-exercise');
        const nextBtn = document.getElementById('btn-next-exercise');
        if (prevBtn) prevBtn.disabled = isDoneScreen ? !items.some(it => !window.isItemLoggedToday(it)) : findPendingIdx(items, idx, -1) === -1;
        if (nextBtn) nextBtn.disabled = isDoneScreen || findPendingIdx(items, idx, 1) === -1;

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
// ... existing code ...
      // D) Instalar calentamiento en panel y navegación inteligente solo pendientes
      installSmartNavAndWarmupHooks();

      // E) Actualizar etiqueta de versión en el menú lateral para confirmar despliegue
      const verEl = document.getElementById('fittracker-real-version');
      if (verEl) verEl.textContent = 'FitTracker v2.3.0 · Bloque 2';

      // F) Re-renderizar la vista si la app ya terminó de cargar
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();

      console.info('[FitTracker v2.3.0] Bloque 2 cargado (nombres unificados + calentamiento neón + ejercicios ámbar).');
    } catch (err) {
      console.error('[FitTracker] Error al cargar Bloque 2 de Álvaro:', err);
    }
  }
// ... existing code ...
  // Ejecutar automáticamente al cargar el script y re-verificar al completar window.load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyBloque2Alvaro);
  } else {
    applyBloque2Alvaro();
  }
  window.addEventListener('load', installSmartNavAndWarmupHooks);
})();
