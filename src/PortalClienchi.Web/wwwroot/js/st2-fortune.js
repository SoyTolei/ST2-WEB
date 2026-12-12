/**
 * Galletita de la fortuna del globo del blobatar: una por persona por día (hora Argentina).
 * Arranca cerrada ("tocá para abrirla"); al tocarla se abre y la frase queda en la rotación
 * hasta el día siguiente. Cada persona recorre todas las frases sin repetir hasta terminarlas,
 * y dos personas el mismo día no tienen la misma.
 *
 * Que ya la abrió se guarda en este navegador (si se pierde, solo hay que volver a abrirla).
 */

const FORTUNES = [
  "El pendiente que más postergás es el que más rápido se resuelve.",
  "Hoy una pregunta bien hecha te ahorra una tarde de idas y vueltas.",
  "Lo que hoy parece un problema, en una semana es una anécdota.",
  "La mejor idea del día aparece cuando dejás de buscarla.",
  "Un mate a tiempo resuelve más que tres reuniones.",
  "Hoy alguien va a valorar algo que hiciste sin que lo pidieran.",
  "Lo simple casi siempre funciona mejor que lo complicado.",
  "El orden de hoy es la tranquilidad de mañana.",
  "Revisá dos veces, enviá una.",
  "Una buena noticia viene en camino; dejale lugar en la agenda.",
  "Pedir ayuda también es saber hacer el trabajo.",
  "Lo que empezás con calma, lo terminás antes.",
  "Hoy conviene escuchar un poco más de lo que hablás.",
  "La paciencia de hoy es el resultado de mañana.",
  "Ese mail que no querés contestar se contesta en dos líneas.",
  "Un paso chico todos los días llega más lejos que un salto de vez en cuando.",
  "Hoy tu intuición viene afinada: hacele caso.",
  "El que anota, no se olvida.",
  "La respuesta que buscás está en la pregunta que todavía no hiciste.",
  "Hoy es buen día para cerrar lo que quedó abierto.",
  "Un error a tiempo vale más que un acierto tarde.",
  "Lo urgente grita; lo importante espera. No te olvides de lo importante.",
  "La mejor planilla es la que alguien más entiende.",
  "Cortar cinco minutos también es avanzar.",
  "Lo que compartís hoy, vuelve multiplicado.",
  "Hoy una charla corta destraba algo que venía trabado.",
  "No todo lo que llega con urgencia es urgente.",
  "El día rinde más si arrancás por lo que menos ganas te da.",
  "Una sonrisa en una reunión cambia el tono de toda la tarde.",
  "Hoy vas a encontrar algo que dabas por perdido.",
  "La constancia le gana al talento que no se presenta.",
  "Si algo se repite tres veces, merece una solución.",
  "Hoy el equipo suma más que la suma de las partes.",
  "Lo bien hecho no necesita explicarse dos veces.",
  "Un buen descanso también es parte del trabajo.",
  "Hoy un detalle chico hace una gran diferencia.",
  "La curiosidad abre puertas que la costumbre deja cerradas.",
  "Antes de responder, respirá. Después, respondé mejor.",
  "Lo que no se mide, no se mejora; lo que no se disfruta, tampoco.",
  "Hoy es un buen día para aprender algo que no sabías que necesitabas.",
  "La lista de mañana, armada hoy, vale doble.",
  "No hay atajo más rápido que hacerlo bien la primera vez.",
  "Alguien cerca tuyo necesita una mano; quizás seas vos quien se la dé.",
  "Un agradecimiento a tiempo vale más que cualquier regalo.",
  "Hoy lo difícil se vuelve posible y lo posible, sencillo.",
  "El caos de hoy es el procedimiento de mañana.",
  "Una idea anotada vale más que diez recordadas.",
  "Hoy conviene decir que sí a lo nuevo.",
  "Lo que se hace con ganas se nota.",
  "La mejor manera de terminar es empezar.",
  "Hoy tu buena onda contagia más de lo que creés.",
  "El viernes siempre llega; hacé que el martes también valga la pena.",
  "Un problema bien explicado está medio resuelto.",
  "Hoy no hace falta tener todas las respuestas, solo la próxima.",
  "Lo que se comparte a tiempo no se convierte en urgencia.",
  "Tomate un segundo para mirar lo que ya lograste.",
  "Hoy alguien te va a sorprender para bien.",
  "Las cosas buenas llevan tiempo; las muy buenas, un poco más.",
  "Un buen café y una buena lista: no se necesita mucho más.",
  "La duda de hoy es el aprendizaje de mañana.",
  "Hoy conviene ir de a una cosa por vez.",
  "Lo que hoy cuesta, mañana sale solo.",
  "El mejor momento para ordenar era ayer; el segundo mejor es hoy.",
  "Hoy una puerta que parecía cerrada está entornada.",
  "La claridad vale más que la velocidad.",
  "Si no sabés por dónde empezar, empezá por lo más chico.",
  "Hoy lo que sembraste empieza a dar frutos.",
  "Un buen equipo no es el que nunca se equivoca, es el que se ayuda.",
  "La calma también es una forma de avanzar.",
  "Hoy te va a salir algo a la primera. Disfrutalo.",
  "Las mejores soluciones suelen caber en una oración.",
  "Hoy es buen día para preguntar \"¿y si lo hacemos distinto?\".",
  "Lo que no se dice, no se puede resolver.",
  "Un reconocimiento sincero mejora el día de dos personas.",
  "Hoy el reloj está de tu lado.",
  "El esfuerzo de hoy no se ve todavía, pero se va a ver.",
  "No es magia: es práctica.",
  "Hoy conviene dejar para mañana solo lo que mañana se hace mejor.",
  "La mejor herramienta es la que sabés usar.",
  "Una buena pausa evita un mal apuro.",
  "Hoy vas a tener una idea que vale la pena contar.",
  "Lo que hoy explicás con paciencia, mañana no lo tenés que repetir.",
  "Lo perfecto puede esperar; lo bueno, hoy está listo.",
  "Hoy algo que venías esperando se destraba.",
  "El humor es la forma más rápida de bajar la tensión.",
  "Cada tarea cerrada es espacio libre para algo mejor.",
  "Hoy es un buen día para ordenar el escritorio, el de verdad y el de la pantalla.",
  "Las preguntas simples suelen tener respuestas valiosas.",
  "Hoy una mano tendida vuelve con otra mano.",
  "Lo que hacés todos los días es lo que te define.",
  "Hoy la suerte acompaña a quien se anima a proponer.",
  "Un buen cierre de día hace un buen comienzo del siguiente.",
  "Nadie sabe todo; entre todos se sabe bastante.",
  "Hoy vale la pena estirar las piernas y mirar por la ventana.",
  "Lo complicado, dividido en partes, deja de serlo.",
  "Hoy alguien te va a agradecer algo que ya ni recordabas.",
  "La experiencia es lo que queda después de cada error bien aprovechado.",
  "Hoy conviene confiar en el proceso.",
  "Una buena costumbre vale más que mil buenas intenciones.",
  "Lo que hoy aprendés, mañana se lo enseñás a alguien.",
  "Hoy vas a terminar algo que empezaste hace rato.",
  "El orden no es rigidez: es libertad para pensar en otra cosa.",
  "Hoy las cosas salen mejor si las hacés con tiempo.",
  "Un mensaje claro ahorra tres aclaraciones.",
  "Hoy te espera una conversación que vale la pena.",
  "La mejor manera de predecir el futuro es planificarlo.",
  "Lo que hoy parece rutina, mañana es oficio.",
  "Hoy lo que buscás está más cerca de lo que pensás.",
  "Saber decir \"no sé\" es el primer paso para saber.",
  "Hoy un pequeño cambio trae un gran alivio.",
  "Las ideas crecen cuando se comparten.",
  "Hoy conviene empezar por lo que más energía te da.",
  "El trabajo bien hecho se defiende solo.",
  "Hoy no corras: llegá.",
  "Hay días para sembrar y días para cosechar. Hoy, un poco de los dos.",
  "Hoy alguien va a necesitar tu experiencia. Compartila.",
  "Lo que resolvés con amabilidad no vuelve como problema.",
  "Hoy el café sabe mejor y las tareas pesan menos.",
  "La mejor versión de hoy no es la perfecta, es la terminada.",
  "Hoy conviene cuidar la energía para la tarde.",
  "Una buena pregunta vale más que una respuesta apurada.",
  "Hoy algo que parecía difícil se vuelve sencillo.",
  "El que espera con paciencia, encuentra la planilla abierta.",
  "Hoy es un buen día para empezar algo nuevo.",
  "Las cosas importantes rara vez hacen ruido.",
  "Hoy tu esfuerzo va a ser visto.",
  "Escribilo hoy y mañana te vas a agradecer.",
  "Hoy la tranquilidad es tu superpoder.",
  "Lo que se hace en equipo se festeja en equipo.",
  "Hoy una mirada distinta encuentra la solución.",
  "No hay día malo que no mejore con algo dulce.",
  "Hoy las buenas noticias llegan por donde menos las esperás.",
  "Cada día trae una oportunidad; algunos traen dos.",
  "Hoy conviene soltar lo que no depende de vos.",
  "Lo que empieza con una sonrisa suele terminar bien.",
  "Hoy vas a cerrar el día con la sensación de haber avanzado.",
];

/**
 * Frases de autores (Julio Cortázar, Charles Bukowski, Alejandro Dolina, Indio Solari, Dostoievski, Nietzsche), elegidas de listas más
 * largas: afuera quedaron las de amor y sexo, muerte, alcohol, política o religión, las que pueden
 * caer mal en el trabajo y las que circulan con su nombre pero no son suyas (o están repetidas).
 */
const CORTAZAR = [
  "Hasta lo inesperado acaba en costumbre cuando se ha aprendido a soportar.",
  "Creo que todos tenemos un poco de esa bella locura que nos mantiene andando cuando todo alrededor es tan insanamente cuerdo.",
  "La explicación es un error bien vestido.",
  "No puede ser que estemos aquí para no poder ser.",
  "Probablemente de todos nuestros sentimientos el único que no es verdaderamente nuestro es la esperanza. La esperanza le pertenece a la vida, es la vida misma defendiéndose.",
  "Cada vez sospecho más que estar de acuerdo es la peor de las ilusiones.",
  "Mi interés se tornó bien pronto analítico. Cansado de maravillarme quise saber; he ahí el invariable y funesto fin de toda aventura.",
  "No sé hablar de la felicidad, pero eso no quiere decir que no la haya tenido.",
  "Nada está perdido si se tiene el valor de proclamar que todo está perdido y hay que empezar de nuevo.",
  "Mira, sólo hay un medio para matar los monstruos; aceptarlos.",
  "Los libros van siendo el único lugar de la casa donde todavía se puede estar tranquilo.",
  "¿Quién está dispuesto a desplazarse, a desaforarse, a descentrarse, a descubrirse?",
  "No renuncio a nada, simplemente hago lo que puedo para que las cosas me renuncien a mi.",
  "Por mi parte ya me había acostumbrado a que me pasaran cosas modestamente excepcionales.",
  "Las palabras nunca alcanzan cuando lo que hay que decir desborda el alma.",
  "Cuando llovía me entraba el agua hasta el alma.",
  "En realidad las cosas verdaderamente difíciles son todo lo que la gente cree poder hacer a cada momento.",
  "Mi maligna manera de entender el mundo me ayudaba a reírme por lo bajo.",
  "Pero lo malo del sueño no es el sueño. Lo malo es eso que llaman despertarse.",
  "¿Por qué no aceptar lo que estaba ocurriendo sin pretender explicarlo, sin sentar las nociones del orden y de desorden?",
  "En literatura no hay buenos temas y malos temas: solamente hay un buen o un mal tratamiento del tema.",
  "Vos no elegís la lluvia que te va a calar hasta los huesos cuando salís de un concierto.",
  "Ya para entonces me había dado cuenta de que buscar era mi signo, emblema de los que salen de noche sin propósito fijo, razón de los matadores de brújulas.",
  "Le encantaban los líos inverosímiles en que andaba metida siempre por causa del fracaso de las leyes en su vida.",
  "La vida, como un comentario de otra cosa que no alcanzamos, y que está ahí al alcance del salto que no damos.",
  "Cómo podía yo sospechar que aquello que parecía tan mentira era verdadero.",
  "La cultura es el ejercicio profundo de la identidad.",
  "Hacés demasiado caso de unas pocas metáforas.",
  "Usaba las haches como penicilina.",
  "Sonreía sin sorpresa, convencida como yo que un encuentro casual era lo menos casual en nuestras vidas.",
];

const BUKOWSKI = [
  "Algunas personas no enloquecen nunca. Qué vida tan horrible deben tener.",
  "Me gusta pensar en todas esas personas que me enseñaron cosas que nunca había imaginado antes.",
  "Casi siempre, lo mejor de la vida consiste en no hacer nada en absoluto, en pasar el tiempo reflexionando.",
  "Cuidado con aquellos que buscan multitudes.",
  "La diferencia entre un valiente y un cobarde, es que un cobarde se lo piensa dos veces antes de saltar a la jaula con un león. El valiente simplemente no sabe lo que es un león.",
  "El conocimiento, si no se sabe aplicar, es peor que la ignorancia.",
  "El individuo bien equilibrado está loco.",
  "Son las 4:30 de la mañana. Siempre son las 4:30 de la mañana.",
  "A veces sales de la cama en la mañana y piensas que no lo podrás lograr, pero te ríes por dentro porque recuerdas todas las veces que te has sentido de esa forma.",
  "Soy un genio pero nadie lo sabe aparte de mí.",
  "Por lo general, llevo algo para leer así no tengo que ver a las personas.",
  "La distancia más corta entre dos puntos por lo general es insoportable.",
  "La poesía es lo que pasa cuando más nada pasa.",
  "Quería todo el mundo o nada.",
  "Estarás solo con los dioses y las noches arderán con fuego. Cabalgarás en la vida hacia la risa perfecta. Es la única pelea que vale la pena.",
  "Eso era todo lo que un hombre necesitaba: esperanza.",
  "Toquen el violín. Bailen la danza del vientre. Planten tulipanes bajo la lluvia. Pero no escriban poesía.",
  "Los perros tienen pulgas, las personas tienen problemas.",
  "Hubo un poco de música; la vida parecía entonces un poco más agradable, mejor.",
  "Es mejor hacer algo aburrido con estilo que algo peligroso sin él.",
  "Cuanto menos necesitaba, mejor me sentía.",
  "Lo que importa es lo bien que camines a través del fuego.",
  "Sólo hay dos cosas malas con el dinero: tener demasiado o muy poco.",
  "Un intelectual dice algo simple de una manera difícil. Un artista dice algo difícil de una manera sencilla.",
  "Hay veces que un hombre tiene que luchar tanto por la vida que no tiene tiempo de vivirla.",
  "Las personas son extrañas: están constantemente enojadas por cosas triviales, pero en un asunto importante como desperdiciar totalmente sus vidas, apenas parecen darse cuenta.",
  "El mal gusto crea muchos más millonarios que el buen gusto.",
  "Creo que la única vez en que la mayoría de las personas piensan en la injusticia, es cuando les sucede a ellas.",
  "El alma libre es rara, pero la reconoces cuando la ves. Básicamente porque te sientes bien, muy bien, cuando estás cerca de ellas o con ellas.",
  "La bondad se puede encontrar a veces en medio del infierno.",
  "Lo que más me asusta es que lleguemos a amar nuestras cadenas.",
  "No hay nada peor que demasiado tarde.",
  "La gente es el mayor espectáculo del mundo. Y no se paga entrada.",
];

const DOLINA = [
  "El arte es la rebelión del hombre ante la malvada estupidez de los sucesos cotidianos.",
  "El arte necesita nostalgia. No se puede ser artista si no se ha perdido algo.",
  "Todo viajero es la mitad de sí mismo. No hay lugar en los aviones para llevar las cosas que lo completan. Esquinas, gestos, personas, vientos, olores, tapiales, saludos, colores y miradas no caben en las valijas.",
  "Uno no encontrará en sitio alguno nada que no haya llevado consigo. Para comprender que uno es un tonto no es necesario trasladarse a Katmandú.",
  "El arte y el amor son las pocas posibilidades de encuentro que el universo presenta.",
  "Si nos espera el olvido, tratemos de no merecerlo.",
  "Algunas cosas las ignoro, otras no las sé y la mayoría ni las sospecho.",
  "Nadie llega a ninguna parte, las ciudades huyen y se esconden. Ejércitos de caminantes señalan falsos rumbos. Hemos nacido para no llegar.",
  "Cualquier cosa es preferible a esa mediocridad eficiente, a esa miserable resignación que algunos llaman madurez.",
  "Las aventuras verdaderamente grandes son aquellas que mejoran el alma de quien las vive.",
  "La esperanza prospera aún bajo las condiciones más inadecuadas.",
  "El carácter inevitable de la derrota sólo desalienta a los cobardes.",
  "Los hombres nobles eluden un esfuerzo realizando otro mucho mayor. Por no arrancar una rosa, construyen un palacio. Por no escuchar un reproche, ejercen la rectitud toda la vida. Por no bajarse del caballo, conquistan el Asia.",
  "Aprendan a soñar los que se contentan con sacar la lotería…",
  "Siempre es recomendable recorrer la vida a contramano.",
  "Uno entra al baile y no espera comprensión.",
  "Cuanto menos perspicaz sea uno más fácil le será pensar que todo se repite.",
  "No hay sueño más grande en la vida que el Sueño del Regreso. El mejor camino es el camino de vuelta, que es también el camino imposible.",
  "Ignorar las consecuencias de los propios actos, eso es el infierno.",
  "El oráculo no adivina el futuro: sólo ejerce un arte del enunciado en que ningún hecho sobreviniente puede contradecirlo.",
  "La obra no puede ser mejor que el artista.",
  "El aventurero actual ha aprendido a contentarse con sombras de emoción. La televisión y el cine son sus melancólicos proveedores de asombro.",
  "La sorpresa constante no sorprende.",
  "Algunos estamos condenados a ser ese segundo microbio que viene a provocar un resfriado que ya estaba.",
  "Las líneas de las manos no son otra cosa que la consecuencia de que la mano se cierra por la palma.",
  "La inminencia es más importante que el momento mismo.",
  "Cualquier signo puede aproximarnos a cualquier significado. Leer es decidir.",
];

const INDIO = [
  "Si no hay amor que no haya nada entonces, alma mía.",
  "La belleza es siempre temible.",
  "Lo mejor de nuestra piel es que no nos deja huir.",
  "No nos dimos nada más, sólo un buen gesto.",
  "El lujo es vulgaridad, dijo, y me conquistó.",
  "Violencia es mentir.",
  "Tu negocio es muy difícil de explicar y fácil de enseñar.",
  "Siempre fui menos que mi reputación.",
  "Cuando la noche es más oscura se viene el día en tu corazón.",
  "Las despedidas son de esos dolores dulces.",
  "Vivir solo cuesta vida.",
  "Lo que me arruinaría sería tener que ser un miserable para poder disfrutar del confort.",
  "Sólo aspiro a que la muerte me encuentre vivo.",
  "Es difícil ser honesto cuando sos inteligente.",
];

/** Dostoievski y Nietzsche (12/12/2026): mismo filtro; de sus listas quedaron afuera además las inventadas que circulan con su nombre. */
const DOSTOIEVSKI = [
  "Cien sospechas no son una prueba.",
  "El más inteligente de todos, en mi opinión, es el hombre que se hace llamar tonto al menos una vez al mes.",
  "¿Qué puede ser más inverosímil que la realidad?",
  "Tengo un plan nuevo: volverme loco.",
  "Yo digo que dejemos que el mundo se vaya al infierno, pero siempre debería tomar antes mi té.",
  "¡Al decir tonterías uno llega a la verdad! Hablo tonterías, por lo tanto, soy humano.",
  "Todo el trabajo del hombre parece consistir en demostrarse a sí mismo cada minuto que es un hombre y no una tecla de piano.",
  "Es la vida lo que importa, nada más que la vida: el proceso de descubrir, no el descubrimiento en sí mismo.",
  "El hombre, como un jugador de ajedrez, está más interesado en el proceso de alcanzar su objetivo que en el objetivo en sí.",
  "¡Es increíble lo que un rayo de sol puede hacer por un hombre!",
  "Ser demasiado consciente es una enfermedad, una verdadera y completa enfermedad.",
  "Después de un fracaso, los planes mejor elaborados parecen absurdos.",
  "Es mejor equivocarse a su manera que acertar a la manera de otro.",
  "Nada en el mundo es más difícil que decir la verdad, y nada es más fácil que la adulación.",
  "Al hombre solo le gusta contar sus problemas; no calcula su felicidad.",
  "Se necesita algo más que inteligencia para actuar inteligentemente.",
  "Dar un nuevo paso, pronunciar una nueva palabra, es lo que más teme la gente.",
  "Mucha infelicidad ha llegado al mundo debido al desconcierto y a las cosas que no se dicen.",
  "Correcto o incorrecto, es muy agradable romper algo de vez en cuando.",
  "¿Pero cómo podrías vivir y no tener una historia que contar?",
  "En la mayoría de los casos, las personas son mucho más ingenuas y sencillas de lo que uno generalmente supone. Y nosotros también.",
  "Hoy en día, casi todas las personas capaces tienen mucho miedo de ser ridículas, y son miserables por eso.",
  "El hombre es infeliz porque no sabe que es feliz; solo por eso.",
  "La belleza salvará al mundo.",
];
const NIETZSCHE = [
  "Lo que no me mata, me hace más fuerte.",
  "Sin música, la vida sería un error.",
  "Quien tiene un porqué para vivir puede soportar casi cualquier cómo.",
  "No hay hechos, solo interpretaciones.",
  "Hay que tener un caos dentro de sí para dar a luz una estrella danzarina.",
  "La ventaja de tener mala memoria es que se goza muchas veces de las mismas cosas por primera vez.",
  "El que no tiene dos terceras partes de su jornada para sí mismo es un esclavo.",
  "Las convicciones son enemigos de la verdad más peligrosos que las mentiras.",
  "El camino a todas las cosas grandes pasa por el silencio.",
  "La madurez del hombre es haber vuelto a encontrar la seriedad con la que jugaba cuando era niño.",
  "Nadie puede construirte el puente por el que precisamente tú tienes que cruzar el río de la vida.",
  "La serpiente que no puede mudar de piel perece. Lo mismo ocurre con los espíritus a los que se les impide cambiar de opinión.",
  "La mentira más común es aquella con la que las personas se engañan a sí mismas.",
  "A veces la gente no quiere escuchar la verdad porque no quiere que sus ilusiones se vean destruidas.",
  "Cuanto más alto volamos, más pequeños parecemos a quienes no pueden volar.",
  "Quien con monstruos lucha cuide de no convertirse a su vez en monstruo. Cuando miras largo tiempo a un abismo, el abismo también mira dentro de ti.",
  "El arte existe para que la realidad no nos destruya.",
];

/**
 * Todas juntas, intercaladas: los autores van turnándose (Cortázar, Bukowski, Dolina, Indio) y
 * mandan las citas: de las frases propias entra una de cada cuatro (≈ 3 citas por cada propia).
 */
const OWN_EVERY = 4;
const POOL = (() => {
  const lists = [
    CORTAZAR.map((text) => ({ text, author: "Julio Cortázar" })),
    BUKOWSKI.map((text) => ({ text, author: "Charles Bukowski" })),
    DOLINA.map((text) => ({ text, author: "Alejandro Dolina" })),
    INDIO.map((text) => ({ text, author: "Indio Solari" })),
    DOSTOIEVSKI.map((text) => ({ text, author: "Fiódor Dostoievski" })),
    NIETZSCHE.map((text) => ({ text, author: "Friedrich Nietzsche" })),
  ];
  const quotes = [];
  for (let i = 0; quotes.length < lists.reduce((n, l) => n + l.length, 0); i++) {
    for (const list of lists) if (i < list.length) quotes.push(list[i]);
  }
  const own = FORTUNES.filter((_, i) => i % OWN_EVERY === 0).map((text) => ({ text, author: "" }));
  const out = [];
  let o = 0;
  quotes.forEach((quote, i) => {
    out.push(quote);
    // Reparte las propias en forma pareja entre las citas.
    const until = Math.round(((i + 1) * own.length) / quotes.length);
    while (o < until) out.push(own[o++]);
  });
  while (o < own.length) out.push(own[o++]);
  return out;
})();

const STORE_PREFIX = "st2-galletita:";
/** Si el storage no anda, que al menos quede abierta mientras dure la página. */
const openedThisSession = new Set();

function argentinaDate() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function hashText(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Frase del día para esa persona: recorre la lista entera antes de repetir. */
function fortuneIndex(email, date) {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return (day + hashText(String(email || "").toLowerCase())) % POOL.length;
}

/** { opened, text } de la galletita de hoy para ese correo. */
export function todaysFortune(email) {
  const key = String(email || "").trim().toLowerCase();
  if (!key) return null;
  const date = argentinaDate();
  let opened = false;
  try {
    opened = localStorage.getItem(STORE_PREFIX + key) === date;
  } catch { /* sin storage: vale lo de esta página */ }
  opened = opened || openedThisSession.has(key);
  const { text, author } = POOL[fortuneIndex(key, date)];
  return { opened, text, author };
}

/** Abre la galletita de hoy (queda abierta hasta mañana). */
export function openTodaysFortune(email) {
  const key = String(email || "").trim().toLowerCase();
  if (!key) return;
  try {
    localStorage.setItem(STORE_PREFIX + key, argentinaDate());
  } catch { /* ignore */ }
  openedThisSession.add(key);
}

export const FORTUNE_COUNT = POOL.length;

/** Pixel art de la galletita (img/galleta, PNG animados; los del medio se reproducen una sola vez). */
const COOKIE = (file) => `/img/galleta/${file}?v=20261201`;
export const COOKIE_IDLE = COOKIE("galleta_1_entera.png");
export const COOKIE_OPEN = COOKIE("galleta_abierta.png");
/** Rajadura, se parte, mitades con el papelito: 8 cuadros de 90 ms cada uno. */
const OPENING = ["galleta_2_rajadura.png", "galleta_3_partiendose.png", "galleta_4_mitades_y_papelito.png"];
const STEP_MS = 720;

let preloaded = false;
/** Se descargan antes de tocarla, así la animación no se traba. */
export function preloadCookie() {
  if (preloaded) return;
  preloaded = true;
  for (const file of OPENING) {
    const img = new Image();
    img.src = COOKIE(file);
  }
}

let pop = null;

/**
 * Abre la galletita debajo del globo: se raja, se parte, suelta el papelito y aparece la frase.
 * Se cierra tocando afuera, con Esc o sola a los 12 s. onReveal avisa cuando sale el papelito
 * y onClose cuando se fue.
 */
export function playFortuneOpening(anchor, text, onClose, onReveal, author = "", { instant = false } = {}) {
  pop?.close();
  const r = anchor.getBoundingClientRect();
  const el = document.createElement("div");
  el.className = "st2-fortune-pop";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Frase del día");
  const width = 300;
  const left = Math.round(Math.min(Math.max(12, r.left + r.width / 2 - width / 2), window.innerWidth - 12 - width));
  el.style.cssText = `left:${left}px;top:${Math.round(r.bottom + 10)}px;width:${width}px;`
    + `--st2-fortune-arrow:${Math.round(r.left + Math.min(r.width / 2, 40) - left)}px`;
  el.innerHTML = `
    <div class="st2-fortune-pop__cookie"></div>
    <p class="st2-fortune-pop__paper"><span class="st2-fortune-pop__text"></span><span class="st2-fortune-pop__author"></span></p>`;
  document.body.appendChild(el);
  const stage = el.querySelector(".st2-fortune-pop__cookie");
  const paper = el.querySelector(".st2-fortune-pop__paper");
  el.querySelector(".st2-fortune-pop__text").textContent = author ? `«${text}»` : text;
  const authorEl = el.querySelector(".st2-fortune-pop__author");
  if (author) authorEl.textContent = `— ${author}`;
  else authorEl.remove();

  // instant: ya estaba abierta (se vuelve a mirar la frase): galletita partida y papelito, sin animación.
  const reduced = instant || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const frames = reduced ? [OPENING[OPENING.length - 1]] : OPENING;
  const timers = [];
  frames.forEach((file, i) => {
    timers.push(window.setTimeout(() => {
      // Una imagen nueva por paso: así cada PNG arranca desde su primer cuadro.
      const img = new Image(216, 120);
      img.alt = "";
      img.draggable = false;
      img.src = COOKIE(file);
      stage.replaceChildren(img);
    }, i * STEP_MS));
  });
  timers.push(window.setTimeout(() => {
    paper.classList.add("is-shown");
    onReveal?.();
  }, frames.length * STEP_MS - (reduced ? 720 : 120)));
  timers.push(window.setTimeout(() => close(), frames.length * STEP_MS + 12_000));

  const onPointer = (e) => {
    if (!el.contains(e.target) && !anchor.contains(e.target)) close();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  const close = () => {
    if (pop?.el !== el) return;
    pop = null;
    const revealed = paper.classList.contains("is-shown");
    timers.forEach((t) => window.clearTimeout(t));
    if (!revealed) onReveal?.();
    document.removeEventListener("pointerdown", onPointer, true);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", close);
    el.classList.remove("is-open");
    window.setTimeout(() => el.remove(), reduced ? 0 : 220);
    onClose?.();
  };
  pop = { el, close };
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("keydown", onKey);
  window.addEventListener("resize", close);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-open")));
}
