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
      box.className = `text-xs text
