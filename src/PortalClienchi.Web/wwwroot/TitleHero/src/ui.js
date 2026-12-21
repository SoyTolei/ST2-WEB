// UI en DOM: barra HUD + panel desplegable. Todo se controla con la barra de abajo.
import { Campfire } from './select.js';
import { Intro } from './intro.js';
import { playLore, loreSeen, markLoreSeen, playBossIntro } from './lore.js';
import { openHowTo, howtoOff, setHowtoOff } from './howto.js';
import { playEnding } from './ending.js';
import { ALL_KEYS, sceneTitle, DIFF_NAMES, ACT_ROMAN } from './ending_data.js';
import { tbhDialog } from './dialog.js';
import { sfx } from './sfx.js';
import { BAG_PAGE } from './engine.js';
import {
  CLASSES, FREE_CLASSES, SLOTS, RARITIES, UPGRADES, upgradeCost, xpToNext, KILLS_PER_STAGE, MAX_LEVEL,
  DIFFICULTIES, ACTS_PER_DIFF, BOSS_STAGE, PETS, RUNES, RUNE_ARMS, RUNE_UNLOCK_LEVEL, ACTS, STAGES_PER_DIFF, TOTAL_STAGES,
  ASSET_V, SECOND_SLOT_STAGE, THIRD_SLOT_STAGE, MODS, EQUIP_KEYS, EQUIP_UNLOCK, slotUnlockLevel, keyType, SKILL_MAX, skillCost, skillMult, DMG_TYPES, stageZone, ENEMY_NAMES, ACHIEVEMENTS, PASSIVES, PASSIVE_MAX, PASSIVE_EVERY, PASSIVE_FREE, CUBE_NAME, FORGE, FORGE_TIERS, FORGE_PITY,
} from './data.js';

const fmt = (n) => {
  n = Math.floor(n);
  if (n < 1000) return String(n);
  const u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx'];
  let i = 0, v = n;
  while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  return v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0) + u[i];
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dur = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} h ${m} min` : `${m} min`; };
const ARM_COLORS = ['#ffd34a', '#4aa3ff', '#ff6b6b', '#5fd35f', '#c06bff', '#cfd3e8'];
const stageName = (G) => { const d = Math.floor((G - 1) / STAGES_PER_DIFF), r = (G - 1) % STAGES_PER_DIFF; return `${DIFFICULTIES[d]} ${Math.floor(r / 10) + 1}-${(r % 10) + 1}`; };
const firstSentence = (s) => s.split('. ')[0].replace(/\.$/, '');

const FACE_ANIM = { knight: 5, ranger: 5, priest: 5, sorcerer: 5, hunter: 5, chef: 5, fisher: 5, dad: 5 };
// resumen de una línea de cada héroe para «Formación y héroes» (las descripciones largas no entraban)
const PARTY_LINE = {
  knight: 'Tanque cuerpo a cuerpo', ranger: 'Ataque rápido a distancia', sorcerer: 'Magia en área',
  priest: 'Cura y potencia al grupo', hunter: 'A distancia: lluvia verde y la Apertura 2009', chef: 'Tanque que aturde y cura', fisher: 'Ralentiza y pesca más botín', dad: 'Bruiser: golpea con el nene a upa y lo lanza al aire',
};
const SKILL_ART = new Set(['lluvia_chalas', 'vuelta_olimpica', 'shield_charge', 'aegis', 'rapid_fire', 'arrow_rain', 'fireball', 'ice_orb', 'blessing', 'wrath', 'frost_bolt', 'trap', 'frying_pan', 'feast', 'hook', 'net', 'upa_pedro', 'otro_papa']);
const TABS = [
  // orden pedido por el usuario: Héroe, Mejoras, Runas, Mascotas, Campaña, Ajustes
  ['heroes', 'Héroe'], ['up', 'Mejoras'], ['runes', 'Runas'], ['cube', 'Cubo'],
  ['pets', 'Mascotas'], ['camp', 'Campaña'], ['ach', 'Logros'], ['opt', 'Ajustes'],
];

const BOSS_LINE = {
  treant: 'El bosque entero se levanta contra vos.',
  lich: 'El dueño de la mazmorra sale de su trono.',
  dragon: 'El nido despierta. No hay dónde esconderse.',
  titan: 'El vacío tiene un nombre, y viene por el grupo.',
  leviathan: 'El mar se abre y algo enorme sube desde la fosa.',
};

export class UI {
  constructor(root, game, { onReset, onImport, onExport, iconBase = 'assets/ui/icons/', portraitBase = 'assets/portraits/', assets = 'assets/', sprites = null, thumb = () => null } = {}) {
    this.root = root;
    this.iconBase = iconBase; this.portraitBase = portraitBase; this.assets = assets; this.sprites = sprites;
    this.selHero = 0; this.sub = 'bag'; this.selItem = null;
    this.thumb = thumb;
    this.g = game;
    this.cb = { onReset, onImport, onExport };
    this._ac = new AbortController();   // al borrar todo se arma otra UI sobre el mismo contenedor: esta tiene que soltar sus eventos
    this.tab = null;
    this.campD = 0;             // dificultad mostrada en Campaña
    this.starterPick = [];      // héroes elegidos al empezar
    this.dirty = true;
    this.force = true;
    this.lastRender = 0;
    this.build();
    this._faceTimer = setInterval(() => this.stepFaces(), 200);
    for (const ev of ['dirty', 'drop', 'levelup', 'stage', 'pet', 'secret', 'slotopen']) game.on(ev, () => { this.dirty = true; });
    game.on('drop', (p) => this.lootPing(p?.it || p));
    // qué le tocó a cada héroe desde la última vez que miraste su bolso (aviso «+N» en el selector de arriba)
    this.newFor = {};
    game.on('drop', (p) => { const it = p?.it || p; if (it?.cls) this.newFor[it.cls] = (this.newFor[it.cls] || 0) + 1; });
    game.on('runeready', () => this.syncPins());
    game.on('slotopen', () => {
      const n = this.g.slotsMax();
      this.toast(`<b>¡Nuevo slot abierto (${n}/3)!</b> Sumá otro héroe: abrí <b>Héroe</b> y tocá <b>Formación y héroes</b>. <button data-act="toastclose">OK</button>`, 15000);
    });
    game.on('secret', () => this.toast('<b>¡Portal oscuro!</b> Tras apagar a la IA Bukowski se abre <b>El Vacío Final</b>, el último acto. Mira la Campaña. <button data-act="toastclose">OK</button>', 15000));
    game.on('boss', (p) => this.bossArrive(p?.kind));
    window.addEventListener('tbh-admin', () => { this.dirty = true; });   // llegó el permiso de admin: se redibuja Ajustes
    game.on('gate', (info) => this.showGate(info));
    game.on('story', ({ key, party }) => { this.storyPending = (this.storyPending || 0) + 1; setTimeout(() => { this.storyPending--; this.playStory(key, party); }, 4800); });   // escena de final, después del festejo del jefe
    // quienes ya venían jugando: aviso (una vez) de que hay historia nueva
    if (game.s.started && !loreSeen()) setTimeout(() => this.toast('<b>Nuevo:</b> la historia de Bejermancia y la presentación de sus héroes. <button data-act="lore">Verla</button> <button data-act="lorelater">Después</button>', 20000), 2500);
    if (game.s.runesReset) { delete game.s.runesReset; setTimeout(() => this.toast('<b>Runas nuevas:</b> el árbol ahora tiene 4 ramas más fuertes. Te devolvimos todos los puntos para que los repartas de nuevo. <button data-act="toastclose">OK</button>', 15000), 1500); }
    game.on('achievement', ({ a, prize }) => this.toast(`${this.ico('tab_ach', 16)} <b>¡Logro: ${esc(a.name)}!</b> ${esc(a.text)} · ${prize} <button data-act="toastclose">OK</button>`, 9000));
    game.on('hint', (p) => this.toast(`${p.text} <button data-act="toastclose">OK</button>`, 12000));
    game.on('bagfull', () => this.toast('<b>Bolso lleno.</b> Lo que cae y no sirve se vende solo. Hacé lugar con <b>Vender lo que no uso</b> o comprá otra página en <b>Mejoras → Bolso</b>. <button data-act="toastclose">OK</button>', 15000));
  }

  // Llega el jefe. La primera vez (por dificultad y acto): presentación a lo anime, después la tarjeta y recién
  // ahí entran los héroes. Si ya lo vio (por ejemplo, perdió y es la revancha), directo a pelear.
  bossArrive(kind) {
    const g = this.g, l = g.cur(), key = `${l.d}-${kind || ACTS[l.a]?.boss}`;   // por jefe (no por lugar: los actos cambiaron de orden)
    g.s.bossIntro ||= {};
    if (g.s.bossIntro[key]) { g.freeze = Math.min(g.freeze, 0.5); return; }
    g.s.bossIntro[key] = true;
    g.freeze = 60;                       // la acción espera a que termine la presentación
    g.emit('heroesout');
    let done = false;
    const go = () => { if (done) return; done = true; g.freeze = 0; g.emit('heroesin'); };
    setTimeout(go, 15000);               // por las dudas (pestaña en segundo plano, etc.)
    // una sola presentación: la animación ya trae el aviso que antes iba en la tarjeta
    playBossIntro({ assets: this.assets, kind, warn: BOSS_LINE[kind] || '', onDone: go });
  }

  showBoss(kind, onClose) {
    const k = kind || 'treant';
    this._boss?.remove();
    clearInterval(this._bossTimer);
    const el = document.createElement('div');
    el.className = 'tbh-bossintro';
    // el Ent nuevo (gorila de madera) usa sus cuadros animados; el resto, su retrato de 4 cuadros
    const faceSrc = (f) => (k === 'treant' ? `${this.assets}ui/bossanim/treant2/${f}.png?v=${ASSET_V}h2` : `${this.assets}ui/bosses/${k}/${f}.png?v=${ASSET_V}`);
    const nF = k === 'treant' ? 9 : 4;
    el.innerHTML = `<div class="tbh-bosscard"><div class="tbh-bossface"><img alt="" src="${faceSrc(1)}"></div><b>${esc(ENEMY_NAMES[k] || k)}</b><span>${esc(BOSS_LINE[k] || 'Un jefe aparece.')}</span></div>`;
    document.body.appendChild(el);
    this._boss = el;
    const img = el.querySelector('img');
    let f = 1;
    this._bossTimer = setInterval(() => {
      f = f % nF + 1;
      const next = faceSrc(f);
      const probe = new Image();
      probe.onload = () => { if (img.isConnected) img.src = next; };
      probe.src = next;
    }, 160);
    let closed = false;
    const close = () => { if (closed) return; closed = true; clearInterval(this._bossTimer); el.classList.add('out'); setTimeout(() => el.remove(), 220); if (this._boss === el) this._boss = null; onClose?.(); };
    setTimeout(close, 2800);
    el.addEventListener('click', close);
  }

  build() {
    this.root.insertAdjacentHTML('beforeend', `
      <div class="tbh-panel" hidden></div>
      <div class="tbh-stage"><canvas class="tbh-canvas"></canvas>
        <div class="tbh-hudinfo">
          <div class="tbh-plate">
            <div class="tbh-crest"><b data-k="actn"></b></div>
            <div class="tbh-platebody">
              <div class="tbh-platetop"><b data-k="locd"></b><span data-k="locz"></span></div>
              <div class="tbh-pips" data-k="pips">${Array.from({ length: 10 }, (_, k) => `<i class="${k === 9 ? 'boss' : ''}"></i>`).join('')}</div>
            </div>
          </div>
          <div class="tbh-purse"><div class="tbh-coins">${this.ico('coin', 16)}<b data-k="gold"></b></div>
          <div class="tbh-coins rune" data-k="runechip" hidden>${this.ico('rune', 16)}<b data-k="runes"></b></div></div>
        </div>
        <div class="tbh-toast" hidden></div></div>
      <div class="tbh-hud">
        ${TABS.map(([id, label]) => `<button data-tab="${id}" title="${label}">${this.ico('tab_' + id, 18)}<span>${label}${id === 'heroes' ? '<i data-k="invc"></i>' : ''}</span></button>`).join('')}
      </div>`);
    this.panel = this.root.querySelector('.tbh-panel');
    this.canvas = this.root.querySelector('.tbh-canvas');
    this.toastEl = this.root.querySelector('.tbh-toast');
    this.hud = this.root.querySelector('.tbh-hud');
    this._on(this.root, 'click', (e) => this.onClick(e));
    this._on(this.root, 'pointerdown', (e) => {
      const node = e.target.closest('button.tbh-mapnode');
      if (!node || node.disabled || !this.root.contains(node)) return;
      e.preventDefault();
      this.onClick({ type: 'pointerdown', target: node });
    });
    this._on(this.root, 'pointerdown', () => { this.ptrDown = true; }, true);
    this._on(document, 'pointerup', () => { this.ptrDown = false; }, true);
    this._on(document, 'pointercancel', () => { this.ptrDown = false; }, true);
    this._on(window, 'resize', () => { this.force = true; this.dirty = true; });   // al cambiar el tamaño se vuelve a medir el lugar de los costados
    this._on(this.root, 'change', (e) => this.onChange(e));
    this._on(this.root, 'input', (e) => this.onChange(e, true));   // el volumen se oye y se ve mientras arrastrás
    this._on(this.root, 'dblclick', (e) => this.onDbl(e));
    this.tip = document.createElement('div'); this.tip.className = 'tbh-tip'; this.tip.hidden = true; this.root.appendChild(this.tip);
    this._on(this.root, 'mouseover', (e) => this.onTip(e));
    this._on(this.root, 'mousemove', (e) => { if (!this.tip.hidden) this.moveTip(e); });
    this._on(this.root, 'mouseout', (e) => {
      const to = e.relatedTarget;
      if (!to || (!to.closest?.('[data-drag]') && !to.closest?.('[data-tip]') && !to.closest?.('.tbh-tip'))) this.tip.hidden = true;
    });
    this.campA = 0;
    this._on(this.root, 'dragstart', (e) => {
      this.tip.hidden = true;
      const el = e.target.closest?.('[data-drag]');
      if (!el) return;
      this.dragging = true; this.dragT = performance.now(); this._drag = { kind: el.dataset.drag, id: +el.dataset.id, slot: el.dataset.slot, hero: +el.dataset.hero };
      e.dataTransfer.setData('text/plain', 'tbh'); e.dataTransfer.effectAllowed = 'move';
      el.classList.add('dragging');
    });
    this._on(this.root, 'dragend', () => { this.dragging = false; this._drag = null; this.dirty = true; this.force = true; });
    // Seguro: si el navegador no avisa el fin del arrastre (soltar fuera de la ventana o sobre el juego), el panel quedaba
    // congelado y no mostraba lo que caía de los cofres. Cualquier soltar del mouse o 1,5 s sin arrastre real lo destraba.
    const unstick = () => { if (this.dragging) { this.dragging = false; this._drag = null; this.dirty = true; this.force = true; } };
    this._on(document, 'dragover', () => { if (this.dragging) this.dragT = performance.now(); }, true);
    for (const ev of ['mouseup', 'pointerup', 'drop']) this._on(document, ev, () => setTimeout(unstick, 0), true);
    this._on(this.root, 'dragover', (e) => { const z = e.target.closest?.('[data-drop]'); if (z && this._drag) { e.preventDefault(); z.classList.add('dropping'); } });
    this._on(this.root, 'dragleave', (e) => e.target.closest?.('[data-drop]')?.classList.remove('dropping'));
    this._on(this.root, 'drop', (e) => {
      const z = e.target.closest?.('[data-drop]'), d = this._drag;
      if (!z || !d) return;
      e.preventDefault(); z.classList.remove('dropping');
      this.dragging = false; this.dirty = true; this.force = true;
      if (d.kind === 'hsel' && z.dataset.drop === 'hero') {   // reordenar el grupo arrastrando un héroe sobre otro
        const to = +z.dataset.hero, from = d.hero, cls = this.g.s.heroes[from]?.cls;
        if (cls && to !== from && this.g.setClass(to, cls)) this.selHero = to;
      } else if (d.kind === 'item' && z.dataset.drop === 'hero') this.tryEquip(d.id, +z.dataset.hero);
      else if (d.kind === 'eq' && z.dataset.drop === 'bag') this.g.unequip(d.hero, d.slot);
      this._drag = null;
    });
  }

  toast(html, ms = 6000) {
    this.toastEl.innerHTML = html;
    this.toastEl.hidden = false;
    clearTimeout(this._tt);
    this._tt = setTimeout(() => { this.toastEl.hidden = true; }, ms);
  }

  lootPing() { this.syncPins(); }

  hasBetterLoot() {
    const g = this.g;
    return g.s.inventory.some((it) => g.s.heroes.some((h, i) => {
      if (!g.canEquip(it, i)) return false;
      return g.itemGain(it, i) > 0.002;
    }));
  }

  hasRuneReady() {
    const g = this.g;
    if (!g.runesUnlocked() || g.runeAvail() < 1) return false;
    return RUNES.some((n) => n.id && (g.runeState(n.id) === 'buyable' || g.runeState(n.id) === 'owned') && g.runeAvail() >= g.runeCost(n.id));
  }

  syncPins() {
    const now = performance.now();
    if (now - (this._pinT || 0) < 1000) return;   // calcular el poder de cada objeto es caro: una vez por segundo alcanza
    this._pinT = now;
    this.hud?.querySelector('[data-tab="heroes"]')?.classList.toggle('tbh-notice', this.hasBetterLoot() || this.g.s.heroes.some((h) => this.g.passivePts(h) > 0));   // objeto mejor o pasivas para repartir
    this.hud?.querySelector('[data-tab="runes"]')?.classList.toggle('tbh-notice', this.hasRuneReady());
    if (this.pins) { this.pins.hidden = true; this.pins.innerHTML = ''; this._pins = ''; }
  }

  tickOrbs() {
    if (this.tab !== 'heroes' || this.panel.hidden) return;
    const g = this.g;
    this.panel.querySelectorAll('.tbh-hpbar[data-hp]').forEach((el) => {
      const i = +el.dataset.hp, st = g.heroStats(i), r = g.rt[i];
      if (!st) return;
      const max = st.maxHp || 1, cur = r?.dead ? 0 : Math.max(0, Math.min(max, r?.hp ?? max));
      el.firstElementChild.style.width = `${(cur / max) * 100}%`;
      el.classList.toggle('low', cur / max < 0.3);
      const txt = `${fmt(Math.ceil(cur))} / ${fmt(max)}`;
      if (el.lastElementChild.textContent !== txt) el.lastElementChild.textContent = txt;
    });
    this.panel.querySelectorAll('.tbh-orb[data-sk]').forEach((el) => {
      const i = +el.dataset.hero;
      const sk = g.skillList(i).find((s) => s.id === el.dataset.sk);
      if (!sk || !g.skillUnlocked(i, sk)) return;
      let pct = 1, ready = true;
      const r = g.rt[i];
      if (!r || r.dead) return;
      if (sk.kind === 'cd') {
        const cd = Math.max(0, r.cds?.[sk.id] ?? 0);
        pct = sk.cd > 0 ? 1 - Math.min(1, cd / sk.cd) : 1;
        ready = cd <= 0;
      } else {
        const n = r.cnt?.[sk.id] || 0;
        pct = sk.n > 0 ? Math.min(1, n / sk.n) : 1;
        ready = n >= sk.n;
      }
      el.style.setProperty('--p', `${Math.round(pct * 360)}deg`);
      el.classList.toggle('ready', ready);
    });
  }

  _on(target, ev, fn, capture = false) { target.addEventListener(ev, fn, { capture, signal: this._ac.signal }); }
  // Se llama antes de reemplazar la UI (Borrar todo / importar): sin esto la UI vieja seguía escuchando los clics
  // y «Borrar todo» abría dos (o más) avisos: uno borraba y el otro quedaba flotando.
  destroy() {
    this._ac.abort();
    clearInterval(this._faceTimer); clearInterval(this._bossTimer);
    try { this.hideStarter(); } catch { /* ya no está */ }
    this.tip?.remove();
  }

  // ---------- Eventos ----------
  onClick(e) {
    const el = e.target.closest('[data-tab],[data-act]');
    if (!el || !this.root.contains(el) || el.disabled) return;
    if (e.type === 'click' && el.classList.contains('tbh-mapnode')) return;
    const g = this.g, d = el.dataset;
    this.force = true; this.dirty = true;
    if (d.tab) {
      sfx.play('click', 0.6);
      this.tab = this.tab === d.tab ? null : d.tab;
      if (this.tab === 'camp') { const l = g.s.farm || g.s.loc; this.campD = l.d; this.campA = l.a; }   // abre en el acto donde estás
      return;
    }
    switch (d.act) {
      case 'pin': this.tab = d.go; if (d.go === 'heroes') this.sub = 'bag'; break;
      // tocar el héroe que ya está elegido abre/cierra «Formación y héroes» (en pantalla ancha va al costado)
      case 'selhero': if (this.selHero === +d.i && this.heroWide()) this.partyOpen = !this.partyOpen; this.selHero = +d.i; break;
      case 'subtab': this.sub = d.t; if (d.t === 'party') this.partyOpen = true; break;
      case 'partyclose': this.partyOpen = false; break;
      case 'selitem': this.selItem = this.selItem === +d.id ? null : +d.id; break;
      case 'slot': g.setClass(+d.slot, d.cls); break;
      case 'unlock': g.unlockClass(d.cls); break;
      case 'skill': g.buySkill(+d.hero, d.id); break;
      case 'unequip': g.unequip(+d.hero, d.slot); break;
      case 'equip': g.equip(+d.id, +d.hero); sfx.play('equip'); this.selItem = null; this.tip.hidden = true; this.force = true; break;
      case 'sell': g.sell(+d.id); this.selItem = null; sfx.play('sell'); break;
      case 'lock': g.toggleLock(+d.id); break;
      case 'midtab': this.midTab = d.t; break;
      case 'passive': g.buyPassive(+d.hero, d.id); break;
      case 'passreset': g.resetPassives(+d.hero); break;   // candado: «Vender lo que no uso» y el bolso lleno no lo tocan
      case 'sellunused': g.sellUnused(); this.selItem = null; sfx.play('sell'); break;
      case 'autoequip': {
        const n = g.autoEquip(this.selHero, true);   // solo al héroe que estás mirando
        if (!n) this.toast(`Nada mejor para ${CLASSES[g.s.heroes[this.selHero]?.cls]?.name || 'este héroe'} (o le falta nivel)`, 2000);
        break;
      }
      case 'sellbelow': g.sellBelow(+d.r); break;
      case 'bagpage': this.bagPage = +d.p; break;
      case 'pet': g.togglePet(d.k); break;
      case 'buy': g.buyUpgrade(d.id); break;
      case 'diff': this.campD = +d.d; break;
      case 'campact': this.campA = +d.a; break;
      case 'portal': {
        const ok = g.setFarm({ d: +d.d, a: +d.a, s: +d.s });
        if (ok) this.toast(d.s === '10' ? `<b>${g.locLabel()}</b> · jefe, una vez por EXP` : `<b>${g.locLabel()}</b> · farmeando`, 2400);
        else this.toast('Ese jefe ya lo repetiste en esta dificultad.', 2800);
        break;
      }
      case 'leavefarm': g.leaveFarm(); break;
      case 'farmlock': g.toggleFarmLock(); break;
      case 'boss': g.challengeBoss(); break;
      case 'rune': g.buyRune(+d.id); this.runeArm = null; break;
      case 'runearm': this.runeArm = +d.id; break;
      case 'runecancel': this.runeArm = null; break;
      case 'runeskip': g.buyRune(this.runeArm); this.runeArm = null; break;
      case 'galdiff': this.galD = +d.d; break;
      case 'cubehelp': this.cubeHelp = !this.cubeHelp; break;
      case 'cubecls': this.cubeCls = d.c; this.cubeRec = null; this.cubeSlots = []; this.cubeMsg = ''; break;
      case 'cuberec': this.cubeRec = d.id; this.cubeSlots = []; this.cubeMsg = ''; break;
      case 'cubepick': {
        const sl = (this.cubeSlots ||= []), id = +d.id, r = FORGE.find((x) => x.id === this.cubeRec), k = sl.indexOf(id);
        if (!r) break;
        if (k >= 0) sl.splice(k, 1); else if (sl.length < FORGE_TIERS[r.tier].n) sl.push(id);
        break;
      }
      case 'cubeunpick': this.cubeSlots = (this.cubeSlots || []).filter((x) => x !== +d.id); break;
      case 'cubeundo': this.cubeSlots = []; this.cubeMsg = ''; break;
      case 'cubefill': { const r = FORGE.find((x) => x.id === this.cubeRec); if (r) this.cubeSlots = g.forgeAuto(r); break; }
      case 'forge': {
        const r = g.forge(this.cubeRec, this.cubeSlots || []);
        this.cubeSlots = [];
        this.cubeMsg = !r ? '' : r.ok ? `<b style="color:${RARITIES[r.it.rarity].color}">¡Salió ${esc(r.it.name)}!</b> (${esc(RARITIES[r.it.rarity].name)}, nv. ${r.it.ilvl}). Está en tu bolso.` : `Se rompió: perdiste ${r.lost} objeto${r.lost > 1 ? 's' : ''} y el oro. La próxima tiene +${Math.round(FORGE_PITY * 100)}% de chance.`;
        if (r?.ok) sfx.play('equip');
        break;
      }
      case 'move': g.moveHero(+d.hero, +d.dir); break;
      case 'close': this.tab = null; break;
      case 'toastclose': this.toastEl.hidden = true; break;
      case 'lore': this.toastEl.hidden = true; playLore({ assets: this.assets }); break;
      case 'howto': openHowTo({ assets: this.assets, sprites: this.sprites }); break;
      case 'howtoauto': setHowtoOff(!howtoOff()); break;
      case 'story': this.playStory(d.key); break;
      case 'lorelater': this.toastEl.hidden = true; markLoreSeen(); break;
      case 'export': this.cb.onExport?.(); break;
      case 'import': { const t = this.panel.querySelector('.tbh-save'); if (t?.value) this.cb.onImport?.(t.value); break; }
      case 'code': {   // la clave de la fogata también se puede poner acá, por si empezaste con uno de los tres de siempre
        const inp = this.root.querySelector('.tbh-optcode');
        if (g.redeemCode(inp?.value)) { try { localStorage.setItem('tbh-code-ok4', '1'); } catch { /* sin guardado */ } this.toast('¡La piedra susurra! Se abrieron el Cocinero, el Pescador, el Especialista, la Hechicera Ajam y el Padre de Pedro.', 5000); sfx.play('ach'); }
        else this.toast('La piedra no responde…', 2500);
        break;
      }
      case 'sound': g.s.settings.sound = !g.s.settings.sound; if (g.s.settings.sound) setTimeout(() => sfx.play('coin'), 30); break;
      case 'calm': g.s.settings.calm = !g.s.settings.calm; break;
      case 'music': g.s.settings.music = g.s.settings.music === false; break;
      case 'nums': g.s.settings.nums = g.s.settings.nums === false; break;
      case 'reset':
        tbhDialog({ text: '¿Borrar todo el progreso?', ok: 'Borrar', cancel: 'Cancelar', danger: true })
          .then((ok) => { if (ok) this.cb.onReset?.(); });
        break;
    }
  }

  // Ficha flotante de un objeto: qué hace, qué pide y cómo se compara con lo equipado
  itemTipHtml(it, hi, equipped, plain = false, footOverride = null) {
    const g = this.g, hero = g.s.heroes[hi];
    const cur = equipped || !hero || !g.fitsClass(it, hero.cls) ? null : hero.equip[g.equipKeyFor(it, hi)];
    const block = (x, vs, tag = '') => {
      const r = RARITIES[x.rarity], lines = [];
      const row = (label, v, cv) => {
        if (!v && !cv) return;
        const d = vs ? (v || 0) - (cv || 0) : 0;
        lines.push(`<div>+${fmt(v || 0)} ${label}${d ? ` <b class="${d > 0 ? 'up' : 'down'}">(${d > 0 ? '+' : ''}${fmt(d)})</b>` : ''}</div>`);
      };
      row('ATK', x.stats.atk, vs?.stats.atk); row('HP', x.stats.hp, vs?.stats.hp); row('CRIT %', x.stats.crit, vs?.stats.crit);
      for (const m of x.sockets || []) if (m) lines.push(`<div class="tbh-aff">${this.modText(m)}</div>`);
      const forCls = x.cls && CLASSES[x.cls] ? ` · <b>de ${esc(CLASSES[x.cls].name)}</b>` : '';
      return `${tag}<div class="tbh-tiphead"><div class="tbh-tipimg" style="--c:${r.color}">${this.itemIco(x, 56)}</div><div><div class="tbh-tipname" style="color:${r.color}">${esc(x.name)}</div><div class="tbh-small">${r.name} · ${SLOTS[x.slot].name}${forCls} · pide nivel ${x.req}</div></div></div>${lines.join('')}`;
    };
    if (plain) return block(it, null, '');   // en el Cubo: solo el objeto (rareza y stats), sin comparar con lo equipado
    if (equipped) return `${block(it, null, '<div class="tbh-tiptag">Equipado</div>')}<div class="tbh-tipfoot">Doble click o arrastra al inventario: quitar</div>`;
    const can = g.canEquip(it, hi), gain = hero && g.fitsClass(it, hero.cls) ? g.itemGain(it, hi) : null;
    const pct = gain === null ? '' : `${gain >= 0 ? '+' : ''}${(gain * 100).toFixed(1).replace('.', ',')}%`;
    const verdict = !hero || !g.fitsClass(it, hero.cls) ? `<span class="down">Es equipo de ${esc(CLASSES[it.cls].name)}</span>`
      : !can ? `<span class="down">${esc(CLASSES[hero.cls].name)} necesita nivel ${it.req} (tiene ${hero.level})</span>`
      : gain > 0.002 ? `<span class="up">▲ ${esc(CLASSES[hero.cls].name)} queda ${pct} más fuerte</span>`
      : gain < -0.002 ? `<span class="down">▼ ${esc(CLASSES[hero.cls].name)} queda ${pct.replace('-', '−')} más débil</span>` : '<span>Prácticamente igual</span>';
    const foot = `<div class="tbh-tipfoot">${verdict}<br>${footOverride ?? 'Doble click: equipar'}</div>`;
    if (!cur) return `${block(it, null, '<div class="tbh-tiptag">En el bolso</div>')}${foot}`;
    // comparación lado a lado: lo que vas a poner y lo que tenés puesto
    return `<div class="tbh-tipcmp"><div>${block(it, cur, '<div class="tbh-tiptag">En el bolso</div>')}</div><div class="cur">${block(cur, null, '<div class="tbh-tiptag">Equipado ahora</div>')}</div></div>${foot}`;
  }
  onTip(e) {
    if (this.dragging) { this.tip.hidden = true; return; }
    const tipEl = e.target.closest?.('[data-tip]');
    if (tipEl) {
      const g = this.g, t = tipEl.dataset.tip;
      if (t === 'rune') {
        const n = RUNES.find((x) => x.id === +tipEl.dataset.id);
        if (!n) { this.tip.hidden = true; return; }
        this.tip.innerHTML = this.runeTipHtml(n);
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'pas') {
        const h = g.s.heroes[+tipEl.dataset.hero], list = PASSIVES[h?.cls] || [], k = list.findIndex((x) => x.id === tipEl.dataset.id), p = list[k];
        if (!p) { this.tip.hidden = true; return; }
        const l = h.passives?.[p.id] || 0, open = g.passiveOpen(h, k), num = (x) => String(+x.toFixed(x < 1 ? 2 : 1));
        const what = { atkP: 'ATK', hpP: 'vida', crit: 'crítico', dodge: 'esquiva', critD: 'daño crítico', spdP: 'vel. de ataque', dr: 'menos daño recibido', lifesteal: 'robo de vida', cast: 'vel. de habilidades', killHeal: 'vida al matar', healP: 'curación' };
        const v = (n) => (p.stat === 'crit' || p.stat === 'dodge' ? `+${num(p.per * n)}%` : `+${num(p.per * n * 100)}%`);
        this.tip.innerHTML = `<div class="tbh-tipname">${esc(p.name)} <small>${k < PASSIVE_FREE ? 'Básica' : 'De poder'}</small></div>
          <div>${esc(what[p.stat])}: <b>${v(1)}</b> por nivel · <b>${v(PASSIVE_MAX)}</b> al máximo</div>${l ? `<div>Ahora: <b class="up">${v(l)}</b> (${l}/${PASSIVE_MAX})</div>` : ''}
          <div class="tbh-tipfoot">${open ? 'Se sube con los puntos que ganás cada ' + PASSIVE_EVERY + ' niveles' : `${this.ico('lock', 12)} Se abre al gastar <b>${k * PASSIVE_MAX}</b> puntos en pasivas`}</div>`;
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'citem') {   // objeto del bolso dentro del Cubo
        const it = g.s.inventory.find((x) => x.id === +tipEl.dataset.id);
        if (!it) { this.tip.hidden = true; return; }
        this.tip.innerHTML = this.itemTipHtml(it, this.selHero, false, true);
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'hint') { this.tip.innerHTML = `<div>${esc(tipEl.dataset.hint || '')}</div>`; this.tip.hidden = false; this.moveTip(e); return; }
      if (t === 'recipe') {   // objeto mágico que se puede forjar: se compara con lo que el héroe lleva puesto ahora
        const r = FORGE.find((x) => x.id === (tipEl.dataset.id || ''));
        if (!r) { this.tip.hidden = true; return; }
        const t2 = FORGE_TIERS[r.tier], open = g.forgeOpen(r), gold = g.forgeGold(r), pity = g.s.forgePity?.[r.id] || 0;
        const prev = g.forgePreview(r);
        const hi = r.cls ? g.s.heroes.findIndex((h) => h.cls === r.cls) : (this.selHero || 0);
        const foot = `${open ? '' : `${this.ico('lock', 12)} Se abre en la fase ${t2.g} de la campaña<br>`}Ingredientes: <b>${t2.n}</b> objetos de ${esc(RARITIES[t2.minRar].name)} o mejor · ${gold.toLocaleString('es-AR')} oro<br>Chance de salir bien: <b>${Math.round(g.forgeChance(r) * 100)}%</b>${pity ? ` (+${Math.round(pity * 100)}% por fallos)` : ''}`;
        if (hi < 0) {   // el héroe de esta receta no está en el grupo: no hay con qué comparar
          this.tip.innerHTML = `${this.itemTipHtml(prev, 0, true).replace('Equipado', 'Se forjaría').replace(/<div class="tbh-tipfoot">.*$/s, '')}<div class="tbh-tipfoot">${esc(CLASSES[r.cls].name)} no está en tu grupo: no hay con qué compararlo.<br>${foot}</div>`;
        } else this.tip.innerHTML = this.itemTipHtml(prev, hi, false, false, foot).replace('En el bolso', 'Se forjaría').replace('Equipado ahora', 'Lo que lleva ahora');
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'eqlock') {
        const n = SLOTS[keyType(tipEl.dataset.slot)].name;
        this.tip.innerHTML = `<div class="tbh-tipname">${this.ico('lock', 14)} ${esc(n)}</div><div>Se abre al llegar al <b>nivel ${tipEl.dataset.lvl}</b>.</div>`;
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'slot') {
        const k = +tipEl.dataset.slot;
        this.tip.innerHTML = `<div class="tbh-tipname">${this.ico('lock', 14)} Slot ${k + 1}</div><div>${this.slotNote(k)}</div>`;
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'skill') {
        const sk = g.skillList(+tipEl.dataset.hero).find((x) => x.id === tipEl.dataset.sk);
        if (!sk) { this.tip.hidden = true; return; }
        const unlocked = g.skillUnlocked(+tipEl.dataset.hero, sk);
        const trig = sk.kind === 'cd' ? `Recarga cada ${sk.cd}s` : `Cada ${sk.n} ataques básicos`;
        const ult = sk.unlock >= 20;
        this.tip.innerHTML = `<div class="tbh-tipskill"><img src="${this.skillIcon(sk.id)}" width="44" height="44" alt=""><div><div class="tbh-tipname">${esc(sk.name)}</div><div class="tbh-small">${ult ? 'Ulti · ' : 'Poder · '}${unlocked ? trig : `Se abre al nivel ${sk.unlock}`}</div></div></div><div>${esc(sk.text)}</div>
          <div class="tbh-tipfoot">${unlocked ? 'Se lanza sola en combate · cada nivel suma +7% de efecto · con objetos elementales pega con el elemento de tu equipo' : 'Subí de nivel al héroe para destapar la Ulti'}</div>`;
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'crit' || t === 'dodge' || t === 'dmg') {   // explicación de las estadísticas del héroe
        const st = g.heroStats(+tipEl.dataset.hero), D = DMG_TYPES[st.type];
        this.tip.innerHTML = t === 'crit'
          ? `<div class="tbh-tipname">Golpe crítico</div><div><b>${st.crit.toFixed(0)}%</b> de probabilidad en cada ataque y habilidad. Cuando sale, pega <b>×${st.critD.toFixed(2).replace('.', ',')}</b> (número amarillo con "!").</div>
             <div class="tbh-tipfoot">Más probabilidad: guantes, botas y joyas con CRIT, runas de Ataque y la mascota Chispa. Más daño: engarces DAÑO CRIT % y la mejora Brutalidad.</div>`
          : t === 'dodge'
            ? `<div class="tbh-tipname">Esquiva</div><div><b>${st.dodge.toFixed(0)}%</b> de no recibir un golpe. Sale de la velocidad (VEL): los rápidos esquivan más, hasta 15%.</div>`
            : !st.elem
              ? `<div class="tbh-tipname">Sin elemento</div><div>Este héroe pega daño físico: todavía no lleva engarces elementales. El elemento sale de lo que se pone en el equipo: el engarce de <b style="color:#ff9a2a">FUEGO %</b>, <b style="color:#7fd0ff">FRÍO %</b> o <b style="color:#ffee55">RAYO %</b> más alto define cuál es.</div>
                 <div class="tbh-tipfoot">Con un elemento: su ataque cambia de tipo, pega más, ignora parte de la resistencia del monstruo y recibe menos daño.</div>`
              : `<div class="tbh-tipname" style="color:${D.color}">Elementos del equipo</div><div>${Object.entries(st.elems).map(([k, v]) => `<div><b style="color:${DMG_TYPES[k].color}">${esc(DMG_TYPES[k].name)}</b>: ${Math.round(v * 10) / 10} pts · ${Math.round(st.mix[k] * 100)}% de su ataque · ignora ${Math.round(st.pierce[k] * 100)}% de resistencia · ${Math.round(st.elemDefVs(k) * 100)}% menos daño de monstruos de ${esc(DMG_TYPES[k].name.toLowerCase())}</div>`).join('')}</div>
                 <div>Cada item aporta su elemento y el héroe los suma: pega con la mezcla, recibe <b>${Math.round(st.elemDef * 100)}%</b> menos daño de cualquiera y se defiende más de los monstruos del mismo elemento que lleva.</div>
                 <div class="tbh-tipfoot">Sacar un item cambia la mezcla. Cada monstruo resiste algunos tipos y es débil a otros: gris = resistido.</div>`;
        this.tip.hidden = false; this.moveTip(e); return;
      }
      if (t === 'stage') {
        const G = +tipEl.dataset.g;
        const st = ((G - 1) % 10) + 1;
        const ai = Math.floor(((G - 1) % STAGES_PER_DIFF) / 10);
        const z = stageZone(st);
        const zName = ACTS[ai]?.zones?.[z] || '';
        this.tip.innerHTML = `<div class="tbh-tipname">Fase ${stageName(G)}</div>
          <div class="tbh-small">${zName ? `Zona: <b>${esc(zName)}</b> · ` : ''}${esc(tipEl.title || '')}</div>
          <div class="tbh-tipfoot">Apretá una fase superada para repasar desde ahí: avanzás fase por fase hasta volver a tu campaña. Los jefes vencidos no se repiten.</div>`;
        this.tip.hidden = false; this.moveTip(e); return;
      }
    }
    const el = e.target.closest?.('[data-drag]');
    if (!el) { if (!e.target.closest?.('.tbh-tip')) this.tip.hidden = true; return; }
    const g = this.g;
    let it, equipped = false;
    if (el.dataset.drag === 'item') it = g.s.inventory.find((x) => x.id === +el.dataset.id);
    else { it = g.s.heroes[+el.dataset.hero]?.equip[el.dataset.slot]; equipped = true; }
    if (!it) { this.tip.hidden = true; return; }
    this.tip.innerHTML = this.itemTipHtml(it, equipped ? +el.dataset.hero : this.selHero, equipped);
    this.tip.hidden = false;
    this.moveTip(e);
  }
  moveTip(e) {
    const t = this.tip, w = t.offsetWidth, h = t.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let x = e.clientX + 14, y = e.clientY - h - 10;          // arriba a la derecha del mouse
    if (y < 4) y = e.clientY + 18;                            // sin lugar arriba: abajo
    if (x + w > vw - 4) x = e.clientX - w - 14;
    if (y + h > vh - 4) y = vh - h - 4;
    x = Math.max(4, x); y = Math.max(4, y);
    // un ancestro con transform (el dock centrado) cambia la referencia de position:fixed: se descuenta su origen
    const r = t.getBoundingClientRect(), ox = r.left - (parseFloat(t.style.left) || 0), oy = r.top - (parseFloat(t.style.top) || 0);
    t.style.left = (x - ox) + 'px'; t.style.top = (y - oy) + 'px';
  }
  tryEquip(id, hero) {
    const g = this.g, it = g.s.inventory.find((x) => x.id === id);
    if (!it) return false;
    if (!g.canEquip(it, hero)) { this.toast(`${esc(CLASSES[g.s.heroes[hero].cls].name)} necesita <b>nivel ${Math.max(it.req || 1, slotUnlockLevel(it.slot))}</b> para usar ${esc(it.name)}.`, 3500); return false; }
    g.equip(id, hero); sfx.play('equip'); this.selItem = null; this.tip.hidden = true; this.dirty = true; this.force = true;
    return true;
  }
  onDbl(e) {
    const el = e.target.closest('[data-drag]');
    if (!el) return;
    if (el.dataset.drag === 'item') this.tryEquip(+el.dataset.id, this.selHero);
    else if (el.dataset.drag === 'eq') { this.g.unequip(+el.dataset.hero, el.dataset.slot); this.tip.hidden = true; this.dirty = true; this.force = true; }
  }

  onChange(e, live = false) {
    const el = e.target.closest('[data-chg]');
    const k = el?.dataset.chg;
    if (k !== 'volm' && k !== 'vols') return;
    const st = this.g.s.settings, v = Math.max(0, Math.min(1, +el.value / 100));
    if (k === 'volm') st.volMusic = v; else { st.volSfx = v; sfx.vol = 0.17 * v; if (!live) { sfx.enabled = true; sfx.play('coin'); } }
    const lab = el.parentElement?.querySelector('b'); if (lab) lab.textContent = Math.round(v * 100) + '%';
  }


  // ---------- Render ----------
  tick() {
    const g = this.g, s = g.s;
    const l = g.cur();
    const boss = l.s === BOSS_STAGE;
    const zi = g.stageInfo();
    // cartel de arriba: dónde estás (con lo que falta para la próxima fase), oro, piedras del alma y puntos de runa
    this.setText('actn', ['I', 'II', 'III', 'IV', 'V', 'VI'][l.a] || String(l.a + 1));
    this.setText('locd', `Etapa ${DIFFICULTIES[l.d]} · ${l.a + 1}-${l.s}${s.farm ? ' ⟲' : ''}`);
    this.setText('locz', zi.zoneName || '');
    // fila de rombos: fases superadas, la actual (se va llenando con los monstruos) y el jefe al final
    const pips = this.root.querySelector('[data-k="pips"]');
    if (pips) {
      const p = boss ? 1 : Math.min(1, (s.kills || 0) / KILLS_PER_STAGE), key = `${l.s}|${Math.round(p * 8)}`;
      if (pips.dataset.k2 !== key) {
        pips.dataset.k2 = key;
        [...pips.children].forEach((el, k) => { el.className = `${k === 9 ? 'boss ' : ''}${k + 1 < l.s ? 'done' : k + 1 === l.s ? 'cur' : ''}`; if (k + 1 === l.s) el.style.setProperty('--p', p); });
      }
    }
    this.setText('gold', fmt(s.gold));
    if (this.root.classList.contains('tbh-prestart') !== !s.started) {
      this.root.classList.toggle('tbh-prestart', !s.started);   // portada y fogata: sin cartel de etapa ni oro abajo
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));   // la franja de pelea aparece/desaparece: recalcular el alto de los paneles
    }
    const rp = g.runesUnlocked() ? g.runeAvail() : 0;
    this.setText('runes', String(rp));
    const rc = this.root.querySelector('[data-k="runechip"]');
    if (rc && rc.hidden !== !(rp > 0)) rc.hidden = !(rp > 0);
    this.setText('invc', ` ${s.inventory.length}`);
    this.hud.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    if (!s.started) { this.showStarter(); return; }
    if (this.campfire || this.intro) this.hideStarter();
    this.syncPins();
    this.tickOrbs();
    this.tickCamp();
    if (!this.dirty) return;
    const now = performance.now();
    if (this.ptrDown && !this.force) return;   // con el botón del mouse apretado no se redibuja: si no, el clic se perdía
    if (!this.force && now - this.lastRender < (this.tab === 'heroes' ? 280 : 600)) return;
    if (this.dragging && now - (this.dragT || 0) < 1500) return;
    this.dragging = false;
    this.dirty = false; this.force = false; this.lastRender = now;

    const view = !s.started ? 'starter' : this.tab;
    document.documentElement.classList.toggle('tbh-menu-open', !!view && view !== 'starter');   // con un menú abierto se esconde el título grande de la página (quedaba cortado o tapado)
    if (view === 'starter') { this.showStarter(); return; }
    this.hideStarter();
    if (!view) { this.panel.hidden = true; return; }
    const wideHero = view === 'heroes' && this.heroWide();
    this.panel.classList.toggle('tbh-narrow', ['heroes', 'opt'].includes(view) && !wideHero);
    this.panel.classList.toggle('tbh-wide2', ['pets', 'up', 'ach'].includes(view));
    this.panel.classList.toggle('tbh-v-up', view === 'up');
    this.panel.classList.toggle('tbh-v-opt', view === 'opt');   // Mejoras y Mascotas: tarjetas grandes en dos columnas
    this.panel.classList.toggle('tbh-wide3', wideHero);
    this.panel.classList.toggle('tbh-partyopen', wideHero && !!this.partyOpen);   // angostas; Runas mediana (las 4 ramas a la vista); Campaña ancha
    this.panel.classList.toggle('tbh-mid', view === 'runes');
    this.panel.hidden = false;
    // al redibujar (cada medio segundo con cosas nuevas) se conserva dónde estabas scrolleando, también en la columna de Formación
    const keep = ['.tbh-body', '.tbh-runewrap', '.tbh-h3col.party', '.tbh-h3col.bag'].map((q) => [q, this.panel.querySelector(q)?.scrollTop || 0, this.panel.querySelector(q)?.scrollLeft || 0]);
    const ta = this.panel.querySelector('.tbh-save')?.value;
    const codeV = this.panel.querySelector('.tbh-optcode')?.value, codeFocus = document.activeElement?.classList?.contains('tbh-optcode');   // lo que se está escribiendo en la clave no se pierde al redibujar
    this.panel.innerHTML = this.renderPanel(view);
    { const ci = this.panel.querySelector('.tbh-optcode'); if (ci && codeV) { ci.value = codeV; if (codeFocus) { ci.focus(); ci.setSelectionRange(codeV.length, codeV.length); } } }
    this.updateRoom();
    for (const [q, top, left] of keep) { const el = this.panel.querySelector(q); if (el) { el.scrollTop = top; el.scrollLeft = left; } }
    const ta2 = this.panel.querySelector('.tbh-save');
    if (ta2 && ta) ta2.value = ta;
    const rw = this.panel.querySelector('.tbh-runewrap');
    if (rw && !this._runeCentered) { rw.scrollLeft = (rw.scrollWidth - rw.clientWidth) / 2; rw.scrollTop = (rw.scrollHeight - rw.clientHeight) / 2; this._runeCentered = true; }
  }

  showStarter() {
    if (this.campfire || this.intro) return;
    this.panel.hidden = false;
    this.panel.classList.add('tbh-starter');
    this.panel.innerHTML = '<div class="tbh-body tbh-campbody"></div>';
    if (!this.introDone) {                                   // primero la intro: título + demo del juego
      this.intro = new Intro(this.panel.querySelector('.tbh-campbody'), this.sprites, {
        iconBase: this.iconBase,
        onPlay: () => {
          const go = () => { this.introDone = true; this.intro?.destroy(); this.intro = null; this.panel.innerHTML = ''; };
          // la primera vez, antes de elegir héroe: la historia y después la guía «cómo se juega»
          const guide = () => { if (howtoOff()) go(); else openHowTo({ assets: this.assets, sprites: this.sprites, first: true, onDone: go }); };
          if (loreSeen()) guide(); else playLore({ assets: this.assets, onDone: guide });
        },
        onLore: () => playLore({ assets: this.assets }),
        getSound: () => this.g.s.settings.music !== false,
        onSound: () => { const st = this.g.s.settings, on = st.music === false; st.music = on; st.sound = on; if (on) setTimeout(() => sfx.play('click'), 30); this.dirty = true; },
      });
      return;
    }
    this.campfire = new Campfire(this.panel.querySelector('.tbh-campbody'), this.sprites, {
      assets: this.assets,
      lockText: (cls) => { const u = this.g.unlockInfo(cls); return `Bloqueado: llega a ${stageName(u.stage)} y págalo con ${fmt(u.cost)} de oro.`; },
      codeOk: !!this.g.s.codeOk || (() => { try { return localStorage.getItem('tbh-code-ok4') === '1'; } catch { return false; } })(),
      onCode: (txt) => { const ok = this.g.redeemCode(txt); if (ok) { try { localStorage.setItem('tbh-code-ok4', '1'); } catch { /* sin guardado */ } } return ok; },
      onChoose: (cls) => { if (!this.g.s.codeOk) { try { if (localStorage.getItem('tbh-code-ok4') === '1') this.g.redeemCode('bejerman'); } catch { /* sin guardado */ } } this.g.chooseStarter(cls); this.dirty = true; this.force = true; },
      // «Volver al inicio»: de la hoguera a la pantalla principal (título, demo y ¡Jugar!)
      onExit: () => { this.campfire?.destroy(); this.campfire = null; this.introDone = false; this.panel.innerHTML = ''; this.dirty = true; this.force = true; },
    });
  }
  // Compuerta entre actos y dificultades: espera a que termine la escena de la historia y pide apretar «Continuar»
  showGate(info) {
    if (this.gateEl) return;
    if (this.storyOn || this.storyQ?.length || this.storyPending > 0) { setTimeout(() => { if (this.g.gateWait) this.showGate(info); }, 700); return; }
    const diffDone = info.fromA === ACTS_PER_DIFF - 1;
    const acts = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const title = diffDone ? `¡${DIFFICULTIES[info.fromD]} superado!` : `¡Acto ${acts[info.fromA]} superado!`;
    const next = diffDone ? `Empieza <b>${DIFFICULTIES[info.d]}</b>: los mismos actos, con enemigos más duros.` : `Sigue el acto <b>${acts[info.a]}: ${esc(ACTS[info.a]?.name || '')}</b>.`;
    const el = document.createElement('div');
    el.className = 'tbh-gate';
    el.innerHTML = `<div class="tbh-gate-box"><b>${title}</b><span>${next}</span><small>Aprovechá para equiparte y mejorar antes de seguir.</small><button type="button" data-gate="go">Continuar ▶</button></div>`;
    const go = () => { el.remove(); this.gateEl = null; this.g.ackGate(); this.dirty = true; document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Enter') go(); };
    el.addEventListener('click', (e) => { if (e.target.closest('[data-gate]')) go(); });
    document.addEventListener('keydown', onKey);
    this.gateEl = el;
    (this.root.closest('.tbh-root') || this.root).appendChild(el);
  }
  // Escenas de final (act / dificultad / final del juego): el juego queda en pausa mientras pasan; si llegan dos juntas, van en fila
  playStory(key, party) {
    this.storyQ ||= [];
    if (this.storyOn) { this.storyQ.push([key, party]); return; }
    this.storyOn = true; this.g.freeze = 1e9;
    const st = this.g.s.settings || {};
    playEnding({
      key, assets: this.assets, party: party?.length ? party : this.g.s.heroes.map((h) => h.cls), muted: st.music === false && st.sound === false,
      onDone: () => { this.g.freeze = 0; this.storyOn = false; this.dirty = true; const n = this.storyQ.shift(); if (n) setTimeout(() => this.playStory(...n), 400); },
    });
  }
  hideStarter() {
    if (!this.campfire && !this.intro) return;
    this.campfire?.destroy(); this.campfire = null;
    this.intro?.destroy(); this.intro = null;
    this.panel.classList.remove('tbh-starter');
    this.panel.innerHTML = '';
    this.dirty = true; this.force = true;
  }

  // Íconos pixel art (assets/ui/icons/<nombre>.png). Si falta alguno, simplemente no se muestra.
  ico(name, px = 16) { return `<img class="tbh-ico" src="${this.iconBase}${name}.png" width="${px}" height="${px}" alt="" onerror="this.style.display='none'">`; }
  coin(n) { return this.ico('coin', 14) + fmt(n); }
  slotIco(type, px = 18) { return this.ico('eq_' + type, px); }
  itemIco(it, px = 18) {
    const norm = (n) => n.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const key = it.icon || it.name;   // los objetos forjados tienen dibujo propio; si faltara, se usa el del tipo base y, por último, uno pintado
    if (!this._itFall) this._itFall = {};
    if (!this._itFall[key]) this._itFall[key] = this.paintItem(key);
    const base = it.icon ? `${this.assets}ui/items/${norm(it.icon)}.png?v=${ASSET_V}` : this._itFall[key];
    return `<img class="tbh-ico" src="${this.assets}ui/items/${norm(it.name)}.png?v=${ASSET_V}" width="${px}" height="${px}" alt="" onerror="this.onerror=function(){this.onerror=null;this.src='${this._itFall[key]}'};this.src='${base}'">`;
  }
  paintItem(name) {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const g = c.getContext('2d');
    const p = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const pair = (cloth, cuff) => {
      p(1, 5, 6, 6, cloth); p(1, 10, 6, 3, cuff); p(2, 6, 1, 2, cloth); p(6, 6, 1, 2, cloth);
      p(9, 5, 6, 6, cloth); p(9, 10, 6, 3, cuff); p(10, 6, 1, 2, cloth); p(14, 6, 1, 2, cloth);
    };
    const draw = {
      Capucha: () => { p(4, 1, 8, 3, '#1b5a2c'); p(2, 4, 12, 8, '#2f8a40'); p(5, 6, 6, 5, '#f0c8a0'); p(6, 7, 2, 2, '#1a1208'); p(9, 7, 2, 2, '#1a1208'); },
      Caperuza: () => { p(4, 1, 8, 3, '#2a1848'); p(2, 4, 12, 8, '#5a3a9a'); p(5, 6, 6, 5, '#c4a574'); p(6, 7, 2, 2, '#1a1208'); p(9, 7, 2, 2, '#1a1208'); },
      Velo: () => { p(3, 1, 10, 3, '#fff6dc'); p(2, 4, 12, 9, '#f7f1e4'); p(4, 4, 8, 1, '#e6c35a'); p(5, 6, 6, 4, '#f0c8a0'); p(6, 7, 2, 2, '#1a1208'); p(9, 7, 2, 2, '#1a1208'); },
      Yelmo: () => { p(3, 2, 10, 3, '#d5dde8'); p(2, 5, 12, 7, '#8b95a3'); p(4, 6, 8, 4, '#1a1208'); p(5, 7, 2, 2, '#dfe8ff'); p(9, 7, 2, 2, '#dfe8ff'); p(11, 1, 2, 3, '#4a7adf'); },
      Casco: () => { p(3, 3, 10, 3, '#c5ccd6'); p(2, 6, 12, 6, '#8b95a3'); p(5, 7, 6, 3, '#1a1208'); p(6, 8, 1, 1, '#dfe8ff'); p(9, 8, 1, 1, '#dfe8ff'); },
      Corona: () => { p(2, 7, 12, 3, '#ffd34a'); p(2, 3, 2, 4, '#ffd34a'); p(7, 2, 2, 5, '#ffd34a'); p(12, 3, 2, 4, '#ffd34a'); p(7, 4, 2, 2, '#ff4a6a'); },
      Bastón: () => { p(7, 4, 2, 11, '#6a4424'); p(4, 1, 8, 4, '#7fd0ff'); p(6, 2, 4, 2, '#ffffff'); },
      Báculo: () => { p(7, 5, 2, 10, '#c4a574'); p(4, 1, 8, 5, '#ffe9a0'); p(6, 2, 4, 2, '#fffaf0'); p(7, 1, 2, 1, '#e6c35a'); },
      Espada: () => { p(7, 1, 2, 9, '#dfe8ff'); p(4, 10, 8, 2, '#ffd34a'); p(7, 12, 2, 3, '#6a4424'); },
      Hacha: () => { p(7, 3, 2, 12, '#6a4424'); p(3, 2, 6, 5, '#c5ccd6'); p(4, 3, 4, 2, '#e8eef8'); },
      Daga: () => { p(7, 1, 2, 8, '#dfe8ff'); p(5, 9, 6, 2, '#c4a574'); p(7, 11, 2, 3, '#6a4424'); },
      Maza: () => { p(7, 6, 2, 8, '#6a4424'); p(4, 2, 8, 5, '#8b95a3'); p(5, 3, 6, 2, '#d5dde8'); },
      Arco: () => { p(3, 2, 2, 12, '#6a4424'); p(5, 2, 5, 1, '#8a5a32'); p(5, 13, 5, 1, '#8a5a32'); p(10, 3, 1, 10, '#efe6c8'); },
      Ballesta: () => { p(2, 7, 8, 3, '#6a4424'); p(6, 4, 2, 8, '#8a5a32'); p(10, 6, 4, 1, '#efe6c8'); p(10, 10, 4, 1, '#efe6c8'); p(13, 7, 2, 3, '#c5ccd6'); },
      Túnica: () => { p(4, 1, 8, 3, '#3a2460'); p(2, 4, 12, 11, '#5a3a9a'); p(6, 6, 4, 2, '#ffd34a'); p(7, 8, 2, 5, '#3a2460'); },
      Alba: () => { p(4, 1, 8, 3, '#fff6dc'); p(2, 4, 12, 11, '#f7f1e4'); p(2, 4, 12, 2, '#e6c35a'); p(6, 7, 4, 2, '#e6c35a'); p(7, 9, 2, 4, '#e6c35a'); },
      Peto: () => { p(3, 2, 10, 12, '#8b95a3'); p(5, 4, 6, 4, '#4a7adf'); p(2, 5, 2, 5, '#6a7482'); p(12, 5, 2, 5, '#6a7482'); },
      Armadura: () => { p(3, 2, 10, 12, '#9aa3b0'); p(5, 5, 6, 3, '#c5ccd6'); p(2, 6, 2, 5, '#6a7482'); p(12, 6, 2, 5, '#6a7482'); },
      Cota: () => { p(3, 2, 10, 12, '#6a4424'); p(4, 3, 8, 2, '#8a5a32'); p(5, 6, 2, 2, '#c4a574'); p(9, 6, 2, 2, '#c4a574'); p(5, 9, 2, 2, '#c4a574'); p(9, 9, 2, 2, '#c4a574'); },
      Escudo: () => { p(4, 1, 8, 13, '#4a7adf'); p(7, 3, 2, 9, '#ffd34a'); p(5, 6, 6, 2, '#ffd34a'); },
      Égida: () => { p(4, 1, 8, 13, '#fff6dc'); p(4, 1, 8, 2, '#e6c35a'); p(7, 3, 2, 9, '#e6c35a'); p(5, 6, 6, 2, '#e6c35a'); },
      Broquel: () => { p(3, 2, 10, 12, '#6a4424'); p(4, 3, 8, 10, '#8a5a32'); p(6, 6, 4, 4, '#c5ccd6'); },
      Tarja: () => { p(3, 2, 10, 12, '#6a7482'); p(3, 2, 10, 2, '#c5ccd6'); p(7, 4, 2, 8, '#ffd34a'); },
      Guanteletes: () => pair('#c5ccd6', '#6a7482'),
      Manoplas: () => pair('#8a5a32', '#5a3a22'),
      Guantes: () => pair('#fff6dc', '#e6c35a'),
      Mitones: () => pair('#5a3a9a', '#2a1848'),
      Botas: () => { p(3, 6, 4, 8, '#5a3a22'); p(9, 6, 4, 8, '#5a3a22'); p(2, 12, 6, 2, '#3a2414'); p(8, 12, 6, 2, '#3a2414'); p(3, 6, 4, 2, '#8a5a32'); p(9, 6, 4, 2, '#8a5a32'); },
      Grebas: () => { p(3, 4, 4, 10, '#c5ccd6'); p(9, 4, 4, 10, '#c5ccd6'); p(3, 8, 4, 1, '#6a7482'); p(9, 8, 4, 1, '#6a7482'); p(4, 5, 2, 1, '#fff'); p(10, 5, 2, 1, '#fff'); },
      Sandalias: () => { p(2, 11, 5, 2, '#c4a574'); p(9, 11, 5, 2, '#c4a574'); p(3, 8, 1, 3, '#e6c35a'); p(6, 8, 1, 3, '#e6c35a'); p(10, 8, 1, 3, '#e6c35a'); p(13, 8, 1, 3, '#e6c35a'); },
      Amuleto: () => { p(5, 2, 6, 1, '#e6c35a'); p(7, 3, 2, 3, '#e6c35a'); p(5, 6, 6, 6, '#fff6dc'); p(6, 7, 4, 4, '#e6c35a'); },
      Talismán: () => { p(7, 2, 2, 3, '#c4a574'); p(4, 5, 8, 8, '#5a3a9a'); p(6, 7, 4, 4, '#7fd0ff'); },
      Colgante: () => { p(4, 2, 8, 1, '#e6c35a'); p(7, 3, 2, 3, '#e6c35a'); p(5, 6, 6, 7, '#4a7adf'); p(6, 7, 4, 4, '#dfe8ff'); },
      Pendiente: () => { p(7, 2, 2, 2, '#e6c35a'); p(6, 5, 4, 5, '#7fd0ff'); p(7, 10, 2, 3, '#dfe8ff'); },
      Arete: () => { p(6, 2, 4, 2, '#e6c35a'); p(5, 5, 6, 6, '#fff6dc'); p(7, 11, 2, 2, '#e6c35a'); },
      Aro: () => { p(5, 3, 6, 2, '#c5ccd6'); p(4, 5, 2, 6, '#c5ccd6'); p(10, 5, 2, 6, '#c5ccd6'); p(5, 11, 6, 2, '#c5ccd6'); },
      Brazalete: () => { p(3, 4, 10, 8, '#8b95a3'); p(3, 7, 10, 2, '#ffd34a'); p(4, 5, 8, 1, '#fff'); },
      Muñequera: () => { p(3, 5, 10, 6, '#6a4424'); p(3, 7, 10, 2, '#c4a574'); },
      Pulsera: () => { p(3, 6, 10, 4, '#e6c35a'); p(4, 7, 2, 2, '#fff6dc'); p(8, 7, 2, 2, '#ff4a6a'); },
      Anillo: () => { p(4, 5, 8, 6, '#e6c35a'); p(6, 3, 4, 3, '#ff4a6a'); p(5, 7, 6, 2, '#1a1208'); },
      Sortija: () => { p(4, 5, 8, 6, '#dfe8ff'); p(6, 4, 4, 2, '#7fd0ff'); p(5, 7, 6, 2, '#1a1208'); },
      Sello: () => { p(4, 6, 8, 5, '#e6c35a'); p(5, 3, 6, 4, '#8b1a1a'); p(6, 4, 4, 2, '#ffd34a'); },
    };
    (draw[name] || (() => { p(4, 4, 8, 8, '#c9a15a'); }))();
    return c.toDataURL();
  }
  // Retrato del héroe (primer cuadro de su animación), ampliado x2 sin suavizar
  port(cls, scale = 2) {
    const t = this.thumb(cls);
    const h = 48;
    if (!t) return `<span class="tbh-port tbh-port-empty" style="width:${h}px;height:${h}px">${esc(CLASSES[cls].name[0])}</span>`;
    const w = Math.max(16, Math.round(t.w * (h / t.h)));
    return `<img class="tbh-port" src="${t.url}" width="${w}" height="${h}" alt="${esc(CLASSES[cls].name)}">`;
  }
  setHtml(k, html) {
    const el = this.root.querySelector(`[data-k="${k}"]`);
    if (el && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
  }
  // ¿Entran a los costados del menú abierto el botón «Volver a ST²» y el ranking en vivo? Si entran, se ven completos; si no, pasan a íconos.
  updateRoom() {
    const r = this.panel.getBoundingClientRect(), W = window.innerWidth, root = document.documentElement;
    const open = !this.panel.hidden && r.width > 0, mobile = root.classList.contains('tbh-mobile');
    root.classList.toggle('tbh-room-l', open && !mobile && r.left >= 250);
    root.classList.toggle('tbh-room-r', open && !mobile && W - r.right >= (W <= 1500 ? 272 : 312));
    const rr = W - r.right;   // entre 175 px y el ancho completo: el ranking se achica justo para entrar (con letra más chica) en vez de pasar a ícono
    root.classList.toggle('tbh-room-rs', open && !mobile && rr >= 175 && rr < (W <= 1500 ? 272 : 312));
    root.style.setProperty('--st2-rw', Math.max(150, Math.floor(rr - 20)) + 'px');
  }
  setText(k, v) {
    const el = this.root.querySelector(`[data-k="${k}"]`);
    if (el && el.textContent !== v) el.textContent = v;
  }

  renderPanel(view) {
    const titles = Object.fromEntries(TABS.map(([id, label]) => [id, label]));
    titles.starter = 'ST<span class="tbh-sq">²</span> Bejermancia'; titles.opt = 'Ajustes'; titles.camp = 'Campaña'; titles.heroes = 'Héroe';
    const body = {
      heroes: () => this.rHeroes(), camp: () => this.rCamp(),
      runes: () => this.rRunes(), cube: () => this.rCube(), pets: () => this.rPets(), up: () => this.rUp(), opt: () => this.rOpt(), ach: () => this.rAch(),
    }[view]();
    const helpBtn = view === 'cube' && this.g.cubeUnlocked() ? '<button class="tbh-head-help" data-act="cubehelp" title="Cómo funciona el Cubo">?</button>' : '';
    return `<div class="tbh-head"><b>${titles[view]}</b>${helpBtn}${view === 'starter' ? '' : '<button data-act="close">✕</button>'}</div><div class="tbh-body">${body}</div>`;
  }

  // ----- objetos -----
  modText(m) { return `+${m.v}${m.t === 'crit' ? '% CRIT' : ' ' + MODS[m.t].name}`; }
  statText(it) {
    const p = [];
    if (it.stats.atk) p.push(`+${fmt(it.stats.atk)} ATK`);
    if (it.stats.hp) p.push(`+${fmt(it.stats.hp)} HP`);
    if (it.stats.crit) p.push(`+${it.stats.crit}% CRIT`);
    for (const m of it.sockets || []) if (m) p.push(this.modText(m));
    return p.join(' · ');
  }

  // ----- paneles -----
  // ---------- Ventana "Héroe": equipo alrededor del retrato, bolso en casilleros, habilidades y grupo ----------
  slotNote(i) {
    if (i === 1) return `Se abre al <b>vencer al jefe del acto 2</b> (fase 2-10): los dos primeros actos se juegan con un solo héroe.`;
    return `Se abre al <b>terminar Normal</b> (vencer al jefe del acto 6): Pesadilla se juega con tres héroes.`;
  }
  stepFaces() {
    this.root.querySelectorAll('.tbh-facebox').forEach((box) => {
      const imgs = [...box.querySelectorAll('img[data-face]')];
      if (imgs.length < 2) return;
      let i = imgs.findIndex((im) => im.classList.contains('on'));
      if (i < 0) i = 0;
      const loop = box.dataset.loop !== 'pong';
      if (loop) i = (i + 1) % imgs.length;
      else {
        let dir = +(box.dataset.dir || 1);
        i += dir;
        if (i >= imgs.length) { dir = -1; i = imgs.length - 2; }
        if (i < 0) { dir = 1; i = 1; }
        box.dataset.dir = String(dir);
      }
      imgs.forEach((im, k) => im.classList.toggle('on', k === i));
    });
  }

  faceFrames(cls) {
    const n = FACE_ANIM[cls] || 0;
    if (!n) return `<img class="tbh-face tbh-face-${cls} on" src="${this.faceSrc(cls)}" alt="" onerror="this.style.display='none'">`;
    let html = '';
    for (let f = 1; f <= n; f++) {
      html += `<img class="tbh-face tbh-face-${cls}${f === 1 ? ' on' : ''}" data-face="${cls}" src="${this.faceSrc(cls, f)}" alt="" onerror="this.style.display='none'">`;
    }
    return html;
  }

  faceSrc(cls, frame = 1) {
    if (FACE_ANIM[cls]) return `${this.assets}ui/faces/${cls}/${frame}.png?v=${ASSET_V}`;
    return this.portUrl(cls);
  }

  rHeroes() {
    const g = this.g, s = g.s, slots = g.slotsMax();
    if (this.selHero >= s.heroes.length) this.selHero = 0;
    const i = this.selHero, h = s.heroes[i], st = g.heroStats(i), cc = CLASSES[h.cls], need = xpToNext(h.level);
    if (this.newFor) this.newFor[h.cls] = 0;   // lo nuevo de este héroe ya se ve en su bolso

    // --- selector de héroe del grupo (arriba)
    const tabs = [0, 1, 2].map((k) => {
      if (k < s.heroes.length) {
        const hk = s.heroes[k];
        const nw = k !== i ? (this.newFor?.[hk.cls] || 0) : 0;
        return `<div class="tbh-hsel ${k === i ? 'on' : ''}" data-act="selhero" data-i="${k}" data-drop="hero" data-hero="${k}" ${s.heroes.length > 1 ? 'draggable="true" data-drag="hsel"' : ''} title="${k === i ? 'Tocalo de nuevo para ver Formación y héroes' : 'Elegir'}${s.heroes.length > 1 ? ' · arrastralo sobre otro para cambiarlos de lugar' : ''}">${this.port(hk.cls, 1)}<span><b>${CLASSES[hk.cls].name}</b><br>Nv. ${hk.level}</span>${nw ? `<i class="tbh-newb" title="Cayeron cosas para este héroe">+${nw}</i>` : ''}</div>`;
      }
      if (k < slots) return `<div class="tbh-hsel free" data-act="subtab" data-t="party"><span class="tbh-plus">+</span><span><b>Slot libre</b><br>Elige un héroe</span></div>`;
      return `<div class="tbh-hsel locked" data-tip="slot" data-slot="${k}">${this.ico('lock', 18)}<span><b>Slot ${k + 1}</b></span></div>`;   // limpio: el cuándo se abre sale al pasar el mouse (tooltip 'slot')
    }).join('');

    // --- equipo (como la ficha de un RPG): 6 casilleros a la izquierda, retrato al centro, 6 a la derecha
    const cell = (k) => {
      const it = h.equip[k], t = keyType(k), sl = SLOTS[t];
      if (!it && h.level < (EQUIP_UNLOCK[k] ?? 1)) return `<div class="tbh-cell eq empty lockd" data-tip="eqlock" data-slot="${k}" data-lvl="${EQUIP_UNLOCK[k]}">${this.ico('lock', 18)}</div>`;
      // aviso en el casillero: hay algo en el bolso para él (en uno vacío, cualquier objeto; en uno ocupado, solo si lo mejora)
      const cands = s.inventory.filter((x) => x.slot === t && g.fitsClass(x, h.cls) && h.level >= (x.req || 1));
      const better = cands.filter((x) => g.itemGain(x, i) > 0.002).length, any = !it && cands.length;
      const flag = better || any ? `<b class="tbh-slotup" data-tip="hint" data-hint="${esc(it ? `Tenés ${better} objeto${better > 1 ? 's' : ''} en el bolso que mejora${better > 1 ? 'n' : ''} este casillero.` : `Tenés ${cands.length} objeto${cands.length > 1 ? 's' : ''} en el bolso para este casillero vacío.`)}">▲</b>` : '';
      if (!it) return `<div class="tbh-cell eq empty ${flag ? 'has' : ''}" ${flag ? '' : `title="${sl.name}: vacío"`}>${this.slotIco(t, 26)}${flag}</div>`;
      const main = it.stats.atk ? fmt(it.stats.atk) : it.stats.hp ? fmt(it.stats.hp) : it.stats.crit + '%';
      return `<div class="tbh-cell eq item" style="--c:${RARITIES[it.rarity].color}" draggable="true" data-drag="eq" data-hero="${i}" data-slot="${k}">${this.itemIco(it, 26)}<i>${main}</i>${flag}</div>`;
    };
    const L = ['weapon', 'shield', 'helmet', 'armor', 'gloves', 'boots'].map(cell).join('');
    const Rr = ['amulet', 'earring', 'bracelet', 'ring1', 'ring2'].map(cell).join('') + '<div class="tbh-cell eq none"></div>';
    const arrows = s.heroes.length > 1 ? `<span class="tbh-form" title="Formación: el héroe de la izquierda recibe más golpes"><button data-act="move" data-hero="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>‹</button><button data-act="move" data-hero="${i}" data-dir="1" ${i === s.heroes.length - 1 ? 'disabled' : ''}>›</button></span>` : '';
    const equipBox = `<div class="tbh-eqbox" data-drop="hero" data-hero="${i}">
      <div class="tbh-eqcol">${L}</div>
        <div class="tbh-eqmid"><div class="tbh-facewrap">${this.skillOrb(i, 0)}<div class="tbh-facecol"><div class="tbh-eqtitle${cc.name.length > 12 ? ' long' : ''}${cc.name.length > 16 ? ' xlong' : ''}"><span class="tbh-eqname" style="color:${cc.color}">${cc.name}</span> <span class="tbh-eqlvl">Nv. ${h.level}</span></div>
        <div class="tbh-facebox" data-loop="forward">${this.faceFrames(h.cls)}</div>
        ${this.hpBar(i)}<div class="tbh-barrow"><span class="tbh-barlbl xp">EXP</span><div class="tbh-xp" title="Experiencia"><i style="width:${h.level >= MAX_LEVEL ? 100 : Math.min(100, (h.xp / need) * 100)}%"></i></div></div></div>${this.skillOrb(i, 1)}</div></div>
      <div class="tbh-eqcol">${Rr}</div></div>
      <div class="tbh-statline">ATK <b>${fmt(st.atk)}</b> · HP <b>${fmt(st.maxHp)}</b> · <span data-tip="crit" data-hero="${i}">CRIT <b>${st.crit.toFixed(0)}%</b> ×<b>${st.critD.toFixed(2).replace('.', ',')}</b></span> · VEL <b>${st.spd.toFixed(1)}</b> · <span data-tip="dodge" data-hero="${i}">ESQ <b>${st.dodge.toFixed(0)}%</b></span> · <span data-tip="dmg" data-hero="${i}">${st.mix ? Object.entries(st.mix).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<span style="color:${DMG_TYPES[k].color}">${this.ico('dmg_' + k, 14)}${Math.round(v * 100)}%</span>`).join(' ') : '<span style="color:#9aa0ac">Sin elemento</span>'}</span> ${arrows}</div>`;

    // Pantalla ancha: tres columnas (inventario a la izquierda, el héroe con sus habilidades al medio, formación a la derecha)
    // «Formación y héroes» no ocupa lugar fijo: se abre al tocar el héroe elegido o un slot libre (deformaba todo y obligaba a scrollear)
    if (this.heroWide()) {
      const party = this.partyOpen ? `<section class="tbh-h3col party"><div class="tbh-h3title">Formación y héroes <button class="tbh-h3x" data-act="partyclose" title="Cerrar">✕</button></div>${this.rParty()}</section>` : '';
      // izquierda solo el inventario (con sus botones abajo); a la derecha el héroe y debajo Habilidades | Pasivas (pedido del usuario)
      const lt = this.midTab === 'pas' ? 'pas' : 'sk';
      return `<div class="tbh-h3 ${this.partyOpen ? 'open' : ''}"><section class="tbh-h3col bag"><div class="tbh-h3title">Inventario ${s.inventory.length}/${g.invCap()}</div>${this.rBag(i)}</section>
        <section class="tbh-h3col mid"><div class="tbh-hsels">${tabs}</div>${equipBox}${this.midTabs(i)}${lt === 'pas' ? this.rPassives(i, true) : this.rSkillsTab(i)}</section>${party}</div>`;
    }
    // --- pestañas de abajo
    const sub = this.sub;
    const pp = g.passivePts(h);
    const subTabs = [['bag', `Inventario ${s.inventory.length}/${g.invCap()}`], ['skills', 'Habilidades'], ['passives', `Pasivas${pp > 0 ? ` (${pp})` : ''}`], ['party', 'Formación y héroes']]
      .map(([t, label]) => `<button class="${sub === t ? 'on' : ''}" data-act="subtab" data-t="${t}">${label}</button>`).join('');
    const content = sub === 'skills' ? this.rSkillsTab(i) : sub === 'passives' ? this.rPassives(i) : sub === 'party' ? this.rParty() : this.rBag(i);

    return `<div class="tbh-hsels">${tabs}</div>${equipBox}<div class="tbh-subtabs">${subTabs}</div>${content}`;
  }

  // Vida actual del héroe (se actualiza en vivo en tickOrbs)
  hpBar(i) {
    const st = this.g.heroStats(i), r = this.g.rt[i], max = st?.maxHp || 1, cur = r?.dead ? 0 : Math.max(0, Math.min(max, r?.hp ?? max));
    return `<div class="tbh-barrow" title="Vida">${this.ico('up_hp', 14)}<div class="tbh-hpbar" data-hp="${i}"><i style="width:${(cur / max) * 100}%"></i><span>${fmt(Math.ceil(cur))} / ${fmt(max)}</span></div></div>`;
  }

  // Esferas de carga: Poder (1ª skill) y Ulti (2ª, se abre por nivel del héroe).
  skillOrb(i, idx) {
    const g = this.g, r = g.rt[i], h = g.s.heroes[i];
    const sk = g.skillList(i)[idx];
    if (!r || r.dead || !h || !sk) return '<div class="tbh-orbpad"></div>';
    const unlocked = g.skillUnlocked(i, sk);
    const col = idx === 0 ? '#4aa3ff' : '#ff9a2a';
    const face = `<img class="tbh-ico" src="${this.skillIcon(sk.id)}" width="16" height="16" alt="">`;
    if (!unlocked) {
      return `<div class="tbh-orb locked" data-tip="skill" data-hero="${i}" data-sk="${sk.id}" style="--p:0deg;--c:${col}">
        ${face}<span class="tbh-orb-lock">${this.ico('lock', 10)}</span></div>`;
    }
    let pct = 1, ready = true;
    if (sk.kind === 'cd') {
      const cd = Math.max(0, r.cds?.[sk.id] ?? 0);
      pct = sk.cd > 0 ? 1 - Math.min(1, cd / sk.cd) : 1;
      ready = cd <= 0;
    } else {
      const n = r.cnt?.[sk.id] || 0;
      pct = sk.n > 0 ? Math.min(1, n / sk.n) : 1;
      ready = n >= sk.n;
    }
    return `<div class="tbh-orb${ready ? ' ready' : ''}" data-tip="skill" data-hero="${i}" data-sk="${sk.id}" style="--p:${Math.round(pct * 360)}deg;--c:${col}">
      ${face}</div>`;
  }

  skillOrbs(i) {
    return `<div class="tbh-orbs">${this.skillOrb(i, 0)}${this.skillOrb(i, 1)}</div>`;
  }

  // íconos de poderes y ultis hechos con PixelLab (ui/skills/<id>.png); el dibujo a mano queda de respaldo
  skillIcon(id) {
    if (SKILL_ART.has(id)) return `${this.assets}ui/skills/${id}.png?v=${ASSET_V}`;
    return this.skillIconDrawn(id);
  }
  skillIconDrawn(id) {
    if (!this._skIco) this._skIco = {};
    if (this._skIco[id]) return this._skIco[id];
    const c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const p = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    const ink = '#1a1208';
    if (id === 'shield_charge') {
      p(6, 1, 4, 2, '#dfe8ff'); p(4, 3, 8, 2, '#8eb4ff'); p(3, 5, 10, 5, '#4a7adf'); p(4, 10, 8, 2, '#2d4f9a'); p(6, 12, 4, 2, '#1e356e'); p(7, 6, 2, 3, '#fff');
    } else if (id === 'aegis') {
      p(2, 8, 12, 2, '#9fd8ff'); p(3, 6, 10, 2, '#d8f4ff'); p(4, 4, 8, 2, '#7ec8ff'); p(6, 2, 4, 2, '#ffffff'); p(1, 10, 14, 2, '#3a78b0');
    } else if (id === 'rapid_fire') {
      p(2, 3, 8, 1, '#efe6c8'); p(10, 2, 3, 3, '#bfc4cc'); p(2, 7, 9, 1, '#efe6c8'); p(11, 6, 3, 3, '#bfc4cc'); p(2, 11, 8, 1, '#efe6c8'); p(10, 10, 3, 3, '#bfc4cc');
    } else if (id === 'arrow_rain') {
      for (let i = 0; i < 4; i++) { p(2 + i * 3, 1 + (i % 2), 1, 6, '#efe6c8'); p(2 + i * 3, 7 + (i % 2), 1, 2, '#8a93a0'); }
      p(1, 12, 14, 1, '#6a7380');
    } else if (id === 'fireball') {
      p(5, 4, 6, 6, '#ff9a2a'); p(6, 5, 4, 4, '#ffd34a'); p(7, 6, 2, 2, '#fff6c0'); p(4, 3, 2, 2, '#e0552a'); p(10, 3, 2, 2, '#ff6a1a'); p(3, 8, 2, 2, '#c04010');
    } else if (id === 'ice_orb') {
      p(6, 2, 4, 2, '#eaf8ff'); p(4, 4, 8, 2, '#9fd8ff'); p(3, 6, 10, 4, '#5aa8e0'); p(5, 10, 6, 2, '#d4f2ff'); p(7, 12, 2, 2, '#ffffff'); p(7, 6, 2, 2, '#ffffff');
    } else if (id === 'blessing') {
      p(7, 2, 2, 12, '#ffe27a'); p(3, 6, 10, 2, '#ffe27a'); p(6, 3, 4, 2, '#fff6c8'); p(4, 7, 2, 1, '#fff');
    } else if (id === 'wrath') {
      p(8, 1, 3, 2, '#fff7b0'); p(6, 3, 4, 2, '#ffee55'); p(5, 5, 3, 2, '#ffe27a'); p(7, 7, 3, 2, '#fff'); p(6, 9, 3, 2, '#ffee55'); p(5, 11, 2, 3, '#fff7b0');
    } else if (id === 'frost_bolt') {
      p(2, 7, 8, 2, '#cfeeff'); p(10, 5, 3, 2, '#ffffff'); p(10, 9, 3, 2, '#7fd0ff'); p(8, 6, 2, 4, '#9fe0ff');
    } else if (id === 'trap') {
      p(2, 10, 12, 3, '#6a6a72'); p(3, 8, 10, 2, '#b0b4bc'); p(6, 4, 4, 4, '#e8e8ee'); p(7, 3, 2, 2, '#ff9a2a'); p(4, 11, 2, 2, '#3a3a42'); p(10, 11, 2, 2, '#3a3a42');
    } else if (id === 'frying_pan') {
      p(3, 4, 8, 7, '#d8d4cc'); p(4, 5, 6, 5, '#8a8680'); p(5, 6, 4, 3, '#f4f1e8'); p(11, 6, 3, 2, '#6a6460');
    } else if (id === 'feast') {
      p(3, 8, 10, 4, '#c45a2a'); p(4, 7, 8, 2, '#ffb36a'); p(5, 4, 2, 3, '#e8d2a0'); p(8, 3, 2, 4, '#5fd35f'); p(6, 9, 4, 1, '#ffd34a');
    } else if (id === 'hook') {
      p(7, 2, 2, 8, '#d8d4cc'); p(5, 9, 4, 2, '#c9a15a'); p(4, 7, 2, 3, '#f2c14e'); p(3, 6, 2, 2, '#fff'); p(9, 10, 3, 2, '#8a6a30');
    } else if (id === 'net') {
      for (let y = 2; y < 14; y += 3) p(2, y, 12, 1, '#9fd8ff');
      for (let x = 2; x < 14; x += 3) p(x, 2, 1, 12, '#d8f4ff');
      p(2, 2, 12, 1, '#ffffff');
    } else {
      p(4, 4, 8, 8, '#ffb423'); p(6, 6, 4, 4, ink);
    }
    this._skIco[id] = c.toDataURL();
    return this._skIco[id];
  }

  // ¿Entra el Héroe en tres columnas? (no en celular ni en pantallas angostas)
  heroWide() {
    return !document.documentElement.classList.contains('tbh-mobile') && (window.innerWidth || 0) >= 1300;
  }

  // pestañitas del medio en pantalla ancha: Habilidades | Pasivas (con los puntos libres)
  midTabs(i) {
    const s = this.g.s, pp = this.g.passivePts(s.heroes[i]), t = this.midTab === 'pas' ? 'pas' : 'sk';
    const b = (id, label) => `<button class="${t === id ? 'on' : ''}" data-act="midtab" data-t="${id}">${label}</button>`;
    // pedido del usuario: sin «Reiniciar» ni texto al lado (rompía la fila); cuántos puntos hay y cada cuánto sale uno va en el cartel
    const tip = `${pp} punto${pp === 1 ? '' : 's'} para repartir · se gana 1 cada ${PASSIVE_EVERY} niveles`;
    return `<div class="tbh-h3title tbh-midtabs">${b('sk', 'Habilidades')}${b('pas', `Pasivas${pp > 0 ? ` <i>${pp}</i>` : ''}`).replace('<button ', `<button title="${tip}" `)}</div>`;
  }

  // Pasivas del héroe: 6 por clase, 5 niveles cada una, por escalones; 1 punto cada PASSIVE_EVERY niveles; reiniciar es gratis
  rPassives(i, compact = false) {
    const g = this.g, h = g.s.heroes[i], list = PASSIVES[h.cls] || [], pts = g.passivePts(h), spent = g.passiveSpent(h);
    const num = (x) => String(+x.toFixed(x < 1 ? 2 : 1));
    const fmtS = (p, l) => {
      const v = p.per * l;
      return p.stat === 'crit' || p.stat === 'dodge' ? `+${num(v)}%` : p.stat === 'critD' ? `+${num(v * 100)}% daño crítico` : `+${num(v * 100)}%`;
    };
    const what = { atkP: 'ATK', hpP: 'vida', crit: 'crítico', dodge: 'esquiva', critD: '', spdP: 'vel. de ataque', dr: 'menos daño recibido', lifesteal: 'robo de vida', cast: 'vel. de habilidades', killHeal: 'vida al matar', healP: 'curación' };
    const rows = list.map((p, k) => {
      const l = h.passives?.[p.id] || 0, open = g.passiveOpen(h, k), max = l >= PASSIVE_MAX, can = open && !max && pts > 0;
      const pips = '●'.repeat(l) + '○'.repeat(PASSIVE_MAX - l);
      const now = l ? `${fmtS(p, l)} ${what[p.stat]}` : `${fmtS(p, 1)} ${what[p.stat]} por nivel`;
      const full = `${fmtS(p, PASSIVE_MAX)} ${what[p.stat]} al máximo`;
      return `<div class="tbh-sk2 ${open ? '' : 'dim'}" data-tip="pas" data-hero="${i}" data-id="${p.id}"><div class="tbh-pasnum">${k + 1}</div><div class="tbh-sk2main"><b>${p.name}</b> <small>${pips}</small><div class="tbh-sk2fx">${open ? now : `${now} · 🔒 se abre con ${k * PASSIVE_MAX} pts gastados`}</div></div>
        <button data-act="passive" data-hero="${i}" data-id="${p.id}" ${can ? '' : 'disabled'}>${max ? 'MAX' : '▲ 1'}</button></div>`;
    }).join('');
    if (compact) return `<div class="tbh-skills tbh-pasgrid">${rows}</div>`;   // la cabecera va en la línea de las pestañas
    return `<div class="tbh-pashead"><span><b>${pts}</b> punto${pts === 1 ? '' : 's'} libre${pts === 1 ? '' : 's'} · 1 cada ${PASSIVE_EVERY} niveles</span>${spent ? `<button data-act="passreset" data-hero="${i}">Reiniciar gratis</button>` : ''}</div><div class="tbh-skills tbh-pasgrid">${rows}</div>`;
  }

  rSkillsTab(i) {
    return this.skillRows(i);   // las esferas ya están junto al retrato
  }

  // Inventario: casilleros de colores por rareza. Doble click o arrastrar sobre el héroe = equipar.
  rBag(hi) {
    const g = this.g, s = g.s, hero = s.heroes[hi];
    // el bolso muestra lo que le sirve al héroe elegido (su equipo de clase y las joyas, que son de todos)
    const inv = s.inventory.filter((it) => g.fitsClass(it, hero.cls)).sort((a, b) => b.rarity - a.rarity || g.itemScore(b) - g.itemScore(a));
    // Bolso en páginas de 28: la 2 y la 3 se compran en Mejoras (Bolso)
    const cap = g.invCap(), pages = Math.max(1, Math.ceil(cap / BAG_PAGE));
    this.bagPage = Math.min(this.bagPage || 0, pages - 1);
    const p0 = this.bagPage * BAG_PAGE;
    const pageTabs = `<div class="tbh-bagpages">${[0, 1, 2].map((p) => p < pages
      ? `<button class="${p === this.bagPage ? 'on' : ''}" data-act="bagpage" data-p="${p}">Página ${p + 1} <small>${Math.max(0, Math.min(BAG_PAGE, inv.length - p * BAG_PAGE))}/${BAG_PAGE}</small></button>`
      : `<button disabled title="Se compra en Mejoras → Bolso">🔒 Página ${p + 1}</button>`).join('')}</div>`;
    const cells = Array.from({ length: BAG_PAGE }, (_, j) => {
      const it = inv[p0 + j];
      if (!it) return '<div class="tbh-cell"></div>';
      const r = RARITIES[it.rarity], can = g.canEquip(it, hi);
      const better = can && g.itemGain(it, hi) > 0.002;
      return `<div class="tbh-cell item ${this.selItem === it.id ? 'sel' : ''}" style="--c:${r.color}" draggable="true" data-drag="item" data-id="${it.id}" data-act="selitem">${this.itemIco(it, 28)}${can ? '' : '<b class="tbh-x">✕</b>'}${better ? '<b class="tbh-up2">▲</b>' : ''}${it.locked ? `<b class="tbh-lk">${this.ico('lockgold', 10)}</b>` : ''}<i>${it.req > 1 ? it.req : ''}</i></div>`;
    }).join('');

    const unused = g.unusedItems(), gold = unused.reduce((a, x) => a + g.sellValue(x), 0);
    const it = s.inventory.find((x) => x.id === this.selItem);
    const one = it ? `<div class="tbh-selbar"><span style="color:${RARITIES[it.rarity].color}">${esc(it.name)}</span><button data-act="equip" data-id="${it.id}" data-hero="${hi}" ${g.canEquip(it, hi) ? '' : 'disabled'}>Equipar</button><button data-act="lock" data-id="${it.id}" class="${it.locked ? 'on' : ''}" title="Bloqueado: nunca se vende solo">${this.ico('lockgold', 14)} ${it.locked ? 'Bloqueado' : 'Bloquear'}</button><button data-act="sell" data-id="${it.id}" ${it.locked ? 'disabled' : ''}>Vender ${this.coin(g.sellValue(it))}</button></div>` : '';
    const others = s.inventory.length - inv.length;
    return `${pageTabs}<div class="tbh-baginfo">Lo que le sirve al <b>${esc(CLASSES[hero.cls].name)}</b>: ${inv.length}${others ? ` · ${others} de otros héroes (elegilos arriba para verlos)` : ''}</div><div class="tbh-grid7" data-drop="bag">${cells}</div>
${one}
      <div class="tbh-row tbh-center"><button data-act="autoequip" title="Equipar lo mejor al ${esc(CLASSES[hero.cls].name)}">Equipar lo mejor</button><button data-act="sellunused" ${unused.length ? '' : 'disabled'} title="Vende los objetos que no mejoran a ningún héroe de tu grupo">Vender lo que no uso (${unused.length}) ${unused.length ? this.coin(gold) : ''}</button></div>`;
  }

  // Grupo: quién va en cada slot y todos los héroes con sus requisitos
  rParty() {
    const g = this.g, s = g.s, slots = g.slotsMax();
    const rank = (id) => { const idx = s.heroes.findIndex((h) => h.cls === id); return idx >= 0 ? idx : s.unlocked[id] ? 10 : 100 + (g.unlockInfo(id)?.stage || 0) / 1000; };
    const roster = Object.entries(CLASSES).sort(([a], [b]) => rank(a) - rank(b)).map(([id, c]) => {
      const idx = s.heroes.findIndex((h) => h.cls === id), inParty = idx >= 0;
      let status = '', btns = '';
      if (s.unlocked[id]) {
        status = inParty ? `<span class="tbh-ok">En el grupo (slot ${idx + 1})</span>` : '<span class="tbh-ok">Disponible</span>';
        const targets = [...Array(slots).keys()].filter((k) => k !== idx && k <= s.heroes.length);
        btns = targets.map((k) => {
          const label = k === s.heroes.length ? `Sumar al slot ${k + 1}` : inParty ? `Mover al slot ${k + 1}` : `Cambiar por el slot ${k + 1}`;
          return `<button data-act="slot" data-slot="${k}" data-cls="${id}">${label}</button>`;
        }).join('');
      } else {
        const u = g.unlockInfo(id);
        status = `<span class="tbh-lock">${this.ico('lock', 12)} ${u.reached ? 'Listo para desbloquear' : 'Bloqueado'}</span>`;
        btns = `<div class="tbh-small">Requisito: llegar a la fase <b>${stageName(u.stage)}</b> ${u.reached ? '✔' : ''}</div>
          <button data-act="unlock" data-cls="${id}" ${u.can ? '' : 'disabled'}>Desbloquear ${this.coin(u.cost)}</button>`;
      }
      const sel = s.heroes[this.selHero]?.cls === id;   // el que estás mirando en la ficha queda marcado
      return `<div class="tbh-card tbh-rcard ${s.unlocked[id] ? '' : 'tbh-dim'}${sel ? ' sel' : ''}" style="--c:${c.color}">
        <div class="tbh-hrow">${this.port(id, 2)}<div><b style="color:${c.color}">${c.name}</b>${sel ? ' <span class="tbh-rsel">VIENDO</span>' : ''}<div class="tbh-small">${esc(PARTY_LINE[id] || firstSentence(c.desc))}</div></div></div>
        <div>${status}</div><div class="tbh-row">${btns}</div></div>`;
    }).join('');
    return `<div class="tbh-heroes">${roster}</div>`;
  }

  // Habilidades activas del héroe: nivel, efecto y botón para subirlas con oro
  skillRows(i) {
    const g = this.g;
    // fila corta: ícono, nombre con nivel, lo que hace hoy en una línea y el botón de subir (el texto largo va en el cartel)
    const short = (sk, lvl) => {
      const m = skillMult(lvl), p = [];
      if (sk.dmg) p.push(`${Math.round(sk.dmg * m)}%${sk.hits ? ' ×' + sk.hits : ''} ${g.heroStats(i).mix ? 'elemental' : DMG_TYPES[sk.type].name.toLowerCase()}`);
      if (sk.area === 'all') p.push('a todos'); else if (sk.area === 'cleave') p.push('en área');
      if (sk.stun) p.push(sk.stunKind === 'ice' ? 'congela' : 'aturde');
      if (sk.slow) p.push('ralentiza');
      if (sk.heal) p.push(`cura ${Math.round(sk.heal * 100)}%`);
      if (sk.shield) p.push(`escudo ${Math.round(sk.shield * 100)}%`);
      if (sk.buff) p.push(`+${Math.round(sk.buff * 100)}% ATK`);
      p.push(sk.kind === 'cd' ? `cada ${sk.cd} s` : `cada ${sk.n} golpes`);
      return p.join(' · ');
    };
    const rows = g.skillList(i).map((sk, k) => {
      const unlocked = g.skillUnlocked(i, sk), lvl = g.skillLvl(i, sk.id), max = lvl >= SKILL_MAX, cost = skillCost(lvl, sk.unlock >= 20);
      const ico = `<img class="tbh-skico" src="${this.skillIcon(sk.id)}" width="28" height="28" alt="">`;
      const kind = k === 0 ? 'Poder' : 'Ulti';
      if (!unlocked) return `<div class="tbh-sk2 dim" data-tip="skill" data-hero="${i}" data-sk="${sk.id}">${ico}<div class="tbh-sk2main"><b>${sk.name}</b> <small>${kind}</small><div class="tbh-sk2fx">Se abre al nivel ${sk.unlock} del héroe</div></div>${this.ico('lock', 16)}</div>`;
      return `<div class="tbh-sk2" data-tip="skill" data-hero="${i}" data-sk="${sk.id}">${ico}<div class="tbh-sk2main"><b>${sk.name}</b> <small>${kind} · Nv. ${lvl}/${SKILL_MAX}</small><div class="tbh-sk2fx">${short(sk, lvl)}</div></div>
        <button data-act="skill" data-hero="${i}" data-id="${sk.id}" ${max || g.s.gold < cost ? 'disabled' : ''}>${max ? 'MAX' : '▲ ' + this.coin(cost)}</button></div>`;
    });
    return rows.length ? `<div class="tbh-skills">${rows.join('')}</div>` : '';
  }

  rCamp() {
    const g = this.g, s = g.s, loc = s.loc;
    const maxD = Math.min(DIFFICULTIES.length - 1, Math.floor(s.cleared / STAGES_PER_DIFF));   // hasta dónde llegaste
    // dificultades como tarjetas con su color y cuántas fases llevás de cada una
    const DCOL = ['#5fd35f', '#b07bff', '#ff6a4a', '#c0c8ff'];
    const diffTabs = DIFFICULTIES.map((n, d) => {
      const done = Math.max(0, Math.min(STAGES_PER_DIFF, s.cleared - d * STAGES_PER_DIFF)), lock = d > maxD;
      return `<button class="tbh-dcard ${d === this.campD ? 'on' : ''}${lock ? ' lock' : ''}" style="--c:${DCOL[d]}" data-act="diff" data-d="${d}" ${lock ? 'disabled title="Todavía no llegaste a esta etapa"' : ''}>
        <b>${lock ? this.ico('lock', 12) + ' ' : ''}${n}</b><span class="tbh-dbar"><i style="width:${(done / STAGES_PER_DIFF) * 100}%"></i></span><small>${done}/${STAGES_PER_DIFF}</small></button>`;
    }).join('');
    const acts = ACTS.map((a, ai) => ({ a, ai }));
    const sel = this.campA ?? loc.a;
    this.campA = Math.min(Math.max(0, sel), ACTS.length - 1);
    const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    // actos como tarjetas con el arte de su mapa de fondo, el número grande y el avance de esa dificultad
    const actTabs = acts.map(({ a, ai }) => {
      const base = this.campD * STAGES_PER_DIFF + ai * 10, done = Math.max(0, Math.min(10, s.cleared - base));
      const lock = (!!a.secret && !g.act4Unlocked()) || s.cleared < base;
      const herE = !s.farm && loc.d === this.campD && loc.a === ai;
      return `<button class="tbh-acard ${ai === this.campA ? 'on' : ''}${lock ? ' lock' : ''}" data-act="campact" data-a="${ai}" style="background-image:linear-gradient(rgba(6,9,22,.55),rgba(6,9,22,.85)),url('${this.assets}maps/act_${a.art ?? ai}.png?v=${ASSET_V}')">
        <em>${ROMAN[ai] || ai + 1}</em><span>${esc(a.name)}</span><small>${lock ? this.ico('lock', 11) + ' cerrado' : done >= 10 ? '✓ completo' : `${done}/10${herE ? ' · estás acá' : ''}`}</small></button>`;
    }).join('');
    const cur = acts.find((x) => x.ai === this.campA) || acts[0];
    const a = cur.a, ai = cur.ai;
    const ROUTES = [
      [[8, 70], [16, 52], [24, 64], [34, 46], [43, 60], [52, 40], [62, 54], [72, 38], [82, 48], [92, 32]],
      [[10, 36], [18, 52], [27, 40], [35, 64], [45, 48], [54, 72], [64, 50], [73, 66], [84, 44], [93, 58]],
      [[8, 76], [17, 64], [26, 70], [35, 52], [45, 60], [54, 42], [64, 50], [73, 34], [83, 44], [93, 26]],
      [[12, 48], [20, 32], [28, 56], [38, 40], [47, 66], [56, 38], [65, 54], [75, 30], [85, 46], [94, 22]],
      [[8, 82], [17, 74], [26, 80], [35, 70], [45, 76], [54, 64], [64, 72], [73, 60], [83, 66], [92, 52]],
      [[8, 72], [16, 58], [25, 66], [34, 50], [44, 60], [53, 44], [63, 56], [72, 40], [82, 52], [92, 34]],
    ];
    const route = ROUTES[a.art ?? ai] || ROUTES[0];
    const lockedAct = !!a.secret && !g.act4Unlocked();
    const nodes = Array.from({ length: 10 }, (_, k) => {
      const st = k + 1, G = this.campD * STAGES_PER_DIFF + ai * 10 + st;
      const cleared = G <= s.cleared;
      const here = !s.farm && loc.d === this.campD && loc.a === ai && loc.s === st;
      const farming = s.farm && s.farm.d === this.campD && s.farm.a === ai && s.farm.s === st;
      const z = stageZone(st);
      const cls = `tbh-mapnode z${z} ${cleared ? 'done' : 'locked'} ${here ? 'here' : ''} ${farming ? 'farming' : ''} ${st === BOSS_STAGE ? 'boss' : ''} ${st === 9 ? 'star' : ''}`;
      const bossDone = st === BOSS_STAGE && cleared;   // los jefes vencidos no se repiten
      const tip = farming ? 'Estás repasando esta fase' : here ? 'Estás aquí' : bossDone ? 'Jefe vencido' : cleared ? (st === 9 ? 'Doble EXP' : 'Superada · click para repasar desde acá') : 'Aún no llegaste';
      const label = st === BOSS_STAGE ? '☠' : st === 9 ? '★' : '';
      const [left, top] = route[k];
      const trail = cleared ? ' trail' : '';
      return `<button class="${cls}${trail}" style="left:${left}%;top:${top}%;--i:${k}" data-act="portal" data-d="${this.campD}" data-a="${ai}" data-s="${st}" ${cleared && !lockedAct && !bossDone ? '' : 'disabled'} data-tip="stage" data-g="${G}" title="${lockedAct ? 'Se abre al vencer al jefe del acto 5' : tip}"><i>${label}</i></button>`;
    }).join('');
    const pathD = route.map(([x, y], k) => `${k ? 'L' : 'M'} ${x} ${y}`).join(' ');
    const at = s.farm || loc;   // repasando una fase vieja, el marcador va con el grupo
    const hereK = (at.d === this.campD && at.a === ai) ? at.s - 1 : -1;
    // marcador del grupo: avanza en vivo por el camino según los monstruos que faltan para la próxima fase
    this.campRoute = hereK >= 0 ? { route, k: hereK } : null;
    const march = hereK >= 0 ? `<div class="tbh-march" style="${this.marchPos()}"><i></i></div>` : '';
    const hereZone = (!s.farm && loc.d === this.campD && loc.a === ai) ? stageZone(loc.s) : -1;
    const zones = (a.zones || []).map((zn, zi) => {
      const label = zn.charAt(0).toUpperCase() + zn.slice(1);
      return `<span class="tbh-zonechip z${zi}${zi === hereZone ? ' on' : ''}">${esc(label)}</span>`;
    }).join('');
    const zi0 = g.stageInfo();
    return `<div class="tbh-campbar"><div><small>Estás en</small><b>${DIFFICULTIES[loc.d]} ${loc.a + 1}-${loc.s}</b><span>${esc(zi0.zoneName || '')}${s.farm ? (s.farmLock ? ' · fase fija: se repite siempre' : ' · repasando hasta ' + g.locLabel(loc)) : ''}</span></div>
        <div class="tbh-campprog"><small>Avance total</small><span class="tbh-dbar big"><i style="width:${(s.cleared / TOTAL_STAGES) * 100}%"></i></span><b>${s.cleared}/${TOTAL_STAGES}</b></div></div>
      <div class="tbh-dcards">${diffTabs}</div>
      <div class="tbh-acards">${actTabs}</div>
      <div class="tbh-mapcard">
        <img class="tbh-mapart" src="${this.assets}maps/act_${a.art ?? ai}.png?v=${ASSET_V}" alt="" onerror="this.classList.add('miss')">
        <div class="tbh-mapbands" aria-hidden="true"><i class="z0"></i><i class="z1"></i><i class="z2"></i></div>
        <div class="tbh-mapfade"></div>
        <div class="tbh-maptitle">${ROMAN[ai] || ''} · ${esc(a.name)}${a.secret ? (lockedAct ? ' · cerrado' : ' · abierto') : ''}</div>
        <div class="tbh-mapzones">${zones}</div>
        <svg class="tbh-mappath" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="${pathD}" fill="none" stroke="rgba(0,0,0,.55)" stroke-width="3.2"/>
          <path d="${pathD}" fill="none" stroke="rgba(255,220,140,.7)" stroke-width="1.5" stroke-dasharray="2.2 1.6"/>
        </svg>
        <div class="tbh-mapnodes">${nodes}${march}</div>
      </div>
      <div class="tbh-row">
        ${s.farm ? `<button data-act="farmlock" class="${s.farmLock ? 'on' : ''}" title="${s.farmLock ? 'Se repite siempre esta fase' : 'Avanza fase por fase hasta tu campaña'}">${s.farmLock ? '🔒 Fase fija' : '🔓 Avanzar'}</button><button data-act="leavefarm">Saltar a mi campaña</button>` : ''}
        ${s.bossWait ? '<button data-act="boss">Desafiar al jefe ahora</button>' : ''}
      </div>

`;
  }

  runeIco(n) {
    if (n.arm < 0) return 'rune';
    if (n.max === 1 || !n.fx) { /* piedra angular: ícono de la rama */ }
    else if (n.fx.critAdd) return 'up_critd';
    else if (n.fx.dropP) return 'up_drop';
    else if (n.fx.speedP) return 'up_speed';
    if (n.arm === 0) return 'up_gold';
    if (n.arm === 1) return 'up_xp';
    if (n.arm === 2) return 'up_atk';
    if (n.arm === 3) return 'up_hp';
    if (n.fx.critAdd) return 'up_critd';
    if (n.fx.dropP) return 'up_drop';
    if (n.fx.offlineP) return 'up_offline';
    if (n.fx.speedP) return 'up_speed';
    if (n.fx.invAdd) return 'tab_inv';
    return 'up_drop';
  }

  runeTipHtml(n) {
    const g = this.g, st = g.runeState(n.id), lvl = g.runeLvl(n.id);
    const arm = n.arm < 0 ? 'Raíz' : RUNE_ARMS[n.arm];
    const col = n.arm < 0 ? '#ffe27a' : ARM_COLORS[n.arm];
    const skip = st === 'locked' ? g.runePath(n.id) : null;
    const cost = st === 'maxed' ? 'MAX' : skip ? `${g.runePathCost(n.id)} pts (${skip.length} runas del camino)` : `${g.runeCost(n.id)} pts`;
    const state = st === 'locked' ? (g.runeAvail() >= g.runePathCost(n.id) ? 'Podés saltear hasta acá: abre las anteriores en nivel 1' : `Bloqueada: faltan ${g.runePathCost(n.id) - g.runeAvail()} pts para saltear hasta acá`) : st === 'buyable' ? 'Lista para subir' : st === 'maxed' ? 'Nivel máximo' : 'Puede subir más';
    const labels = { goldP: 'Oro', xpP: 'EXP', atkP: 'ATK', hpP: 'Vida', dropP: 'Botín', speedP: 'Vel. ataque', critAdd: 'Crítico', offlineP: 'Offline' };
    const fmtFx = (v, mul) => {
      const tot = typeof v === 'number' ? v * mul : v;
      if (typeof v === 'number' && Math.abs(v) < 1) return `+${Math.round(tot * 100)}%`;
      return `+${tot}`;
    };
    const fx = Object.entries(n.fx).map(([k, v]) => {
      const name = labels[k] || k;
      const per = fmtFx(v, 1);
      const now = lvl > 0 ? ` · ahora <b class="up">${fmtFx(v, lvl)}</b>` : '';
      const nxt = st !== 'maxed' ? ` · al subir <b class="up">${fmtFx(v, lvl + 1)}</b>` : '';
      return `<div>${name}: <b>${per}</b>/nv${now}${nxt}</div>`;
    }).join('');
    return `<div class="tbh-tipname" style="color:${col}">${this.ico(this.runeIco(n), 18)} ${esc(n.label)}</div>
      <div class="tbh-small">Brazo ${arm} · Nv. ${lvl}/${n.max}</div>${fx}
      <div class="tbh-tipfoot">${esc(state)} · costo: ${cost}<br>Click para invertir puntos · abrí el árbol desde el centro</div>`;
  }

  rRunes() {
    const g = this.g;
    if (!g.runesUnlocked()) return `<div class="tbh-step">Las runas se abren cuando un héroe llega al nivel ${RUNE_UNLOCK_LEVEL}. 1 punto cada 4 niveles (desde el 8) y 4 por cada jefe.</div>`;
    const arms = [2, 3, 1, 0].map((arm) => { const name = RUNE_ARMS[arm];
      const col = ARM_COLORS[arm];
      const rows = RUNES.filter((n) => n.arm === arm).sort((a, b) => a.depth - b.depth).map((n) => {
        const st = g.runeState(n.id), lvl = g.runeLvl(n.id);
        const locked = st === 'locked', price = locked ? g.runePathCost(n.id) : g.runeCost(n.id);
        const can = (st === 'buyable' || st === 'owned') && g.runeAvail() >= price;   // se puede comprar / subir YA
        const skip = locked && g.runeAvail() >= price;                                 // bloqueada, pero se puede saltear hasta acá (pide confirmar)
        const owned = lvl > 0 || st === 'maxed', maxed = st === 'maxed';
        const pips = n.max > 1 ? `<em>${'●'.repeat(lvl)}${'○'.repeat(n.max - lvl)}</em>` : '';
        const label = n.max === 1 ? 'Piedra angular' : esc(n.label);
        // un solo estado por runa: TIENE (dorada con ✔) · PODÉS SUBIRLA (verde con +costo) · BLOQUEADA (apagada; si alcanzan los puntos se puede saltear)
        const cls = maxed ? 'st-max' : owned ? (can ? 'st-own st-can' : 'st-own') : can ? 'st-can' : skip ? 'st-skip' : 'st-lock';
        const mark = owned ? '✔' : can ? '＋' : '🔒';
        const badge = maxed ? '<b class="mx">MÁX</b>' : can ? `<b class="buy">+${price}</b>` : skip ? `<b class="far">saltear ${price}</b>` : '';
        return `<div class="tbh-rt ${cls}${this.runeArm === n.id ? ' armed' : ''}${n.max === 1 ? ' key' : ''}" style="--c:${col}" data-tip="rune" data-id="${n.id}" ${can ? `data-act="rune"` : skip ? `data-act="runearm"` : ''}>
          <i class="mk">${mark}</i>${this.ico(this.runeIco(n), 20)}<span>${label}</span>${pips}${badge}</div>`;
      }).join('');
      const mine = RUNES.filter((n) => n.arm === arm && g.runeLvl(n.id) > 0).length, tot = RUNES.filter((n) => n.arm === arm).length;
      return `<div class="tbh-rarm"><b style="color:${col}">${this.ico(this.runeIco({ arm, fx: {} }), 14)} ${name} <small>${mine}/${tot}</small></b>${rows}</div>`;
    }).join('');
    const arm = this.runeArm != null && RUNES[this.runeArm] && g.runeState(this.runeArm) === 'locked' ? this.runeArm : null;
    const armBar = arm != null ? `<div class="tbh-runearm">Saltear hasta <b>${esc(RUNES[arm].label)}</b> (${RUNE_ARMS[RUNES[arm].arm]}): abre ${g.runePath(arm).length} runas por <b>${g.runePathCost(arm)}</b> puntos.<button data-act="runeskip">Confirmar</button><button data-act="runecancel">Cancelar</button></div>` : '';
    return `<div class="tbh-runepts">${this.ico('rune', 16)} <b>${g.runeAvail()}</b> puntos para gastar</div>${armBar}<div class="tbh-runesum">Compradas: <b>${RUNES.filter((n) => n.id && g.runeLvl(n.id) > 0).length}</b> · Podés comprar ahora: <b class="g">${RUNES.filter((n) => n.id && (g.runeState(n.id) === 'buyable' || g.runeState(n.id) === 'owned') && g.runeAvail() >= g.runeCost(n.id)).length}</b></div>
      <div class="tbh-runekey"><span class="k1">■ DORADA = ya la tenés</span><span class="k2">▢ VERDE con + = comprala o subila ahora</span><span class="k4">▫ GRIS = todavía no</span></div><div class="tbh-rarms">${arms}</div>`;
  }

  // El Cubo: se elige qué forjar, se van poniendo objetos en la grilla y en el medio se ve lo que queda
  rCube() {
    const g = this.g, s = g.s;
    if (!g.cubeUnlocked()) return `<div class="tbh-step">${CUBE_NAME} se abre al terminar el acto 2, cuando el bolso empieza a llenarse. Ahí vas a poder forjar objetos únicos con lo que te sobra.</div>`;
    if (!s.settings.cubeSeen) { s.settings.cubeSeen = true; this.cubeHelp = true; }   // la primera vez se explica solo; después queda el «?»
    const help = this.cubeHelp ? `<div class="tbh-cb-help"><b>¿Cómo funciona el Cubo?</b> Elegí un héroe y un objeto para forjar. Después <b>poné objetos de tu bolso en la grilla</b> (hacen falta tantos como casilleros se abren) y en el medio ves el objeto que queda. Cada receta tiene un <b>% de salir bien</b>: si falla perdés la mitad de lo que pusiste y el oro, pero la próxima chance sube.<button data-act="cubehelp">Entendido</button></div>` : '';
    const mine = [...new Set([...s.heroes.map((h) => h.cls), ...Object.keys(s.bench || {}), ...Object.keys(s.unlocked || {}).filter((c) => s.unlocked[c])])].filter((c) => CLASSES[c]);
    const sel = this.cubeCls && (this.cubeCls === 'joya' || mine.includes(this.cubeCls)) ? this.cubeCls : (s.heroes[this.selHero || 0]?.cls || mine[0]);
    const heroIco = (c) => `<img src="${this.assets}ui/faces/${c}/1.png?v=${ASSET_V}" width="28" height="28" alt="" style="object-fit:cover;object-position:50% 20%" onerror="this.style.visibility='hidden'">`;
    const chips = `<div class="tbh-cb-col tbh-cb-heroes">${mine.map((c) => `<button class="${c === sel ? 'on' : ''}" data-act="cubecls" data-c="${c}">${heroIco(c)}<span>${esc(CLASSES[c].name)}</span></button>`).join('')}<button class="jewel ${sel === 'joya' ? 'on' : ''}" data-act="cubecls" data-c="joya"><span class="tbh-cb-gem">💎</span><span>Joyería</span></button></div>`;
    const list = FORGE.filter((r) => (sel === 'joya' ? !r.cls : r.cls === sel)).sort((a, b) => a.tier - b.tier);
    const rec = list.find((r) => r.id === this.cubeRec) || list.find((r) => g.forgeOpen(r)) || list[0];
    this.cubeRec = rec?.id;
    const recs = `<div class="tbh-cb-col tbh-cb-recs">${list.map((r) => { const R = RARITIES[FORGE_TIERS[r.tier].rar], open = g.forgeOpen(r);
      return `<button class="tbh-cb-rec ${r.id === rec.id ? 'on' : ''} ${open ? '' : 'dim'}" style="--c:${R.color}" data-act="cuberec" data-id="${r.id}" data-tip="recipe">${this.itemIco({ name: r.name, icon: r.icon }, 28)}<span>${open ? '' : '🔒 '}${esc(r.name)}<small>${esc(SLOTS[r.slot].name)}</small></span></button>`; }).join('')}</div>`;
    const t = FORGE_TIERS[rec.tier], R = RARITIES[t.rar], gold = g.forgeGold(rec), open = g.forgeOpen(rec);
    const elig = g.forgeEligible(rec), slots = (this.cubeSlots || []).filter((id) => elig.some((x) => x.id === id)), sl = slots.map((id) => s.inventory.find((x) => x.id === id));
    this.cubeSlots = slots;
    const ring = [0, 1, 2, 5, 8, 7, 6, 3];   // casilleros que rodean el centro, en el sentido del reloj
    const cells = Array(9).fill('<div class="tbh-cb-cell off"></div>');
    ring.slice(0, t.n).forEach((pos, k) => { const it = sl[k];
      cells[pos] = it ? `<div class="tbh-cb-cell on" style="--c:${RARITIES[it.rarity].color}" data-act="cubeunpick" data-id="${it.id}" data-tip="citem">${this.itemIco(it, 32)}</div>` : `<div class="tbh-cb-cell slot" title="Poné un objeto de ${esc(RARITIES[t.minRar].name)} o mejor"></div>`; });
    const full = sl.length === t.n;
    cells[4] = `<div class="tbh-cb-cell res ${full ? 'ready' : ''}" style="--c:${R.color}" data-tip="recipe" data-id="${rec.id}">${this.itemIco({ name: rec.name, icon: rec.icon }, 44)}</div>`;
    const fx = (m) => `+${Math.round(MODS[m].base * (1 + t.rar * 0.35) * 1.1 * 10) / 10} ${MODS[m].name}`;
    const why = !open ? `Se abre en la fase ${t.g} de la campaña` : !full ? `Poné ${t.n - sl.length} objeto${t.n - sl.length > 1 ? 's' : ''} más` : s.gold < gold ? 'Falta oro' : '';
    const pity = s.forgePity?.[rec.id] || 0;
    const info = `<div class="tbh-cb-info"><b style="color:${R.color}">${esc(rec.name)}</b> <small>${esc(SLOTS[rec.slot].name)} · ${esc(R.name)} · nv. ${g.forgeG()}</small>
      <div class="tbh-cb-sub">${rec.mods.slice(0, t.sockets).map(fx).join(' · ')}</div>
      <div class="tbh-cb-sub">Ingredientes: <b>${t.n}</b> objetos de <span style="color:${RARITIES[t.minRar].color}">${esc(RARITIES[t.minRar].name)}</span> o mejor (${sl.length}/${t.n}) · <span class="${s.gold >= gold ? 'ok' : 'no'}">${s.gold >= gold ? '' : 'faltan '}${fmt(gold)} oro</span></div>
      <div class="tbh-cb-sub">Chance de salir bien: <b>${Math.round(g.forgeChance(rec) * 100)}%</b>${pity ? ` <small>(+${Math.round(pity * 100)}% por fallos)</small>` : ''}</div></div>`;
    const btns = `<div class="tbh-cb-btns"><button class="go" data-act="forge" ${open && full && s.gold >= gold ? '' : 'disabled'} title="${esc(why)}">⚒️ Forjar</button><button data-act="cubeundo" ${sl.length ? '' : 'disabled'}>🧹 Limpiar</button></div>`;
    const pool = [...elig].sort((a, b) => a.rarity - b.rarity || g.itemScore(a) - g.itemScore(b)).slice(0, 56);
    const poolHtml = `<div class="tbh-cb-poolh"><span>Tu bolso · objetos de ${esc(RARITIES[t.minRar].name)} o mejor, sin bloquear</span></div><div class="tbh-cb-pool">${pool.map((it) => `<div class="tbh-cell item ${slots.includes(it.id) ? 'sel' : ''}" style="--c:${RARITIES[it.rarity].color}" data-act="cubepick" data-id="${it.id}" data-tip="citem">${this.itemIco(it, 28)}</div>`).join('') || '<div class="tbh-cb-empty">No tenés objetos que sirvan para esta receta. Juntá objetos de ese tipo y volvé.</div>'}</div>`;
    return `<div class="tbh-cube">${help}<div class="tbh-cb-layout">${chips}${recs}<div class="tbh-cb-work">${this.cubeMsg ? `<div class="tbh-cb-msg">${this.cubeMsg}</div>` : ''}<div class="tbh-cb-top"><div class="tbh-cb-stone"><div class="tbh-cb-grid">${cells.join('')}</div></div><div class="tbh-cb-side">${info}${btns}</div></div>${poolHtml}</div></div></div>`;
  }

  rPets() {
    const s = this.g.s;
    const g = this.g, act = g.activePets(), slots = g.petSlots();
    return `<div class="tbh-runepts">Llevás <b>${act.length}/${slots}</b> mascotas</div><div class="tbh-bcards">` +
      PETS.map((p) => {
        const k = s.petKills[p.kind] || 0, ok = !!s.pets[p.kind], need = p.need, on = act.includes(p.kind);
        const btn = ok ? `<button data-act="pet" data-k="${p.kind}" class="${on ? 'on' : ''}">${on ? 'Llevando ✓' : act.length < slots ? 'Llevar' : 'Cambiar'}</button>` : '';
        const lock = !ok ? `<div class="tbh-bprog"><div class="tbh-xp"><i style="width:${Math.min(100, (k / need) * 100)}%"></i></div><small>${Math.min(k, need)}/${need}${g.petOpen(p) ? '' : ' · desde Pesadilla'}</small></div>` : '';
        return `<div class="tbh-bcard${ok ? '' : ' dim'}${on ? ' on' : ''}">${this.ico('pet_' + p.kind, 44)}<div class="tbh-bmain"><b>${p.name}</b>${on ? ' <span class="tbh-ok">ACTIVA</span>' : ''}<div class="tbh-bval">${p.text}</div>${lock}</div>${btn}</div>`;
      }).join('') + '</div>';
  }

  // Logros: tarjetas como Mejoras y Mascotas, con su barra y el premio
  rAch() {
    const g = this.g, s = g.s, done = ACHIEVEMENTS.filter((a) => s.ach?.[a.id]).length;
    return `<div class="tbh-runepts">${this.ico('tab_ach', 16)} <b>${done}/${ACHIEVEMENTS.length}</b> logros</div><div class="tbh-bcards">` + ACHIEVEMENTS.map((a) => {
      const ok = !!s.ach?.[a.id], v = Math.min(a.n, g.achValue(a));
      const prize = a.reward.runes ? `+${a.reward.runes} runa${a.reward.runes > 1 ? 's' : ''}` : '+oro';
      return `<div class="tbh-bcard${ok ? ' on' : ' dim'}">${this.ico('tab_ach', 36)}<div class="tbh-bmain"><b>${esc(a.name)}</b>${ok ? ' <span class="tbh-ok">✓</span>' : ''}<div class="tbh-bval">${esc(a.text)}</div>
        ${ok ? `<div class="tbh-small">Premio cobrado: ${prize}</div>` : `<div class="tbh-bprog"><div class="tbh-xp"><i style="width:${(v / a.n) * 100}%"></i></div><small>${fmt(v)}/${fmt(a.n)} · ${prize}</small></div>`}</div></div>`;
    }).join('') + '</div>';
  }

  rUp() {
    const g = this.g;
    return '<div class="tbh-bcards">' + Object.entries(UPGRADES).map(([id, u]) => {
      const lvl = g.upLevel(id);
      const maxed = u.max && lvl >= u.max;
      const cost = upgradeCost(id, lvl);
      const total = id === 'bag' ? `${1 + lvl} página${lvl ? 's' : ''}` : `+${Math.round(lvl * u.per * 100)}% ahora`;
      return `<div class="tbh-bcard${maxed ? ' max' : ''}">${this.ico(id === 'bag' ? 'tab_inv' : 'up_' + id, 40)}<div class="tbh-bmain"><b>${u.name}</b> <small>Nv. ${lvl}${u.max ? '/' + u.max : ''}</small><div class="tbh-bval">${u.desc}</div><div class="tbh-small">${total}</div></div>
        <button data-act="buy" data-id="${id}" ${maxed || g.s.gold < cost ? 'disabled' : ''}>${maxed ? 'MAX' : this.coin(cost)}</button></div>`;
    }).join('') + '</div>';
  }

  // posición del marcador en el mapa: entre la fase actual y la siguiente, según los monstruos derrotados
  marchPos() {
    const c = this.campRoute;
    if (!c) return '';
    const { route, k } = c, a = route[k], b = route[k + 1];
    const s = this.g.s, boss = this.g.cur().s === BOSS_STAGE;
    const p = b && !boss ? Math.min(1, (s.kills || 0) / KILLS_PER_STAGE) : 0;
    const x = a[0] + ((b || a)[0] - a[0]) * p, y = a[1] + ((b || a)[1] - a[1]) * p;
    return `left:${x.toFixed(2)}%;top:${y.toFixed(2)}%`;
  }
  tickCamp() {
    if (this.tab !== 'camp' || this.panel.hidden) return;
    // si el grupo pasa a otro acto (o dificultad) con la ventana abierta, el mapa lo sigue
    const l = this.g.s.farm || this.g.s.loc, lk = `${l.d}-${l.a}`;
    if (this._campLoc !== lk) { const follow = this._campLoc && this.campD === +this._campLoc.split('-')[0] && this.campA === +this._campLoc.split('-')[1]; this._campLoc = lk; if (follow) { this.campD = l.d; this.campA = l.a; this.dirty = true; this.force = true; } }
    if (!this.campRoute) return;
    const el = this.panel.querySelector('.tbh-march');
    if (!el) return;
    const pos = this.marchPos();
    if (el.dataset.pos !== pos) { el.dataset.pos = pos; el.setAttribute('style', pos); }
  }
  // Galería de escenas ordenada por dificultad: una pestaña por dificultad y adentro los 5 actos + el cierre de esa dificultad
  rGallery() {
    const admin = !!window.tbhAdmin, story = this.g.s.story || {};
    const seenN = ALL_KEYS.filter((k) => admin || story[k]).length;
    const d = Math.min(this.galD ?? 0, DIFF_NAMES.length - 1);
    const endKey = d === 3 ? 'final' : `diff:${d}`;
    const keys = [...[0, 1, 2, 3, 4].map((a) => ({ k: `act:${d}-${a}`, label: `Acto ${ACT_ROMAN[a]}` })), { k: endKey, label: d === 3 ? 'El final' : `Fin de ${DIFF_NAMES[d]}` }];
    const tabs = DIFF_NAMES.map((n, i) => { const got = [...[0, 1, 2, 3, 4].map((a) => `act:${i}-${a}`), i === 3 ? 'final' : `diff:${i}`].filter((k) => admin || story[k]).length;
      return `<button class="${i === d ? 'on' : ''}" data-act="galdiff" data-d="${i}">${n} <small>${got}/6</small></button>`; }).join('');
    const btns = keys.map(({ k, label }) => { const ok = admin || story[k];
      return ok ? `<button data-act="story" data-key="${k}" title="${esc(sceneTitle(k))}">▶ ${label}</button>` : `<button disabled title="Se desbloquea al vencer a ese jefe">🔒 ${label}</button>`; }).join('');
    return `<div class="tbh-optrow col tbh-gal"><span>🎬 Escenas de la historia <small>${seenN}/${ALL_KEYS.length} desbloqueadas${admin ? ' (admin: todas)' : ''} · tocá una para verla</small></span>
      <div class="tbh-galtabs">${tabs}</div><div class="tbh-storylist">${btns}</div></div>`;
  }
  rOpt() {
    const s = this.g.s, st = s.settings, volM = Math.round((st.volMusic ?? st.vol ?? 0.7) * 100), volS = Math.round((st.volSfx ?? st.vol ?? 0.7) * 100);
    const row = (label, html) => `<div class="tbh-optrow"><span>${label}</span>${html}</div>`;
    const st2codeRow = s.codeOk ? '<b style="color:#7fffa0">Abierta ✔</b>' : '<input class="tbh-optcode" maxlength="24" placeholder="la clave" autocomplete="off" spellcheck="false"><button data-act="code">Probar</button>';
    return `<div class="tbh-optbox">
        ${row('Música', `<button data-act="music" class="${st.music !== false ? 'on' : ''}">${st.music !== false ? 'Activada' : 'Apagada'}</button>`)}
        ${row('Sonido <small>golpes, poderes, botín…</small>', `<button data-act="sound" class="${st.sound ? 'on' : ''}">${st.sound ? 'Activado' : 'Apagado'}</button>`)}
        ${row('Volumen de la música', `<input type="range" min="0" max="100" step="5" value="${volM}" data-chg="volm"><b>${volM}%</b>`)}
        ${row('Volumen del sonido', `<input type="range" min="0" max="100" step="5" value="${volS}" data-chg="vols"><b>${volS}%</b>`)}
        ${row('Clave secreta <small>abre a los otros héroes</small>', st2codeRow)}
        ${row('Efectos suaves <small>menos temblor y destellos</small>', `<button data-act="calm" class="${st.calm ? 'on' : ''}">${st.calm ? 'Sí' : 'No'}</button>`)}
        ${row('Números de daño', `<button data-act="nums" class="${st.nums !== false ? 'on' : ''}">${st.nums !== false ? 'Se ven' : 'Ocultos'}</button>`)}
        ${row('Cómo se juega', '<button data-act="howto">📖 Ver la guía</button>')}
        ${this.rGallery()}
        ${row('Guía al empezar<br><small>antes de elegir héroe</small>', `<button data-act="howtoauto" class="${howtoOff() ? '' : 'on'}">${howtoOff() ? 'No se muestra' : 'Se muestra'}</button>`)}
        ${row('La historia', '<button data-act="lore">📜 Verla de nuevo</button>')}
        ${row('Borrar progreso <small>empieza de cero</small>', '<button data-act="reset" class="danger">Borrar todo</button>')}
      </div>
      <div class="tbh-optstats"><span>Mejor fase <b>${s.bestG}/${TOTAL_STAGES}</b></span><span>Monstruos derrotados <b>${fmt(s.totalKills)}</b></span></div>`;
  }

  showOffline(r) {
    const best = r.best ? ` · mejor: <b style="color:${RARITIES[r.best.rarity].color}">${esc(r.best.name)}</b>` : '';
    const lv = r.levels.some((x) => x > 0) ? ` · niveles: ${r.levels.map((x) => '+' + x).join('/')}` : '';
    this.toast(`<b>Mientras no estabas</b> (${dur(r.seconds)}): ${fmt(r.kills)} monstruos · ${this.coin(r.gold)} · ${r.drops} objetos${best}${lv} <button data-act="toastclose">OK</button>`, 20000);
  }
}
