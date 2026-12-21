// Vista previa de una habilidad (hoguera, al elegir héroe): un mini juego real que la lanza una y otra vez sobre unos enemigos,
// como la demo de la portada. Se crea la primera vez que se pasa el mouse y se reutiliza (un solo Game + Renderer).
import { Game, newState } from './engine.js';
import { Renderer } from './render.js';
import { SKILLS, TRANSIT_SEC } from './data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class SkillPreview {
  // parent: contenedor posicionado (relative) · sprites: la misma instancia del juego
  constructor(parent, sprites) {
    this.parent = parent; this.sprites = sprites;
    this.el = document.createElement('div');
    this.el.className = 'tbh-skprev'; this.el.hidden = true;
    this.el.innerHTML = '<div class="tbh-skprev-head"><b></b><em></em></div><canvas class="tbh-skprev-cv"></canvas><div class="tbh-skprev-foot"></div>';
    parent.appendChild(this.el);
    this.cv = this.el.querySelector('canvas');
    this.g = null; this.renderer = null; this.raf = 0; this.skill = null; this.cls = null;
  }

  // Arma la partida de muestra (una sola vez): héroe nivel 30 con vida infinita y enemigos que casi no pegan ni mueren
  init() {
    const g = new Game(newState());
    g.hitstopOn = false;
    const s = g.s;
    s.started = true; s.gold = 0; s.cleared = 50; s.farm = { d: 0, a: 0, s: 5 };
    this.g = g;
    this.renderer = new Renderer(this.cv, g, this.sprites);
    this.renderer.noHud = true;
    this.last = performance.now(); this.acc = 0; this.t = 0;
  }

  setup(cls) {
    const g = this.g, s = g.s;
    // solo el héroe elegido: así la vista previa muestra únicamente su ataque y su poder
    s.heroes = [{ cls, level: 30, xp: 0, equip: {}, skills: {} }];
    s.unlocked[cls] = true;
    g.invalidate();
    g.resetRuntime();
    g.transit = 0; g.depart = null;
    g.enemies = [];
    this.cls = cls; this.t = 0; this.castAt = 0.9;
  }

  spawn() {
    const g = this.g;
    if (g.enemies.filter((e) => e.hp > 0).length >= 3) return;
    const st = g.enemyStats(8, false); st.hp *= 600; st.atk = 0.01;   // aguantan mucho y casi no pegan: es solo para ver el efecto
    const x = 150 + g.enemies.length * 26 + Math.floor(Math.random() * 10);
    const e = g.makeEnemy(['goblin', 'wolf', 'slime'][Math.floor(Math.random() * 3)], st, false, g.enemies.length, x);
    g.enemies.push(e);
  }

  show(cls, skill, ult, anchor) {
    if (!this.g) this.init();
    if (this.cls !== cls) this.setup(cls);
    if (this.skill !== skill) {   // otro poder: se limpia todo lo del anterior (nubes, transformación, bebé, cochecito…) para no mezclar efectos
      const g = this.g, r = this.renderer;
      g.enemies = []; g.barrages = []; g.forms = {}; g.summons = []; g.freeze = 0;
      g.rt.forEach((x) => { x.cds = {}; x.cnt = {}; });
      r.pedros = []; r.strollers = []; r.fx.clear();
      this.t = 0;
    }
    this.skill = skill;
    const head = this.el.querySelector('.tbh-skprev-head');
    head.querySelector('b').textContent = skill.name;
    head.querySelector('em').textContent = ult ? 'Ulti' : 'Poder';
    const trig = skill.kind === 'cd' ? `Recarga cada ${skill.cd}s` : `Cada ${skill.n} ataques básicos`;
    this.el.querySelector('.tbh-skprev-foot').innerHTML = `${esc(skill.text)}<br><small>${esc(trig)}${ult ? ' · se abre al nivel 20' : ''}</small>`;
    this.castAt = 0.8;
    // lugar: a la derecha de la tarjeta si entra, si no a la izquierda; a la altura de la habilidad (siempre dentro del contenedor)
    this.el.hidden = false;
    const pr = this.parent.getBoundingClientRect(), ar = anchor.getBoundingClientRect(), info = anchor.closest('.tbh-cc-info')?.getBoundingClientRect() || ar;
    // lo más grande que entre al costado de la tarjeta (a la derecha o a la izquierda), sin taparla
    const roomR = pr.right - info.right - 16, roomL = info.left - pr.left - 16, side = roomR >= roomL ? 'r' : 'l';
    this.el.style.width = Math.max(300, Math.min(780, side === 'r' ? roomR : roomL)) + 'px';
    const w = this.el.offsetWidth, h = this.el.offsetHeight;
    let left = side === 'r' ? info.right - pr.left + 10 : info.left - pr.left - w - 10;
    left = Math.max(6, Math.min(pr.width - w - 6, left));
    const top = Math.max(6, Math.min(pr.height - h - 6, ar.top - pr.top + ar.height / 2 - h / 2));
    this.el.style.left = left + 'px'; this.el.style.top = top + 'px';
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((n) => this.loop(n)); }
  }

  hide() {
    this.el.hidden = true; this.skill = null;
    cancelAnimationFrame(this.raf); this.raf = 0;
  }

  loop(now) {
    if (!this.skill) { this.raf = 0; return; }
    this.raf = requestAnimationFrame((n) => this.loop(n));
    const g = this.g, dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this.acc += dt;
    while (this.acc >= 1 / 30) {
      this.spawn();
      g.update(1 / 30); this.acc -= 1 / 30; this.t += 1 / 30;
      g.rt.forEach((r, i) => { if (g.heroStats(i)) { r.hp = g.heroStats(i).maxHp; r.dead = false; } });
      // lanza SU habilidad a cada rato (si la ulti tiene corte de anime, se ve completo la primera vez)
      if (this.t > this.castAt && g.enemies.some((e) => e.hp > 0)) {
        const r = g.rt[0], sk = this.skill;
        if (r) { if (sk.kind === 'count') r.cnt[sk.id] = sk.n - 1; else r.cds[sk.id] = 0; }
        this.castAt = this.t + (sk.unlock >= 20 ? 5.5 : 3.2);
      }
    }
    this.renderer.draw(dt);
  }

  destroy() { this.hide(); this.el.remove(); }
}
