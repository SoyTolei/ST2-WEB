// Guion de las escenas de final de ST² Bejermancia: al vencer al jefe de cada acto (en cada dificultad), al terminar cada
// dificultad (se vuelve al loop en la siguiente) y el final del juego. Cada «toma» = un escenario hecho con PixelLab
// (assets/ending/<img>.png) + la voz del narrador (assets/voice/<id>.mp3, ver scripts/bejermancia_voz.py) + los héroes
// del juego animados encima + partículas.
//
// toma = {
//   img, fx: 'zoomin'|'zoomout'|'panl'|'panr'|'still', shake: 0|1|2, flash: '#color', tint: '#color',
//   lines: [{ id, text }]          (voz y subtítulo; se muestran en orden)
//   actors: [{ who: 'party'|'all'|<clase>, mode: 'walk'|'idle'|'victory'|'attack'|'sit', x, y, to?, toY?, shrink?, scale, dur? }]
//   fall: 'confetti'|'embers'|'dust'|'fireflies'|'petals',
//   label: { x, y, text }          (texto sobre el escenario)
//   card: { text, sub, color }     (cartel grande al final de la toma)
// }
export const DIFF_NAMES = ['Normal', 'Pesadilla', 'Infierno', 'Tormento'];
export const DIFF_FLAVOR = [
  'Un día cualquiera en la Mesa.',
  'Esta vez, todo duele un poco más.',
  'Los llamados ya no piden: exigen.',
  'Ya no hay vuelta atrás.',
];
export const ACT_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const L = (id, text) => ({ id, text });

// fondo y partículas de cada interludio de acto (el arte es el mismo en todas las dificultades; se tiñe según cuál sea)
const ACT_LOOK = [
  { fall: 'fireflies' }, { fall: 'dust' }, { fall: 'embers' }, { fall: 'embers' }, { fall: 'dust' },
];
const ACT_LINES = [
  [L('ea0a', 'El Ent Anciano cayó, y el bosque volvió a respirar. Nadie recordaba cuánto hacía que ese ticket estaba abierto.'), L('ea0b', 'Pero el sendero no termina ahí… Al final, huele a mar.')],
  [L('ea1a', 'El Leviatán se hundió en silencio. Las olas, por fin, se calmaron: cada cliente de la línea fue atendido.'), L('ea1b', 'Pero bajo el puerto, una escalera antigua desciende hacia las criptas.')],
  [L('ea2a', 'El Lich se deshizo en polvo, y los backups, por fin, se restauraron solos. Uno por uno.'), L('ea2b', 'Del otro lado de la cripta, una puerta empezó a brillar. Y a quemar.')],
  [L('ea3a', 'El Dragón Rojo se apagó. Por primera vez en siglos, nadie escribía en mayúsculas.'), L('ea3b', 'Entre el humo, a lo lejos, se encendieron las luces de una ciudad hecha de datos.')],
  [L('ea4a', 'BUK-0WSK1 se desconectó, y el tiempo libre volvió a pertenecerle a la gente.'), L('ea4b', 'Y entonces el cielo se abrió. Más allá, esperaba el Vacío Final.')],
];

/** Interludio tras vencer al jefe del acto `a` (0-4) en la dificultad `d`. */
// cómo caminan al final de cada acto (acorde a la escena: calmos, cautelosos, atentos, corriendo hacia las luces, asombrados)
const ACT_GAIT = ['walk', 'sneak', 'wary', 'run', 'awe'];
export function actScene(d, a) {
  return {
    key: `act:${d}-${a}`,
    music: 'end',
    kind: 'act',
    banner: { top: `${DIFF_NAMES[d].toUpperCase()} · ACTO ${ACT_ROMAN[a]} SUPERADO`, sub: DIFF_FLAVOR[d] },
    shots: [{
      img: `a${a}`, fx: 'panr', fall: ACT_LOOK[a].fall, tintDiff: d, lines: ACT_LINES[a],
      actors: [{ who: 'party', mode: 'walk', gait: ACT_GAIT[a], x: -6, to: 58, y: 91, scale: 1.25, dur: 15 }],
    }],
  };
}

// Final de cada dificultad: la historia sigue en la siguiente (vuelven al loop)
const DIFF_END = [
  { // Normal → Pesadilla
    key: 'diff:0', music: 'end', kind: 'diff',
    banner: { top: 'FIN DE NORMAL', sub: 'La Grieta se cierra… o eso parece.' },
    shots: [
      { img: 'n1', fx: 'zoomout', shake: 2, flash: '#ffffff', fall: 'dust', lines: [L('en1', 'El Titán del Caos se desmoronó, piedra por piedra… y con él, la Grieta que se había abierto aquel lunes.')] },
      { img: 'n2', fx: 'panl', fall: 'confetti', lines: [L('en2', 'En la Mesa hubo confeti, café y una felicitación general. Por primera vez en años, la cola de espera estaba en cero.')],
        actors: [{ who: 'all', mode: 'victory', x: 12, to: 88, y: 93, scale: 1.2 }] },
      { img: 'n3', fx: 'zoomin', fall: 'dust', lines: [L('en3', 'Salió el sol sobre Ese Te Dos. Los clientes volvieron a sus cuentas, sus sueldos y sus stocks. Todo parecía… resuelto.')] },
      { img: 'n4', fx: 'zoomin', tint: 'rgba(255,40,40,.16)', shake: 1, flash: '#ff2a2a', lines: [L('en4', 'Hasta que, un lunes a las nueve en punto, un ticket cerrado volvió a abrirse solo.')],
        actors: [{ who: 'party', mode: 'idle', x: 12, y: 93, scale: 1.3 }] },
      { img: 'n5', fx: 'zoomin', lines: [L('en5', 'Y la Mesa entendió que el trabajo recién empezaba. ¡Que se abra la Pesadilla!')],
        actors: [{ who: 'party', mode: 'walk', gait: 'walk', x: 8, to: 47, y: 90, toY: 72, shrink: 0.45, scale: 1.4, dur: 9 }],
        card: { text: 'PESADILLA', sub: 'Se abre la segunda dificultad', color: '#c06bff' } },
    ],
  },
  { // Pesadilla → Infierno
    key: 'diff:1', music: 'end', kind: 'diff',
    banner: { top: 'FIN DE PESADILLA', sub: 'Las respuestas nunca son gratis.' },
    shots: [
      { img: 'p1', fx: 'zoomout', shake: 2, flash: '#ff3a1a', fall: 'embers', lines: [L('ep1', 'El Titán cayó otra vez… pero esta vez cayó sin sorprenderse. Como si ya hubiera estado ahí antes.')] },
      { img: 'p2', fx: 'zoomin', fall: 'dust', lines: [L('ep2', 'Entre sus ruinas, la Mesa encontró un viejo registro de cambios. La fecha: un viernes, a las seis de la tarde.')],
        actors: [{ who: 'party', mode: 'idle', x: 34, y: 94, scale: 1.4 }] },
      { img: 'p3', fx: 'zoomin', fall: 'fireflies', lines: [L('ep3', 'Esa noche nadie durmió. Compartieron el café, la fogata y algún chiste malo. Lo que no se resuelve en equipo… no se resuelve.')],
        actors: [{ who: 'party', mode: 'sit', x: 34, to: 66, y: 76, scale: 1.3, spread: true }] },
      { img: 'p4', fx: 'panr', fall: 'embers', lines: [L('ep4', 'Pero el cielo empezó a teñirse de rojo. Los llamados ya no venían del abismo: venían del escalamiento.')] },
      { img: 'p5', fx: 'zoomin', fall: 'embers', lines: [L('ep5', 'Y se abrieron las puertas del Infierno.')],
        actors: [{ who: 'party', mode: 'walk', gait: 'run', x: 8, to: 40, y: 90, toY: 62, shrink: 0.5, scale: 1.4, dur: 7 }],
        card: { text: 'INFIERNO', sub: 'Se abre la tercera dificultad', color: '#ff6a2a' } },
    ],
  },
  { // Infierno → Tormento
    key: 'diff:2', music: 'end', kind: 'diff',
    banner: { top: 'FIN DE INFIERNO', sub: 'Todo tiene un origen.' },
    shots: [
      { img: 'i1', fx: 'zoomout', shake: 2, flash: '#ff7a2a', fall: 'embers', lines: [L('ei1', 'El Titán ardió en su propia lava y se apagó. El Vacío tembló… pero no se rindió.')] },
      { img: 'i2', fx: 'zoomin', fall: 'dust', lines: [L('ei2', 'En el salón del trono vacío, la Mesa encontró algo inquietante: nadie había ordenado el ataque. Nadie era responsable.')],
        actors: [{ who: 'party', mode: 'walk', gait: 'wary', x: 40, to: 60, y: 92, toY: 70, shrink: 0.6, scale: 1.5, dur: 12 }] },
      { img: 'i3', fx: 'zoomin', flash: '#fff3b0', fall: 'dust', lines: [L('ei3', 'Detrás del trono había una puerta sellada, con cadenas de runas que se rompían, una a una… desde adentro.')],
        actors: [{ who: 'party', mode: 'idle', x: 38, y: 95, scale: 1.4 }] },
      { img: 'i4', fx: 'panr', fall: 'dust', lines: [L('ei4', 'Del otro lado, un puente de luz cruzaba el cosmos hacia una pequeña luz que parpadeaba. Como esperando algo.')],
        actors: [{ who: 'party', mode: 'walk', gait: 'sneak', x: 40, to: 52, y: 93, toY: 66, shrink: 0.35, scale: 1.5, dur: 14 }] },
      { img: 'i5', fx: 'zoomin', lines: [L('ei5', 'La Mesa respiró hondo, se miró… y cruzó. Era la última dificultad. Era el Tormento.')],
        actors: [{ who: 'party', mode: 'walk', gait: 'awe', x: 8, to: 66, y: 90, toY: 58, shrink: 0.4, scale: 1.4, dur: 9 }],
        card: { text: 'TORMENTO', sub: 'La última dificultad', color: '#e6e6f0' } },
    ],
  },
];

// Final del juego (al vencer al Titán en Tormento)
const FINAL = {
  key: 'final', music: 'final', kind: 'final',
  banner: { top: 'EL FINAL', sub: 'Todo empezó con una llamada.' },
  shots: [
    { img: 'f1', fx: 'zoomout', shake: 2, flash: '#ffffff', fall: 'embers', lines: [L('ef1', 'El Titán del Caos cayó por última vez. Y con su último aliento, la Grieta mostró su origen.')],
      actors: [{ who: 'party', mode: 'attack', x: 24, to: 76, y: 94, scale: 1.3 }] },
    { img: 'f2', fx: 'zoomin', fall: 'dust', lines: [L('ef2', 'Millones de mensajes sin leer flotaban en el Vacío. Cada uno, un llamado que nadie había atendido.')],
      actors: [{ who: 'party', mode: 'idle', x: 46, y: 95, scale: 0.9 }] },
    { img: 'f3', fx: 'zoomin', fall: 'dust', lines: [L('ef3', 'En el centro, uno solo brillaba más que todos los demás. El primero de todos. El ticket cero.')],
      label: { x: 50, y: 70, text: 'TICKET #0' } },
    { img: 'f4', fx: 'zoomin', flash: '#fff3b0', fall: 'dust', lines: [L('ef4', 'Decía apenas tres palabras: ¿Hay alguien ahí?'), L('ef4b', 'Buenos días. ¿En qué podemos ayudarte?')],
      actors: [{ who: 'all', mode: 'idle', x: 14, to: 86, y: 93, scale: 1.4 }], label: { x: 50, y: 22, text: '“¿Hay alguien ahí?”' } },
    { img: 'f5', fx: 'zoomout', flash: '#ffe9a0', fall: 'petals', lines: [L('ef5', 'Y por primera vez, alguien atendió. La Grieta se cerró con una luz dorada, y el Vacío floreció en un cielo lleno de estrellas.')],
      actors: [{ who: 'party', mode: 'idle', x: 40, to: 60, y: 95, scale: 1.0 }] },
    { img: 'f6', fx: 'panl', fall: 'confetti', lines: [L('ef6', 'El reino entero salió a las calles. No hubo festejo más grande desde que se tiene memoria.')],
      actors: [{ who: 'all', mode: 'victory', x: 12, to: 88, y: 94, scale: 1.3 }] },
    { img: 'f7', fx: 'zoomin', fall: 'dust', lines: [L('ef7', 'Y a la mañana siguiente, como cada lunes a las nueve en punto, en la oficina de la Mesa, sonó el teléfono.')],
      actors: [{ who: 'all', mode: 'idle', x: 14, to: 86, y: 92, scale: 1.3 }], label: { x: 48, y: 60, text: '☎  ring… ring…', ring: true } },
    { img: 'f8', fx: 'zoomin', fall: 'fireflies', lines: [L('ef8', '¡Y atendió… la Mesa!')], final: true,
      card: { text: 'FIN', sub: 'ST² BEJERMANCIA · Gracias por atender.', color: '#ffe27a', stay: true } },
  ],
};

/** key → guion. 'act:d-a' (d 0-3, a 0-4), 'diff:0..2', 'final' */
export function getScene(key) {
  if (key === 'final') return FINAL;
  if (key.startsWith('diff:')) return DIFF_END[+key.slice(5)] || null;
  if (key.startsWith('act:')) { const [d, a] = key.slice(4).split('-').map(Number); return a >= 0 && a <= 4 ? actScene(d, a) : null; }
  return null;
}

/** Nombre corto para la lista de escenas de Ajustes */
export function sceneTitle(key) {
  if (key === 'final') return 'El final del juego';
  if (key.startsWith('diff:')) return `Fin de ${DIFF_NAMES[+key.slice(5)]}`;
  const [d, a] = key.slice(4).split('-').map(Number);
  return `${DIFF_NAMES[d]} · Acto ${ACT_ROMAN[a]}`;
}
export const ALL_KEYS = [
  ...DIFF_NAMES.flatMap((_, d) => [0, 1, 2, 3, 4].map((a) => `act:${d}-${a}`)),
  'diff:0', 'diff:1', 'diff:2', 'final',
];
