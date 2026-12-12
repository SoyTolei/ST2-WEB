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
 * largas: afuera quedaron las de sexo, muerte, alcohol, política o religión, las que pueden
 * caer mal en el trabajo y las que circulan con su nombre pero no son suyas (o están repetidas).
 * Todos con filtro amplio (pedido del usuario): las de AMOR van siempre (son lindas y bien recibidas).
 * Dostoievski y Nietzsche (189 + 95, de unas 350): el usuario pidió un filtro más amplio. Entran amor, dolor y
 * humor ácido ("es agradable romper algo de vez en cuando"); afuera solo religión, sexo, alcohol, crimen,
 * frases sobre las mujeres y las repetidas.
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
  "Todo mañana es la pizarra donde te invento y te dibujo.",
  "Fui una letra de tango para tu indiferente melodía.",
  "No hay como compartir una almohada, eso aclara completamente las ideas; a veces hasta acaba con ellas, lo cual es una tranquilidad.",
  "La cosidad, ese desagradable sentimiento de que allí donde termina nuestra presunción, empieza nuestro castigo.",
  "Siempre fuiste mi espejo, quiero decir que para verme tenía que mirarte.",
  "Me daba asco pensar así, una vez más estar pensando todo lo que a los otros les bastaba sentir.",
  "Déjame entrar, déjame ver algún día como ven tus ojos.",
  "Y mirá que apenas nos conocíamos y ya la vida urdía lo necesario para desencontrarnos minuciosamente.",
  "Por eso no seremos nunca la pareja perfecta, la tarjeta postal, si no somos capaces de aceptar que sólo en la aritmética el dos nace del uno más el uno.",
  "Regalos insignificantes como un beso en un momento inesperado o un papel escrito a las apuradas. Pueden ser valorados más que una joya.",
  "En algún lugar debe haber un basural donde están amontonadas las explicaciones. Una sola cosa inquieta en este justo panorama: lo que pueda ocurrir el día en que alguien consiga explicar también el basural.",
  "La gente se cree amiga porque coincide algunas horas por semana en un sofá, una película, a veces una cama, o porque le toca hacer el mismo trabajo en la oficina.",
  "No te voy a cansar con más poemas. Digamos que te dije nubes, tijeras, barriletes, lápices, y acaso alguna vez sonreíste.",
  "Pobre amor el que de pensamiento se alimenta.",
  "Y diré las palabras que se dicen, y comeré las cosas que se comen, y soñaré las cosas que se sueñan, y sé muy bien que no estarás.",
  "Buscás eso que llamas la armonía, pero la buscás justo ahí donde acabas de decir que no está, entre los amigos, la familia, en la ciudad…",
  "Hay ausencias que representan un verdadero triunfo.",
  "Si caes te levanto y si no, me acuesto contigo.",
  "Sintió una especie de ternura rencorosa, algo tan contradictorio que debía ser la verdad misma.",
  "Los rasgos antropomórficos de un mono revelan, al revés de lo que cree la mayoría, la distancia que va de ellos a nosotros.",
  "Detrás de este triste espectáculo de palabras, tiembla indeciblemente la esperanza de que me leas, de que no haya muerto del todo en tu memoria.",
  "Lo único cierto era el peso en la boca del estómago la sospecha física de que algo no andaba bien, de que casi nunca había andado bien.",
  "Todo lo que de vos quisiera es tan poco en el fondo, porque en el fondo es todo.",
  "Lo que mucha gente llama amar consiste en elegir a una mujer y casarse con ella. La eligen, te lo juro, los he visto. Como si se pudiese elegir en el amor, como si no fuera un rayo que te parte los huesos y te deja estaqueado en la mitad del patio.",
  "Me basta mirarte para saber que con vos me voy a empapar el alma.",
  "Y debo decir que confío plenamente en la casualidad de haberte conocido. Que nunca intentaré olvidarte, y que si lo hiciera, no lo conseguiría.",
  "Como no sabías disimular me di cuenta enseguida de que para verte como yo quería era necesario empezar por cerrar los ojos.",
  "Vení a dormir conmigo: no haremos el amor, él nos hará.",
  "¿Qué quieres? El amor pide calle, pide viento, no sabe morir en la soledad.",
  "Me atormenta tu amor, que no me sirve de puente porque un puente no se sostiene de un solo lado…",
  "¡Música! Melancólico alimento para los que vivimos de amor.",
  "Creo que no te quiero, que solamente quiero la imposibilidad tan obvia de quererte. Como el guante izquierdo enamorado de la mano derecha.",
  "Estar vivo parece siempre el precio de algo.",
  "En suma, desde pequeño, mi relación con las palabras, con la escritura, no se diferencia de mi relación con el mundo en general. Yo parezco haber nacido para no aceptar las cosas tal como me son dadas.",
  "Total parcial: te quiero. Total general: te amo.",
  "Cuando los amigos se entienden bien entre ellos, cuando los amantes se entienden bien entre ellos, cuando las familias se entienden bien entre ellas, entonces nos creemos en armonía.",
  "Y así es cómo los que nos iluminan son los ciegos.",
  "Vos no podrías, dijo. Vos pensás demasiado antes de hacer nada. —Parto del principio de que la reflexión debe preceder a la acción, bobalina.",
  "El alacrán clavándose el aguijón, harto de ser un alacrán pero necesitando de su alacranidad para acabar con el alacrán.",
  "La felicidad tenía que ser otra cosa, algo quizá más triste que esta paz y este placer, un aire como de unicornio o isla, una caída interminable en la inmovilidad.",
  "La memoria es un espejo roto.",
  "No es que tengamos la cabeza en las nubes, es que el suelo nos queda lejos.",
  "Cuando creemos que poseemos algo, en realidad ese algo nos posee a nosotros.",
  "A veces el amor nos llena tanto que terminamos vacíos.",
  "El problema de las mentiras es que terminamos creyéndolas.",
  "Vivimos en una realidad inventada, pero olvidamos que la inventamos nosotros.",
  "Hay viajes que se hacen con un solo paso, pero tardamos años en darlo.",
  "Lo terrible no es la muerte, sino no haber vivido lo suficiente antes de morir.",
  "Lo más triste del olvido es que nunca es completo.",
  "No hay peor soledad que la de estar rodeado de gente que no nos entiende.",
  "Hay silencios que dicen más que mil palabras, pero duelen como gritos.",
  "Lo que más me dolía de perderte era saber que seguirías existiendo.",
  "Nos creímos inmortales por haber coincidido en este mundo tan fugaz.",
  "No es que no me quieras, es que no sabes cómo quererme.",
  "A veces uno quiere volver, pero ya no hay sitio al que regresar.",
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
  "La soledad real no se limita necesariamente a cuando estás solo.",
  "Qué triste fueron esos años, tener el deseo y la necesidad de vivir pero no tener la habilidad.",
  "El amor es una forma de prejuicio. Amas lo que necesitas, amas lo que te hace sentir bien, amas lo que te conviene.",
  "Por supuesto que es posible amar a otra persona si no la conoces demasiado.",
  "El alma libre la identificas fácilmente cuando la ves.",
  "El amor se quema con el primer sol de la realidad.",
  "Nunca sintió soledad; cuanto más separado de las personas se encontraba, mejor se sentía.",
  "Se requiere de mucha desesperación, insatisfacción y desilusión para escribir unos pocos buenos poemas.",
  "Solo sé que hay demasiada gente con miedo.",
  "Nuestra sociedad la hemos formado con nuestra falta de espíritu.",
  "El dolor era para mí sólo como la mala suerte: lo ignoraba.",
  "Las personas amorosas se sentían más libres, pero carecían de la capacidad de sentir o amar.",
  "Hicimos el amor en medio de la tristeza.",
  "Cuando el espíritu se desvanece, aparece la forma.",
  "Al carajo con la verdad. El estilo es más importante: cómo hacer una por una cada cosa.",
  "Nunca me ha preocupado la soledad porque siempre la he tenido como una comezón. Es como estar en una fiesta o en un estadio lleno de personas que animan a alguien más.",
  "Si vas a intentarlo, ve hasta el final. Si no, ni lo intentes. Esto podría significar perder novias, esposas, parientes e incluso tu mente. Podría hacer que no comas en días… Y será mejor que nada de lo que hayas intentado jamás.",
  "Cariño. Encuentra lo que amas y deja que te mate. Deja que tome todo de ti. Deja que se suba a tu espalda y te haga bajar hacia la nada. Deja que te mate y que devore tus restos. Porque todo te matará y es mejor ser matado por algo que quieres.",
  "Algunos pierden la mente y se vuelven alma, locos. Algunos pierden el alma y se convierten en mente, intelectuales. Algunos pierden ambos y son aceptados.",
  "Estar solo nunca se sintió adecuado. A veces se sentía bien, pero nunca adecuado.",
  "Un amor como ese era una enfermedad seria. Una enfermedad de la que nunca terminas de recuperarte.",
  "Hay un lugar en el corazón que nunca se llena. Un espacio que incluso en los mejores momentos nunca se llenará, y esperaremos en ese espacio.",
  "Era verdad que no tenía mucha ambición, pero debía haber un lugar para las personas sin ambición.",
  "Dejé de buscar a la chica de mis sueños, sólo quería una que no fuese una pesadilla.",
  "No hay cura para el dolor al menos de que conozcas a alguien que entienda cómo te sientes y que sepa cómo ayudarte.",
  "Somos como rosas que nunca se preocuparon por florecer cuando debimos haber florecido y de las que el sol se cansó.",
  "¿Cómo puedes decir que amas a alguien cuando hay diez mil personas en el mundo que amarías más si las conocieras?",
  "Las personas sin moral se consideran a sí mismos más libres, pero la mayoría carece de la habilidad de sentir o de amar.",
  "Hay un azulejo en mi corazón que quiere salir pero soy demasiado fuerte para él. Le digo que se quede ahí, porque no dejaré que nadie lo vea.",
  "Te amo como un hombre ama a una mujer que nunca ha tocado, sobre la que únicamente escribe y de la que guarda una foto.",
  "¿Odias a las personas?”. “No las odio, sólo me siento mejor cuando no están cerca”.",
  "¿Dónde han ido a parar las audiencias que eran capaces de elegir y discriminar?",
  "La definición de la vida: problemas.",
  "Si estás perdiendo el alma y lo sabes, entonces tienes otra alma para perder.",
  "Un valiente es casi siempre un hombre sin imaginación.",
  "Cuando estás en la calle es cuando te das cuenta de que todo tiene dueño.",
  "Es increíble lo que un hombre tiene que llegar a hacer sólo para poder comer, dormir y vestirse.",
  "Siempre habrá algo que arruine nuestras vidas, todo depende de qué o de quién nos encuentre primero.",
  "Si tienes la capacidad de amar, ámate a ti mismo primero.",
  "La vida es tan amable como tú lo permitas.",
  "Casi todo el mundo nace como un genio y es enterrado como un idiota.",
  "En el amor y la guerra todo vale, menos arrastrarse. En la guerra se muere de pie y en el amor se dice adiós con dignidad.",
  "Cuantos más gatos tienes, más tiempo vives. Si tienes cien gatos, vivirás 10 veces más que si tuvieras 10. Algún día esto se descubrirá y la gente tendrá mil gatos y vivirá para siempre. Es realmente ridículo.",
  "Hay una soledad en este mundo tan grande que puedes verla en el lento movimiento de las manecillas de un reloj.",
  "El amor es una niebla que desaparece con el primer rayo de luz de la realidad.",
  "Algunos nacen para vivir, otros nacen para escribir.",
  "Hay algo tan triste en el envejecimiento, es como que uno empieza a perderse de a poco.",
  "A veces pienso que mi vida entera ha sido una espera sin fin.",
  "No somos buenos en el amor, pero tampoco somos buenos en nada más.",
  "Cada vez que te levantas y consigues volver a intentarlo, eres un poco más fuerte.",
  "El problema de este mundo es que los inteligentes están llenos de dudas y los estúpidos llenos de certezas.",
  "Las personas son buenas sólo cuando les conviene serlo.",
  "No se trata de encontrar la respuesta, se trata de mantenerse ocupado con las preguntas.",
  "Odio a las personas que creen que merecen todo y no están dispuestas a dar nada.",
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
  "El amor depara dos máximas adversidades de opuesto signo: amar a quien no nos ama y ser amados por quien no podemos amar.",
  "Cuánto más inteligente, profunda y sensible es una persona, más probabilidades tiene de cruzarse con la tristeza.",
  "Así como las personas que mueren en su plenitud nos ahorran el recuerdo de su vejez, los amores interrumpidos abruptamente siguen viviendo en nuestro corazón; no como brasas agonizantes, sino como horrorosas llamas que queman cada noche.",
  "No hay mejor amor que el que nunca ha sido. Los romances que alcanzan a completarse conducen inevitablemente al desengaño, al encono o a la paciencia; los amores incompletos son siempre capullo, son siempre Pasión.",
  "En el amor no existe el libre albedrío, nadie puede decidir de quién va a enamorarse.",
  "Cada mujer que pasa frente a uno sin detenerse es una historia de amor que no se concretara nunca.",
  "Hay para cada hombre una mujer, una sola, que reúne todas las virtudes que ese hombre sueña…. Pero el destino ha decidido que nunca jamás se crucen los caminos de ningún hombre con la mujer que para él fue concebida.",
  "Uno se da cuenta que ha terminado la juventud cuando uno no está en ninguna parte. Los jóvenes están en lugares, y las personas que han dejado de serlo ya empiezan a estar ausentes.",
  "¡Dios salve a los muchachos tristes de las mujeres hermosas!",
  "Yo tengo mucho cuidado con los pensamientos de orgullo propio porque conozco a tantos idiotas que se creen los reyes del corso que quién me asegura a mí que no soy uno más de ellos.",
  "La preparación de una tristeza necesita de algunas alegrías.",
  "No es posible regresar a ninguna parte. Los puntos de partida no se quedan quietos y a la vuelta ya no están. Para poder volver se necesita, por empezar, un punto de partida eterno e inmutable. Pero todo se mueve y no hay forma de detener el universo.",
  "No hay peor cosa que un ojo nuevo para un amor viejo.",
  "El universo es una perversa inmensidad hecha de ausencia. Uno no está en casi ninguna parte.",
  "Nadie debe confundir el amor con la dicha. Al contrario: a veces se piensa que amor y pena son una misma cosa.",
  "Cuando uno transita por un súbito desamor siente que el mundo se termina.",
  "Cuando yo era un muchacho soñaba y pensaba cuál sería el primer miserable que me iba a reprochar el no ser joven… Ya no me lo pregunto más.",
  "Después de cortejar a todas las mujeres que se me cruzaron obtuve los siguientes resultados: el 30% ha decidido ignorarme, el resto, ha decidido imitarlas.",
  "No se puede ser artista si no se ha perdido algo, los poemas de amor satisfecho aparecen como una compadrada de mercaderes afortunados.",
  "Las obras terminan cuando nosotros queremos. La vida, en cambio, sigue más allá de lo bello y de lo bueno y termina en el momento menos conveniente, deshilachada, incompleta, prosaica.",
  "Salga de ahí con las alegorías. Uno quiere ser inmortal y tratan de contentarlo con el recuerdo que dejará en los otros. Uno quiere volar y le hablan de pensamientos espirituales. Uno quiere conversar con los muertos y debe conformarse soñando con su abuelo.",
  "Nos enamoramos como premio a la desgracia de morir y nos morimos como castigo al delito de enamorarnos.",
  "Un tirano es un lenguaje persistente. Los crímenes y las injusticias parecen razonables cuando se verbalizan.",
  "Para eso le pago a mi psicoanalista, para que demuestre que mis insolvencias provienen de alguna gilada, y no de una incompetencia propia.",
  "Sólo los sueños y los recuerdos son verdaderos, ante la falsedad engañosa de lo que llamamos el presente y la realidad.",
  "Todos estamos condenados a un hechizo cósmico. El universo es irremediablemente fugitivo. Nadie puede detenerse.",
  "Nos vemos a nosotros mismos como seres reales, pero quizá somos nuestros propios y engañosos espejismo.",
  "No soy sólo esta colección de actos cotidianos, soy esto que escribo también… Por favor quiérame.",
  "Somos simples sombras que nacen y mueren porque sí.",
  "Y a lo mejor esto constituye la más grande virtud del hombre, su toque divino. El último de los atorrantes de Flores es más interesante que una estrella, solamente porque su comportamiento no es predecible.",
  "Todo libro que uno lee es también un libro que no lee. Nos vamos a morir. Una elección es una renuncia.",
  "Asombrar con gestos amorosos a una persona que nos rechaza es, ante todo, una grosería.",
  "Toda alegría no es más que un olvido momentáneo de la tragedia esencial de la vida.",
  "Todas las historias terminan mal más tarde o más temprano, se trata de seguir leyendo hasta que llegue algo malísimo que siempre pasa. Las únicas que terminan bien son las fragmentarias.",
  "Yo se que estaré a salvo del olvido, pues viviré en su alma eternamente.",
  "La pasión ante la malevolencia y la estupidez se apaga.",
  "Ives Castagnino, el músico de Palermo, se encontró una vez con una dama desconocida que le había enviado cartas durante años. Cuando la vio en la esquina, se acercó y le dijo: -Buenas noches. Soy el desengaño.",
  "El legendario Emperador Amarillo nombró las cosas y las escribió del modo correcto. Una buena administración necesita diferenciar lo que es de lo que no es. El día que consigamos saber cuántos somos, podremos disfrutar de esa felicidad que sólo trae la certidumbre.",
  "Salzman percibió la invasión de otro pensamiento usurpador: ¿Es el azar el nombre de nuestra ignorancia o el universo contiene episodios impredecibles?",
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
  "No nos olvidemos de que las causas de las acciones humanas suelen ser inconmensurablemente más complejas y variadas que nuestras explicaciones posteriores sobre ellas.",
  "El dolor y el sufrimiento son siempre inevitables para una gran inteligencia y un corazón profundo.",
  "Si quieres ser respetado por los demás, lo mejor es respetarte a ti mismo. Solo con eso, solo con el respeto propio obligarás a otros a que te respeten.",
  "Es mejor ser infeliz y saber lo peor, que ser feliz en el paraíso de los tontos.",
  "Amar es sufrir y, de lo contrario, no puede haber amor.",
  "Es el gran misterio de la vida humana que el viejo dolor pasa gradualmente a una tranquila y tierna alegría.",
  "El hombre lo tiene todo en sus manos, y todo se le escapa por cobardía.",
  "Uno puede enamorarse y aun así odiar.",
  "Hay que querer hasta el extremo de alcanzar el fin; todo lo demás son insignificancias.",
  "No te acuerdes de lo malo. Nos es preciso vivir juntos toda la vida.",
  "Se sufre de dos clases de celos: los del amor y los del amor propio.",
  "Mentirnos a nosotros mismos está más profundamente arraigado que mentir a los demás.",
  "Es al separarse cuando se siente y se comprende la fuerza con qué se ama.",
  "Es la tiranía una costumbre que se convierte al fin en una necesidad.",
  "Tengo un plan nuevo: volverme loco.",
  "Entre todas las figuras hermosas de la literatura cristiana, la de Don Quijote es la más perfecta. Pero Don Quijote es hermoso precisamente porque al mismo tiempo es ridículo.",
  "¿Qué puede ser más inverosímil que la realidad?",
  "Además, hoy en día, casi todas las personas capaces tienen mucho miedo de ser ridículas y son miserables por eso.",
  "Cien sospechas no son una prueba.",
  "La compasión es la ley principal de la existencia humana.",
  "Destruye mis deseos, erradica mis ideales, muéstrame algo mejor y te seguiré.",
  "El más inteligente de todos, en mi opinión, es el hombre que se hace llamar tonto al menos una vez al mes.",
  "Un tonto con corazón y sin sentido es tan infeliz como un tonto con sentido y sin corazón.",
  "Este es mi último mensaje para ti: en el dolor, busca la felicidad.",
  "Nada es más fácil que denunciar al malhechor; nada es más difícil que entenderlo.",
  "El amor en acción es una cosa áspera y terrible en comparación con el amor en los sueños.",
  "Arderás y te consumirás; serás sanado y volverás otra vez.",
  "La mayor felicidad es conocer la fuente de la infelicidad.",
  "Las personas con ideas nuevas, personas con la menor capacidad para decir algo nuevo, son extremadamente pocas en número, extraordinariamente, de hecho.",
  "Puedes ser sincero y seguir siendo estúpido.",
  "Puedo ver el sol, pero incluso si no puedo ver el sol, sé que existe. Y saber que el sol está allí, eso es vivir.",
  "No son los cerebros los que más importan, sino lo que los guía: el carácter, el corazón, las cualidades generosas, las ideas progresivas.",
  "El misterio de la existencia humana no radica en mantenerse vivo, sino en encontrar algo por lo que vivir.",
  "La gente adulta no sabe que un niño puede dar consejos muy buenos incluso en el caso más difícil.",
  "¿Qué es el infierno? Sostengo que es el sufrimiento de no poder amar.",
  "Nada ha sido más insoportable para un hombre y una sociedad humana que la libertad.",
  "No seas excesivo; lánzate directamente a la vida, sin deliberación; no tengas miedo, la inundación te llevará y te pondrá de nuevo en pie.",
  "Al hombre solo le gusta contar sus problemas; él no calcula su felicidad.",
  "Solía imaginar aventuras para mí, inventé una vida, para poder al menos existir de alguna manera.",
  "Yo digo que dejemos que el mundo se vaya al infierno, pero siempre debería tomar antes mi té.",
  "Las tonterías parlanchinas son el único privilegio que la humanidad posee sobre los otros organismos. ¡Al decir tonterías uno llega a la verdad! Hablo tonterías, por lo tanto, soy humano.",
  "El alma se sana estando con niños.",
  "Soy un tonto con corazón pero sin cerebro, y tú eres un tonto con cerebro pero sin corazón; y ambos estamos descontentos, y ambos sufrimos.",
  "A veces nos encontramos con personas, incluso perfectos extraños, que comienzan a interesarnos a primera vista, de repente, antes de que se haya dicho una sola palabra.",
  "Amo a la humanidad, pero me sorprende que cuanto más amo a la humanidad como un todo, menos amo al hombre en particular.",
  "Si quieres vencer al mundo entero, supérate a ti mismo.",
  "Se necesita algo más que inteligencia para actuar inteligentemente.",
  "¿Pero cómo podrías vivir y no tener una historia que contar?",
  "Dar un nuevo paso, pronunciar una nueva palabra, es lo que la gente más teme.",
  "Mucha infelicidad ha llegado al mundo debido al desconcierto y las cosas que no se dicen.",
  "Correcto o incorrecto, es muy agradable romper algo de vez en cuando.",
  "Todo el trabajo del hombre realmente parece consistir en nada más que demostrarse a sí mismo cada minuto que es un hombre y no una tecla de piano.",
  "No creeré y no puedo creer que el mal es la condición normal de la humanidad.",
  "Creo que la mejor definición de hombre es el desagradecido bípedo.",
  "Pronuncio lo que no te atreverías a pensar.",
  "Por supuesto, mis bromas son de mal gusto, inapropiadas y confusas; revelan mi falta de seguridad. Pero eso es porque no me respeto.",
  "Siempre me gustaron los senderos laterales, callejones oscuros detrás de la carretera principal, allí uno encuentra aventuras y sorpresas, y metales preciosos en la tierra.",
  "Es la vida lo que importa, nada más que la vida: el proceso de descubrir, el proceso eterno y perpetuo, no el descubrimiento en sí mismo.",
  "Hay una sola cosa que temo: no ser digno de mis sufrimientos.",
  "Pero el hombre es una criatura voluble y de mala reputación y quizás, como un jugador de ajedrez, está interesado en el proceso de alcanzar su objetivo en lugar del objetivo en sí.",
  "No sé cómo callar cuando mi corazón está hablando.",
  "¡Es increíble lo que un rayo de sol puede hacer por un hombre!",
  "Juro, caballeros, que estar demasiado consciente es una enfermedad, una verdadera enfermedad profunda.",
  "La vida es el paraíso, y todos estamos en el paraíso, pero nos negamos a verlo.",
  "Sé el sol y todos te verán.",
  "En la mayoría de los casos, las personas, incluso las perversas, son mucho más ingenuas y sencillas de lo que uno generalmente supone. Y nosotros también.",
  "Todo pasa, solo la verdad permanece.",
  "Después de un fracaso, los planes mejor elaborados parecen absurdos.",
  "Incluso los pobres de espíritu se vuelven más inteligentes después de un gran dolor.",
  "Es mejor equivocarse a su manera que acertar a la manera de otro.",
  "El grado de civilización de una sociedad se mide por el trato a sus presos.",
  "La razón es esclava de la pasión.",
  "La belleza salvará al mundo.",
  "El hombre es un misterio. Hay que desentrañarlo, y si te pasas la vida haciéndolo, no digas que has perdido el tiempo.",
  "Nada en el mundo es más difícil que decir la verdad, y nada es más fácil que la adulación.",
  "Sobre todo, no te mientas a ti mismo.",
  "La felicidad no está en la felicidad, sino en el logro de ella.",
  "Quien quiere hacer el bien puede hacerlo hasta con las manos atadas.",
  "Dejar de leer libros es dejar de pensar.",
  "El mayor obstáculo para la felicidad es esperar una felicidad demasiado grande.",
  "No hay nada más seductor para el hombre que la libertad de su conciencia, pero tampoco hay nada más torturador.",
  "El hombre aprende a amar cuando aprende a sufrir.",
  "La verdadera generosidad hacia el futuro consiste en darlo todo al presente.",
  "Muchos son infelices solo porque no saben que son felices.",
  "El miedo es la consecuencia de toda mentira.",
  "La vida es en nosotros y no en lo exterior.",
  "El hombre es capaz de acostumbrarse a todo, ¡qué canalla es!",
  "La mitad de la vida se pasa en adquirir hábitos, y la otra mitad en luchar contra ellos.",
  "Se puede conocer el carácter de un hombre por su risa.",
  "El poder solo se le da a quien se atreve a agacharse y recogerlo.",
  "En el realismo, el hombre debe encontrar al hombre dentro de sí mismo.",
  "El dinero es libertad acuñada.",
  "La esperanza sin acción es una ilusión vacía.",
  "Quien no tiene raíces en su tierra, no tiene raíces en ninguna parte.",
  "La humildad es una fuerza terrible.",
  "El hombre prefiere la destrucción y el caos antes que el aburrimiento.",
  "No se puede amar lo que no se conoce.",
  "Cada uno de nosotros es culpable ante todos y por todo.",
  "Un instante entero de dicha... ¿acaso no es bastante para toda la vida de un hombre?",
  "La soledad enseña a escuchar la propia voz.",
  "Los sueños son el refugio de los corazones solitarios.",
  "Hay cosas que un hombre teme decirse incluso a sí mismo.",
  "La vanidad es el vicio más común de los espíritus débiles.",
  "La pobreza no es un vicio, pero la miseria sí lo es.",
  "La gente habla a veces de la crueldad bestial del hombre, pero eso es muy injusto y ofensivo para las bestias.",
  "La verdad sin amor es crueldad.",
  "La belleza es un enigma.",
  "No tengas miedo de los hombres, no tengas miedo de la vida.",
  "La vida debe ser amada antes que la lógica.",
  "Ama la vida más que el sentido de la vida.",
  "Cuando amas la vida, amas el misterio de existir.",
  "Todo lo que es verdadero y bello está siempre lleno de perdón.",
  "El orgullo siempre impide pedir perdón a tiempo.",
  "El corazón humano es un abismo que nadie logra medir del todo.",
  "A veces nos dividimos entre lo que somos y lo que tememos ser.",
  "La costumbre sustituye al sentimiento cuando el alma se cansa.",
  "Incluso en la mayor miseria queda una chispa de dignidad.",
  "Nadie puede juzgar a otro sin haber cargado su misma cruz.",
  "La culpa pesa más que cualquier cadena.",
  "La libertad interior sobrevive incluso tras los muros más altos.",
  "El hombre necesita esperanza como necesita aire para respirar.",
  "Aprender a perdonar es aprender a respirar de nuevo.",
  "La desesperación nace cuando olvidamos mirar hacia arriba.",
  "Ninguna idea vale más que una vida humana.",
  "Quien justifica el crimen por una teoría ya ha perdido su alma.",
  "La inteligencia sin bondad se vuelve fría y destructiva.",
  "Las grandes verdades suelen parecer locura a los ojos del mundo.",
  "La inocencia desarma incluso a los corazones más endurecidos.",
  "Ser bueno en un mundo cínico requiere un valor inmenso.",
  "La piedad sincera vale más que mil discursos morales.",
  "El alma humana siempre busca luz, aunque camine en tinieblas.",
  "La impaciencia destruye lo que el tiempo habría construido.",
  "Quien apuesta su dignidad siempre pierde, aunque gane oro.",
  "Las pasiones desbordadas ciegan el juicio más claro.",
  "El rencor acumulado envenena primero a quien lo guarda.",
  "El orgullo herido fabrica sus propias prisiones.",
  "Pensar demasiado sin actuar paraliza el espíritu.",
  "La ironía es muchas veces el escudo de un corazón herido.",
  "El hombre no es una tecla de piano gobernada solo por fórmulas.",
  "La libertad incluye el derecho a equivocarse.",
  "Ningún sistema puede encerrar por completo la voluntad humana.",
  "La verdad duele al principio, pero libera al final.",
  "Las ideas fanáticas devoran a quienes las predican.",
  "Cuando se pierde el respeto por el otro, comienza la tiranía.",
  "El cinismo es la máscara de quien teme volver a creer.",
  "La duda sincera está más cerca de la verdad que la indiferencia.",
  "Un solo recuerdo hermoso de la infancia puede salvar a un hombre.",
  "La bondad silenciosa deja huellas eternas.",
  "El amor paciente transforma incluso la piedra más dura.",
  "La justicia sin misericordia se convierte en venganza.",
  "Cada acto de compasión ilumina el mundo entero.",
  "El ejemplo vale infinitamente más que el sermón.",
  "Quien sirve al prójimo encuentra su propia paz.",
  "La envidia nace de no saber agradecer lo propio.",
  "La juventud busca absolutos antes de comprender los matices.",
  "Madurar es aprender a sostener la verdad sin fanatismo.",
  "El respeto propio comienza por no traicionar la conciencia.",
  "Las palabras sinceras siempre encuentran eco en algún alma.",
  "A veces basta una noche para comprender toda una vida.",
  "Quien ha conocido el amor verdadero nunca queda completamente vacío.",
  "La ternura es la forma más pura de fortaleza.",
  "El sacrificio hecho por amor nunca es en vano.",
  "La dignidad no depende de la riqueza ni del rango.",
  "El desprecio hacia los humildes revela pobreza espiritual.",
  "Todo ser humano merece ser escuchado con respeto.",
  "La alegría compartida se multiplica; la pena compartida se alivia.",
  "El arte verdadero nace del sufrimiento comprendido.",
  "La literatura es la memoria viva del alma humana.",
  "Sin ideales elevados, una sociedad se degrada lentamente.",
  "La educación del corazón importa tanto como la de la mente.",
  "El progreso material sin progreso moral es incompleto.",
  "La libertad responsable exige dominio de uno mismo.",
  "Quien desprecia el pasado difícilmente construirá un buen futuro.",
  "La esperanza activa vence al pesimismo más profundo.",
  "Cada persona lleva dentro un universo irrepetible.",
  "El silencio oportuno dice más que mil argumentos.",
  "La mirada limpia descubre bondad donde otros ven ruina.",
  "El miedo al ridículo impide muchos actos nobles.",
  "La generosidad verdadera no espera aplausos.",
  "El perdón rompe la cadena del odio.",
  "La alegría profunda nace de una conciencia tranquila.",
  "Quien busca solo su propio interés termina siempre solo.",
  "La gratitud abre los ojos a las bendiciones cotidianas.",
  "El alma humana vale más que todos los reinos de la tierra.",
  "Nunca desprecies las lágrimas de quien sufre.",
  "La arrogancia intelectual ciega más que la ignorancia.",
  "Volver a empezar siempre es posible mientras haya vida.",
  "La redención empieza cuando aceptamos nuestra responsabilidad.",
  "El amor verdadero desea el bien del otro por encima del propio.",
];

const NIETZSCHE = [
  "Quien con monstruos lucha cuide de no convertirse a su vez en monstruo. Cuando miras largo tiempo a un abismo, el abismo también mira dentro de ti.",
  "Lo que no me mata, me hace más fuerte.",
  "Sin música, la vida sería un error.",
  "Quien tiene un porqué para vivir puede soportar casi cualquier cómo.",
  "No hay hechos, solo interpretaciones.",
  "Y aquellos que fueron vistos bailando fueron considerados locos por quienes no podían escuchar la música.",
  "A veces la gente no quiere escuchar la verdad porque no quiere que sus ilusiones se vean destruidas.",
  "El individuo ha luchado siempre para no ser absorbido por la tribu. Si lo intentas, a menudo estarás solo, y a veces asustado. Pero ningún precio es demasiado alto por el privilegio de ser uno mismo.",
  "En el amor siempre hay algo de locura, pero en la locura siempre hay algo de razón.",
  "Hay que tener un caos dentro de sí para dar a luz una estrella danzarina.",
  "No que me hayas mentido, sino que ya no pueda creerte, es lo que me ha estremecido.",
  "El hombre es algo que debe ser superado.",
  "Cuanto más alto volamos, más pequeños parecemos a quienes no pueden volar.",
  "La mentira más común es aquella con la que las personas se engañan a sí mismas.",
  "El pensamiento es el estado más alto de la acción.",
  "Todo lo que se hace por amor se hace más allá del bien y del mal.",
  "La madurez del hombre es haber vuelto a encontrar la seriedad con la que jugaba cuando era niño.",
  "El que no tiene dos terceras partes de su jornada para sí mismo es un esclavo.",
  "La ventaja de tener mala memoria es que se goza muchas veces de las mismas cosas por primera vez.",
  "No existen fenómenos morales, sino solo una interpretación moral de los fenómenos.",
  "Las convicciones son enemigos de la verdad más peligrosos que las mentiras.",
  "Un filósofo debe ser la mala conciencia de su tiempo.",
  "El camino a todas las cosas grandes pasa por el silencio.",
  "Solo se puede llegar a ser lo que se es.",
  "La amistad es una sola alma que habita en dos cuerpos, y un corazón que habita en dos almas.",
  "La moralidad es el instinto de rebaño en el individuo.",
  "El arte existe para que la realidad no nos destruya.",
  "Quien no sabe poner su voluntad en las cosas, al menos les pone un sentido.",
  "El amor no es consuelo, es luz.",
  "Donde no se puede amar ya, se debe pasar de largo.",
  "El hombre sufre tan terriblemente en el mundo que se ha visto obligado a inventar la risa.",
  "Nadie puede construirte el puente por el que precisamente tú tienes que cruzar el río de la vida.",
  "La serpiente que no puede mudar de piel perece. Lo mismo ocurre con los espíritus a los que se les impide cambiar de opinión; dejan de ser espíritus.",
  "El silencio es peor; todas las verdades que se callan se vuelven venenosas.",
  "Un amigo es alguien que sabe todo de ti y a pesar de ello te quiere.",
  "El que lucha con su propio ser descubre una fuerza que nadie puede arrebatarle.",
  "La soledad no es la ausencia de compañía, sino el espacio donde uno aprende a escucharse.",
  "Quien teme al error jamás se acercará a una verdad nueva.",
  "La costumbre adormece incluso a los espíritus más despiertos.",
  "Toda gran filosofía es la confesión personal de su autor.",
  "La verdad no nació para halagar los oídos cómodos.",
  "El desprecio hacia el cuerpo es el primer síntoma de una vida enferma.",
  "Quien obedece sin preguntar renuncia a su propia dignidad.",
  "El creador siempre destruye primero lo que ya no sirve para vivir.",
  "La grandeza de un espíritu se mide por cuánta verdad es capaz de soportar.",
  "Aprender a reírse de uno mismo es el comienzo de la sabiduría.",
  "El rencor es el veneno de los débiles que no saben actuar.",
  "La vida no es un problema que deba resolverse, sino una fuerza que debe afirmarse.",
  "Quien busca seguridad absoluta termina renunciando a toda aventura.",
  "Las palabras más silenciosas son las que traen la tempestad.",
  "La libertad es la voluntad de responder por uno mismo.",
  "El valor no consiste en no tener miedo, sino en avanzar a pesar de él.",
  "Toda creación exige una dosis de destrucción.",
  "El espíritu libre cuestiona incluso aquello que todos consideran sagrado.",
  "La compasión mal entendida debilita tanto al que la da como al que la recibe.",
  "El verdadero maestro no busca discípulos, sino personas que piensen por sí mismas.",
  "Quien vive mirando siempre atrás tropieza con su propio presente.",
  "La pasión por el conocimiento no conoce límites ni descanso.",
  "La belleza es la promesa de una vida más intensa.",
  "El miedo al qué dirán es la cárcel más invisible.",
  "La autenticidad exige el coraje de quedarse solo cuando hace falta.",
  "El error más grave es confundir la comodidad con la felicidad.",
  "La fuerza interior crece en la resistencia, no en la facilidad.",
  "Quien ama la vida ama también sus contradicciones.",
  "El pensamiento profundo necesita lentitud y silencio.",
  "La mediocridad siempre teme a lo excepcional.",
  "El sentido de la tierra debe permanecer fiel a esta vida.",
  "Quien no sabe mandar sobre sí mismo siempre será mandado por otros.",
  "Las cadenas más pesadas son las que forjamos con nuestras propias creencias.",
  "El arte nos salva de morir a causa de la verdad.",
  "La duda constante es el motor de todo espíritu honesto.",
  "El orgullo intelectual se cura mirando la inmensidad de lo desconocido.",
  "La alegría trágica dice sí a la vida incluso en sus momentos más duros.",
  "El hombre superior se exige a sí mismo mucho más que a los demás.",
  "La memoria y el orgullo luchan; al final, el orgullo siempre vence.",
  "Quien pierde su entusiasmo envejece antes de tiempo.",
  "La verdad suele ocultarse detrás de lo que todos dan por obvio.",
  "El diálogo sincero solo es posible entre espíritus libres.",
  "La voluntad de crear es la redención del sufrimiento.",
  "El fanatismo es la única fuerza de voluntad a la que pueden llegar los débiles.",
  "Quien camina por senderos propios no espera mapas ajenos.",
  "La música habla allí donde las palabras se quedan cortas.",
  "El instante vivido con plenitud justifica toda una existencia.",
  "La crítica verdadera nace del amor por lo que puede llegar a ser.",
  "El hastío es el precio de una vida sin desafíos.",
  "La sabiduría comienza cuando dejamos de pedirle permiso al rebaño.",
  "El dolor profundo vuelve al hombre más noble y más lúcido.",
  "La honestidad consigo mismo es la virtud más rara.",
  "El destino ama a quienes se atreven a desafiarlo.",
  "La grandeza reside en transformar nuestras heridas en fuerza creadora.",
  "El tiempo revela siempre qué ideas tenían raíces y cuáles eran solo humo.",
  "La vida es una danza sobre el abismo; aprende a disfrutar el paso.",
  "Quien conquista su propio miedo conquista su libertad.",
  "La lucidez es amarga al principio, pero indispensable para vivir despierto.",
  "Sé fiel a ti mismo, incluso cuando el mundo entero te pida lo contrario.",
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
