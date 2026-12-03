/**
 * Boot temprano: Aurora en el login y Silk en el splash de carga (no espera a app.js).
 */
import { startSplashSilk, stopSplashSilk } from "./st2-silk.js";
import { initLoginAurora } from "./st2-aurora.js";
import { initBorderGlowCards } from "./st2-border-glow.js";
import { initSuiteGlitchText } from "./st2-glitch-text.js";
import { initSplashDecryptedText } from "./st2-decrypted-text.js";
import { initClickSpark } from "./st2-click-spark.js";
import { initXmasSplash } from "./st2-xmas-splash.js";

initXmasSplash();

const SPLASH_SILK = {
  speed: 9.2,
  scale: 1.2,
  color: "#dc6d20",
  noiseIntensity: 1.5,
  rotation: 0.27,
};

const bootSplash =
  document.body.classList.contains("st2-access-restoring")
  || (document.body.classList.contains("st2-access-pending")
    && !document.body.classList.contains("show-access-gate"));

initBorderGlowCards();
initLoginAurora();
initSuiteGlitchText();
initClickSpark({
  sparkColor: "auto",
  sparkSize: 11,
  sparkRadius: 17,
  sparkCount: 8,
  duration: 420,
  easing: "ease-out",
  extraScale: 1,
});

// El splash deja de animar en cuanto aparece el login o se entra a la app.
document.addEventListener("st2:access-gate-shown", stopSplashSilk);
document.addEventListener("st2:access-gate-hidden", stopSplashSilk);

if (bootSplash) {
  startSplashSilk(SPLASH_SILK);
  initSplashDecryptedText();
} else {
  document.dispatchEvent(new CustomEvent("st2:access-gate-shown"));
}
