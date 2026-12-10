// Resolución real del dibujo. El mundo mide W×H "píxeles de juego", pero el lienzo se dibuja a la
// resolución de la pantalla (PX píxeles reales por cada uno) y las posiciones se ajustan a ese píxel real:
// el arte sigue siendo pixel art y el movimiento sale suave (no salta de a un píxel grande).
export let PX = 1;
export const setPX = (r) => { PX = r; };
export const snap = (v) => Math.round(v * PX) / PX;
