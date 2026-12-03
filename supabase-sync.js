/* =====================================================================
   FitTracker v2.2.1 - Cloud (Supabase) + Limpieza UX + Guías Nippard
   Sincronizado con index.html y v21-upgrades.js (v2.2.1)
   ===================================================================== */
(function () {
  'use strict';

  const APP_VERSION = 'v2.2.1';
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
  let syncDebounceTimer = null;
  let lastWorkoutIdx = 0;
  let unlockedSlotsToday = {};
  let pendingCoachUpdate = false;
  let pendingUpdateMessage = 'Modificación recibida del Coach.';

  // ===================================================================
  // BASE DE GUÍAS DETALLADAS (TIP NIPPARD + EJECUCIÓN PASO A PASO)
  // ===================================================================
  const DETAILED_GUIDES = {
    'press de banca': {
      tip: 'Prioriza estabilidad escapular y leg drive; una pausa breve en el pecho maximiza el estímulo en estiramiento.',
      steps: [
        'Acuéstate con ojos bajo la barra, retrae y deprime escápulas creando un arco torácico firme y pies anclados al piso.',
        'Saca la barra y bájala controlada (2–3 s) hacia la parte baja del esternón manteniendo los codos a ~45° del torso.',
        'Toca el pecho sin rebotar y empuja explosivo hacia arriba y ligeramente atrás, sin despegar glúteos del banco.'
      ]
    },
    'press inclinado': {
      tip: 'Inclinación moderada (20°–30°) maximiza el haz clavicular del pectoral sin que el deltoides anterior domine.',
      steps: [
        'Ajusta el banco a 20°–30°, apoya firme la espalda alta y retrae suavemente las escápulas.',
        'Baja la barra o mancuernas en 2–3 s hacia la parte alta del pecho manteniendo antebrazos verticales.',
        'Empuja controlado hasta extender casi por completo sin perder la tensión en el pectoral superior.'
      ]
    },
    'press inclinado con mancuernas': {
      tip: 'Las mancuernas permiten mayor rango de estiramiento en la base; mantén trayectoria ligeramente convergente.',
      steps: [
        'Banco a 25°–30°, pies firmes y mancuernas alineadas sobre los hombros con codos a ~45°.',
        'Desciende en 2–3 s hasta sentir estiramiento profundo en el pecho superior sin dejar caer los hombros adelante.',
        'Empuja juntando ligeramente las mancuernas arriba sin chocarlas, controlando cada repetición.'
      ]
    },
    'press de pecho en maquina': {
      tip: 'Alta estabilidad que permite llevar series muy cerca del fallo técnico con fatiga sistémica mínima.',
      steps: [
        'Regula el asiento para que los agarres queden alineados con la línea media-baja de tu pectoral.',
        'Pega espalda alta y cabeza al respaldo; empuja hacia adelante pensando en acercar los bíceps al centro.',
        'Regresa en 2–3 s buscando estiramiento completo sin despegar los hombros del respaldo.'
      ]
    },
    'pec-deck': {
      tip: 'Excelente aislamiento en tensión constante; piensa en juntar los codos al frente, no las manos.',
      steps: [
        'Ajusta el asiento para que los brazos queden a la altura del pecho medio, con ligera flexión fija en codos.',
        'Abre controlado hasta sentir estiramiento firme en el pectoral manteniendo escápulas pegadas al respaldo.',
        'Cierra en arco amplio apretando el pecho 1 segundo al centro antes de volver en 2–3 s.'
      ]
    },
    'press militar': {
      tip: 'Compuesto clave para deltoides anterior; evita hiperextender la zona lumbar apretando glúteos y abdomen.',
      steps: [
        'Agarra la barra ligeramente más ancho que tus hombros, antebrazos verticales y codos apenas por delante de la barra.',
        'Inhala y aprieta abdomen/glúteos; empuja la barra en línea recta pasando cerca del rostro.',
        'Mete ligeramente la cabeza al pasar la frente, bloquea arriba y baja controlado (2 s) hasta la clavícula.'
      ]
    },
    'press de hombros en maquina': {
      tip: 'Estabilidad máxima para sobrecargar deltoides sin limitar la serie por fatiga del core.',
      steps: [
        'Ajusta el asiento para iniciar el empuje a la altura de las orejas/hombros con codos en el plano escapular (~30° adelante).',
        'Empuja hacia arriba de forma fluida sin encoger los trapecios hacia las orejas.',
        'Desciende controlado en 2–3 s manteniendo tensión constante sin soltar las placas abajo.'
      ]
    },
    'elevaciones laterales': {
      tip: 'Eleva en el plano escapular (~30° hacia adelante) pensando en alejar las manos hacia las paredes, no solo subir.',
      steps: [
        'De pie con torso firme y leve inclinación adelante; brazos casi extendidos con mínima flexión de codo.',
        'Eleva las mancuernas hacia los lados en un arco amplio hasta la altura de los hombros sin balancear el torso.',
        'Haz una micro-pausa arriba y baja en 2–3 s resistiendo la gravedad hasta casi tocar los muslos.'
      ]
    },
    'elevaciones laterales en polea': {
      tip: 'S-Tier de Nippard: la polea a altura de la muñeca/cadera entrega máxima tensión justo en la zona de estiramiento.',
      steps: [
        'Coloca la polea a la altura de tu mano/cadera y sitúate de costado sujetando el asa con el brazo alejado.',
        'Inicia el movimiento desde el deltoides lateral barriendo el brazo hacia afuera en plano escapular.',
        'Sube hasta la línea del hombro y regresa lento (2–3 s) cruzando apenas frente al cuerpo para estirar.'
      ]
    },
    'pajaros en pec-deck inverso': {
      tip: 'S-Tier para deltoides posterior: busca un arco lo más amplio posible sin retraer en exceso las escápulas.',
      steps: [
        'Siéntate de frente al respaldo con el pecho apoyado y agarre neutro o prono según donde sientas mejor el hombro posterior.',
        'Barre los brazos hacia atrás dibujando un semicírculo amplio, manteniendo los hombros bajos.',
        'Detente cuando los brazos queden en línea con tu torso y vuelve en 2–3 s controlando todo el recorrido.'
      ]
    },
    'face pulls': {
      tip: 'Clásico de salud escapular y deltoides posterior; prioriza rotación externa llevando muñecas detrás de los codos.',
      steps: [
        'Polea a altura del pecho/rostro con cuerda; da un paso atrás y afirma tu postura.',
        'Tira de la cuerda hacia tu frente separando las manos mientras rotas externamente los hombros.',
        'Sostén 1 segundo apretando deltoides posterior y espalda alta; extiende los brazos con control.'
      ]
    },
    'extension triceps en polea': {
      tip: 'Mantén los codos clavados a los costados; solo debe moverse la articulación del codo.',
      steps: [
        'Inclina ligeramente el torso, fija los codos junto a las costillas y toma la barra o cuerda.',
        'Extiende completamente los codos empujando hacia abajo hasta sentir contracción fuerte del tríceps.',
        'Sube lento en 2–3 s hasta flexionar el codo un poco más de 90° sin que los codos se vayan hacia adelante.'
      ]
    },
    'extension triceps sobre la cabeza en polea': {
      tip: 'S-Tier de Nippard: el brazo elevado estira al máximo la cabeza larga del tríceps, disparando hipertrofia.',
      steps: [
        'De espaldas a la polea (o con mancuerna), lleva los codos apuntando hacia arriba/adelante cerca de la cabeza.',
        'Flexiona los codos en 2–3 s dejando que las manos bajen detrás de la nuca en estiramiento profundo.',
        'Extiende por completo hacia adelante y arriba manteniendo los codos estables.'
      ]
    },
    'dominadas / jalon al pecho': {
      tip: 'Inicia siempre deprimiendo los hombros antes de doblar los codos; piensa en llevar los codos a tus bolsillos.',
      steps: [
        'Agarre ligeramente más ancho que hombros, pecho alto y escápulas libres arriba para estirar el dorsal.',
        'Baja los hombros y tira llevando los codos hacia abajo y pegados al costado hasta que la barra llegue a la clavícula.',
        'Controla la subida en 2–3 s hasta extender brazos completamente arriba sin balancear la espalda baja.'
      ]
    },
    'dominadas lastradas / jalon pesado': {
      tip: 'Enfoque de fuerza e hipertrofia dorsal: rango completo desde estiramiento arriba hasta pecho alto abajo.',
      steps: [
        'Asegura lastre o rodilleras firmes; comienza con brazos extendidos y dorsales totalmente estirados.',
        'Tira explosivo llevando el pecho hacia la barra y los codos hacia la cadera.',
        'Desciende en 2–3 s con total control evitando colgar con rebote en los hombros.'
      ]
    },
    'remo en t': {
      tip: 'S-Tier para densidad de espalda: deja que las escápulas se abran en la base y retráelas con fuerza arriba.',
      steps: [
        'Apoya el pecho firmemente (o fija espalda neutra en bisagra de cadera) para anular impulso lumbar.',
        'Deja caer los hombros adelante en cada repetición para estirar romboides y trapecio medio.',
        'Tira llevando los codos hacia atrás, aprieta la espalda alta 1 s y baja en 2–3 s.'
      ]
    },
    'remo con barra': {
      tip: 'Mantén el ángulo del torso estable (45° o paralelo estilo Pendlay) sin usar la espalda baja como palanca.',
      steps: [
        'Pies al ancho de caderas, bisagra de cadera firme, espalda neutra y barra colgando sobre el mediopié.',
        'Rema la barra hacia el ombligo/esternón bajo guiando con los codos y apretando escápulas.',
        'Baja la barra con control (2 s) manteniendo el torso quieto durante toda la serie.'
      ]
    },
    'remo con apoyo en pecho': {
      tip: 'Elimina fatiga lumbar por completo; ideal para apretar fuerte espalda media y trapecio sin trampear.',
      steps: [
        'Ajusta el soporte para que el pecho quede firme y los brazos se extiendan sin despegar el torso.',
        'Inicia en estiramiento escapular completo y tira llevando los codos atrás.',
        'Pausa breve en contracción máxima y regresa en 2–3 s sin soltar la tensión.'
      ]
    },
    'remo en polea baja apoyado': {
      tip: 'Mantén codos pegados al torso para enfatizar dorsal ancho, o más abiertos para espalda alta.',
      steps: [
        'Siéntate erguido con pecho alto y ligera flexión de rodillas (o pecho apoyado si la máquina lo permite).',
        'Permite que los hombros avancen controlado al frente para estirar el dorsal.',
        'Tira hacia el abdomen bajo llevando los codos atrás sin inclinarte excesivamente hacia atrás.'
      ]
    },
    'encogimientos kelso (kelso shrugs)': {
      tip: 'Aislamiento puro de trapecio medio y romboides: los brazos permanecen casi rectos, solo se mueven las escápulas.',
      steps: [
        'Apoya el pecho en banco inclinado o máquina de remo con los brazos extendidos al frente.',
        'Sin doblar los codos, junta las escápulas con fuerza hacia atrás y ligeramente arriba.',
        'Sostén 1–2 s en máxima contracción y deja que las escápulas vuelvan a abrirse lento.'
      ]
    },
    'curl bayesiano en polea': {
      tip: 'S-Tier de Nippard: el hombro en extensión detrás del torso estira al máximo la cabeza larga del bíceps.',
      steps: [
        'Da la espalda a una polea baja y adelanta un paso para que tu brazo quede ligeramente detrás del torso.',
        'Mantén el codo quieto detrás de la cadera y flexiona el brazo subiendo la mano hacia el hombro.',
        'Aprieta el bíceps arriba y baja en 2–3 s hasta estirar por completo sin mover el hombro.'
      ]
    },
    'curl de biceps inclinado': {
      tip: 'Banco a 45°–60° coloca el bíceps en posición estirada; evita adelantar los codos al subir.',
      steps: [
        'Siéntate con espalda pegada al banco inclinado y deja colgar los brazos perpendiculares al suelo.',
        'Flexiona los codos supinando las palmas sin despegar los hombros del respaldo.',
        'Baja controlado en 2–3 s hasta extensión casi completa del codo.'
      ]
    },
    'curl martillo': {
      tip: 'Agarre neutro enfatiza braquial y braquiorradial, dando grosor al brazo y antebrazo.',
      steps: [
        'De pie con mancuernas a los costados, palmas enfrentadas (pulgares apuntando arriba) y codos fijos.',
        'Sube las mancuernas hacia los hombros sin balancear la espalda ni abrir los codos.',
        'Desciende en 2–3 s manteniendo la muñeca neutra todo el tiempo.'
      ]
    },
    'sentadilla con barra': {
      tip: 'Inhala profundo al abdomen (bracing/Valsalva) antes de bajar y busca tu profundidad máxima consistente.',
      steps: [
        'Apoya la barra firme en trapecios, pies al ancho de hombros y punteras ligeramente hacia afuera.',
        'Toma aire al abdomen, destraba rodillas y cadera a la vez y baja en 2–3 s manteniendo rodillas alineadas con punteras.',
        'Empuja el piso con toda la planta del pie subiendo explosivo sin que la cadera suba antes que el pecho.'
      ]
    },
    'sentadilla barra baja / prensa pesada': {
      tip: 'Prioriza estabilidad de tronco y control en la bajada; usa rango completo sin despegar la pelvis/lumbar.',
      steps: [
        'Coloca pies firmes (ancho de hombros) y realiza bracing abdominal antes de iniciar cada repetición.',
        'Desciende controlado en 2–3 s maximizando flexión de rodilla y cadera sin despegar talones ni redondear lumbar.',
        'Empuja fuerte y continuo hasta extender sin bloquear violentamente las rodillas.'
      ]
    },
    'prensa con pies arriba': {
      tip: 'Pies más altos en la plataforma desplazan parte del trabajo a glúteos e isquios reduciendo estrés en rodilla.',
      steps: [
        'Coloca los pies en la mitad superior de la plataforma y agarra fuerte las asas laterales para fijar la cadera.',
        'Baja el carro en 2–3 s hasta el punto más profundo antes de que tu espalda baja empiece a despegarse del asiento.',
        'Empuja con talones y mediopié manteniendo rodillas alineadas, sin bloquear del todo arriba.'
      ]
    },
    'extensiones de cuadriceps': {
      tip: 'Aislamiento S-Tier para el recto femoral; una pausa de 1 s arriba dispara el estímulo.',
      steps: [
        'Alinea el eje de la máquina con tus rodillas y coloca el rodillo justo sobre los tobillos.',
        'Agarra las asas para anclar los glúteos al asiento y extiende las rodillas con fuerza.',
        'Pausa 1 segundo arriba apretando cuádriceps y baja lento en 2–3 s buscando máxima flexión.'
      ]
    },
    'peso muerto rumano (rdl)': {
      tip: 'S-Tier de isquios y glúteos: el movimiento termina cuando tu cadera deja de retroceder, no cuando bajas más la espalda.',
      steps: [
        'De pie con barra pegada a los muslos, rodillas apenas dobladas y fijas durante todo el movimiento.',
        'Empuja la cadera hacia atrás como una bisagra deslizando la barra rozando muslos y espinillas con columna neutra.',
        'Al sentir estiramiento máximo en isquios (bajo rodillas/media espinilla), empuja la cadera adelante apretando glúteos.'
      ]
    },
    'curl de isquios sentado': {
      tip: 'S-Tier de Nippard: al tener la cadera flexionada, los isquios trabajan más estirados que en el curl tumbado.',
      steps: [
        'Alinea el eje de la máquina con tu rodilla y fija bien firme la almohadilla sobre los muslos.',
        'Flexiona las rodillas llevando el rodillo hacia atrás y debajo del asiento con control.',
        'Pausa breve en contracción máxima y regresa en 2–3 s hasta estirar por completo sin rebotar.'
      ]
    },
    'zancadas caminando (lunges)': {
      tip: 'Zancada larga con torso levemente inclinado enfatiza glúteo; paso más corto y erguido enfatiza cuádriceps.',
      steps: [
        'Da un paso firme hacia adelante manteniendo el ancho de caderas (no camines en cuerda floja).',
        'Desciende controlado hasta que la rodilla trasera casi roce el suelo manteniendo estable la rodilla delantera.',
        'Empuja fuerte a través de toda la planta del pie delantero para avanzar al siguiente paso.'
      ]
    },
    'hip thrust': {
      tip: 'S-Tier para glúteos: mantén costillas abajo y mentón recogido para evitar arquear la espalda baja arriba.',
      steps: [
        'Apoya la base de las escápulas en el banco, barra acolchada sobre la cadera y espinillas verticales arriba.',
        'Empuja con los talones elevando la cadera hasta formar una línea recta de rodillas a hombros.',
        'Aprieta glúteos 1 s arriba haciendo retroversión pélvica y baja controlado en 2 s.'
      ]
    },
    'maquina abductores': {
      tip: 'Trabaja glúteo medio y estabilidad pélvica; evita rebotar las placas en el cierre.',
      steps: [
        'Siéntate con espalda firme (o inclinado levemente adelante para más rango) y pies apoyados.',
        'Abre las piernas empujando con el costado externo de las rodillas hasta máxima amplitud.',
        'Pausa 1 s afuera y cierra lento en 2–3 s manteniendo tensión constante.'
      ]
    },
    'maquina aductores': {
      tip: 'Prioriza el estiramiento profundo al abrir; el aductor mayor responde muy bien a rango completo controlado.',
      steps: [
        'Ajusta el rango de apertura a tu movilidad cómoda para sentir estiramiento en la cara interna del muslo.',
        'Cierra las piernas de forma fluida apretando los aductores en el centro.',
        'Regresa en 2–3 s controlando la apertura sin dejar que el peso te tire de golpe.'
      ]
    },
    'elevaciones de gemelos de pie': {
      tip: 'La evidencia de Nippard es clara: la pausa en estiramiento abajo (1–2 s) es la parte más importante del movimiento.',
      steps: [
        'Apoya solo la parte delantera del pie (metatarso) con rodillas extendidas y abdomen firme.',
        'Baja los talones lo máximo posible y haz una pausa real de 1–2 segundos en estiramiento profundo.',
        'Sube empujando con la bola del pie sin rebotar ni flexionar rodillas; baja en 2–3 s.'
      ]
    },
    'elevaciones de gemelos en prensa': {
      tip: 'Igual que de pie: piernas casi rectas y pausa obligatoria de 1–2 s en estiramiento para anular el rebote del tendón de Aquiles.',
      steps: [
        'Coloca solo la punta/metatarso de los pies en el borde inferior de la plataforma con rodillas casi extendidas.',
        'Deja que el peso lleve tus puntas hacia ti hasta un estiramiento profundo y pausa 1–2 segundos.',
        'Empuja extendiendo los tobillos con control y regresa lento a la posición estirada.'
      ]
    },
    'crunches en polea alta': {
      tip: 'S-Tier de abdomen: flexiona la columna enrollando costillas hacia la pelvis, no solo te inclines desde la cadera.',
      steps: [
        'Arrodíllate frente a la polea alta sosteniendo la cuerda fija a los lados de tu cabeza/sienes.',
        'Mantén la cadera quieta y redondea la espalda llevando tus costillas hacia el pubis mientras exhalas.',
        'Aprieta el abdomen 1 s abajo y sube en 2 s extendiendo la columna con control.'
      ]
    },
    'crunches en maquina': {
      tip: 'Concéntrate en curvar el torso acercando pecho y pelvis, evitando tirar con los brazos o flexores de cadera.',
      steps: [
        'Ajusta el asiento para que el eje coincida con tu zona media y sujeta las asas sin hacer fuerza con brazos.',
        'Exhala y enrolla el tronco hacia adelante contrayendo fuerte el recto abdominal.',
        'Vuelve lento en 2–3 s hasta estirar el abdomen sin soltar el peso entre reps.'
      ]
    },
    'elevaciones de piernas colgado': {
      tip: 'Para activar abdomen (y no solo flexores de cadera), enrolla la pelvis hacia arriba al final de cada repetición.',
      steps: [
        'Cuélgate firme con hombros activos y evita balancear el cuerpo antes de iniciar.',
        'Sube las piernas (o rodillas dobladas) y continúa enrollando la pelvis hacia el pecho.',
        'Baja lento en 2–3 s frenando por completo cualquier péndulo abajo.'
      ]
    },
    'paseo del granjero': {
      tip: 'Excelente para agarre, trapecios y estabilidad de core; camina erguido sin bambolear la cadera.',
      steps: [
        'Toma mancuernas o barras pesadas con espalda neutra, hombros abajo/atrás y abdomen bloqueado.',
        'Camina a paso firme y controlado manteniendo el tronco totalmente vertical y mirada al frente.',
        'Apoya el peso al terminar usando técnica de peso muerto, sin soltar la espalda.'
      ]
    }
  };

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

  function normName(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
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

  function getSetVolumeSafe(set) {
    if (typeof window.getSetVolume === 'function') return window.getSetVolume(set);
    const w = parseFloat(set?.weight) || 0;
    if (set?.unilateral) {
      const totalReps =
        (parseInt(set.repsR, 10) || 0) +
        (parseInt(set.repsL, 10) || 0) +
        (parseInt(set.myoRepsR, 10) || 0) +
        (parseInt(set.myoRepsL, 10) || 0);
      return w > 0 ? w * totalReps : totalReps;
    }
    const totalReps = (parseInt(set?.reps, 10) || 0) + (parseInt(set?.myoReps, 10) || 0);
    return w > 0 ? w * totalReps : totalReps;
  }

  function isExcluded1RMTech(tech) {
    const t = String(tech || 'normal');
    return t === 'lp' || t === 'ds' || t === 'myo' || t === 'partials' || t === 'dropset';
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

  function scheduleOwnCloudPush(delay = 350) {
    if (!sb || !currentUser || !navigator.onLine) return;
    clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(() => {
      pushLocalToCloud(false);
    }, delay);
  }

  // ===================================================================
  // 1. LIMPIEZA TOTAL DE "v1.0.0" + VERSIÓN REAL AL FINAL DEL DRAWER
  // ===================================================================
  function cleanAllVersionLabels() {
    document.title = 'FitTracker';
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement && node.parentElement.id === 'fittracker-real-version') continue;
      if (/v1\.0\.\d/i.test(node.nodeValue)) {
        node.nodeValue = node.nodeValue
          .replace(/v1\.0\.\d+\s*·\s*/gi, '')
          .replace(/·\s*v1\.0\.\d+/gi, '')
          .replace(/\bv1\.0\.\d+\b/gi, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
      }
    }

    const existingVer = document.getElementById('fittracker-real-version');
    if (existingVer) {
      existingVer.textContent = `FitTracker ${APP_VERSION}`;
      return;
    }

    const drawerFooter = document.querySelector('#console-drawer > div:last-child');
    if (drawerFooter) {
      const ver = document.createElement('p');
      ver.id = 'fittracker-real-version';
      ver.className = 'text-[10px] text-slate-500 text-center mt-2.5 font-semibold tracking-wide';
      ver.textContent = `FitTracker ${APP_VERSION}`;
      drawerFooter.appendChild(ver);
    }
  }

  // ===================================================================
  // 2. UI: NUBE ARRIBA DEL MENÚ LATERAL + BADGE "!" ROJO + MODALES
  // ===================================================================
  function injectCloudAndUpgradeUI() {
    const menuBtn = document.querySelector('button[onclick="openConsoleDrawer()"]');
    if (menuBtn && !document.getElementById('fitcloud-menu-badge')) {
      menuBtn.classList.add('relative');
      const badge = document.createElement('span');
      badge.id = 'fitcloud-menu-badge';
      badge.className = 'hidden absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-black items-center justify-center shadow-md shadow-rose-500/60 animate-pulse';
      badge.textContent = '!';
      menuBtn.appendChild(badge);
    }

    const drawer = document.getElementById('console-drawer');
    if (drawer && !document.getElementById('fitcloud-drawer-card')) {
      const cardWrap = document.createElement('div');
      cardWrap.id = 'fitcloud-drawer-card-wrap';
      cardWrap.className = 'px-4 pt-3 pb-1 border-b border-slate-800/80';
      cardWrap.innerHTML = `
        <div id="fitcloud-drawer-card" class="rounded-2xl p-3 border border-slate-700/80 bg-slate-900/90 space-y-2 transition-all">
          <div class="flex items-center justify-between gap-2">
            <button onclick="window.FitCloud.openModal()" class="flex items-center gap-2 min-w-0 text-left flex-1">
              <span id="fitcloud-dot" class="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0"></span>
              <div class="min-w-0">
                <p id="fitcloud-label" class="text-xs font-extrabold text-white truncate">Conectar a la nube</p>
                <p id="fitcloud-drawer-sub" class="text-[10px] text-slate-400 truncate">Toca para iniciar sesión</p>
              </div>
            </button>
            <button onclick="window.FitCloud.openModal()" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 border border-slate-700 shrink-0">
              Ajustes
            </button>
          </div>
          <div id="fitcloud-update-alert-box" class="hidden pt-2 border-t border-rose-500/35 space-y-2">
            <p id="fc-update-desc" class="text-[11px] font-semibold text-rose-200 leading-snug">
              Modificación recibida del Coach. Tus pesos y registros de hoy se conservan.
            </p>
            <button id="fc-apply-update-btn" onclick="window.FitCloud.applyCoachUpdate()"
              class="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg shadow-rose-900/50 active:scale-95 transition flex items-center justify-center gap-1.5">
              <i class="ph ph-arrows-clockwise text-sm"></i> Actualizar
            </button>
          </div>
        </div>
      `;
      const drawerHeader = drawer.firstElementChild;
      if (drawerHeader && drawerHeader.nextSibling) {
        drawer.insertBefore(cardWrap, drawerHeader.nextSibling);
      } else {
        drawer.prepend(cardWrap);
      }
    }

    if (!document.getElementById('fitcloud-modal')) {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = `
        <div id="fitcloud-modal" class="fixed inset-0 z-[95] bg-slate-950/80 backdrop-blur-sm hidden items-center justify-center p-4">
          <div class="w-full max-w-sm bg-[#0d1424] border border-slate-800 rounded-3xl p-5 shadow-2xl space-y-4">
            <div class="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 class="text-base font-extrabold text-white">FitTracker Cloud</h3>
                <p id="fitcloud-sub" class="text-[11px] text-slate-400">Sincronización Supabase</p>
              </div>
              <button onclick="window.FitCloud.closeModal()" class="w-8 h-8 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center">✕</button>
            </div>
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
              <input id="beta-note-input" type="text" placeholder="Ej: Ajustar tiempo de descanso..."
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
  }

  function injectDrawerAndHeaderUpgrades() {
    const headerNippardBtn = document.querySelector('#app-shell header button[onclick="openLibraryModal()"]');
    if (headerNippardBtn) headerNippardBtn.classList.add('hidden');

    const importPlanBtn = document.getElementById('btn-trainee-import-plan');
    if (importPlanBtn) importPlanBtn.classList.add('hidden');

    const drawerNav = document.querySelector('#console-drawer nav');
    if (drawerNav && !document.getElementById('btn-drawer-nippard')) {
      const libBtn = document.createElement('button');
      libBtn.id = 'btn-drawer-nippard';
      libBtn.setAttribute('onclick', 'closeConsoleDrawer(); openLibraryModal();');
      libBtn.className = 'w-full px-3.5 py-3 rounded-2xl text-sm font-bold flex items-center gap-3 transition text-left text-slate-300 hover:bg-slate-800/70 border border-transparent';
      libBtn.innerHTML = `<i class="ph ph-books text-purple-400 text-lg"></i> Guía Nippard (Biblioteca)`;
      drawerNav.appendChild(libBtn);
    }

    if (drawerNav && !document.getElementById('ft-upgrades-drawer-box')) {
      const box = document.createElement('div');
      box.id = 'ft-upgrades-drawer-box';
      box.className = 'pt-3 mt-2 border-t border-slate-800/80 space-y-2';
      box.innerHTML = `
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
      updateDeloadUI();
    }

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

    syncRoleBasedUI();
  }

  function syncRoleBasedUI() {
    const isAdm = typeof isAdminSession !== 'undefined' && isAdminSession;
    const pid = typeof viewingProfileId !== 'undefined' ? viewingProfileId : 'alvaro';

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

    const exportBtn = document.getElementById('btn-coach-export-plan');
    if (exportBtn && exportBtn.parentElement) {
      exportBtn.parentElement.classList.toggle('hidden', !isAdm);
    }

    const importBtn = document.querySelector('#view-analytics button[onclick*="import-file"]');
    if (importBtn) {
      importBtn.classList.toggle('hidden', !isAdm);
      const descP = importBtn.closest('.border-dashed')?.querySelector('p');
      if (descP) {
        descP.textContent = isAdm
          ? 'Exporta o importa el historial completo, superseries, Setup Memos y días de este perfil.'
          : 'Descarga tu historial completo en formato JSON para revisarlo en casa o cruzarlo con tus otras apps.';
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
    const sub = document.getElementById('fitcloud-drawer-sub');
    const alertBox = document.getElementById('fitcloud-update-alert-box');
    const descEl = document.getElementById('fc-update-desc');
    const menuBadge = document.getElementById('fitcloud-menu-badge');
    const loginView = document.getElementById('fitcloud-login-view');
    const connView = document.getElementById('fitcloud-connected-view');

    if (!dot || !label || !card) return;

    if (pendingCoachUpdate) {
      card.className = 'rounded-2xl p-3 border border-rose-500/70 bg-rose-950/60 space-y-2 transition-all';
      dot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0';
      label.textContent = 'Modificación recibida';
      if (sub) sub.textContent = 'Cambios pendientes del Coach';
      if (descEl) descEl.textContent = pendingUpdateMessage;
      if (alertBox) alertBox.classList.remove('hidden');
      if (menuBadge) {
        menuBadge.classList.remove('hidden');
        menuBadge.classList.add('flex');
      }
    } else {
      card.className = 'rounded-2xl p-3 border border-slate-700/80 bg-slate-900/90 space-y-2 transition-all';
      if (alertBox) alertBox.classList.add('hidden');
      if (menuBadge) {
        menuBadge.classList.add('hidden');
        menuBadge.classList.remove('flex');
      }
      if (currentUser && currentProfile) {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400 shrink-0';
        label.textContent = `${currentProfile.full_name} · En línea`;
        if (sub) sub.textContent = `Nube activa (${currentProfile.role})`;
      } else {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0';
        label.textContent = 'Conectar a la nube';
        if (sub) sub.textContent = 'Toca para iniciar sesión';
      }
    }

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
  }

  // ===================================================================
  // 3. SINCRONIZACIÓN COACH -> ARIEL + DETECCIÓN AL DESBLOQUEAR
  // ===================================================================
  async function loadTraineeProfile() {
    if (!sb || !currentUser || !currentProfile) return;
    if (currentProfile.role !== 'coach' && currentProfile.role !== 'superadmin') return;
    try {
      const { data } = await sb.from('profiles').select('*').eq('coach_id', currentUser.id).limit(1);
      if (data && data.length > 0) traineeProfile = data[0];
    } catch (e) {
      console.warn('[FitCloud] No se pudo obtener perfil de entrenado:', e);
    }
  }

  function findMatchingArielSlot(baseExerciseName) {
    if (typeof BASE_ROUTINES === 'undefined' || !BASE_ROUTINES.ariel) return null;
    const target = normName(baseExerciseName);
    const arielCustom = readLS(pKey('ariel', 'templateItems'), {});
    for (const tpl of BASE_ROUTINES.ariel) {
      const items = arielCustom[tpl.templateId] || tpl.items || [];
      for (const item of items) {
        if (item.isSuperset && item.subExercises) {
          for (const sub of item.subExercises) {
            if (normName(sub.name) === target) return sub.id;
          }
        } else if (item.name && normName(item.name) === target) {
          return item.id;
        }
      }
    }
    return null;
  }

  async function pushArielRoutineStructureToCloud(reasonText = '') {
    if (!sb || !currentUser || !traineeProfile || !navigator.onLine) return false;
    try {
      const aUid = traineeProfile.id;
      const aTplItems = readLS(pKey('ariel', 'templateItems'), {});
      const aWeeklyTplItems = readLS(pKey('ariel', 'weeklyTemplateItems'), {});
      const aUnilateralPrefs = readLS(pKey('ariel', 'unilateralPrefs'), {});
      const aSwaps = readLS(pKey('ariel', 'swaps'), {});
      const aSetCounts = getCoachSetCounts('ariel');

      const nowIso = new Date().toISOString();
      const rows = Object.entries(aTplItems).map(([tplId, items]) => ({
        user_id: aUid,
        template_id: tplId,
        items: items || [],
        swaps: {},
        updated_by: currentUser.id,
        updated_at: nowIso
      }));

      rows.push({
        user_id: aUid,
        template_id: '__swaps__',
        items: [],
        swaps: aSwaps || {},
        updated_by: currentUser.id,
        updated_at: nowIso
      });

      rows.push({
        user_id: aUid,
        template_id: '__weekly_templates__',
        items: [],
        swaps: aWeeklyTplItems || {},
        updated_by: currentUser.id,
        updated_at: nowIso
      });

      rows.push({
        user_id: aUid,
        template_id: '__unilateral_prefs__',
        items: [],
        swaps: aUnilateralPrefs || {},
        updated_by: currentUser.id,
        updated_at: nowIso
      });

      rows.push({
        user_id: aUid,
        template_id: '__coach_live__',
        items: [{ reason: reasonText, ts: Date.now() }],
        swaps: aSetCounts || {},
        updated_by: currentUser.id,
        updated_at: nowIso
      });

      const { error } = await sb.from('routine_templates').upsert(rows, {
        onConflict: 'user_id,template_id'
      });
      if (error) throw error;
      return true;
    } catch (err) {
      console.warn('[FitCloud] Error replicando estructura a Ariel:', err);
      return false;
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

      for (const [weekDate, activeDays] of Object.entries(weeklySched || {})) {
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

  async function checkPendingCoachUpdates() {
    if (!sb || !currentUser || !currentProfile || currentProfile.role !== 'trainee' || !navigator.onLine) return;
    try {
      const uid = currentUser.id;
      const lastSeen = readLS(pKey(activeLocalPid, 'lastCoachSyncTs'), 0);
      const [tplRes, schedRes] = await Promise.all([
        sb.from('routine_templates').select('updated_at, updated_by').eq('user_id', uid),
        sb.from('weekly_schedules').select('updated_at, updated_by').eq('user_id', uid)
      ]);
      let newestCoachTs = 0;
      const allRows = [...(tplRes.data || []), ...(schedRes.data || [])];
      allRows.forEach(r => {
        if (r.updated_by && r.updated_by !== uid && r.updated_at) {
          const ts = Date.parse(r.updated_at);
          if (ts > newestCoachTs) newestCoachTs = ts;
        }
      });
      if (newestCoachTs > lastSeen) {
        triggerCoachUpdateAlert('Modificación recibida del Coach. Pulsa Actualizar para cargar los cambios sin perder tus pesos de hoy.');
      }
    } catch (e) {
      console.warn('[FitCloud] Chequeo de actualizaciones omitido:', e);
    }
  }

  function triggerCoachUpdateAlert(msg) {
    pendingCoachUpdate = true;
    pendingUpdateMessage = msg || 'Modificación recibida del Coach. Pulsa Actualizar para aplicar.';
    updateCloudUI();
  }

  function syncSetCountSafelyInMemory(exName, targetCount) {
    if (typeof activeExerciseInputs === 'undefined' || !targetCount || targetCount < 1) return;
    Object.keys(activeExerciseInputs).forEach(key => {
      if (key.split('::')[1] !== exName) return;
      const arr = activeExerciseInputs[key];
      if (!Array.isArray(arr)) return;
      const isUni = typeof window.isUnilateralExercise === 'function' && window.isUnilateralExercise(exName);
      while (arr.length < targetCount) {
        const last = arr[arr.length - 1] || { weight: '', reps: '', repsR: '', repsL: '', rir: '1' };
        arr.push({
          weight: last.weight ?? '',
          reps: '',
          repsR: '',
          repsL: '',
          myoReps: '',
          myoRepsR: '',
          myoRepsL: '',
          unilateral: isUni,
          rir: last.rir ?? '1',
          technique: 'normal',
          techNote: '',
          done: false
        });
      }
      while (arr.length > targetCount) {
        const tail = arr[arr.length - 1];
        const hasData = tail && (
          tail.done ||
          (tail.reps !== '' && tail.reps !== undefined) ||
          (tail.repsR !== '' && tail.repsR !== undefined) ||
          (tail.repsL !== '' && tail.repsL !== undefined)
        );
        if (hasData) break;
        arr.pop();
      }
    });
  }

  async function applyCoachUpdateSafely() {
    if (!sb || !currentUser || !currentProfile) return;
    const btn = document.getElementById('fc-apply-update-btn');
    if (btn) { btn.disabled = true; btn.textContent = 'Actualizando...'; }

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
        const newTpls = {};
        let newSwaps = {};
        let newSetCounts = {};
        let newWeeklyTpls = null;
        let newUniPrefs = null;

        tplRes.data.forEach(t => {
          if (t.template_id === '__swaps__') newSwaps = t.swaps || {};
          else if (t.template_id === '__coach_live__') newSetCounts = t.swaps || {};
          else if (t.template_id === '__weekly_templates__') newWeeklyTpls = t.swaps || {};
          else if (t.template_id === '__unilateral_prefs__') newUniPrefs = t.swaps || {};
          else newTpls[t.template_id] = t.items || [];
        });

        writeLS(pKey(pid, 'templateItems'), newTpls);
        writeLS(pKey(pid, 'swaps'), newSwaps);
        if (Object.keys(newSetCounts).length > 0) setCoachSetCounts(pid, newSetCounts);
        if (newWeeklyTpls !== null) writeLS(pKey(pid, 'weeklyTemplateItems'), newWeeklyTpls);
        if (newUniPrefs !== null) writeLS(pKey(pid, 'unilateralPrefs'), newUniPrefs);

        if (typeof viewingProfileId !== 'undefined' && viewingProfileId === pid) {
          if (typeof customTemplateItems !== 'undefined') customTemplateItems = newTpls;
          if (typeof exerciseSwaps !== 'undefined') exerciseSwaps = newSwaps;
          if (typeof window.reloadUpgradeProfileState === 'function') window.reloadUpgradeProfileState(pid);
          Object.entries(newSetCounts).forEach(([exName, cnt]) => {
            syncSetCountSafelyInMemory(exName, parseInt(cnt, 10));
          });
        }
      }

      if (schedRes.data && schedRes.data.length > 0) {
        const weekly = readLS(pKey(pid, 'weeklySchedule'), {});
        schedRes.data.forEach(s => {
          if (s.week_start_date === null && s.active_days) writeLS(pKey(pid, 'permSchedule'), s.active_days);
          else if (s.week_start_date && s.active_days) weekly[s.week_start_date] = s.active_days;
        });
        writeLS(pKey(pid, 'weeklySchedule'), weekly);
      }

      writeLS(pKey(pid, 'lastCoachSyncTs'), Date.now());
      pendingCoachUpdate = false;
      updateCloudUI();
      if (typeof closeConsoleDrawer === 'function') closeConsoleDrawer();
      if (typeof renderDaySelector === 'function') renderDaySelector();
      if (typeof rerenderCurrentDay === 'function') rerenderCurrentDay();
      notify('¡Rutina actualizada! Tus pesos y series de hoy siguen intactos.');
    } catch (err) {
      console.error('[FitCloud] Error aplicando actualización:', err);
      notify(`No se pudo actualizar: ${err.message}`, true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="ph ph-arrows-clockwise text-sm"></i> Actualizar`;
      }
    }
  }

  // ===================================================================
  // 4. PUSH / PULL COMPLETO CON SUPABASE (INCLUYE SEMANALES + UNILATERAL)
  // ===================================================================
  async function pushLocalToCloud(showFeedback = false) {
    if (!sb || !currentUser || !currentProfile || isSyncing) return;
    isSyncing = true;
    try {
      const uid = currentUser.id;
      const pid = activeLocalPid;
      const nowIso = new Date().toISOString();

      // 1) Training Logs
      const logs = readLS(pKey(pid, 'logs'), []);
      if (logs.length > 0) {
        const logMap = new Map();
        logs.forEach(l => {
          if (!l || !l.date || !l.exercise) return;
          const d = String(l.date).trim();
          const slot = String(l.slotId || '');
          const ex = String(l.exercise).trim();
          logMap.set(`${d}::${slot}::${ex}`, {
            user_id: uid,
            log_date: d,
            slot_id: slot,
            exercise_name: ex,
            sets: l.sets || [],
            updated_at: nowIso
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

      // 2) Readiness
      const readiness = readLS(pKey(pid, 'readiness'), {});
      const rEntries = Object.entries(readiness);
      if (rEntries.length > 0) {
        const rows = rEntries.filter(([d, r]) => d && r).map(([d, r]) => ({
          user_id: uid,
          log_date: String(d).trim(),
          sleep: Number(r.sleep) || 7,
          stress: Math.min(5, Math.max(1, parseInt(r.stress ?? r.energy, 10) || 2)),
          doms: Math.min(5, Math.max(1, parseInt(r.doms, 10) || 2)),
          score: Math.min(100, Math.max(0, parseInt(r.score, 10) || 80))
        }));
        if (rows.length > 0) {
          const { error } = await sb.from('readiness_logs').upsert(rows, { onConflict: 'user_id,log_date' });
          if (error) throw error;
        }
      }

      // 3) Body Logs
      const bodyLogs = readLS(pKey(pid, 'bodyLogs'), []);
      if (bodyLogs.length > 0) {
        const bodyMap = new Map();
        bodyLogs.forEach(b => {
          if (!b || !b.date) return;
          const d = String(b.date).trim();
          bodyMap.set(d, {
            user_id: uid,
            log_date: d,
            weight_kg: b.weight ? Number(b.weight) : null,
            kcal: (b.kcal || b.calories) ? parseInt(b.kcal || b.calories, 10) : null,
            photo_url: b.photoUrl || null
          });
        });
        const rows = Array.from(bodyMap.values());
        if (rows.length > 0) {
          const { error } = await sb.from('body_logs').upsert(rows, { onConflict: 'user_id,log_date' });
          if (error) throw error;
        }
      }

      // 4) LISS Logs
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

      // 5) Setup Memos & Images
      const memos = readLS(pKey(pid, 'setupMemos'), {});
      const imgs = readLS(pKey(pid, 'exerciseImages'), {});
      const exNames = new Set([...Object.keys(memos), ...Object.keys(imgs)]);
      if (exNames.size > 0) {
        const rows = [...exNames].map(name => ({
          user_id: uid,
          exercise_name: name,
          setup_memo: memos[name] || '',
          custom_image_url: imgs[name] || '',
          updated_at: nowIso
        }));
        const { error } = await sb.from('user_exercise_prefs').upsert(rows, { onConflict: 'user_id,exercise_name' });
        if (error) throw error;
      }

      // 6) Templates, Swaps, Weekly Templates y Unilateral Prefs
      const templateItems = readLS(pKey(pid, 'templateItems'), {});
      const weeklyTemplateItems = readLS(pKey(pid, 'weeklyTemplateItems'), {});
      const unilateralPrefs = readLS(pKey(pid, 'unilateralPrefs'), {});
      const swaps = readLS(pKey(pid, 'swaps'), {});

      const tplRows = Object.entries(templateItems).map(([tplId, items]) => ({
        user_id: uid,
        template_id: tplId,
        items: items || [],
        swaps: {},
        updated_by: uid,
        updated_at: nowIso
      }));
      tplRows.push({
        user_id: uid,
        template_id: '__swaps__',
        items: [],
        swaps: swaps || {},
        updated_by: uid,
        updated_at: nowIso
      });
      tplRows.push({
        user_id: uid,
        template_id: '__weekly_templates__',
        items: [],
        swaps: weeklyTemplateItems || {},
        updated_by: uid,
        updated_at: nowIso
      });
      tplRows.push({
        user_id: uid,
        template_id: '__unilateral_prefs__',
        items: [],
        swaps: unilateralPrefs || {},
        updated_by: uid,
        updated_at: nowIso
      });

      const { error: tplErr } = await sb.from('routine_templates').upsert(tplRows, { onConflict: 'user_id,template_id' });
      if (tplErr) throw tplErr;

      // 7) Schedules (permanente + excepciones por semana)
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

      const weeklySched = readLS(pKey(pid, 'weeklySchedule'), {});
      for (const [weekDate, activeDays] of Object.entries(weeklySched || {})) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(weekDate)) continue;
        await sb.from('weekly_schedules').delete().eq('user_id', uid).eq('week_start_date', weekDate);
        const { error: wErr } = await sb.from('weekly_schedules').insert({
          user_id: uid,
          week_start_date: weekDate,
          active_days: activeDays,
          updated_by: uid
        });
        if (wErr) throw wErr;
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

      if (logsRes.data && logsRes.data.length > 0) {
        writeLS(pKey(pid, 'logs'), logsRes.data.map(r => ({
          date: r.log_date,
          slotId: r.slot_id || undefined,
          exercise: r.exercise_name,
          sets: Array.isArray(r.sets) ? r.sets : []
        })));
      }

      if (readRes.data && readRes.data.length > 0) {
        const obj = {};
        readRes.data.forEach(r => {
          obj[r.log_date] = {
            sleep: Number(r.sleep),
            stress: r.stress,
            energy: r.stress,
            doms: r.doms,
            score: r.score
          };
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
        const memos = {}, imgs = {};
        prefsRes.data.forEach(p => {
          if (p.setup_memo) memos[p.exercise_name] = p.setup_memo;
          if (p.custom_image_url) imgs[p.exercise_name] = p.custom_image_url;
        });
        writeLS(pKey(pid, 'setupMemos'), memos);
        writeLS(pKey(pid, 'exerciseImages'), imgs);
      }

      if (tplRes.data && tplRes.data.length > 0) {
        const tplItems = {};
        let swaps = {}, setCounts = {};
        let weeklyTpls = null, uniPrefs = null;

        tplRes.data.forEach(t => {
          if (t.template_id === '__swaps__') swaps = t.swaps || {};
          else if (t.template_id === '__coach_live__') setCounts = t.swaps || {};
          else if (t.template_id === '__weekly_templates__') weeklyTpls = t.swaps || {};
          else if (t.template_id === '__unilateral_prefs__') uniPrefs = t.swaps || {};
          else tplItems[t.template_id] = t.items || [];
        });

        if (Object.keys(tplItems).length > 0) writeLS(pKey(pid, 'templateItems'), tplItems);
        if (Object.keys(swaps).length > 0) writeLS(pKey(pid, 'swaps'), swaps);
        if (Object.keys(setCounts).length > 0) setCoachSetCounts(pid, setCounts);
        if (weeklyTpls !== null) writeLS(pKey(pid, 'weeklyTemplateItems'), weeklyTpls);
        if (uniPrefs !== null) writeLS(pKey(pid, 'unilateralPrefs'), uniPrefs);
      }

      if (schedRes.data && schedRes.data.length > 0) {
        const weekly = readLS(pKey(pid, 'weeklySchedule'), {});
        schedRes.data.forEach(s => {
          if (s.week_start_date === null && s.active_days) writeLS(pKey(pid, 'permSchedule'), s.active_days);
          else if (s.week_start_date && s.active_days) weekly[s.week_start_date] = s.active_days;
        });
        writeLS(pKey(pid, 'weeklySchedule'), weekly);
      }

      writeLS(pKey(pid, 'lastCoachSyncTs'), Date.now());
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
  // 5. REALTIME (ENCIENDE "!" ROJO EN PANTALLA + TARJETA ROJA EN MENÚ)
  // ===================================================================
  function subscribeRealtime() {
    if (!sb || realtimeChannel || !currentUser) return;
    realtimeChannel = sb
      .channel('fittracker-live-sync')
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'routine_templates',
        filter: `user_id=eq.${currentUser.id}`
      }, (payload) => {
        if (payload?.new?.updated_by && payload.new.updated_by !== currentUser.id) {
          triggerCoachUpdateAlert('Modificación recibida: tu Coach ajustó un ejercicio, serie o superserie. Pulsa Actualizar para cargarlo sin perder tus pesos.');
        }
      })
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'weekly_schedules',
        filter: `user_id=eq.${currentUser.id}`
      }, (payload) => {
        if (payload?.new?.updated_by && payload.new.updated_by !== currentUser.id) {
          triggerCoachUpdateAlert('Modificación recibida: tu Coach actualizó los días de entrenamiento. Pulsa Actualizar para aplicar las fechas.');
        }
      })
      .subscribe();
  }

  // ===================================================================
  // 6. ANALÍTICAS ORDENADAS + VOLUMEN UNILATERAL / MYO-REPS UNIFICADO
  // ===================================================================
  function getLast7DaysSetsByMuscle() {
    if (typeof trainingLogs === 'undefined' || typeof getMuscleForExercise !== 'function') return {};
    const d = new Date();
    const base = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6, 12, 0, 0);
    const cutoffStr = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
    const counts = {};
    trainingLogs.forEach(l => {
      if (!l || !l.date || l.date < cutoffStr) return;
      const m = getMuscleForExercise(l.exercise);
      counts[m] = (counts[m] || 0) + (Array.isArray(l.sets) ? l.sets.length : 0);
    });
    return counts;
  }

  function formatTopSetLabel(set) {
    if (!set) return '—';
    const w = parseFloat(set.weight) || 0;
    if (set.unilateral) {
      const rR = parseInt(set.repsR, 10) || 0;
      const rL = parseInt(set.repsL, 10) || 0;
      return w > 0 ? `${w}kg × ${rR}/${rL}` : `${rR}/${rL} reps`;
    }
    const r = parseInt(set.reps, 10) || 0;
    return w > 0 ? `${w}kg × ${r}` : `${r} reps`;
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
        syncRoleBasedUI();
        const mFilter = document.getElementById('chart-exercise-muscle-filter');
        if (!mFilter || typeof trainingLogs === 'undefined') return;
        const prevFilter = mFilter.value;
        const uniqueEx = [...new Set(trainingLogs.map(l => l.exercise))];
        const byMuscle = {};
        uniqueEx.forEach(ex => {
          const m = getMuscleForExercise(ex);
          if (!byMuscle[m]) byMuscle[m] = [];
          byMuscle[m].push(ex);
        });
        const sortedMuscles = Object.keys(byMuscle).sort((a, b) => a.localeCompare(b));
        mFilter.innerHTML = `<option value="ALL">Todos los músculos (${uniqueEx.length})</option>` +
          sortedMuscles.map(m => `<option value="${m}">${m} (${byMuscle[m].length})</option>`).join('');
        mFilter.value = sortedMuscles.includes(prevFilter) ? prevFilter : 'ALL';
        window.FitCloud.filterExercisesByMuscle(false);
      };
      window.initAnalyticsTab.__ftPatched = true;
    }

    if (typeof window.renderMuscleAnalyticsPanel === 'function' && !window.renderMuscleAnalyticsPanel.__ftPatched) {
      window.renderMuscleAnalyticsPanel = function (muscle, containerEl) {
        const mLogs = trainingLogs.filter(l => getMuscleForExercise(l.exercise) === muscle);
        const byDate = {}, byExercise = {};

        mLogs.forEach(l => {
          if (!byDate[l.date]) byDate[l.date] = { volume: 0, sets: 0 };
          let logVol = 0, topSet = null, topScore = -1;

          (l.sets || []).forEach(s => {
            logVol += getSetVolumeSafe(s);
            const w = parseFloat(s.weight) || 0;
            const r = s.unilateral
              ? (Math.min(parseInt(s.repsR, 10) || 0, parseInt(s.repsL, 10) || 0) || Math.max(parseInt(s.repsR, 10) || 0, parseInt(s.repsL, 10) || 0))
              : (parseInt(s.reps, 10) || 0);
            const score = w > 0 ? w * 100 + r : r;
            if (score > topScore) {
              topScore = score;
              topSet = s;
            }
          });

          byDate[l.date].volume += logVol;
          byDate[l.date].sets += (l.sets || []).length;

          if (!byExercise[l.exercise]) {
            byExercise[l.exercise] = { name: l.exercise, sessions: 0, best1RM: 0, lastDate: '', lastTop: '—' };
          }
          const rec = byExercise[l.exercise];
          rec.sessions += 1;
          (l.sets || []).forEach(s => {
            if (isExcluded1RMTech(s.technique)) return;
            const w = parseFloat(s.weight) || 0;
            const r = s.unilateral
              ? (Math.min(parseInt(s.repsR, 10) || 0, parseInt(s.repsL, 10) || 0) || Math.max(parseInt(s.repsR, 10) || 0, parseInt(s.repsL, 10) || 0))
              : (parseInt(s.reps, 10) || 0);
            if (w > 0 && r > 0) {
              const est = Math.round(w * (1 + r / 30));
              if (est > rec.best1RM) rec.best1RM = est;
            }
          });
          if (!rec.lastDate || l.date >= rec.lastDate) {
            rec.lastDate = l.date;
            rec.lastTop = formatTopSetLabel(topSet);
          }
        });

        const dates = Object.keys(byDate).sort();
        const weeklySets = getLast7DaysSetsByMuscle()[muscle] || 0;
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
  // 7. GUÍA TÉCNICA ENRIQUECIDA + CONTROLES ONE-HAND + BLOQUEO GUARDADOS
  // ===================================================================
  function getRichGuideForExercise(exName) {
    const key = normName(exName);
    let nippardEntry = null;
    if (typeof nippardExerciseDB !== 'undefined') {
      for (const m in nippardExerciseDB) {
        const found = nippardExerciseDB[m].find(e => normName(e.name) === key);
        if (found) { nippardEntry = found; break; }
      }
    }
    const detailed = DETAILED_GUIDES[key];
    const nippardCue = nippardEntry?.cue || detailed?.tip || 'Prioriza rango de movimiento completo, control excéntrico (2–3 s) y técnica consistente.';
    const tier = nippardEntry?.tier || null;
    const steps = detailed?.steps || [
      'Ajusta la máquina o postura para que la articulación trabaje alineada y estable.',
      'Controla la fase negativa (bajada/estiramiento) en 2–3 segundos sin soltar el peso.',
      'Ejecuta la fase positiva con intención explosiva y detén la serie al alcanzar fallo técnico.'
    ];
    return { tier, nippardCue, steps };
  }

  function enhanceRenderedWorkoutCard() {
    const container = document.getElementById('exercises-list');
    if (!container || typeof getCurrentDayResolved !== 'function') return;

    // 1) Enriquecer Guía Técnica
    const guideButtons = container.querySelectorAll('button[onclick^="toggleGuide("]');
    guideButtons.forEach(btn => {
      const mb3 = btn.closest('.mb-3');
      if (!mb3) return;
      const guideBox = mb3.querySelector('.border-blue-500\\/25');
      if (!guideBox || guideBox.dataset.ftRichGuide) return;

      const imgBtn = mb3.querySelector('button[onclick^="openImageModal("]');
      let exName = '';
      if (imgBtn) {
        const m = (imgBtn.getAttribute('onclick') || '').match(/openImageModal\('(.+)'\)/);
        if (m) exName = m[1].replace(/\\'/g, "'");
      }
      if (!exName) {
        const h = container.querySelector('h3, h4');
        exName = h ? h.textContent.trim() : '';
      }
      const info = getRichGuideForExercise(exName);
      guideBox.dataset.ftRichGuide = '1';
      guideBox.innerHTML = `
        <div class="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/25 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-purple-300 flex items-center gap-1">
              <i class="ph ph-sparkle"></i> Clave Científica (Nippard)
            </span>
            ${info.tier ? `<span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 border border-purple-400/40">${info.tier}-Tier</span>` : ''}
          </div>
          <p class="text-xs text-slate-200 leading-relaxed">${info.nippardCue}</p>
        </div>
        <div class="space-y-1.5 pt-1">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-blue-300 block">Ejecución paso a paso</span>
          ${info.steps.map((step, i) => `
            <p class="flex items-start gap-2 text-xs text-slate-300 leading-relaxed">
              <span class="w-4 h-4 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/35 text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">${i + 1}</span>
              <span>${step}</span>
            </p>
          `).join('')}
        </div>
      `;
    });

    const { dayInfo } = getCurrentDayResolved();
    if (!dayInfo || !dayInfo.templateId) return;
    const items = getDayItemsByTemplate(viewingProfileId, dayInfo.templateId);
    if (!items || !items.length || (typeof showCompletedScreen !== 'undefined' && showCompletedScreen)) return;
    const item = items[currentExerciseIdx];
    if (!item) return;

    // 2) Bloqueo visual si el ejercicio ya fue guardado en la fecha seleccionada
    const selectedDate = typeof window.getSelectedDateStr === 'function' ? window.getSelectedDateStr() : getTodayStr();
    const lockKey = `${selectedDate}::${item.id}`;
    const isDone = typeof isItemLoggedToday === 'function' && isItemLoggedToday(item);

    if (isDone && !unlockedSlotsToday[lockKey]) {
      const card = container.firstElementChild;
      if (card && !card.querySelector('.ft-lock-banner')) {
        const banner = document.createElement('div');
        banner.className = 'ft-lock-banner mb-3 p-3 rounded-2xl bg-emerald-950/60 border border-emerald-500/40 flex items-center justify-between gap-2';
        banner.innerHTML = `
          <div class="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <i class="ph ph-lock-simple text-base"></i>
            <span>Guardado (${selectedDate.slice(5).split('-').reverse().join('/')}) · Protegido</span>
          </div>
          <button onclick="window.FitCloud.unlockExercise('${lockKey.replace(/'/g, "\\'")}')"
            class="px-2.5 py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold">
            Desbloquear
          </button>
        `;
        card.prepend(banner);
        card.querySelectorAll('input, select').forEach(el => {
          el.disabled = true;
          el.classList.add('opacity-65');
        });
      }
      return;
    }

    // 3) Controles one-hand (-2.5, +2.5, Ant) compatibles con ftUpdateSetField y updateSetData
    const weightInputs = container.querySelectorAll('input[oninput*="\'weight\'"]');
    weightInputs.forEach(inp => {
      const rowWrap = inp.closest('.mb-2\\.5') || inp.closest('.mb-2') || inp.parentElement?.parentElement;
      if (!rowWrap || rowWrap.querySelector('.ft-onehand-bar')) return;

      const attr = inp.getAttribute('oninput') || '';
      const match = attr.match(/(?:ftUpdateSetField|updateSetData)\('(.+)',\s*(\d+),\s*'weight'/);
      if (!match) return;

      const key = match[1];
      const sIdx = parseInt(match[2], 10);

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
      const techDiv = rowWrap.querySelector('.ml-6');
      if (techDiv) rowWrap.insertBefore(bar, techDiv);
      else rowWrap.appendChild(bar);
    });
  }

  // ===================================================================
  // 8. HOOKS GLOBALES (FECHAS, DELOAD, SWAPS, SERIES, TABS)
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
        desc.innerText = 'Sincroniza el Cambio de días directamente por la nube hacia Ariel (le aparecerá la alerta ! roja para actualizar).';
        const payload = {
          v: 2,
          type: 'dates_only',
          target: 'ariel',
          weeklySchedule: readLS(pKey('ariel', 'weeklySchedule'), {}),
          permSchedule: readLS(pKey('ariel', 'permSchedule'), null)
        };
        ta.value = 'FTD1:' + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
        ta.readOnly = true;
        btn.innerText = 'Enviar fechas a Ariel';
        const m = document.getElementById('coach-sync-modal');
        if (m) { m.classList.remove('hidden'); m.classList.add('flex'); }
      };
      window.openCoachSyncModal.__ftPatched = true;
    }

    if (typeof window.executeCoachSyncAction === 'function' && !window.executeCoachSyncAction.__ftPatched) {
      window.executeCoachSyncAction = async function () {
        const pushed = await pushArielDatesToCloud();
        if (typeof closeCoachSyncModal === 'function') closeCoachSyncModal();
        notify(pushed ? '¡Fechas enviadas a Ariel en vivo!' : 'Sin conexión para enviar fechas', !pushed);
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
        syncRoleBasedUI();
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
        const target = parseInt(getCoachSetCounts(viewingProfileId)[exerciseName], 10);
        if (target && target > 0 && Array.isArray(arr)) {
          const isUni = typeof window.isUnilateralExercise === 'function' && window.isUnilateralExercise(exerciseName);
          while (arr.length < target) {
            const last = arr[arr.length - 1] || { weight: '', reps: '', rir: '1' };
            arr.push({
              weight: last.weight ?? '',
              reps: '',
              repsR: '',
              repsL: '',
              myoReps: '',
              myoRepsR: '',
              myoRepsL: '',
              unilateral: isUni,
              rir: last.rir ?? '1',
              technique: 'normal',
              techNote: '',
              done: false
            });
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
        if (typeof isAdminSession !== 'undefined' && isAdminSession) {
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
        if (typeof isAdminSession !== 'undefined' && isAdminSession) {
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
        if (typeof isAdminSession !== 'undefined' && isAdminSession) {
          if (viewingProfileId === 'ariel') {
            pushArielRoutineStructureToCloud(`Cambio a ${newName}`);
          } else if (viewingProfileId === 'alvaro') {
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
        }
        scheduleOwnCloudPush(350);
      };
      window.changeSlotExercise.__ftPatched = true;
    }

    if (typeof window.confirmCombineExercises === 'function' && !window.confirmCombineExercises.__ftPatched) {
      const origComb = window.confirmCombineExercises;
      window.confirmCombineExercises = function () {
        origComb.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession) {
          const syncCb = document.getElementById('combine-sync-ariel');
          if (viewingProfileId === 'ariel' || !syncCb || syncCb.checked) {
            pushArielRoutineStructureToCloud('Nueva Super Serie');
          }
        }
        scheduleOwnCloudPush(350);
      };
      window.confirmCombineExercises.__ftPatched = true;
    }

    if (typeof window.ungroupSuperset === 'function' && !window.ungroupSuperset.__ftPatched) {
      const origUngroup = window.ungroupSuperset;
      window.ungroupSuperset = function () {
        const res = origUngroup.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'ariel') {
          pushArielRoutineStructureToCloud('Super Serie separada');
        }
        scheduleOwnCloudPush(350);
        return res;
      };
      window.ungroupSuperset.__ftPatched = true;
    }

    if (typeof window.resetDayLayout === 'function' && !window.resetDayLayout.__ftPatched) {
      const origReset = window.resetDayLayout;
      window.resetDayLayout = function () {
        const res = origReset.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'ariel') {
          pushArielRoutineStructureToCloud('Rutina restaurada');
        }
        scheduleOwnCloudPush(350);
        return res;
      };
      window.resetDayLayout.__ftPatched = true;
    }

    if (typeof window.saveScheduleChanges === 'function' && !window.saveScheduleChanges.__ftPatched) {
      const origSched = window.saveScheduleChanges;
      window.saveScheduleChanges = function () {
        origSched.apply(this, arguments);
        if (typeof isAdminSession !== 'undefined' && isAdminSession) {
          const syncCb = document.getElementById('schedule-sync-ariel');
          if (viewingProfileId === 'ariel' || !syncCb || syncCb.checked) {
            pushArielDatesToCloud();
          }
        }
        scheduleOwnCloudPush(350);
      };
      window.saveScheduleChanges.__ftPatched = true;
    }

    ['saveSlotData', 'saveSupersetData', 'saveBodyLog', 'saveLissLog', 'saveReadiness', 'saveSetupMemo', 'resetExerciseSwap'].forEach(name => {
      if (typeof window[name] === 'function' && !window[name].__ftAutoSync) {
        const orig = window[name];
        window[name] = function () {
          const res = orig.apply(this, arguments);
          if (name === 'resetExerciseSwap' && typeof isAdminSession !== 'undefined' && isAdminSession && viewingProfileId === 'ariel') {
            pushArielRoutineStructureToCloud('Ejercicio restaurado');
          }
          scheduleOwnCloudPush(350);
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
          syncRoleBasedUI();
          cleanAllVersionLabels();
          return res;
        };
        window[name].__ftRoleSync = true;
      }
    });
  }

  // ===================================================================
  // 9. AUTENTICACIÓN, VISIBILIDAD Y API window.FitCloud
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
    checkPendingCoachUpdates();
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
    version: APP_VERSION,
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
    syncOwnCloud: scheduleOwnCloudPush,
    pushArielStructure: pushArielRoutineStructureToCloud,
    pushArielDates: pushArielDatesToCloud,
    notifyArielSetCount(exName, len) {
      if (typeof isAdminSession === 'undefined' || !isAdminSession) return;
      if (!exName || !len) return;
      const aCounts = getCoachSetCounts('ariel');
      aCounts[exName] = len;
      setCoachSetCounts('ariel', aCounts);
      pushArielRoutineStructureToCloud(`Ajuste de series en ${exName}`);
    },
    enhanceCard: enhanceRenderedWorkoutCard,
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
    unlockExercise(lockKey) {
      unlockedSlotsToday[lockKey] = true;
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
      const cur = activeExerciseInputs[key][sIdx];
      cur.weight = prev.weight;
      cur.reps = prev.reps;
      cur.rir = prev.rir;
      if (prev.unilateral || prev.repsR !== undefined || prev.repsL !== undefined) {
        cur.repsR = prev.repsR ?? '';
        cur.repsL = prev.repsL ?? '';
      }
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
        const m = getMuscleForExercise(ex);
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

      if (prevEx && [...exSelect.options].some(o => o.value === prevEx)) exSelect.value = prevEx;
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
      try {
        await navigator.clipboard.writeText(txt);
        notify('Notas copiadas al portapapeles');
      } catch {}
    },
    clearBetaNotes() {
      writeLS('fittracker::betaNotes', []);
      renderBetaNotesList();
    }
  };

  function startFitCloud() {
    cleanAllVersionLabels();
    injectCloudAndUpgradeUI();
    injectDrawerAndHeaderUpgrades();
    patchAnalytics();
    attachAppUpgradesAndHooks();
    loadUserSession();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkPendingCoachUpdates();
    });
    window.addEventListener('online', () => {
      checkPendingCoachUpdates();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startFitCloud);
  } else {
    startFitCloud();
  }
})();
