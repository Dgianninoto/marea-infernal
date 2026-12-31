"use strict";
/*
 * Marea Infernal - mecanica.js (nucleo del juego)
 * La simulacion usa scripts clasicos con var/function compartidos. La vista 3D
 * es un modulo independiente en arena3d.js. Servir mediante HTTP con npm start.
 * index.html define el orden de carga; enemigos.js inicia el estado y el bucle.
 */


// ---------------------------------------------------------------- Audio (Web Audio API, no external files)
var Sound = (() => {
  let ctx = null;
  let master = null;
  let effects = null;
  let enabled = true;
  let volume = 1;
  let effectsVolume = 1;
  const settingsKey = "marea-infernal-audio";
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey));
    if (saved && typeof saved.enabled === "boolean") enabled = saved.enabled;
    if (saved && typeof saved.volume === "number" && Number.isFinite(saved.volume)) volume = Math.max(0, Math.min(1, saved.volume));
    if (saved && typeof saved.effectsVolume === "number" && Number.isFinite(saved.effectsVolume)) effectsVolume = Math.max(0, Math.min(1, saved.effectsVolume));
  } catch (e) {} // Storage may be unavailable when opened directly from disk.
  function saveSettings() {
    try { localStorage.setItem(settingsKey, JSON.stringify({ enabled, volume, effectsVolume })); } catch (e) {}
  }
  function updateMaster() {
    if (!master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(enabled ? volume : 0, ctx.currentTime, 0.015);
  }
  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = enabled ? volume : 0;
        master.connect(ctx.destination);
        effects = ctx.createGain();
        effects.gain.value = effectsVolume;
        effects.connect(master);
      }
      catch (e) { ctx = null; master = null; effects = null; return null; }
    }
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), c.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.15, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    osc.connect(gain); gain.connect(effects);
    osc.start(); osc.stop(c.currentTime + dur);
  }
  function noise(dur, vol) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource(); src.buffer = buf;
    const gain = c.createGain(); gain.gain.value = vol || 0.2;
    src.connect(gain); gain.connect(effects);
    src.start();
  }
  // Silbido de aire: ruido que pasa por un filtro de banda cuyo centro sube y baja (el filo cortando el viento),
  // con un golpe grave y un zumbido de fondo. Lo usa la guadaña del Nigromante.
  function scytheWhoosh() {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime, dur = 0.38;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const filter = c.createBiquadFilter(); filter.type = "bandpass"; filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(260, t0);
    filter.frequency.exponentialRampToValueAtTime(2200, t0 + 0.14);   // el filo pasa: el tono sube rapido
    filter.frequency.exponentialRampToValueAtTime(380, t0 + dur);     // y se aleja: cae
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.32, t0 + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(effects);
    src.start(t0);
    tone(120, 0.3, "sine", 0.16, 48);            // peso del arma
    tone(80, 0.34, "sawtooth", 0.035, 210);      // zumbido grave que sube con el filo
  }
  return {
    resume: () => ensure(),
    createMusicChannel: () => {
      const c = ensure();
      return c ? { context: c, output: master } : null;
    },
    toggle: () => { enabled = !enabled; if (enabled) ensure(); updateMaster(); saveSettings(); return enabled; },
    setVolume: (value) => {
      if (!Number.isFinite(value)) return;
      volume = Math.max(0, Math.min(1, value));
      updateMaster(); saveSettings();
    },
    get volume() { return volume; },
    setEffectsVolume: (value) => {
      if (!Number.isFinite(value)) return;
      effectsVolume = Math.max(0, Math.min(1, value));
      if (effects) {
        effects.gain.cancelScheduledValues(ctx.currentTime);
        effects.gain.setTargetAtTime(effectsVolume, ctx.currentTime, 0.015);
      }
      saveSettings();
    },
    get effectsVolume() { return effectsVolume; },
    get enabled() { return enabled; },
    shoot: () => tone(680, 0.08, "square", 0.05, 240),
    swing: () => { tone(260, 0.2, "sawtooth", 0.06, 560); noise(0.14, 0.05); },
    scythe: scytheWhoosh,
    hit: () => tone(320, 0.05, "triangle", 0.06, 180),
    kill: () => { tone(160, 0.18, "sawtooth", 0.1, 50); noise(0.12, 0.08); },
    loot: (mult) => { const base = 520 + Math.min(mult, 20) * 40; tone(base, 0.12, "sine", 0.12, base * 1.5); },
    levelup: () => { tone(440, 0.15, "square", 0.1, 660); setTimeout(() => tone(660, 0.2, "square", 0.1, 880), 120); },
    chest: () => { tone(300, 0.1, "sine", 0.12, 600); setTimeout(() => tone(600, 0.15, "sine", 0.12, 900), 90); },
    dash: () => tone(900, 0.12, "sine", 0.08, 300),
    hurt: () => { tone(200, 0.15, "sawtooth", 0.12, 80); noise(0.1, 0.1); },
    boss: () => { tone(90, 0.6, "sawtooth", 0.18, 40); noise(0.4, 0.12); },
    bossdie: () => { tone(120, 0.5, "sawtooth", 0.2, 30); setTimeout(() => tone(80, 0.6, "sawtooth", 0.2, 20), 150); noise(0.5, 0.15); },
    goblin: () => {
      tone(580, 0.07, "triangle", 0.12, 880);
      setTimeout(() => tone(880, 0.08, "sine", 0.14, 1200), 65);
      setTimeout(() => tone(1100, 0.12, "triangle", 0.14, 1500), 140);
      setTimeout(() => tone(900, 0.08, "sine", 0.1, 1300), 240);
    },
    goblinHit: () => {
      tone(750, 0.06, "triangle", 0.11, 1100);
    },
    goblinDie: () => {
      tone(440, 0.1, "sine", 0.14, 880);
      setTimeout(() => tone(660, 0.12, "triangle", 0.15, 1100), 80);
      setTimeout(() => tone(880, 0.16, "sine", 0.18, 1400), 160);
      setTimeout(() => tone(1320, 0.25, "triangle", 0.16, 1760), 240);
      noise(0.2, 0.08);
    },
    goblinEscape: () => {
      tone(600, 0.35, "sawtooth", 0.14, 150);
      noise(0.3, 0.1);
    },
    // Risita del duende ("je-je-je-je"): notas cortas y agudas que alternan de tono. vol = 0..1 (segun distancia)
    goblinLaugh: (vol) => {
      const v = vol == null ? 1 : vol;
      const base = 560 + Math.random() * 120;
      const n = 5 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) {
        setTimeout(() => {
          const f = base * (i % 2 ? 0.88 : 1.1) * (1 - i * 0.02);
          tone(f, 0.075, "square", 0.045 * v, f * 0.72);
          tone(f * 2, 0.05, "triangle", 0.022 * v, f * 1.5);
        }, i * 95);
      }
    },
    // Trio dorado/azul: carga = acorde brillante ascendente; estallido = barrido grave + destello agudo
    trioCharge: (vol) => {
      const v = vol == null ? 1 : vol;
      [392, 494, 587].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.07 * v, f * 1.5), i * 120));
      tone(220, 0.6, "sine", 0.06 * v, 660);
    },
    trioBurst: (vol) => {
      const v = vol == null ? 1 : vol;
      tone(700, 0.45, "sawtooth", 0.09 * v, 120);
      tone(1175, 0.25, "sine", 0.08 * v, 1760);
      noise(0.35, 0.08 * v);
    },
    // Portal de fantasia al abrirse: barrido ascendente brillante + arpegio de campanillas
    goblinPortal: (vol) => {
      const v = vol == null ? 1 : vol;
      tone(260, 0.9, "sine", 0.1 * v, 1300);
      tone(392, 0.9, "triangle", 0.05 * v, 1960);
      [1047, 1319, 1568, 2093, 2637].forEach((f, i) => {
        setTimeout(() => tone(f, 0.38, "sine", 0.07 * v, f * 1.01), 250 + i * 110);
      });
      noise(0.5, 0.03 * v);
    },
    // Destello magico recurrente mientras el portal canaliza; k (0..1) sube el tono al acercarse el escape
    goblinPortalTick: (k, vol) => {
      const v = vol == null ? 1 : vol;
      const f = 880 + (k || 0) * 880;
      tone(f, 0.25, "sine", 0.05 * v, f * 1.5);
      setTimeout(() => tone(f * 1.5, 0.3, "triangle", 0.035 * v, f * 2), 90);
    },
  };
})();

var WORLD = { w: 2600, h: 2600 };
// Unidad de distancia para los textos del juego: 1 baldosa del piso = 50 px (la logica sigue en px). El piso dibujado usa este mismo tamaño.
var BALDOSA_PX = 50;
// Salto aplastante de los jefes: velocidad del vuelo (px/s) y radio del impacto (px). El indicador de aterrizaje usa los mismos valores.
var BOSS_LEAP_SPEED = 1500;   // <<< BALANCE: velocidad (px/s) del vuelo del salto; el tiempo de vuelo = distancia al punto de aterrizaje / velocidad
var BOSS_LEAP_WARN = 0.6;   // <<< BALANCE: s que el circulo queda fijo en el suelo antes de que el jefe salte (el jefe espera quieto)
var BOSS_LEAP_R = 115;
var BOSS_LEAP_CLOSE_DIST = 750;   // <<< BALANCE: si el jefe esta a mas de estos px del personaje, salta hacia el para acortar distancia (ignora la recarga)
var BOSS_LEAP_CLOSE_CD = 2;         // <<< BALANCE: s minimos entre dos saltos de acercamiento
function balNum(px) { return Math.round(px / BALDOSA_PX * 100) / 100; }
function baldosas(px) { const v = balNum(px); return v + (v === 1 ? " baldosa" : " baldosas"); }

// ---------------------------------------------------------------- Canvas
var canvas = document.getElementById("game");
var ctx = canvas.getContext("2d");
var locatorCanvas = document.getElementById("locator-layer");
var locatorCtx = locatorCanvas.getContext("2d");
var wrap = document.getElementById("game-wrap");

// ---- Modo tactil (moviles/tablets). Solo se activa con puntero "grueso" sin hover (pantalla tactil) o con
// ?touch=1 en la URL (para probarlo en PC). En PC con teclado y raton esta variable es false y nada cambia.
// TOUCH_MIN_ZOOM: zoom minimo en modo tactil (en un movil la arena entera cabria, pero todo se veria diminuto;
// con este minimo la camara sigue al jugador). Subelo para ver mas grande, bajalo para ver mas arena.
// (Build 193: bajado de 0.6 a 0.45 para ver bastante mas mapa en el celular.)
var TOUCH_MODE = (window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches) || /[?&]touch=1\b/.test(location.search);
var TOUCH_MIN_ZOOM = 0.45;
if (TOUCH_MODE) document.documentElement.classList.add("touch");

var W = 0, H = 0, DPR = 1;
// zoom: everything is drawn scaled so the whole arena width always fits the screen.
// VW/VH = size of the visible area in world units.
var zoom = 1, VW = WORLD.w, VH = WORLD.h;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = wrap.clientWidth;
  H = wrap.clientHeight;
  zoom = Math.max(0.05, W / WORLD.w);
  if (TOUCH_MODE) zoom = Math.max(zoom, TOUCH_MIN_ZOOM);
  VW = W / zoom;
  VH = H / zoom;
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  locatorCanvas.width = Math.floor(W * DPR);
  locatorCanvas.height = Math.floor(H * DPR);
  locatorCanvas.style.width = W + "px";
  locatorCanvas.style.height = H + "px";
  locatorCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener("resize", resize);
resize();

// ---------------------------------------------------------------- Utils
var rand = (a, b) => a + Math.random() * (b - a);
var randInt = (a, b) => Math.floor(rand(a, b + 1));
var clamp = (v, a, b) => Math.max(a, Math.min(b, v));
var dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
// distancia^2 de un punto (px,py) al segmento (ax,ay)-(bx,by): colision del rayo del jefe
var distSeg2 = (px, py, ax, ay, bx, by) => {
  const abx = bx - ax, aby = by - ay, l2 = abx * abx + aby * aby || 1;
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / l2, 0, 1);
  return dist2(px, py, ax + abx * t, ay + aby * t);
};
var pick = arr => arr[Math.floor(Math.random() * arr.length)];

// ---------------------------------------------------------------- World
var WALL = 49; // borde interior de la muralla 3D: 15.4 m desde el centro
var arenaLimits = []; // recortes del recinto que tampoco atraviesan las invocaciones
var cam = { x: 0, y: 0 };

// ---------------------------------------------------------------- Scenarios
// El escenario 3D cambia cada diez oleadas.
var THEMES = [
  { id: "tiles", name: "Páramo de cenizas",   base: "#211109", wall: "#3a2316", merlon: "#4a2e1c", edge: "rgba(255,110,30,0.35)", vignette: "rgba(80,10,0,0.45)" },
  { id: "frost", name: "Cripta de hielo",     base: "#0d1a26", wall: "#1c3346", merlon: "#274a63", edge: "rgba(120,220,255,0.40)", vignette: "rgba(10,30,60,0.55)" },
  { id: "blood", name: "Sangre y obsidiana",  base: "#120a0e", wall: "#241419", merlon: "#311b22", edge: "rgba(150,40,55,0.30)",  vignette: "rgba(35,8,14,0.5)" },
];
 // one CanvasPattern per theme, same index as THEMES
// Exclusive finale scenery; kept outside THEMES so regular waves still rotate through three arenas.
var FINAL_THEME = { id: "umbral", name: "Bastión del umbral", base: "#151323", wall: "#302b42", merlon: "#494058", edge: "rgba(219,185,117,0.45)", vignette: "rgba(24,10,50,0.5)" };

function activeScenario() {
  return state && state.finalChallenge ? FINAL_THEME : THEMES[state ? state.theme % THEMES.length : 0];
}


// shared texture helpers


// ---------------------------------------------------------------- Equipment system
// The hero starts with 6 base pieces (one per slot, one stat each). Pieces never drop:
// they are upgraded with cenizas (ash) in two independent ways:
//  - Stat points: +1 point at a time, each adds `step` to the piece's stat (flat cost).
//  - Rarity (level 0..4): multiplies the whole stat by RARITY_MULT[level]. Costs are set by hand in RARITY_COSTS.
var RARITY = [
  { name: "Común",      color: "#d9d2c6" },
  { name: "Mágico",     color: "#5aa0ff" },
  { name: "Raro",       color: "#ffd84d" },
  { name: "Legendario", color: "#ff7a2a" },
  { name: "Único",      color: "#c9622b" },
];
var MAX_LEVEL = RARITY.length - 1;
var MAX_PLUS = 5;             // an item holds at most +5 (each stat point = +1); rarity can only be raised at +5
var ASH_SCORE_MULT = 2;        // puntos de puntaje final por cada ceniza (en mano + gastada)
var itemPlus = it => it.plus; // upgrade indicator 0..5 (stat points themselves are permanent)
// Costos de mejora por rareza actual de la pieza (nivel 0..4: Comun, Magico, Raro, Legendario, Unico).
var POINT_COSTS = [30, 50, 100, 250, 2500];   // cenizas por cada +1 de una pieza
function pointCost(it) { return POINT_COSTS[it.level]; }
var RARITY_MULT = [1, 1.5, 2, 3, 5]; // stat multiplier per rarity: Común, Mágico, Raro, Legendario, Único
var RARITY_COSTS = [200, 350, 750, 2000]; // cenizas para subir de rareza desde el nivel n (Unico es el maximo)
function rarityCost(level) { return RARITY_COSTS[level]; }

var AFFIX = {
  dmg:      { label: "Daño",      color: "#ff8a5a", fmt: v => "+" + v },
  maxHp:    { label: "Vida máx",  color: "#ff5a5a", fmt: v => "+" + v },
  fireRate: { label: "Cadencia",  color: "#6ad1ff", fmt: v => "+" + v + " A/s" },
  speed:    { label: "Velocidad", color: "#aaffaa", fmt: v => "+" + v },
  regen:    { label: "Regen",     color: "#9affd0", fmt: v => "+" + v + "/s" },
  ashBonus: { label: "Cenizas",    color: "#ffb347", fmt: v => "+" + v + "%" },
  crit:     { label: "Crítico",   color: "#ffd84d", fmt: v => "+" + v + "%" },
  poder:    { label: "Poder",     color: "#d7a5ff", fmt: v => "+" + v + "%" },
  mando:    { label: "Mando",     color: "#9fe6b2", fmt: v => "+" + v },   // Nigromante: maximo de esqueletos simultaneos
  block:    { label: "Bloqueo",   color: "#9bb4d6", fmt: v => "+" + v + "%" },
  cdr:      { label: "Recarga",   color: "#c58aff", fmt: v => "+" + v + "%" },
};
var WEAPONS = {
  necro: {
    id: "necro", name: "Guadaña de almas", icon: "💀", color: "#9fe6b2",
    baseHp: 95, baseDmg: 62, baseRate: 0.4, baseSpeed: 130, baseRegen: 0.5,
    fireRateStep: 0.15,  // guantes: A/s por punto de Cadencia con este arma (por defecto 0.4)
    statSteps: { cdr: 5, speed: 1 },   // guantes: +5 % de Recarga por punto con este arma (por defecto 10); botas: +1 de Velocidad por punto (por defecto 2)
    weaponStats: [{ key: "dmg", base: 8, step: 2 }, { key: "mando", base: 8, step: 1 }],   // Mando: 8 esqueletos base, +1 por punto gastado (la rareza lo multiplica como al resto)
    skills: [
      { name: "Siega espectral", icon: "⚔️", cooldown: 1.25 },
      { name: "Hueste espectral", icon: "💀", cooldown: 8 },
      { name: "Aura pestilente", icon: "☠️", cooldown: 0, passive: true },
    ],
  },
  bow: {
    id: "bow", name: "Arco", icon: "🏹", color: "#ffd84d",
    baseHp: 120,         // base Vida at level 1 (default 100); level-ups still add +12
    baseRate: 2.17,      // 30 % menos cadencia, tambien en las mejoras de guantes
    fireRateStep: 0.14,
    basicDamageMultiplier: 1.75,
    skills: [
      { name: "Flecha", icon: "➶", cooldown: 1 / 2.17 },
      { name: "Abanico", icon: "🏹", cooldown: 5.5 },
      { name: "Devastación", icon: "💥", cooldown: 13 },
    ],
  },
  staff: {
    id: "staff", name: "Bastón de mago", icon: "🪄", color: "#bd8cff",
    baseDmg: 25,         // base Daño at level 1 (others use 12)
    baseHp: 80,          // base Vida at level 1 (default 100); level-ups still add +12
    // Esquiva especial (parpadeo arcano): 25 % mas larga
    // (distancia x1.25), con efecto violeta similar al teletransporte de los enemigos.
    dashLength: 1.25, dashFx: "blink",
    baseSpeed: 120,      // base Velocidad at level 1 (others use 150)
    statSteps: { cdr: 16, fireRate: 0.6, speed: 1 }, // per stat point bought with this weapon: Recarga % (default 10), Cadencia A/s (default 0.4) and Velocidad (boots, default 2)
    // weapon piece stats: Poder (base 0%, +2% per point) replaces Crítico for the mage. Poder agranda el
    // Meteorito (+% de radio) y añade orbes a la Salva arcana (1 orbe extra cada 10 % hasta cerrar el circulo).
    weaponStats: [
      { key: "dmg",   base: 8, step: 1.5 },
      { key: "poder", base: 0, step: 2 } ],
    skills: [
      { name: "Orbe arcano", icon: "🔮", cooldown: 0.58 },
      { name: "Salva arcana", icon: "✨", cooldown: 5.5 },
      { name: "Meteorito", icon: "☄️", cooldown: 13 },
    ],
  },
  axe: {
    id: "axe", name: "Hacha", icon: "🪓", color: "#ff7659",
    baseRate: 1.6,       // basic attack A/s at level 1
    baseDmg: 30,         // base Daño at level 1 (others use 12); level-ups still add +2.5
    baseSpeed: 135,      // base Velocidad at level 1 (others use 150); level-ups still add +2
    baseHp: 200,         // base Vida at level 1 (others use 100); level-ups still add +12
    baseRegen: 1,        // base Regen at level 1 (others use 0.5) in HP/s
    fireRateStep: 0.2,   // gloves: A/s per Cadencia point with this weapon (default 0.4)
    // weapon piece stats: Bloqueo (base 10%, +1% per point) replaces Crítico for the axe.
    // Max with all 25 points in Bloqueo at Único: (10 + 25 * 1) * 5 = 175%
    weaponStats: [
      { key: "dmg",   base: 8,  step: 3 }, // Daño por punto de cenizas del Barbaro: 3
      { key: "block", base: 10, step: 1 } ],
    skills: [
      { name: "Tajo", icon: "🪓", cooldown: 0.625 },
      { name: "Hacha arrojadiza", icon: "⚔️", cooldown: 5.5 },
      { name: "Golpe sísmico", icon: "💥", cooldown: 13 },
    ],
  },
};
var DASH_COOLDOWN = 2;   // <<< BALANCE: recarga del dash (s), igual para todas las clases
var selectedWeaponId = "axe";
var selectedDifficulty = "normal"; // "easy" | "normal" | "hard" (ver DIFFICULTIES en enemigos.js)
function getWeapon(id) { return WEAPONS[id] || WEAPONS.bow; }

// each piece has one or more stats; every stat has its own base value and its own stat points
var SLOTS = [
  { key: "arma",    label: "Arma",    icon: "🏹", name: "Arco",    stats: [
      { key: "dmg",  base: 8, step: 2 },
      { key: "crit", base: 10, step: 4 } ] },
  { key: "casco",   label: "Casco",   icon: "⛑️", name: "Yelmo",   stats: [{ key: "ashBonus", base: 0, step: 4 }] },
  { key: "pecho",   label: "Pecho",   icon: "🛡️", name: "Coraza",  stats: [{ key: "maxHp",    base: 40,  step: 10 }] },
  { key: "guantes", label: "Guantes", icon: "🧤", name: "Guantes", stats: [
      { key: "fireRate", base: 0, step: 0.4 },
      { key: "cdr",      base: 0, step: 10 } ] },
  { key: "botas",   label: "Botas",   icon: "🥾", name: "Botas",   stats: [{ key: "speed",    base: 10,   step: 2 }] },
  { key: "anillo",  label: "Anillo",  icon: "💍", name: "Anillo",  stats: [{ key: "regen",    base: 0, step: 0.2 }] },
];

// value of one stat of a piece: (base + points * step) * RARITY_MULT[rarity level]
// Step per stat point; some stats depend on the weapon in use: weapon.statSteps[key] (e.g. Recarga for the mage)
// and weapon.fireRateStep (Cadencia) override the slot default
function statStep(st) {
  const w = getWeapon((typeof state !== "undefined" && state && state.weaponId) || selectedWeaponId);
  if (w.statSteps && w.statSteps[st.key] != null) return w.statSteps[st.key];
  if (st.key === "fireRate") {
    const weapon = getWeapon((typeof state !== "undefined" && state && state.weaponId) || selectedWeaponId);
    if (weapon.fireRateStep) return weapon.fireRateStep;
  }
  return st.step;
}
function statValue(item, st, points, level) {
  return +((st.base + points * statStep(st)) * RARITY_MULT[level]).toFixed(2);
}
function statCur(item, st) { return statValue(item, st, st.points, item.level); }

function makeBaseEquipment(weaponId) {
  const eq = {};
  const weapon = getWeapon(weaponId || selectedWeaponId);
  SLOTS.forEach((sl, i) => {
    const isWeapon = sl.key === "arma";
    eq[sl.key] = {
      id: i + 1, slot: sl.key, slotLabel: sl.label,
      icon: isWeapon ? weapon.icon : sl.icon,
      name: isWeapon ? weapon.name : sl.name,
      level: 0, plus: 0,
      stats: ((isWeapon && weapon.weaponStats) || sl.stats).map(st => ({ key: st.key, base: st.base, step: st.step, points: 0 })),
    };
  });
  return eq;
}

// Sum one stat across all equipped pieces.
function equipSum(p, key) {
  let sum = 0;
  for (const sk in p.equipped) {
    const it = p.equipped[sk];
    if (!it) continue;
    for (const st of it.stats) if (st.key === key) sum += statCur(it, st);
  }
  return sum;
}

// Bloqueo: each "layer" blocks 50% of the incoming damage. floor(block) layers are guaranteed and the remaining
// fraction is the chance of one extra layer (e.g. 150% -> 1 sure layer + 50% chance of a second). 2 layers = 100%.
function blockDamage(dmg) {
  const p = state.player, b = p.block || 0;
  if (b <= 0) return dmg;
  const sure = Math.floor(b);
  const layers = sure + (Math.random() < b - sure ? 1 : 0);
  if (layers <= 0) return dmg;
  floatText(p.x, p.y - 44, layers >= 2 ? "¡Bloqueo total!" : "¡Bloqueo!", "#9bb4d6");
  return dmg * (1 - Math.min(1, layers * 0.5));
}

// Radio del iman de orbes: 150 px al nivel 1, +15 px por cada nivel del personaje.
var MAGNET_BASE = 150;
var MAGNET_PER_LEVEL = 15;
function magnetRadius(p) { return MAGNET_BASE + MAGNET_PER_LEVEL * Math.max(0, p.level - 1); }

// Basic attack rate (A/s) coming from weapon + level, before equipment
function weaponLevelRate(p, weapon) {
  const base = weapon.baseRate || 1 / weapon.skills[0].cooldown;
  return base + (weapon.ratePerLevel || 0) * Math.max(0, p.level - 1);
}

function weaponSkillCooldown(p, index) {
  const weapon = getWeapon(state.weaponId);
  const cooldown = weapon.skills[index].cooldown;
  if (index !== 0) return cooldown;
  return 1 / (weaponLevelRate(p, weapon) + equipSum(p, "fireRate"));
}

// Recompute effective stats from base + equipment. Keeps current hp ratio when maxHp changes.
function recalcStats(p) {
  const prevMax = p.maxHp || 1;
  const hpRatio = clamp(p.hp / prevMax, 0, 1);
  p.speed = p.base.speed + equipSum(p, "speed");
  p.maxHp = Math.round(p.base.maxHp + equipSum(p, "maxHp"));
  p.dmg = p.base.dmg + equipSum(p, "dmg");
  // Cadencia: equipment adds attacks per second (A/s) on top of the level-based A/s; no minimum interval
  p.regen = p.base.regen + equipSum(p, "regen");
  p.ashBonus = equipSum(p, "ashBonus") / 100;
  p.block = Math.max(0, equipSum(p, "block") / 100);               // block chance; >1 = extra guaranteed layers (no cap)
  p.crit = Math.max(0, equipSum(p, "crit") / 100);   // Critico (Arquero): 1 = 100 %; sin tope. Por encima de 100 % es super critico (ver critMultiplier)
  p.poder = Math.max(0, equipSum(p, "poder") / 100);               // Poder: efectos del mago e invocaciones/cosecha del nigromante
  p.mando = Math.floor(equipSum(p, "mando"));                      // Mando (Nigromante): maximo de esqueletos simultaneos
  p.cdr = equipSum(p, "cdr") / 100;                                // Recarga: no cap; cooldowns tick (1 + cdr) times faster
  p.hp = Math.min(p.maxHp, Math.max(1, Math.round(hpRatio * p.maxHp)));
  let power = 0;
  for (const sk in p.equipped) {
    const it = p.equipped[sk];
    if (!it) continue;
    power += (it.level + 1) * 10;
    for (const st of it.stats) power += st.points * 4; // x4 (antes x2): cada punto vale el doble desde que el tope es +5
  }
  p.power = power;
}

// Total de cenizas de la partida: las que quedan en mano + las gastadas en mejoras.
function ashTotal() { return state.ash + state.ashSpent; }

// How many points "Max" can buy for a piece: up to +MAX_PLUS (the rarity threshold) or as many as the cenizas allow.
function maxAffordablePoints(it) {
  return Math.max(0, Math.min(MAX_PLUS - itemPlus(it), Math.floor(state.ash / pointCost(it))));
}

// "Max": spend cenizas on the chosen stat until the piece reaches +MAX_PLUS (ready for the next rarity) or the cenizas run out.
function upgradeMax(slotKey, statKey) {
  const p = state.player;
  const it = p.equipped[slotKey];
  const st = it && it.stats.find(x => x.key === statKey);
  if (!st) return;
  const n = maxAffordablePoints(it);
  if (n < 1) return;
  const cost = pointCost(it) * n;
  state.ash -= cost;
  state.ashSpent += cost;
  st.points += n;
  it.plus += n;
  state.lootCount += n;
  recalcStats(p);
  Sound.chest();
  floatText(p.x, p.y - 30, AFFIX[st.key].label + " +" + n, AFFIX[st.key].color);
  renderInventory();
}

// Spend cenizas to add one stat point to a piece.
function upgradePoint(slotKey, statKey) {
  const p = state.player;
  const it = p.equipped[slotKey];
  const st = it && it.stats.find(x => x.key === statKey);
  if (!st || itemPlus(it) >= MAX_PLUS) return;
  const cost = pointCost(it);
  if (state.ash < cost) return;
  state.ash -= cost;
  state.ashSpent += cost;
  st.points++;
  it.plus++;
  state.lootCount++;
  recalcStats(p);
  Sound.chest();
  floatText(p.x, p.y - 30, AFFIX[st.key].label + " +1", AFFIX[st.key].color);
  renderInventory();
}

// Spend cenizas to raise a piece one rarity level.
function upgradeItem(slotKey) {
  const p = state.player;
  const it = p.equipped[slotKey];
  if (!it || it.level >= MAX_LEVEL || itemPlus(it) < MAX_PLUS) return; // needs +5 first
  const cost = rarityCost(it.level);
  if (state.ash < cost) return;
  state.ash -= cost;
  state.ashSpent += cost;
  it.level++;
  it.plus = 0; // indicator back to +0; the stat points already bought are kept
  state.lootCount++; // counts upgrades done
  recalcStats(p);
  Sound.chest();
  floatText(p.x, p.y - 30, it.name + " → " + RARITY[it.level].name, RARITY[it.level].color);
  renderInventory();
}

// ---------------------------------------------------------------- Game state
var state;
function newState(weaponId) {
  const weapon = getWeapon(weaponId || selectedWeaponId);
  return {
    weaponId: weapon.id,
    difficulty: selectedDifficulty,
    running: false,
    over: false,
    time: 0,
    wave: 0,            // becomes 1 on the first startWave()
    phase: "fighting",  // "fighting" | "intermission"
    stagePortal: null,  // portal activo al completar cada etapa de 10 oleadas
    spawnTimer: 0,
    spawnInterval: 1.4,
    toSpawn: 0,         // enemies still to spawn this wave
    alive: 0,           // enemies currently on the field this wave
    waveQuota: 0,       // total enemies to clear this wave
    theme: 0,           // scenario index (set in Stage 6)
    kills: 0,
    lootCount: 0,
    ash: 0,
    ashSpent: 0,        // cenizas gastadas en mejoras (para el total de la partida)
    score: 0,
    shake: 0,
    boss: null,         // alias del primer jefe vivo (null si no hay)
    bosses: [],         // todos los jefes vivos (el Desafio final tiene varios a la vez)
    finalChallenge: false, finalBossList: [],
    bossDefeated: false,
    bossesDown: 0,
    victory: false,     // el jefe de la oleada BOSS_FINAL_WAVE cayo
    victoryDelay: 0,    // segundos hasta mostrar la pantalla de victoria
    player: {
      x: WORLD.w / 2, y: WORLD.h / 2,
      r: weapon.id === "necro" ? 22 : 20,   // bigger hero so it reads clearly against loot/ash (el Nigromante es un 10 % mas grande)
      hp: weapon.baseHp || 100,
      level: 1, xp: 0, xpNext: 1000,
      aimX: 1, aimY: 0,
      inv: 0,            // invulnerability frames after hit
      // base stats (raised by level-ups); effective stats are derived in recalcStats()
      base: { speed: weapon.baseSpeed || 150, maxHp: weapon.baseHp || 100, dmg: weapon.baseDmg || 12, regen: weapon.baseRegen || 0.5 },
      // effective stats after equipment (filled by recalcStats)
      speed: weapon.baseSpeed || 150, maxHp: weapon.baseHp || 100, dmg: weapon.baseDmg || 12, regen: weapon.baseRegen || 0.5, ashBonus: 0, crit: 0, poder: 0, mando: 0, block: 0, cdr: 0,
      // equipment: slotKey -> item (or null)
      equipped: makeBaseEquipment(weapon.id), // start with the 6 base pieces
      power: 0,          // total gear score
      dashCd: 0,         // current cooldown remaining
      dashMax: DASH_COOLDOWN, // cooldown length: 2 s para todas las clases
      dashTime: 0,       // active dash remaining
      dashDur: 0.16 * (weapon.dashLength || 1),  // dash duration (el mago: 25 % mas larga = mas distancia)
      dashFx: weapon.dashFx || null, blinkArrive: 0, // efecto especial de la esquiva (mago: "blink")
      dashSpeed: 900,    // dash velocity
      dashVX: 0, dashVY: 0,
      skillCd: [0, 0, 0],
      skillMax: weapon.skills.map(skill => skill.cooldown),
      autoSkillCd: 0,
      nextAutoSkill: 0,
      action: null,      // gesto de lanzamiento o golpe sismico; reloj de simulacion
    },
    bullets: [],
    bossBullets: [],   // boss + caster projectiles that damage the player
    aoes: [],          // telegraphed ground areas that damage the player
    beams: [],         // rayos en linea recta de los jefes (aviso -> disparo)
    weaponEffects: [],
    enemies: [],
    minions: [],        // friendly spectral skeletons, separate from wave enemy counts
    necroSouls: 0,      // contador oculto de bajas (0..2): al completar 3 nace un esqueleto
    necroReserve: [],   // reserva (buffer) de esqueletos que no cabian por el limite: {skill, hp}; entran al mapa cuando muere uno
    necroOverMin: 0,    // s que le quedan al minimo de la luz verde
    necroBuffed: false, // luz verde activa (vida x2 en los esqueletos)
    orbs: [],
    pickupNotice: null,
    dmgStats: [0, 0, 0], // dano real hecho por cada ataque (basico, intermedio, definitivo)
    dpsLog: [],          // golpes recientes {t, d}: dano efectivo (sin sobreataque) para el DPS de los ultimos 15 s
    dpsNext: 1,          // instante de juego de la proxima actualizacion del contador (cada 1 s)
    dpsRanges: [],       // por tramo de 10 oleadas: {dmg, time} para el DPS promedio de la pantalla final
    chests: [],
    batchesSinceChest: 0, // tandas de enemigos aparecidas desde el ultimo cofre
    obstacles: [],      // walls/columns for cover
    particles: [],
    floaters: [],
  };
}

// ---------------------------------------------------------------- Input
var keys = {};
var mouse = { x: W / 2, y: H / 2 };

function isTypingTarget(target) {
  return !!(target && (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT"
    || (target.tagName === "INPUT" && target.type !== "range")));
}
function movementKey(event) {
  const physical = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d" };
  if (physical[event.code]) return physical[event.code];
  const key = event.key.toLowerCase();
  return ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key) ? key : null;
}
function clearKeyboardInput() {
  for (const key of Object.keys(keys)) delete keys[key];
}
function focusGameCanvas() {
  if (state && state.running && !state.over && !paused && !invOpen && !debugToolsPaused) canvas.focus({ preventScroll: true });
}
// Capture movement before HUD buttons handle their own keyboard shortcuts.
window.addEventListener("keydown", e => {
  const key = movementKey(e);
  if (!key || isTypingTarget(e.target)) return;
  // The range keeps its arrow-key adjustment; WASD still controls the player.
  if (e.target && e.target.type === "range" && key.startsWith("arrow")) return;
  keys[key] = true;
  if (state && state.running && !invOpen && !paused) e.preventDefault();
}, true);
window.addEventListener("keyup", e => {
  const key = movementKey(e);
  if (key) keys[key] = false;
  keys[e.key.toLowerCase()] = false;
}, true);
window.addEventListener("blur", clearKeyboardInput);
window.addEventListener("focus", () => { clearKeyboardInput(); focusGameCanvas(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) clearKeyboardInput(); });
canvas.tabIndex = -1;
canvas.addEventListener("pointerdown", focusGameCanvas);

// La interaccion llega al juego antes de que Debug u otro control corte el evento.
window.addEventListener("keydown", e => {
  if (isTypingTarget(e.target) || !state || !state.running || state.over || paused || invOpen) return;
  if (e.code === "KeyE" || e.key.toLowerCase() === "e") {
    e.preventDefault();
    // Mantener E permite abrir cofres al acercarse; cruzar un portal requiere una pulsacion nueva.
    if (e.repeat) tryOpenChest(); else tryInteract();
  } else if (e.key === "Enter" && !e.repeat && tryUseStagePortal()) {
    e.preventDefault();
  }
}, true);

window.addEventListener("keydown", e => {
  var t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  if (movementKey(e)) return;
  if (e.repeat) return;
  if (e.key === " " || e.code === "Space") { e.preventDefault(); tryDash(); }
  if (e.key.toLowerCase() === "i" || e.key.toLowerCase() === "f") { e.preventDefault(); toggleInventory(); }
  if (e.key === "Escape") {
    e.preventDefault();
    if (invOpen) closeInventory();
    else if (paused) resumeGame();
    else if (state && state.running && !state.over) pauseGame();
  }
});

canvas.addEventListener("mousemove", e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = e.clientX - r.left;
  mouse.y = e.clientY - r.top;
});


// ---------------------------------------------------------------- Spawning
// Each scenario has its own symmetric cover layout, with an open center and exits.
// All solid silhouettes keep rectangular footprints for the collision system.
function spawnObstacles() {
  state.obstacles = [];
  const cx = WORLD.w / 2, cy = WORLD.h / 2;
  const add = (x, y, w, h) => state.obstacles.push({ x, y, w, h });
  const theme = activeScenario().id;
  if (theme === "umbral") {
    // Brass-capped bastions in an outer ring; the center stays open for the trio.
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        add(cx + sx * 530 - 48, cy + sy * 350 - 48, 96, 96);
        add(cx + sx * 340 - 48, cy + sy * 610 - 48, 96, 96);
      }
      add(cx + sx * 790 - 32, cy - 110, 64, 220);
      add(cx - 110, cy + sx * 850 - 32, 220, 64);
    }
    return;
  }
  if (theme === "frost") {
    // Frozen crypt: paired sarcophagi and staggered ice blocks.
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        add(cx + sx * 270 - 38, cy + sy * 190 - 78, 76, 156);
        add(cx + sx * 540 - 52, cy + sy * 420 - 52, 104, 104);
        add(cx + sx * 170 - 46, cy + sy * 650 - 46, 92, 92);
      }
    }
    return;
  }
  if (theme === "blood") {
    // Obsidian sanctuary: four altars surrounded by narrow monoliths.
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        add(cx + sx * 330 - 68, cy + sy * 330 - 54, 136, 108);
        add(cx + sx * 650 - 28, cy + sy * 180 - 90, 56, 180);
        add(cx + sx * 180 - 90, cy + sy * 650 - 28, 180, 56);
      }
    }
    return;
  }
  // four corner L-columns (mirrored)
  const off = 560, tw = 40, tl = 180;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      add(cx + sx * off - tw / 2, cy + sy * off - tl / 2, tw, tl);
      add(cx + sx * off - tl / 2, cy + sy * off - tw / 2, tl, tw);
    }
  }
  // two central pillars flanking the middle (mirrored on X)
  for (const sx of [-1, 1]) add(cx + sx * 240 - 30, cy - 30, 60, 60);
  // two long walls top/bottom (mirrored on Y), with a gap in the middle
  for (const sy of [-1, 1]) {
    add(cx - 360, cy + sy * 300 - 22, 240, 44);
    add(cx + 120, cy + sy * 300 - 22, 240, 44);
  }
}

function rebuildScenarioObstacles() {
  spawnObstacles();
  // Changing scenery must not trap the player or collectible loot.
  for (const entity of [state.player, ...state.chests, ...state.orbs, ...state.enemies, ...state.bosses]) {
    const pos = resolveObstacles(entity.x, entity.y, entity.r || 8);
    entity.x = pos.x;
    entity.y = pos.y;
  }
}

// Push a circle (entity of radius r at x,y) out of any obstacle it overlaps.
// Returns the corrected {x, y}.
function resolveObstacles(x, y, r, obstacles = state.obstacles) {
  for (const o of obstacles) {
    // closest point on the rect to the circle center
    const nx = clamp(x, o.x, o.x + o.w), ny = clamp(y, o.y, o.y + o.h);
    const dx = x - nx, dy = y - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        x = nx + (dx / d) * r; y = ny + (dy / d) * r;
      } else {
        // center inside the rect: push out along the nearest edge
        const left = x - o.x, right = o.x + o.w - x, top = y - o.y, bottom = o.y + o.h - y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) x = o.x - r; else if (m === right) x = o.x + o.w + r;
        else if (m === top) y = o.y - r; else y = o.y + o.h + r;
      }
    }
  }
  return { x, y };
}

function resolveArenaLimits(x, y, r) {
  return resolveObstacles(clamp(x,WALL+r,WORLD.w-WALL-r),clamp(y,WALL+r,WORLD.h-WALL-r),r,arenaLimits);
}

// True if a point (arrow tip) is inside any obstacle.
function pointInObstacle(x, y) {
  for (const o of state.obstacles) {
    if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return true;
  }
  return false;
}

// Temporary free chests: they live CHEST_LIFE seconds, open with E, and pay (100 + level*50) cenizas, boosted by the Cenizas bonus.
// They appear with a 5% chance per batch of enemies, always when the boss dies, and guaranteed after more than 35 batches without one.
var CHEST_LIFE = 20;
var CHEST_INTERACT_RANGE = 110;
var chestReward = p => Math.round((100 + p.level * 50) * (1 + p.ashBonus));
var CHEST_CHANCE = 0.05;
var CHEST_PITY_BATCHES = 35; // si pasan MAS de 35 tandas (1 tanda = 1/5 de oleada) sin cofre, sale uno de inmediato
var GOBLIN_CHANCE = 0.02; // 2% por tanda de enemigos
function spawnChest(x, y) {
  // Keep the complete 3D model clear of columns, including boss drops.
  for (let i = 0; i < 4; i++) {
    const safe = resolveObstacles(clamp(x, WALL + 40, WORLD.w - WALL - 40), clamp(y, WALL + 40, WORLD.h - WALL - 40), 40);
    x = safe.x; y = safe.y;
  }
  state.chests.push({
    x, y,
    r: 22, opened: false, glow: 0, life: CHEST_LIFE,
  });
  Sound.chest();
}
function spawnChestNearPlayer() {
  state.batchesSinceChest = 0; // solo los cofres de tanda (azar o garantizado) reinician el contador; el del jefe no
  const p = state.player;
  let x = p.x, y = p.y + 140;
  for (let i = 0; i < 30; i++) {
    const a = rand(0, Math.PI * 2), d = rand(140, 280);
    const cx = clamp(p.x + Math.cos(a) * d, WALL + 40, WORLD.w - WALL - 40);
    const cy = clamp(p.y + Math.sin(a) * d, WALL + 40, WORLD.h - WALL - 40);
    const m = 26;
    if (!pointInObstacle(cx, cy) && !pointInObstacle(cx - m, cy - m) && !pointInObstacle(cx + m, cy - m) &&
        !pointInObstacle(cx - m, cy + m) && !pointInObstacle(cx + m, cy + m)) { x = cx; y = cy; break; }
  }
  spawnChest(x, y);
  floatText(x, y - 40, "¡Cofre!", "#ffd84d");
}

function canOpenChest(c) {
  if (!state || !c || c.opened || c.life <= 0 || !state.chests.includes(c)) return false;
  const p = state.player;
  if (dist2(p.x, p.y, c.x, c.y) > CHEST_INTERACT_RANGE ** 2) return false;
  // Being close through a column does not count as being within reach.
  const steps = Math.ceil(Math.hypot(c.x - p.x, c.y - p.y) / 8);
  for (let i = 1; i < steps; i++) {
    if (pointInObstacle(p.x + (c.x - p.x) * i / steps, p.y + (c.y - p.y) * i / steps)) return false;
  }
  return true;
}
function tryOpenChest(target) {
  if (!state || !state.running || state.over || paused || invOpen) return false;
  const p = state.player;
  for (const c of [...state.chests].sort((a, b) => dist2(p.x,p.y,a.x,a.y) - dist2(p.x,p.y,b.x,b.y))) {
    if (target && target !== c) continue;
    if (canOpenChest(c)) {
      c.opened = true;
      c.life = 1.1; // allow the lid animation to finish before fading
      state.shake = Math.max(state.shake, 8);
      Sound.chest();
      const reward = c.reward || chestReward(p);
      state.ash += reward;
      floatText(c.x, c.y - 30, "¡COFRE ABIERTO! +" + reward + "🔥", "#ffd84d");
      for (let i = 0; i < 35; i++) {
        const a = rand(0, Math.PI * 2), s = rand(80, 320);
        state.particles.push({
          x: c.x, y: c.y,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: rand(0.4, 0.9), r: rand(2, 5),
          color: Math.random() < 0.5 ? "#ffd84d" : "#ff7a2a"
        });
      }
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- Floating text + loot feed
function floatText(wx, wy, text, color) {
  const floater = { wx, wy, text, color, life: 0.9 };
  if (state.floaters.length >= 128) state.floaters.splice(0, state.floaters.length - 127);
  state.floaters.push(floater);
  return floater;
}
function creditCollectedPickups(xp, ash) {
  if (xp > 0) gainXp(xp);
  if (ash > 0) state.ash += ash;
  if (!(xp > 0 || ash > 0)) return;
  const p = state.player;
  let notice = state.pickupNotice;
  if (!notice || state.time - notice.last > 0.18 || !state.floaters.includes(notice.floater)) {
    notice = state.pickupNotice = { xp: 0, ash: 0, last: state.time,
      floater: floatText(p.x, p.y - 14, "", "#ffc386") };
    notice.floater.kind = "pickup";
  }
  notice.xp += xp; notice.ash += ash; notice.last = state.time;
  notice.floater.text = [notice.ash > 0 ? "+" + notice.ash + "🔥" : "", notice.xp > 0 ? "+" + notice.xp + " EXP" : ""].filter(Boolean).join(" · ");
  notice.floater.wx = p.x; notice.floater.wy = p.y - 14; notice.floater.life = 0.9;
}
var lootFeed = document.getElementById("loot-feed");
// ---------------------------------------------------------------- Wave director
// Begins the next wave. Every 10th wave spawns a boss (Stage 5) and, from Stage 6,
// rotates the scenario. Difficulty ramps forever (handled in spawnEnemy / startWave).
// Debug: salta directo al Desafio final (oleada BOSS_FINAL_WAVE, escenario de esa oleada, los tres jefes a la vez).
function debugFinalChallenge() {
  if (!state || !state.running || state.over) return;
  state.enemies = [];
  state.bossBullets = [];
  state.aoes = [];
  state.beams = [];
  state.boss = null; state.bosses = []; state.finalChallenge = false; state.finalBossList = [];
  bossWrap.style.display = "none";
  interPanel.style.display = "none";
  state.wave = BOSS_FINAL_WAVE;
  state.theme = Math.floor((BOSS_FINAL_WAVE - 1) / 10) % THEMES.length;   // mismo escenario que tendria al llegar a esa oleada
  startFinalChallenge();
}
function startWave() {
  state.stagePortal = null;
  state.wave++;
  state.phase = "fighting";
  // state.alive is NOT reset: leftover enemies from the previous wave stay counted
  const w = state.wave;

  // scenario rotation every 10 waves (Stage 6 reads state.theme when drawing)
  const newTheme = Math.floor((w - 1) / 10) % THEMES.length;
  if (newTheme !== state.theme) {
    state.theme = newTheme;
    rebuildScenarioObstacles();
    showWarning("Nuevo escenario<br><span class='notice-lg'>" + THEMES[newTheme].name + "</span>");
    state.shake = Math.max(state.shake, 10);
  }

  // enemy quota grows every wave; spawn cadence tightens (never-ending ramp)
  state.waveQuota = (6 + Math.floor(w * 2.2)) * 4; // enemy count doubled twice (x4 vs original)
  state.toSpawn = state.waveQuota + Math.max(0, state.toSpawn); // carry over anything not yet spawned
  state.waveTotal = state.toSpawn;                  // total enemies this wave will spawn
  state.batchSize = Math.ceil(state.waveTotal / 5); // 5 batches = 20% of the wave each
  state.batchesSpawned = 0;
  state.spawnInterval = Math.max(0.28, 1.4 - (w - 1) * 0.04);
  state.spawnTimer = 0;

  const p = state.player;
  if (w % 10 === 0) {
    floatText(p.x, p.y - 56, "OLEADA " + w + " \u2014 \u00a1JEFE!", "#ff5050");
    spawnBoss();
  } else {
    floatText(p.x, p.y - 56, "OLEADA " + w, "#ff7a2a");
  }
  updateHud();
}

function onWaveCleared() {
  const w = state.wave;
  if (state.victory || state.phase !== "fighting") return;
  if (w % 10 === 0 && !canOpenStagePortal()) return;
  state.score += 50 + w * 10;
  state.ash += 3 + Math.floor(w / 3);
  floatText(state.player.x, state.player.y - 40, "Oleada " + w + " superada", "#6affa0");
  Sound.levelup();
  // every 5th wave -> intermission breather; otherwise straight into the next wave
  if (w % 10 === 0) startStagePortal();
  else if (w % 5 === 0) startIntermission();
  else startWave();
}

function restoreIntermissionResources() {
  // descanso: vida al maximo y habilidades (y esquive) recargadas
  const pr = state.player;
  pr.action=null;
  state.weaponEffects=state.weaponEffects.filter(e=>e.kind!=='axe-slam'||e.impacted);
  pr.hp = pr.maxHp;
  for (let i = 0; i < 3; i++) pr.skillCd[i] = 0;
  pr.autoSkillCd = 0;
  pr.dashCd = 0;
  // absorb everything left on the floor (xp/ash orbs, boss drops)
  for (const o of state.orbs) o.pull = true;
}

function startIntermission() {
  state.phase = "intermission";
  restoreIntermissionResources();
  // no countdown: the game waits (no new enemies) until the player presses Continue
  const preFinal = state.wave >= BOSS_FINAL_WAVE;
  if (preFinal) showWarning("¡Prepárate para el Desafío final!<br><span class='notice-md'>Revisa tu equipo (I) y continúa cuando estés listo</span>");
  else showWarning("Pausa<br><span class='notice-md'>Revisa tu equipo (I) y continúa cuando estés listo</span>");
  interPanel.querySelector(".inter-title").textContent = preFinal ? "¡Prepárate para el Desafío final!" : "Intermedio";
  interPanel.querySelector(".inter-sub").innerHTML = preFinal
    ? "Has derrotado al Señor de la Marea. Ahora te esperan <b>tres jefes al azar, todos a la vez y con " + bossHpFor(BOSS_FINAL_HP).toLocaleString("es") + " de vida cada uno</b>. Revisa tu equipo con <kbd>I</kbd> y empieza cuando estés listo."
    : "Oleada superada. Revisa tu equipo con <kbd>I</kbd> y continúa cuando estés listo.";
  el("inter-continue").textContent = preFinal ? "Comenzar desafío ▶" : "Continuar ▶";
  interPanel.style.display = "block";
}

function endIntermission() {
  if (!state || !state.running || state.over || paused || invOpen || state.phase !== "intermission" || state.stagePortal) return;
  interPanel.style.display = "none";
  // tras la oleada final: Desafio final (3 jefes a la vez) en lugar de otra oleada
  if (state.wave >= BOSS_FINAL_WAVE && !state.finalChallenge) startFinalChallenge();
  else startWave();
}

// ---------------------------------------------------------------- Update
// DPS efectivo: dano real (sin sobreataque) de los ultimos DPS_WINDOW s dividido entre DPS_WINDOW; se refresca cada 1 s.
var DPS_WINDOW = 15;
function updateDps() {
  if (state.time < state.dpsNext) return;
  state.dpsNext = state.time + 1;
  const from = state.time - DPS_WINDOW;
  const log = state.dpsLog;
  let i = 0; while (i < log.length && log[i].t <= from) i++;
  if (i) log.splice(0, i);
  let sum = 0; for (const h of log) sum += h.d;
  const node = el("dps-txt");
  if (node) node.textContent = Math.round(sum / DPS_WINDOW);
}

function update(dt) {
  const p = state.player;
  state.time += dt;
  updateDps();
  if (state.phase === "fighting" && !state.victory) rangeStat().time += dt; // tiempo de combate del tramo actual

  // fin del juego: tras derrotar al jefe final se muestra la victoria
  if (state.victory) {
    state.victoryDelay -= dt;
    if (state.victoryDelay <= 0) { endGame(true); return; }
  }

  // movement (skipped while dashing — dash moves the player instead)
  if (p.dashTime <= 0) {
    let mx = 0, my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;
    if (window.Marea3D) { const v = Marea3D.moveVector(mx, my); mx = v.x; my = v.y; }
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    p.x = clamp(p.x + mx * p.speed * dt, WALL + p.r, WORLD.w - WALL - p.r);
    p.y = clamp(p.y + my * p.speed * dt, WALL + p.r, WORLD.h - WALL - p.r);
    const rp = resolveObstacles(p.x, p.y, p.r); p.x = rp.x; p.y = rp.y;
  }

  // aim (en modo tactil no hay raton: tactil.js apunta solo al enemigo mas cercano)
  if (TOUCH_MODE && window.TouchControls) TouchControls.aim(p);
  const aim3d = window.Marea3D && Marea3D.aimWorld();
  const aimWorldX = aim3d ? aim3d.x : mouse.x / zoom + cam.x;
  const aimWorldY = aim3d ? aim3d.y : mouse.y / zoom + cam.y;
  let ax = aimWorldX - p.x, ay = aimWorldY - p.y;
  const al = Math.hypot(ax, ay) || 1;
  p.aimX = ax / al; p.aimY = ay / al;
  p.aimDist = al; // distancia del jugador a la mira (la usa el Meteorito para decidir donde cae)

  // regen
  if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
  if (p.inv > 0) p.inv -= dt;

  // Weapon skill cooldowns
  // Recarga only speeds up skills 1 and 2; the basic attack (0) is controlled solely by Cadencia (fireRate)
  for (let i = 0; i < 3; i++) if (p.skillCd[i] > 0) p.skillCd[i] = Math.max(0, p.skillCd[i] - dt * (i === 0 ? 1 : 1 + p.cdr));
  if (p.autoSkillCd > 0) p.autoSkillCd = Math.max(0, p.autoSkillCd - dt);

  // Auto-fire: the basic attack (skill 0) runs on its own cooldown; skills 1 and 2 share a short gap between them
  // so they never delay or interleave with the basic attack.
  if (state.phase !== "intermission") {
    const weapon = getWeapon(state.weaponId);
    const range = 700; // alcance de disparo automatico, igual para todas las armas
    const rangeSq = range * range;
    let threat = state.bosses.some(bs => dist2(p.x, p.y, bs.x, bs.y) < rangeSq);
    if (!threat) {
      for (const e of state.enemies) {
        if (e.hp > 0 && dist2(p.x, p.y, e.x, e.y) < rangeSq) { threat = true; break; }
      }
    }
    const casting=state.weaponId==='axe'&&p.action&&state.time-p.action.startedAt<p.action.duration;
    if (threat&&!casting) {
      if (p.skillCd[0] <= 0) useSkill(0);
      if (p.autoSkillCd <= 0) {
        for (let index = 1; index < 3; index++) {
          if (p.skillCd[index] <= 0 && useSkill(index)) {
            p.autoSkillCd = 0.22;
            break;
          }
        }
      }
    }
  }
  updateWeaponEffects(dt);
  updateNecromancer(dt);

  // dash cooldown / active dash
  if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
  if (p.blinkArrive > 0) p.blinkArrive = Math.max(0, p.blinkArrive - dt);
  if (p.dashTime > 0) {
    p.dashTime -= dt;
    p.x = clamp(p.x + p.dashVX * p.dashSpeed * dt, WALL + p.r, WORLD.w - WALL - p.r);
    p.y = clamp(p.y + p.dashVY * p.dashSpeed * dt, WALL + p.r, WORLD.h - WALL - p.r);
    // El parpadeo cruza estructuras interiores; los bordes siguen cerrados.
    const rd = p.dashFx === "blink" ? resolveArenaLimits(p.x, p.y, p.r) : resolveObstacles(p.x, p.y, p.r);
    p.x = rd.x; p.y = rd.y;
    // dash trail
    state.particles.push({ x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.25, r: rand(3, 6), color: p.dashFx === "blink" ? "#bd8cff" : "#6ad1ff" });
    if (p.dashTime <= 0 && p.dashFx === "blink") endMageBlink(p);
  }

  // ---- wave director ----
  if (state.phase === "intermission") {
    // pause: no spawns at all; only the Continue button starts the next wave.
  } else {
    // fighting: drip-feed this wave's enemy quota
    // the first batch comes out as the wave starts; each next batch (20% of the wave)
    // comes out when 75% or less of a batch's size is left alive (= 15% of the whole wave)
    if (state.toSpawn > 0 && (state.batchesSpawned === 0 || state.alive <= state.batchSize * 0.75)) {
      const batch = Math.min(state.toSpawn, state.batchSize);
      for (let i = 0; i < batch; i++) { spawnEnemy(); state.toSpawn--; state.alive++; }
      state.batchesSpawned++;
      state.batchesSinceChest++;
      // cofre al azar (5 %) o garantizado si ya pasaron mas de CHEST_PITY_BATCHES tandas sin ninguno
      if (state.batchesSinceChest > CHEST_PITY_BATCHES || Math.random() < CHEST_CHANCE) spawnChestNearPlayer();
      if (Math.random() < GOBLIN_CHANCE && typeof spawnGoblinNearPlayer === "function") spawnGoblinNearPlayer();
    }
    // Waves that end in a pause (every 5th, incl. boss waves) are cleared only when the LAST enemy dies.
    // Other waves start the next one when 15% or less of this wave's enemies remain.
    const remaining = state.toSpawn + state.alive;
    const done = state.wave % 10 === 0 ? canOpenStagePortal() : (state.wave % 5 === 0) ? remaining === 0 : remaining <= state.waveTotal * 0.15;
    if (done && !state.boss && !state.finalChallenge) onWaveCleared();
  }

  // bullets (arrows). Walls stop normal arrows; the big ultimate smashes through.
  for (const b of state.bullets) {
    if (b.homing > 0 && b.life > 0) steerHomingBullet(b, dt);
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (!b.big && !b.noWalls && b.life > 0 && pointInObstacle(b.x, b.y)) b.life = 0;
  }

  // sangrado (Hacha arrojadiza)
  updateBleeding(dt);

  // enemies
  for (const e of state.enemies) {
    if (e.flash > 0) e.flash -= dt;
    const pdx = p.x - e.x, pdy = p.y - e.y;
    const pd = Math.hypot(pdx, pdy) || 1;          // distancia al personaje (contacto, velocidad de alcance, duende)
    // Nigromante: el enemigo fija como objetivo al esqueleto o al personaje, el que tenga mas cerca
    const chase = e.type === "goblin" ? null : necroChaseTarget(e, pd);
    const tx = chase ? chase.x : p.x, ty = chase ? chase.y : p.y;
    const dx = tx - e.x, dy = ty - e.y;
    const d = chase ? (Math.hypot(dx, dy) || 1) : pd;
    // Ground movement respects scenery; chase routes are shared by the crowd.
    // far from the player (>600px): +300% speed (x4) to catch up
    // el Caster no recibe el bono de velocidad por distancia si tiene un esqueleto a 600 px o menos (chase = esqueleto mas cercano que el personaje)
    const casterNearMinion = e.type === "caster" && chase && d <= 600;
    const sp = pd > 600 && !casterNearMinion ? e.speed * 4 : e.speed;

    // ---- special-enemy behavior ----
    // handledMove = true when the type moved on its own and the plain chase is skipped.
    let handledMove = false;
    if (e.trio) {
      handledMove = true; // trio dorado/azul: lo mueve updateTrios
    } else if (e.type === "goblin") {
      if (typeof updateGoblin === "function") updateGoblin(e, dt, p, pdx, pdy, pd);
      handledMove = true;
    } else if (e.type === "leaper") {
      if (e.leaping > 0) {
        // mid-leap: fly along the locked velocity (clamped to the arena)
        e.leaping -= dt;
        if(e.leaping<=0)e.visualLandAt=state.time;
        moveHostile(e,e.lvx*dt,e.lvy*dt);
        state.particles.push({ x: e.x, y: e.y, vx: rand(-20, 20), vy: rand(-20, 20), life: 0.2, r: rand(2, 4), color: "#6affa0" });
        handledMove = true;
      } else {
        e.leapCd -= dt;
        // leap when at mid range, then wait for the next one
        if (e.leapCd <= 0 && d > 70 && d < 360) {
          e.leaping = 0.34;
          e.visualLeapAt=state.time;
          const lspd = 520;
          e.lvx = (dx / d) * lspd; e.lvy = (dy / d) * lspd;
          e.leapCd = rand(1.6, 2.6);
          state.shake = Math.max(state.shake, 3);
        }
      }
    } else if (e.type === "caster") {
      e.visualAimX=tx;e.visualAimY=ty;
      // hold at a shooting distance: back off if too close, approach if too far, strafe in between
      const want = 300;
      let mvx, mvy;
      if (d < want - 40) { mvx = -dx / d; mvy = -dy / d; }
      else if (d > want + 40) { mvx = dx / d; mvy = dy / d; }
      else { mvx = -dy / d; mvy = dx / d; }
      if(d>want+40)navigateHostile(e,tx,ty,sp,dt);
      else moveHostile(e,mvx*sp*dt,mvy*sp*dt);
      handledMove = true;
      // fire a dodgeable bolt
      e.shootCd -= dt;
      e.castCharge = d < 520 ? clamp(1 - e.shootCd / 0.65, 0, 1) : 0;
      if (e.shootCd <= 0 && d < 520) {
        e.shootCd = CASTER_SHOOT_CD;
        e.castCharge = 0;
        e.visualCastAt=state.time;e.visualCastAngle=Math.atan2(dy,dx);
        const bs = 260;
        state.bossBullets.push({ x: e.x, y: e.y, vx: (dx / d) * bs, vy: (dy / d) * bs, r: 11, dmg: e.projDmg, life: 3, visual: "arcane", col: "#7fb3ff" });
        Sound.boss();
      }
    } else if (e.type === "bomber") {
      e.visualAimX=tx;e.visualAimY=ty;
      // plant a telegraphed AoE on the player's position (keeps chasing normally)
      e.bombCd -= dt;
      e.bombCharge = d < 460 ? clamp(1 - e.bombCd / 3.2, 0, 1) : 0;
      if (e.bombCd <= 0 && d < 460) {
        e.bombCd = rand(2.6, 3.8);
        e.bombCharge = 0;
        e.visualCastAt=state.time;e.visualCastAngle=Math.atan2(ty-e.y,tx-e.x);
        state.aoes.push({ x: tx, y: ty, r: 70, warn: 1.1, active: 0, dmg: e.aoeDmg, hit: false });
      }
    }

    // ---- teletransporte (imp rojo, hound violeta y brute; silencioso) ----
    if (e.type === "imp" || e.type === "hound" || e.type === "brute") {
      if (e.tpArrive > 0) e.tpArrive -= dt;
      if (e.tpCharge > 0) {
        e.tpCharge -= dt;
        if (e.tpCharge <= 0) {
          // el jugador es el punto medio: nueva pos = 2*jugador - pos actual (dentro de la arena)
          e.x = clamp(2 * p.x - e.x, WALL + e.r, WORLD.w - WALL - e.r);
          e.y = clamp(2 * p.y - e.y, WALL + e.r, WORLD.h - WALL - e.r);
          placeHostile(e);
          e.tpCharge = 0;
          e.tpArrive = TP_ARRIVE_TIME; // parpadea en blanco sin hacer dano
        }
      } else if (!(e.tpArrive > 0)) {
        e.tpTimer -= dt;
        if (e.tpTimer <= 0) {
          e.tpTimer += TP_INTERVAL;
          if (d > TP_MIN_DIST && Math.random() < tpChance(e)) e.tpCharge = TP_CHARGE_TIME;
        }
      }
    }

    if (!handledMove) {
      navigateHostile(e,tx,ty,sp,dt);
    }
    // contact damage (el duende no daña al jugador)
    if (e.type !== "goblin" && !(e.tpArrive > 0) && pd < e.r + p.r && p.inv <= 0) e.hitHeroAt = state.time;   // agresor: los esqueletos del Nigromante lo fijan (aunque el debug invulnerable evite el daño)
    if (e.type !== "goblin" && !(e.tpArrive > 0) && pd < e.r + p.r && p.inv <= 0 && !debugGod) {
      const taken = blockDamage(e.dmg);
      p.hp -= taken;
      p.inv = 0.6;
      state.shake = Math.max(state.shake, 9);
      Sound.hurt();
      floatText(p.x, p.y - 26, "-" + Math.round(taken), "#ff5050");
      if (p.hp <= 0) { endGame(); return; }
    }
  }

  // trio dorado/azul (dispersion en circunferencia alrededor del jugador)
  updateTrios(dt);
  updateBossTrio(dt); // trio de jefes (Desafio final)

  // enemies cannot overlap each other (or the boss)
  separateEnemies();

  // boss
  for (const boss of state.bosses.slice()) {
    if (boss.flash > 0) boss.flash -= dt;
    const cdDt = dt * bossCdRate(boss); // tiempo de enfriamiento (acelerado en el Desafio final al caer jefes)
    if (boss.beamLock > 0) boss.beamLock -= dt; // mientras carga/dispara el rayo el jefe se queda quieto
    const bdx = p.x - boss.x, bdy = p.y - boss.y;
    const bd = Math.hypot(bdx, bdy) || 1;

    // ---- Skill 2: Salto aplastante (wave 20+) ----
    if (boss.hasLeap) {
      if (boss.leaping > 0) {
        // En el aire: vuela hacia el punto objetivo con estela de fuego
        // boss.leaping = espera (BOSS_LEAP_WARN) + vuelo (boss.leapTime, calculado al saltar): primero el circulo queda fijo y el jefe espera quieto, luego vuela
        boss.leaping -= dt;
        const flying = boss.leaping < boss.leapTime;
        if (flying) {
          boss.x = clamp(boss.x + boss.lvx * dt, WALL + boss.r, WORLD.w - WALL - boss.r);
          boss.y = clamp(boss.y + boss.lvy * dt, WALL + boss.r, WORLD.h - WALL - boss.r);
          if (boss.leaping <= 0) { boss.x = boss.leapTx; boss.y = boss.leapTy; }   // aterriza exactamente en el circulo
        }
        if (flying && Math.random() < 0.7) {
          state.particles.push({ x: boss.x + rand(-10,10), y: boss.y + rand(-10,10), vx: rand(-40,40), vy: rand(-40,40), life: 0.3, r: rand(4, 9), color: pick(["#ff3a1a","#ff9d4d","#8a0f2a"]) });
        }
        if (boss.leaping <= 0) {
          boss.visualLandAt=state.time;
          // Aterrizaje: AoE de golpe en zona grande
          const slamDmg = boss.dmg * 1.8;
          state.aoes.push({ x: boss.x, y: boss.y, r: BOSS_LEAP_R, warn: 0, active: 0.5, visual: 'boss-slam', dmg: slamDmg, hit: false });
          state.shake = Math.max(state.shake, 18);
          for (let i = 0; i < 50; i++) {
            const a = rand(0, Math.PI * 2), s = rand(100, 420);
            state.particles.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.4, 1.0), r: rand(3, 8), color: pick(["#ff3a1a","#ff9d4d","#8a0f2a","#ffffff"]) });
          }
          floatText(boss.x, boss.y - boss.r - 14, "¡IMPACTO!", "#6affa0");
          Sound.boss();
          boss.leapCd = rand(5.0, 8.0);
        }
      } else {
        boss.leapCd -= cdDt;
        boss.leapCloseCd = Math.max(0, (boss.leapCloseCd || 0) - cdDt);
        const leapClose = bd > BOSS_LEAP_CLOSE_DIST && boss.leapCloseCd <= 0;   // muy lejos del personaje: salto forzado para acortar distancia
        if ((leapClose || (boss.leapCd <= 0 && bd > 140 && bd < 560 && boss.shootCd > 0.5)) && !(boss.beamLock > 0) && !boss.trio) {
          if (leapClose) boss.leapCloseCd = BOSS_LEAP_CLOSE_CD;
          // aterriza desplazado BOSS_LEAP_R px del personaje en un angulo aleatorio (dentro de la arena); el tiempo de vuelo sale de la distancia y la velocidad fija
          const offA = Math.random() * Math.PI * 2;
          boss.leapTx = clamp(p.x + Math.cos(offA) * BOSS_LEAP_R, WALL + boss.r, WORLD.w - WALL - boss.r);
          boss.leapTy = clamp(p.y + Math.sin(offA) * BOSS_LEAP_R, WALL + boss.r, WORLD.h - WALL - boss.r);
          const landing={x:boss.leapTx,y:boss.leapTy,r:boss.r};placeHostile(landing);boss.leapTx=landing.x;boss.leapTy=landing.y;
          const ldx = boss.leapTx - boss.x, ldy = boss.leapTy - boss.y, ld = Math.hypot(ldx, ldy) || 1;
          boss.leapTime = Math.max(0.05, ld / BOSS_LEAP_SPEED);
          boss.lvx = (ldx / ld) * BOSS_LEAP_SPEED;
          boss.lvy = (ldy / ld) * BOSS_LEAP_SPEED;
          boss.leaping = BOSS_LEAP_WARN + boss.leapTime;
          floatText(boss.x, boss.y - boss.r - 14, "¡SALTO!", "#6affa0");
          state.shake = Math.max(state.shake, 6);
        }
      }
    }

    // Movimiento normal solo cuando no está saltando
    if ((!boss.hasLeap || boss.leaping <= 0) && !(boss.beamLock > 0) && !boss.trio) {
      if (bd > 180) navigateHostile(boss,p.x,p.y,boss.speed,dt);
      boss.x = clamp(boss.x, WALL + boss.r, WORLD.w - WALL - boss.r);
      boss.y = clamp(boss.y, WALL + boss.r, WORLD.h - WALL - boss.r);
      placeHostile(boss);
    }

    // contact damage
    if (bd < boss.r + p.r && p.inv <= 0) boss.hitHeroAt = state.time;   // agresor (ver enemigos comunes)
    if (bd < boss.r + p.r && p.inv <= 0 && !debugGod) {
      const taken = blockDamage(boss.dmg);
      p.hp -= taken; p.inv = 0.7; state.shake = Math.max(state.shake, 12); Sound.hurt();
      floatText(p.x, p.y - 26, "-" + Math.round(taken), "#ff5050");
      if (p.hp <= 0) { endGame(); return; }
    }

    // Skill 1 (siempre): abanico de proyectiles
    boss.shootCd -= cdDt;
    if (boss.shootCd <= 0 && (!boss.hasLeap || boss.leaping <= 0) && !boss.trio) {
      boss.shootCd = 2.2;
      boss.visualCastAt=state.time;
      const base = Math.atan2(bdy, bdx);
      boss.visualCastAngle=base;
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.22;
        state.bossBullets.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, r: 9, dmg: boss.dmg * (16 / 26), life: 3, visual: "fire" }); // escala con la oleada igual que el resto de ataques del jefe
      }
      Sound.boss();
    }

    // ---- Skill 3: Lluvia de bombas en patron circular (wave 30+) ----
    if (boss.hasBombs) {
      boss.bombRainCd -= cdDt;
      if (boss.bombRainCd <= 0 && (!boss.hasLeap || boss.leaping <= 0) && !boss.trio) {
        boss.bombRainCd = rand(7.0, 11.0);
        boss.visualBombAt=state.time;
        floatText(boss.x, boss.y - boss.r - 14, "¡LLUVIA DE FUEGO!", "#ff9d4d");
        const bombCount = 5 + Math.floor(state.wave / 10);
        for (let i = 0; i < bombCount; i++) {
          const a = (i / bombCount) * Math.PI * 2 + rand(-0.25, 0.25);
          const dist = rand(55, 210);
          const bx = clamp(p.x + Math.cos(a) * dist, WALL + 50, WORLD.w - WALL - 50);
          const by = clamp(p.y + Math.sin(a) * dist, WALL + 50, WORLD.h - WALL - 50);
          state.aoes.push({ x: bx, y: by, r: 72, warn: 1.0 + i * 0.14, active: 0, visual: 'boss-fire-rain', dmg: boss.dmg * 1.2, hit: false });
        }
        Sound.boss();
      }
    }

    // ---- Skill 4: Rayo en linea recta (wave 30+) ----
    // Primero marca en el suelo por donde va a salir (la direccion se fija al lanzarlo: se puede esquivar) y luego dispara.
    if (boss.hasBeam) {
      boss.beamCd -= cdDt;
      if (boss.beamCd <= 0 && boss.leaping <= 0 && !boss.trio && bd < BOSS_BEAM_LEN + 140) {
        boss.beamCd = rand(6.5, 9.5);
        boss.beamLock = BOSS_BEAM_WARN + BOSS_BEAM_ACTIVE;
        boss.visualBeamAngle=Math.atan2(bdy,bdx);
        state.beams.push({
          owner: boss, x: boss.x, y: boss.y, ang: Math.atan2(bdy, bdx),
          len: BOSS_BEAM_LEN, w: BOSS_BEAM_W,
          warn: BOSS_BEAM_WARN, warnMax: BOSS_BEAM_WARN, active: 0, activeMax: BOSS_BEAM_ACTIVE,
          dmg: boss.dmg * BOSS_BEAM_DMG_MULT, hit: false,
        });
        floatText(boss.x, boss.y - boss.r - 14, "¡RAYO!", "#ff4a2a");
        Sound.boss();
      }
    }
  }

  // los jefes del Desafio final no se amontonan: se empujan entre si
  for (let i = 0; i < state.bosses.length; i++) for (let j = i + 1; j < state.bosses.length; j++) {
    const A = state.bosses[i], B = state.bosses[j];
    let dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), min = A.r + B.r;
    if (d >= min) continue;
    if (d < 0.001) { dx = 1; dy = 0; d = 1; }
    const push = (min - d) / 2;
    if (!(A.leaping > 0)) { A.x -= dx / d * push; A.y -= dy / d * push; }
    if (!(B.leaping > 0)) { B.x += dx / d * push; B.y += dy / d * push; }
  }

  // boss projectiles
  for (const bb of state.bossBullets) {
    bb.x += bb.vx * dt; bb.y += bb.vy * dt; bb.life -= dt;
    if (bb.life > 0 && p.inv <= 0 && !debugGod && dist2(bb.x, bb.y, p.x, p.y) < (bb.r + p.r) ** 2) {
      bb.life = 0; const taken = blockDamage(bb.dmg); p.hp -= taken; p.inv = 0.5; state.shake = Math.max(state.shake, 8); Sound.hurt();
      floatText(p.x, p.y - 26, "-" + Math.round(taken), "#ff5050");
      if (p.hp <= 0) { endGame(); return; }
    }
  }
  state.bossBullets = state.bossBullets.filter(bb => bb.life > 0);

  // ground AoE zones (bomber): warn-up telegraph, then a brief damaging burst.
  // Standing in the zone when it detonates hurts: step out to avoid it.
  for (const z of state.aoes) {
    if (z.warn > 0) {
      z.warn -= dt;
      if (z.warn <= 0) {
        z.active = 0.35; // burst duration
        state.shake = Math.max(state.shake, 6);
        for (let i = 0; i < 18; i++) {
          const a = rand(0, Math.PI * 2), sp2 = rand(60, 240);
          state.particles.push({ x: z.x, y: z.y, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, life: rand(0.3, 0.6), r: rand(2, 5), color: "#ffb347" });
        }
      }
    } else if (z.active > 0) {
      z.active -= dt;
      if (!z.hit && p.inv <= 0 && !debugGod && dist2(p.x, p.y, z.x, z.y) < (z.r + p.r) ** 2) {
        z.hit = true; const taken = blockDamage(z.dmg); p.hp -= taken; p.inv = 0.6; state.shake = Math.max(state.shake, 10); Sound.hurt();
        floatText(p.x, p.y - 26, "-" + Math.round(taken), "#ff5050");
        if (p.hp <= 0) { endGame(); return; }
      }
    }
  }
  state.aoes = state.aoes.filter(z => z.warn > 0 || z.active > 0);

  // rayos de jefe: aviso en el suelo, luego disparo en linea recta que dana al jugador si lo toca
  for (const z of state.beams) {
    const ex = z.x + Math.cos(z.ang) * z.len, ey = z.y + Math.sin(z.ang) * z.len;
    if (z.warn > 0) {
      z.warn -= dt;
      if (z.warn <= 0) {
        z.active = z.activeMax;
        state.shake = Math.max(state.shake, 10);
        Sound.boss();
        for (let i = 0; i < 24; i++) {
          const t = Math.random();
          state.particles.push({ x: z.x + (ex - z.x) * t, y: z.y + (ey - z.y) * t, vx: rand(-90, 90), vy: rand(-90, 90), life: rand(0.25, 0.5), r: rand(2, 5), color: pick(["#ff3a1a", "#ff9d4d", "#ffffff"]) });
        }
      }
    } else if (z.active > 0) {
      z.active -= dt;
      if (!z.hit && p.inv <= 0 && !debugGod && distSeg2(p.x, p.y, z.x, z.y, ex, ey) < (z.w / 2 + p.r) ** 2) {
        z.hit = true; const taken = blockDamage(z.dmg); p.hp -= taken; p.inv = 0.6; state.shake = Math.max(state.shake, 12); Sound.hurt();
        floatText(p.x, p.y - 26, "-" + Math.round(taken), "#ff5050");
        if (p.hp <= 0) { endGame(); return; }
      }
    }
  }
  state.beams = state.beams.filter(z => z.warn > 0 || z.active > 0);

  // bullet vs enemy  (pierce>0 lets the ultimate arrow pass through several)
  for (const b of state.bullets) {
    if (b.life <= 0) continue;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (b.hitSet && b.hitSet.has(e)) continue; // already pierced this one
      if (dist2(b.x, b.y, e.x, e.y) < (b.r + e.r) ** 2) {
        logDamage(b.skill, e.hp, b.dmg);
        e.hp -= b.dmg; e.flash = 0.08;
        Sound.hit();
        floatText(e.x, e.y - e.r - 4, "-" + Math.round(b.dmg) + critMark(b.critMult || (b.crit ? 2 : 1)), b.crit ? "#ff9d2e" : "#ffe08a");
        for (let i = 0; i < 3; i++) {
          const a = Math.atan2(b.vy, b.vx) + rand(-0.8, 0.8), s = rand(40, 140);
          state.particles.push({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3, r: rand(1, 3), color: "#ffcf80" });
        }
        if (e.type === "goblin" && typeof onGoblinHit === "function") onGoblinHit(e);
        if (b.bleed > 0 && e.hp > 0) applyBleed(e, b.bleed, b.skill, b.attackId);
        if (e.hp <= 0) killEnemy(e);
        if (b.splashRadius > 0) {
          dmgSkill = b.skill; damageWeaponArea(b.x, b.y, b.splashRadius, b.splashDamage, e); dmgSkill = -1; // salpicadura: cuenta para el ataque del proyectil
          weaponBurst(b.x, b.y, b.splashRadius, b.color || "#bd8cff", 8);
        }
        if (b.pierce > 0) { b.pierce--; (b.hitSet || (b.hitSet = new Set())).add(e); }
        else { b.life = 0; break; }
      }
    }
    // bullet vs boss
    for (const boss of state.bosses.slice()) {
    if (b.life > 0 && dist2(b.x, b.y, boss.x, boss.y) < (b.r + boss.r) ** 2) {
      if (!(b.hitSet && b.hitSet.has(boss))) {
        logDamage(b.skill, boss.hp, b.dmg);
        boss.hp -= b.dmg; boss.flash = 0.06;
        floatText(boss.x + rand(-20, 20), boss.y - boss.r - 4, "-" + Math.round(b.dmg) + critMark(b.critMult || (b.crit ? 2 : 1)), b.crit ? "#ff9d2e" : "#ffe08a");
        for (let i = 0; i < 3; i++) {
          const a = Math.atan2(b.vy, b.vx) + rand(-0.8, 0.8), s = rand(40, 140);
          state.particles.push({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3, r: rand(1, 3), color: "#ffcf80" });
        }
        if (b.bleed > 0 && boss.hp > 0) applyBleed(boss, b.bleed, b.skill, b.attackId);
        if (boss.hp <= 0) killBoss(boss);
        if (b.splashRadius > 0) {
          dmgSkill = b.skill; damageWeaponArea(b.x, b.y, b.splashRadius, b.splashDamage, boss); dmgSkill = -1;
          weaponBurst(b.x, b.y, b.splashRadius, b.color || "#bd8cff", 8);
        }
        if (b.pierce > 0) { b.pierce--; (b.hitSet || (b.hitSet = new Set())).add(boss); }
        else b.life = 0;
      }
    }
    }
  }

  // Credit the whole frame once; thousands of arrivals share one notice.
  let collectedXp = 0, collectedAsh = 0;
  const pickupMagnet = magnetRadius(p);
  // orbs: magnet + collect
  for (const o of state.orbs) {
    if (o.pull) {
      // boss-kill vacuum: accelerate straight to the player from anywhere on the map
      o.pullSpeed = Math.min(1600, (o.pullSpeed || 250) + 2200 * dt);
      const pd = Math.sqrt(dist2(o.x, o.y, p.x, p.y)) || 1;
      const step = Math.min(o.pullSpeed * dt, pd);
      o.x += ((p.x - o.x) / pd) * step;
      o.y += ((p.y - o.y) / pd) * step;
      if (dist2(o.x, o.y, p.x, p.y) < (p.r + o.r) ** 2) {
        o.dead = true;
        if (o.kind === "xp") collectedXp += o.val;
        else if (o.kind === "ash") collectedAsh += Math.round(o.val * (1 + p.ashBonus));
      }
      continue;
    }
    o.vx *= 0.9; o.vy *= 0.9;
    o.x += o.vx * dt; o.y += o.vy * dt;
    const d2 = dist2(o.x, o.y, p.x, p.y);
    const magnet = pickupMagnet; // level changes apply to the next frame
    if (d2 < magnet * magnet) {
      const d = Math.sqrt(d2) || 1;
      const pull = (1 - d / magnet) * 520;
      o.x += ((p.x - o.x) / d) * pull * dt;
      o.y += ((p.y - o.y) / d) * pull * dt;
    }
    if (d2 < (p.r + o.r) ** 2) {
      o.dead = true;
      if (o.kind === "xp") collectedXp += o.val;
      else if (o.kind === "ash") collectedAsh += Math.round(o.val * (1 + p.ashBonus));
    }
  }

  creditCollectedPickups(collectedXp, collectedAsh);

  // cleanup
  state.bullets = state.bullets.filter(b => b.life > 0 && b.x > cam.x - 60 && b.x < cam.x + VW + 60 && b.y > cam.y - 60 && b.y < cam.y + VH + 60);
  state.enemies = state.enemies.filter(e => e.hp > 0);
  state.orbs = state.orbs.filter(o => !o.dead);
  state.chests = state.chests.filter(c => c.life > 0);

  // chest glow + lifetime
  for (const c of state.chests) {
    c.life -= dt;
    if (!c.opened) {
      const near = canOpenChest(c);
      c.glow = clamp(c.glow + (near ? 1 : -1) * dt * 4, 0, 1);
    }
  }

  // particles
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; pt.vx *= 0.94; pt.vy *= 0.94;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);

  // floaters (lifetime; rendered via DOM-free canvas)
  for (const f of state.floaters) f.life -= dt;
  state.floaters = state.floaters.filter(f => f.life > 0);

  // camera follow
  cam.x = clamp(p.x - VW / 2, 0, Math.max(0, WORLD.w - VW));
  cam.y = clamp(p.y - VH / 2, 0, Math.max(0, WORLD.h - VH));
  if (WORLD.w < VW) cam.x = (WORLD.w - VW) / 2;
  if (WORLD.h < VH) cam.y = (WORLD.h - VH) / 2;

  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 40);

  updateHud();
}

// ---------------------------------------------------------------- Render
// El modulo arena3d.js instala el renderizador cuando termina de cargar.
function draw() {}


// ---------------------------------------------------------------- HUD binding
var el = id => document.getElementById(id);
var hpFill = el("hp-fill"), hpTxt = el("hp-txt"), hpOrb = el("hp-orb");
var xpFill = el("xp-fill"), xpTxt = el("xp-txt");
var skillEls = [el("skill-0"), el("skill-1"), el("skill-2")];
var skillCdEls = skillEls.map(s => s.querySelector(".skill-cd"));
var skillIconEls = skillEls.map(s => s.querySelector(".skill-icon"));
var skillNameEls = skillEls.map(s => s.querySelector(".skill-name"));
var skillStateEls = skillEls.map(s => s.querySelector(".skill-state"));
var levelTxt = el("level-txt"), ashTxt = el("ash-txt");
var waveTxt = el("wave-txt"), killsTxt = el("kills-txt"), lootTxt = el("loot-txt");
var tideTimer = el("tide-timer");
var waveProgress = el("wave-progress");
var bossWrap = el("boss-wrap"), bossFill = el("boss-fill"), bossNameEl = el("boss-name");
var warningEl = el("warning");
var interPanel = el("inter-panel");

function updateWeaponHud(weaponId) {
  const weapon = getWeapon(weaponId);
  for (let i = 0; i < weapon.skills.length; i++) {
    const skill = weapon.skills[i];
    skillIconEls[i].textContent = '';
    skillIconEls[i].dataset.icon=weaponId+'-'+i;
    skillIconEls[i].setAttribute('aria-hidden','true');
    skillNameEls[i].textContent = skill.name;
    skillEls[i].classList.toggle('passive',!!skill.passive);
    skillEls[i].setAttribute('role','img');
    skillStateEls[i].textContent='';
    skillEls[i].setAttribute('aria-label',skill.name);
    skillEls[i].title = skill.name + (skill.passive ? " · pasiva" : " · " + skill.cooldown + " s");
  }
}

function showWarning(html) {
  warningEl.innerHTML = html;
  warningEl.classList.remove("show");
  void warningEl.offsetWidth; // restart animation
  warningEl.classList.add("show");
}

// Audio controls: mute preserves the selected volume.
function syncAudioControls() {
  const audible = Sound.enabled && Sound.volume > 0;
  const label = Sound.enabled ? "Silenciar sonido" : "Activar sonido";
  el("sound-btn").textContent = audible ? "🔊" : "🔇";
  el("sound-btn").title = label;
  el("sound-btn").setAttribute("aria-label", label);
  el("sound-btn").setAttribute("aria-pressed", String(!Sound.enabled));
  el("volume-slider").value = Math.round(Sound.volume * 100);
  el("volume-value").textContent = Math.round(Sound.volume * 100) + " %";
  el("effects-slider").value = Math.round(Sound.effectsVolume * 100);
  el("effects-value").textContent = Math.round(Sound.effectsVolume * 100) + " %";
}
function setVolumePanel(open) {
  el("volume-panel").hidden = !open;
  el("volume-btn").setAttribute("aria-expanded", String(open));
}
el("sound-btn").addEventListener("click", () => { Sound.toggle(); syncAudioControls(); });
el("volume-btn").addEventListener("click", () => {
  const open = el("volume-panel").hidden;
  setVolumePanel(open);
  if (open) el("volume-slider").focus();
});
el("volume-slider").addEventListener("input", e => {
  Sound.setVolume(Number(e.target.value) / 100);
  syncAudioControls();
});
el("effects-slider").addEventListener("input", e => {
  Sound.setEffectsVolume(Number(e.target.value) / 100);
  syncAudioControls();
});
el("audio-controls").addEventListener("keydown", e => {
  if (e.key.toLowerCase() === "i" && !e.repeat) {
    e.preventDefault(); toggleInventory();
  }
  if (e.key === "Escape") {
    e.preventDefault(); setVolumePanel(false); el("volume-btn").focus();
  }
  e.stopPropagation();
});
el("audio-controls").addEventListener("keyup", e => e.stopPropagation());
document.addEventListener("pointerdown", e => {
  if (!el("audio-controls").contains(e.target)) setVolumePanel(false);
});
syncAudioControls();

// intermission: let the player skip the breather
el("inter-continue").addEventListener("click", () => {
  if (state && state.phase === "intermission") endIntermission();
});

// ---------------------------------------------------------------- Debug controls (collapsible menu)
var debugInfAsh = false;
var debugGod = false; // invulnerable: nada le baja vida al jugador
var debugMinionHp = false; // muestra la vida (y el tiempo restante) sobre cada esqueleto; es solo visual y no invalida el puntaje
var DEBUG_ASH = 999999;
function debugTopUpAsh() { if (debugInfAsh && state) state.ash = Math.max(state.ash, DEBUG_ASH); }
function debugNextWave() {
  if (!state || !state.running || state.over) return;
  // wipe whatever is on the field, then jump straight into the next wave
  state.enemies = [];
  state.bossBullets = [];
  state.aoes = [];
  state.beams = [];
  state.boss = null; state.bosses = []; state.finalChallenge = false; state.finalBossList = [];
  bossWrap.style.display = "none";
  state.toSpawn = 0;
  state.alive = 0;
  interPanel.style.display = "none";
  if (state.wave >= BOSS_FINAL_WAVE) startFinalChallenge(); else startWave();
}
for (const [id, fn] of [["dbg-wave", debugNextWave], ["dbg-final", debugFinalChallenge], ["dbg-ash", () => {
  debugInfAsh = !debugInfAsh;
  el("dbg-ash").classList.toggle("on", debugInfAsh);
  el("dbg-ash").setAttribute("aria-pressed", String(debugInfAsh));
  debugTopUpAsh();
  if (invOpen) renderInventory();
}], ["dbg-god", () => {
  debugGod = !debugGod;
  el("dbg-god").classList.toggle("on", debugGod);
  el("dbg-god").setAttribute("aria-pressed", String(debugGod));
}], ["dbg-goblin", () => {
  if (typeof spawnGoblinNearPlayer === "function") spawnGoblinNearPlayer();
}], ["dbg-level", () => {
  if (!state || !state.running || state.over) return;
  gainXp(state.player.xpNext - state.player.xp); // exactamente un nivel
  updateHud(); // tambien al estar pausado: update() no refresca el HUD
  if (invOpen) renderInventory();
}]]) {
  const b = el(id);
  b.addEventListener("mousedown", e => e.preventDefault()); // keep focus off the button so Space/E don't trigger it
  b.addEventListener("click", () => {
    if (state) state.debugUsed = true; // cualquier uso del debug invalida el guardado de puntajes de esta partida
    fn();
  });
}

el("dbg-skelhp").addEventListener("mousedown", e => e.preventDefault());
el("dbg-skelhp").addEventListener("click", () => {
  debugMinionHp = !debugMinionHp;
  el("dbg-skelhp").classList.toggle("on", debugMinionHp);
  el("dbg-skelhp").setAttribute("aria-pressed", String(debugMinionHp));
});

var debugPanel = el("debug-panel");
// Debug stays open until its explicit close button is pressed.
debugPanel.addEventListener("keydown", e => {
  // Let native menu controls use Space/Enter without triggering gameplay shortcuts.
  e.stopPropagation();
  if (e.key === "Escape" && debugPanel.open) {
    e.preventDefault();
    debugPanel.querySelector("summary").focus();
  }
});

// ---------------------------------------------------------------- Inventory UI
var invScreen = el("inv-screen");
var powerTxt = el("power-txt");
var invOpen = false;
var inventoryView = 'equipment';
function selectInventoryView(view,resetScroll=true){
  const panels={equipment:el('inventory-equipment'),stats:el('inventory-stats'),arsenal:el('skills-panel')};
  if(!panels[view])return;
  inventoryView=view;
  for(const [name,panel] of Object.entries(panels))panel.hidden=name!==view;
  invScreen.querySelectorAll('[data-inventory-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.inventoryView===view)));
  if(resetScroll)invScreen.querySelector('.inv-cols').scrollTop=0;
}

function openInventory() {
  if (!state || !state.running || state.over) return;
  if (paused) return;
  invOpen = true;
  selectInventoryView('equipment');
  invScreen.classList.remove("hidden");
  renderInventory();
}
function closeInventory() {
  invOpen = false;
  invScreen.classList.add("hidden");
  focusGameCanvas();
}
function toggleInventory() { invOpen ? closeInventory() : openInventory(); }

function itemCard(item) {
  const div = document.createElement("div");
  const tier = RARITY[item.level];
  div.className = "item";
  div.style.borderLeftColor = tier.color;
  const totalPts = itemPlus(item);
  const plusFull = totalPts >= MAX_PLUS;
  div.innerHTML =
    `<div class="item-head" style="color:${tier.color}"><span class="equipment-art" data-equipment-icon="${item.slot==='arma'?'arma-'+state.weaponId:item.slot}" aria-hidden="true"></span><span class="item-name">${item.name}</span>
      <span class='item-meta'>(${item.slotLabel} · ${tier.name} · +${totalPts}/${MAX_PLUS} · rareza ×${RARITY_MULT[item.level]})</span>
    </div>`;

  const upgradeGrid=document.createElement('div');upgradeGrid.className='item-upgrades';
  div.appendChild(upgradeGrid);
  // At full points, one rarity button spans the attribute rows on the right.
  for (const st of item.stats) {
    const meta = AFFIX[st.key];
    const row = document.createElement("div");
    row.className = "item-stat";
    row.innerHTML = `<span class="item-affixes"><span style="color:${meta.color}">${meta.fmt(statCur(item, st))} ${meta.label}</span>`
      + ` ${plusFull ? "" : `<span class='text-green'>→ ${meta.fmt(statValue(item, st, st.points + 1, item.level))}</span>`} <span class='text-muted'>(${st.points} pts)</span></span>`;
    const ptBtn = document.createElement("button");
    ptBtn.className = "mini equip";
    const pc = pointCost(item);
    ptBtn.textContent = plusFull ? "+" + MAX_PLUS : "+1 · " + pc + " cenizas";
    ptBtn.setAttribute('aria-label','Mejorar '+meta.label+' de '+item.name+' por '+pc+' cenizas');
    ptBtn.disabled = plusFull || state.ash < pc;
    ptBtn.addEventListener("click", () => upgradePoint(item.slot, st.key));
    const btns = document.createElement("span");
    btns.className = "item-btns";
    btns.appendChild(ptBtn);
    if (!plusFull) {
      const n = maxAffordablePoints(item);
      const maxBtn = document.createElement("button");
      maxBtn.className = "mini equip";
      maxBtn.textContent = n >= 1 ? "+" + n + " · " + (n * pc) + " cenizas" : "Sin cenizas";
      maxBtn.title = "Sube este stat hasta +" + MAX_PLUS + " (listo para subir de rareza) o hasta donde alcancen las cenizas";
      maxBtn.disabled = n < 1;
      maxBtn.addEventListener("click", () => upgradeMax(item.slot, st.key));
      btns.appendChild(maxBtn);
    }
    if(!plusFull)row.appendChild(btns);
    upgradeGrid.appendChild(row);
  }

  const actions = document.createElement("div");
  actions.className = "item-actions";
  const btn = document.createElement("button");
  btn.className = "mini equip rarity-upgrade";
  if (item.level >= MAX_LEVEL) { btn.textContent = "Rareza máxima"; btn.disabled = true; }
  else if (!plusFull) { btn.textContent = "Rareza → " + RARITY[item.level + 1].name + " (requiere +" + MAX_PLUS + ")"; btn.disabled = true; }
  else {
    const cost = rarityCost(item.level);
    btn.textContent = "Mejorar a " + RARITY[item.level + 1].name + " · " + cost + " cenizas";
    btn.disabled = state.ash < cost;
    btn.addEventListener("click", () => upgradeItem(item.slot));
  }
  if(plusFull){
    upgradeGrid.classList.add('rarity-ready');
    actions.style.gridRow='1 / span '+item.stats.length;
    actions.appendChild(btn);upgradeGrid.appendChild(actions);
  }
  return div;
}

// Stats panel: splits each stat into what comes from level (base) and from equipment.
// Barra(s) de vida de jefe: una sola normalmente; tres apiladas en el Desafio final.
var bossMultiEl = null;
function updateBossBars() {
  const single = el("boss-name"), bar = el("boss-bar");
  if (!state.finalChallenge) {
    if (bossMultiEl) bossMultiEl.style.display = "none";
    single.style.display = bar.style.display = "";
    if (state.boss) bossFill.style.width = clamp(state.boss.hp / state.boss.maxHp * 100, 0, 100) + "%";
    return;
  }
  single.style.display = bar.style.display = "none";
  if (!bossMultiEl) { bossMultiEl = document.createElement("div"); bossMultiEl.id = "boss-multi"; bossWrap.appendChild(bossMultiEl); }
  bossMultiEl.style.display = "block";
  const list = state.finalBossList;
  if (bossMultiEl.children.length !== list.length) {
    bossMultiEl.innerHTML = "";
    for (const b of list) {
      const row = document.createElement("div"); row.className = "bm-row";
      row.innerHTML = '<div class="bm-name"></div><div class="bm-bar"><div class="bm-fill"></div></div>';
      row.firstChild.textContent = b.name;
      bossMultiEl.appendChild(row);
    }
  }
  list.forEach((b, i) => {
    const row = bossMultiEl.children[i];
    row.querySelector('.bm-name').textContent=b.name;
    row.classList.toggle("dead", b.hp <= 0);
    row.querySelector(".bm-fill").style.width = clamp(b.hp / b.maxHp * 100, 0, 100) + "%";
  });
}

function renderStatsPanel(p) {
  const f1 = v => (Math.round(v * 10) / 10).toString();
  const shots = weaponLevelRate(p, getWeapon(state.weaponId));
  const rows = [
    { label: "Daño",      color: AFFIX.dmg.color,      lvl: p.base.dmg,   eq: equipSum(p, "dmg"),      fmt: v => f1(v) },
    { label: "Vida máx",  color: AFFIX.maxHp.color,    lvl: p.base.maxHp, eq: equipSum(p, "maxHp"),    fmt: v => f1(v) },
    { label: "Velocidad", color: AFFIX.speed.color,    lvl: p.base.speed, eq: equipSum(p, "speed"),    fmt: v => f1(v) },
    { label: "Cadencia", color: AFFIX.fireRate.color, lvl: shots, eq: equipSum(p, "fireRate"), fmt: v => f1(v * 100) / 100 + " A/s", dec: 2 },
    { label: "Regen",     color: AFFIX.regen.color,    lvl: p.base.regen, eq: equipSum(p, "regen"),    fmt: v => f1(v) + "/s" },
    { label: "Cenizas",    color: AFFIX.ashBonus.color, lvl: 0,            eq: equipSum(p, "ashBonus"), fmt: v => f1(v) + "%" },
    state.weaponId === "axe"
      ? { label: "Bloqueo", color: AFFIX.block.color,    lvl: 0,            eq: equipSum(p, "block"),    fmt: v => f1(v) + "%" }
      : state.weaponId === "necro"
        ? { label: "Mando", color: AFFIX.mando.color,    lvl: 0,            eq: equipSum(p, "mando"),    fmt: v => f1(v) }
      : state.weaponId === "staff"
        ? { label: "Poder", color: AFFIX.poder.color,    lvl: 0,            eq: equipSum(p, "poder"),    fmt: v => f1(v) + "%" }
        : { label: "Crítico", color: AFFIX.crit.color,   lvl: 0,            eq: equipSum(p, "crit"),     fmt: v => f1(v) + "%" },
    { label: "Recarga",   color: AFFIX.cdr.color,      lvl: 0,            eq: equipSum(p, "cdr"),      fmt: v => f1(v) + "%" },
  ];
  const fmtV = (r, v) => r.dec ? (Math.round(v * 100) / 100) + " A/s" : r.fmt(v);
  el("stats-panel").innerHTML = rows.map(r => {
    const raw = r.lvl + r.eq;
    const total = r.cap ? Math.min(raw, r.cap) : raw;
    const capped = r.cap && raw > r.cap;
    const lp = total > 0 ? Math.round(r.lvl / total * 100) : 0;
    const ep = total > 0 ? 100 - lp : 0;
    return `<div class="stat-row">
      <div class="sr-head"><span style="color:${r.color}">${r.label}</span><span>${fmtV(r, total)}${capped ? " (tope)" : ""}</span></div>
      <div class="sr-bar"><div class="sr-lvl" style="width:${lp}%"></div><div class="sr-eq" style="width:${ep}%"></div></div>
      <div class="sr-detail"><span><b class="l">Nivel ${fmtV(r, r.lvl)}</b> (${lp}%)</span><span><b class="e">Equipo +${fmtV(r, r.eq)}</b> (${ep}%)</span></div>
    </div>`;
  }).join("");
}

// Cuadros de habilidades del inventario: uno por habilidad del heroe, con lo que hace y sus valores actuales.
function skillBoxes(p) {
  const f1 = v => (Math.round(v * 10) / 10).toString();
  const f2 = v => (Math.round(v * 100) / 100).toString();
  const weapon = getWeapon(state.weaponId);
  const d = p.dmg;
  const rate = weaponLevelRate(p, weapon) + equipSum(p, "fireRate");
  const cd = i => f1(weapon.skills[i].cooldown / (1 + (p.cdr || 0))) + " s";
  const pc = k => f1(d * k);
  const rateTag = f2(rate) + " A/s";
  switch (state.weaponId) {
    case "bow": return [
      { tag: rateTag, lines: [`Dispara una flecha recta hacia donde apuntas. Daño: <b>${f1(d * weapon.basicDamageMultiplier)}</b> (175 % del Daño) a un solo enemigo. Alcance ≈ ${baldosas(560)}.` + (p.crit > 0 ? ` Crítico: <b>${f1(p.crit * 100)} %</b>.` : "")] },
      { tag: cd(1), lines: [`Abanico de <b>7 flechas</b> (≈ 52°). Cada una hace <b>${pc(0.75)}</b> (75 % del Daño), atraviesa al primer enemigo y se detiene en el segundo.`] },
      { tag: cd(2), lines: [`Flecha gigante que atraviesa a <b>todos</b> los enemigos de su camino. Daño: <b>${f1(d * 6 + 60)}</b> (600 % del Daño + 60).`] },
    ];
    case "staff": {
      const n = salvoOrbCount(p.poder || 0), r = meteorRadius(p.poder || 0);
      return [
        { tag: rateTag, lines: [`Orbe arcano guiado: gira hacia el enemigo con menos orbes encima. Daño: <b>${f1(d)}</b> (100 % del Daño) a un solo enemigo.`] },
        { tag: cd(1), lines: [`Salva de <b>${n} orbes</b> en abanico. Cada uno hace <b>${pc(0.75)}</b> (75 %) y explota en ${baldosas(46)} haciendo <b>${pc(0.35)}</b> (35 %) extra. Cada 10 % de Poder añade un orbe (círculo completo con ${SALVO_MAX_ORBS}).`] },
        { tag: cd(2), lines: [`Marca un círculo de <b>${baldosas(r)}</b> de radio (entre ${balNum(METEOR_MIN_RANGE)} y ${baldosas(METEOR_MAX_RANGE)} hacia tu mira) y deja caer un meteorito. Daño: <b>×${METEOR_MULT_CENTER}</b> en el centro (${f1(d * METEOR_MULT_CENTER)}) bajando a <b>×${METEOR_MULT_EDGE}</b> en el borde (${f1(d * METEOR_MULT_EDGE)}). Empuja ligeramente a los enemigos hacia el centro.`] },
      ];
    }
    case "axe": {
      const arc = axeSweepArc(d), range = axeSweepRange(d);
      const arcTxt = arc >= Math.PI * 2 - 0.001 ? "360°" : Math.round(arc * 180 / Math.PI) + "°";
      const R = SEISMIC_RINGS;
      return [
        { tag: rateTag, lines: [`Barrido frontal de <b>${arcTxt}</b> y <b>${baldosas(range)}</b> de radio. Daño: <b>${f1(d)}</b> (100 % del Daño) a cada enemigo que toca, una vez por barrido. La dirección se fija al atacar. El arco crece con el Daño hasta 160°.`] },
        { tag: cd(1), lines: [`Lanza <b>3 hachas</b> que atraviesan: dos de ${baldosas(50)} (${baldosas(250)} de recorrido) y una de ${baldosas(100)} (${baldosas(375)}). Cada impacto hace <b>${pc(0.25)}</b> (25 %) y causa sangrado: <b>${pc(BLEED_TICK_RATIO)}</b> cada ${BLEED_TICK_INTERVAL} s durante ${BLEED_TICK_INTERVAL * BLEED_TICKS} s.`] },
        { tag: cd(2), lines: [`Levanta el hacha y golpea el suelo tras <b>0,24 s</b>. Onda de <b>${baldosas(SEISMIC_RADIUS)}</b> de radio en tres anillos: <b>×${R[0].mult}</b> (${f1(d * R[0].mult)}) en el interior, <b>×${R[1].mult}</b> (${f1(d * R[1].mult)}) en el central y <b>×${R[2].mult}</b> (${f1(d * R[2].mult)}) en el exterior.`] },
      ];
    }
    case "necro": {
      const mpct = Math.round(NECRO_MINION_DAMAGE_RATIO * 100);
      return [
        { tag: rateTag, lines: [`Barrido de guadaña de <b>${Math.round(NECRO_SWEEP_ARC * 180 / Math.PI)}°</b> entre <b>${balNum(NECRO_SWEEP_INNER)}</b> y <b>${baldosas(NECRO_SWEEP_INNER + NECRO_SWEEP_LENGTH)}</b> de ti. Daño: <b>${f1(d * NECRO_SWEEP_DMG_MULT)}</b> (${NECRO_SWEEP_DMG_MULT * 100} % del Daño) a cada enemigo del arco, una vez por barrido.`] },
        { tag: cd(1), lines: [
          `Invoca <b>${NECRO_HUESTE_COUNT} esqueletos arqueros</b> que duran hasta que los destruyan. Cada flecha hace <b>${pc(NECRO_MINION_DAMAGE_RATIO)}</b> (${mpct} % del Daño), alcanza ${baldosas(NECRO_MINION_RANGE)} y atraviesa los obstáculos. Vida: <b>${Math.round(p.maxHp * NECRO_HUESTE_HP_RATIO)}</b> (${Math.round(NECRO_HUESTE_HP_RATIO * 100)} % de tu vida máxima). Máximo de esqueletos (Mando): <b>${necroMinionCap()}</b>.`,
          `Además, cada ${NECRO_KILLS_PER_SKELETON} bajas se levanta un esqueleto cuerpo a cuerpo con la vida del enemigo caído: hace <b>${pc(NECRO_MINION_DAMAGE_RATIO)}</b> por golpe, uno cada ${f2(necroMinionAttackCd())} s. Duran <b>${f1(necroMinionLife())} s</b> (${NECRO_MINION_LIFE} s base + ${NECRO_MINION_LIFE_PER_MANDO} s por punto de Mando).`,
          `Si la cuenta supera el límite, los esqueletos de más no aparecen en el mapa: pasan a una reserva (la cuenta sube por encima del límite) y encienden una luz verde. Cuando muere un esqueleto del mapa, entra el siguiente de la reserva y la cuenta baja 1. La luz verde dura mientras la cuenta esté por encima del límite y mínimo ${NECRO_OVER_MIN} s: tus esqueletos tienen <b>×${NECRO_OVER_HP_MULT} de vida</b>.`] },
        { tag: "Pasiva", lines: [`Aura de <b>${baldosas(NECRO_AURA_RADIUS)}</b> de radio. Cada enemigo dentro recibe una carga de veneno; cada <b>${f2(necroPoisonInterval())} s</b> sufre <b>${pc(NECRO_POISON_RATIO)}</b> por carga (${Math.round(NECRO_POISON_RATIO * 100)} % del Daño) y gana otra carga si sigue dentro (pierde una si salió). El intervalo se acorta con la Recarga. Las bajas por veneno también levantan esqueletos.`] },
      ];
    }
  }
  return [];
}

function renderSkillsPanel(p) {
  const weapon = getWeapon(state.weaponId);
  const kinds = ["Básica", "Intermedia", "Definitiva"];
  el("skills-panel").innerHTML = '<div class="inv-sub">Tu arsenal</div>'+skillBoxes(p).map((b, i) => {
    const sk = weapon.skills[i];
    const kind = sk.passive ? "" : kinds[i] + " · ";
    return `<div class="skill-box" style="border-left-color:${weapon.color}">
      <div class="sk-head"><span class="ability-art" data-icon="${state.weaponId}-${i}" aria-hidden="true"></span><div class="sk-title"><span style="color:${weapon.color}">${sk.name}</span><span class="sk-tag">${kind}${b.tag}</span></div></div>
      ${b.lines.map(l => `<div class="sk-desc">${l}</div>`).join("")}
    </div>`;
  }).join("");
}

// El arsenal forma parte de la grilla del inventario; CSS adapta las columnas.
function placeSkillsPanel() {
  const panel = el("skills-panel"), sub = el("skills-sub");
  const columns=invScreen.querySelector('.inv-cols');
  if(panel.parentNode!==columns)columns.prepend(panel);
  panel.classList.remove('sk-float');panel.removeAttribute('style');sub.hidden=true;
  selectInventoryView(inventoryView,false);
}
window.addEventListener("resize", () => {
  if (typeof invOpen !== "undefined" && invOpen && state) { placeSkillsPanel(); }
});

function renderInventory() {
  if (!state) return;
  debugTopUpAsh();
  const p = state.player;
  renderStatsPanel(p);
  renderSkillsPanel(p);
  placeSkillsPanel();
  el("inv-power").textContent = "Cenizas · " + state.ash.toLocaleString('es')
    + "  ·  Oleada " + (state.finalChallenge ? "FINAL" : state.wave);
  const equipList = el("equip-list");
  equipList.innerHTML = "";
  for (const slot of SLOTS) {
    const it = p.equipped[slot.key];
    if (it) equipList.appendChild(itemCard(it));
  }
}

el("inv-btn").addEventListener("click", toggleInventory);
el("inv-close").addEventListener("click", closeInventory);
invScreen.querySelectorAll('[data-inventory-view]').forEach(button=>button.addEventListener('click',()=>selectInventoryView(button.dataset.inventoryView)));

function updateHud() {
  debugTopUpAsh();
  const souls = el("necro-souls");
  souls.hidden = state.weaponId !== "necro";
  if (!souls.hidden) {
    const cnt = necroMinionCount(), cap = necroMinionCap();
    el("necro-fill").style.width = clamp(cnt / cap * 100, 0, 100) + "%";
    el("necro-txt").textContent = cnt + "/" + cap;
    souls.classList.toggle("over", !!state.necroBuffed);   // luz verde
  }
  const p = state.player;
  const hpPct = clamp(p.hp / p.maxHp * 100, 0, 100);
  hpFill.style.height = hpPct + "%"; // el orbe se vacia de arriba hacia abajo, como en Diablo
  hpOrb.classList.toggle("low", hpPct < 25);
  hpTxt.textContent = Math.max(0, Math.round(p.hp)) + " / " + Math.round(p.maxHp);
  xpFill.style.width = clamp(p.xp / p.xpNext * 100, 0, 100) + "%";
  xpTxt.textContent = Math.round(p.xp) + " / " + p.xpNext;

  // ability cooldown overlays (curtain shrinks to 0% when ready)
  for (let i = 0; i < 3; i++) {
    const passive=getWeapon(state.weaponId).skills[i].passive,remaining=Math.max(0,p.skillCd[i]||0),ready=passive||remaining<=0;
    skillCdEls[i].style.height = (ready ? 0 : clamp(remaining / Math.max(.001,weaponSkillCooldown(p, i)),0,1) * 100) + "%";
    const status=passive?'Pasiva':ready?'Lista':remaining.toFixed(1)+' s';
    if(skillStateEls[i].textContent!==status){skillStateEls[i].textContent=status;skillEls[i].setAttribute('aria-label',skillNameEls[i].textContent+' · '+status);}
    skillEls[i].classList.toggle("ready", ready);
  }

  updateBossBars();

  levelTxt.textContent = p.level;
  el("dbg-level").textContent = "+ Nivel · " + p.level;
  ashTxt.textContent = state.ash;
  waveTxt.textContent = state.finalChallenge ? "FINAL" : state.wave + " / " + BOSS_FINAL_WAVE;
  killsTxt.textContent = state.kills;
  lootTxt.textContent = state.lootCount;
  powerTxt.textContent = p.power;
  el('damage-txt').textContent = Math.round(p.dmg * 10) / 10;

  tideTimer.hidden = !state.stagePortal && state.phase !== "intermission";
  if (state.stagePortal) {
    tideTimer.textContent = "ETAPA COMPLETADA";
    tideTimer.classList.remove("low");
    waveProgress.textContent = isNearStagePortal() ? "Pulsa E o Enter para cruzar" : "Acércate al portal para continuar";
  } else if (state.phase === "intermission") {
    tideTimer.textContent = "PAUSA";
    tideTimer.classList.add("low");
    waveProgress.textContent = "Pulsa Continuar";
  } else {
    tideTimer.textContent = "OLEADA " + state.wave;
    tideTimer.classList.remove("low");
    const cleared = state.waveQuota - state.toSpawn - state.alive;
    waveProgress.textContent = state.finalChallenge ? "Desafío final" + (state.bosses.length ? "  " + "👹".repeat(state.bosses.length) : "") : clamp(cleared, 0, state.waveQuota) + " / " + state.waveQuota + (state.bosses.length ? "  " + "👹".repeat(state.bosses.length) : "");
  }
}

// ---------------------------------------------------------------- Game flow
var menuScreen = el("menu-screen");
var overScreen = el("over-screen");
var pauseScreen = el("pause-screen");

// ---------------------------------------------------------------- Scoreboard (localStorage)
var SCORE_KEY = "mareasInfernales2PrototypeScores";
var MAX_SCORES = 10;

function loadScores() {
  try {
    const raw = localStorage.getItem(SCORE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function saveScores(list) {
  try { localStorage.setItem(SCORE_KEY, JSON.stringify(list)); } catch (e) {}
}
// Dificultad de una entrada del ranking. Las partidas anteriores a las dificultades no la traen: eran la original (Difícil).
function scoreDiff(s) { return (s && s.difficulty && DIFFICULTIES[s.difficulty]) ? s.difficulty : "hard"; }
function diffLabel(id) { return (DIFFICULTIES[id] || DIFFICULTIES.hard).name; }
// Mejor puntuacion local: de una dificultad (diff = "easy" | "normal" | "hard") o, sin argumento, la mejor de todas.
function bestScore(diff) {
  const s = loadScores().filter(x => !diff || scoreDiff(x) === diff);
  return s.length ? Math.max.apply(null, s.map(x => x.score || 0)) : 0;
}
// Las puntuaciones se guardan exclusivamente en este navegador.
// Clase jugada, segun el arma elegida (bow / staff / axe / necro).
var CLASS_LABELS = { bow: "🏹 Arquero", staff: "🪄 Mago", axe: "🪓 Bárbaro", necro: "💀 Nigromante" };

// Add a run to the board. Returns the saved entry (so we can highlight it).
function addScore(entry) {
  const list = loadScores();
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  // se conservan los MAX_SCORES mejores de CADA dificultad (si no, las partidas en Dificil desplazarian a las de Facil)
  const counts = {};
  const kept = list.filter(s => { const d = scoreDiff(s); counts[d] = (counts[d] || 0) + 1; return counts[d] <= MAX_SCORES; });
  saveScores(kept);
  return entry;
}
var scoresDiff = "normal"; // dificultad inicial del ranking seleccionado
function renderScores(highlightId) {
  const isGlobal = scoresMode === "global";
  const list = isGlobal ? (globalScores || []) : loadScores().filter(s => scoreDiff(s) === scoresDiff);
  document.querySelectorAll("[data-sdiff]").forEach(b => {b.classList.toggle("active", b.dataset.sdiff === scoresDiff);b.setAttribute('aria-pressed',String(b.dataset.sdiff===scoresDiff));});
  const st = el("scores-status");
  if (st) st.textContent = !isGlobal ? "💾 Solo este dispositivo"
    : globalLoading ? "⏳ Cargando ranking global…"
    : globalScoresError ? "⚠️ No se pudo cargar el ranking global. Puedes reintentar."
    : "🌐 Ranking global";
  for (const mode of ["global", "local"]) {
    const button = el("scores-tab-" + mode), active = scoresMode === mode;
    button.classList.toggle("btn-sec", !active);
    button.setAttribute("aria-pressed", String(active));
  }
  el("btn-clear-scores").hidden = isGlobal;
  el("scores-retry").hidden = !isGlobal || !globalScoresError || globalLoading;
  const table = el("scores-table");
  table.innerHTML = "";
  if (list.length === 0) {
    const e = document.createElement("div");
    e.className = "scores-empty";
    e.textContent = isGlobal ? (globalLoading ? "Buscando puntuaciones…"
      : globalScoresError ? "El ranking local sigue disponible."
      : "Todavía no hay puntuaciones globales en esta dificultad.")
      : "Aún no hay puntuaciones. ¡Sé el primero en caer con honor!";
    table.appendChild(e);
    return;
  }
  const medals = ["🥇", "🥈", "🥉"];
  list.forEach((s, i) => {
    const row = document.createElement("div");
    row.className = "score-row" + (i < 3 ? " top" : "") + (s.id && s.id === highlightId ? " me" : "");
    const rank = i < 3 ? medals[i] : (i + 1);
    const date = s.date ? new Date(s.date).toLocaleDateString() : "";
    row.innerHTML =
      `<div class="rank">${rank}</div>
       <div class="nm">${escapeHtml(s.name || "Anónimo")}</div>
       <div class="sc">${(s.score || 0).toLocaleString()}</div>
       <div class="meta">${diffLabel(scoreDiff(s))} · ${CLASS_LABELS[s.weapon] ? CLASS_LABELS[s.weapon] + " · " : ""}Nv ${s.level || 1} · Oleada ${s.wave || 0} · ${s.kills || 0} bajas · ${(s.ash || 0).toLocaleString()} cenizas · ${s.bosses != null ? s.bosses : (s.boss ? 1 : 0)} jefes · ${s.victory ? "🏆 Victoria" : "💀 Derrota"} · ${date}</div>`;
    table.appendChild(row);
  });
}
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// the stats of the most recent finished run, awaiting a name to be saved
var pendingRun = null;

// ---------------------------------------------------------------- Menu navigation
var menuViews = { home: el("menu-home"), weapons: el("menu-weapons"), howto: el("menu-howto"), scores: el("menu-scores") };
function showMenuView(name) {
  for (const k in menuViews) menuViews[k].classList.toggle("hidden", k !== name);
  menuScreen.scrollTop = 0;
  menuScreen.querySelector(".menu-card").scrollTop = 0;
  if (name === "scores") { scoresDiff = selectedDifficulty; openScoresTab(scoresMode); } // abre en la ultima dificultad elegida/jugada
  if (name === "home") el("menu-best").textContent = bestScore().toLocaleString();
  const heading=menuViews[name]?.querySelector('h2')||menuScreen.querySelector('h1');
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
}
function openMenu() {
  document.body.classList.add("in-menu");
  state.running = false;
  closeInventory();
  overScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  bossWrap.style.display = "none";
  interPanel.style.display = "none";
  menuScreen.classList.remove("hidden");
  showMenuView("home");
}

// ---------------------------------------------------------------- Pause
var paused = false;
var debugToolsPaused = false;
function pauseGame() {
  if (!state.running || state.over || invOpen) return;
  paused = true;
  pauseScreen.classList.remove("hidden");
}
function resumeGame() {
  paused = false;
  pauseScreen.classList.add("hidden");
}

// ---------------------------------------------------------------- Start / end
function startGame(weaponId) {
  if (!window.Marea3D || !Marea3D.ready) return;
  debugInfAsh = false; debugGod = false;
  el("dbg-ash").setAttribute("aria-pressed", "false");
  el("dbg-god").setAttribute("aria-pressed", "false");
  el("dbg-ash").classList.remove("on"); el("dbg-god").classList.remove("on");
  debugPanel.open = debugToolsPaused;
  pendingRun = null; // una partida anterior sin guardar se descarta
  Sound.resume(); // unlock audio on user gesture
  if (typeof weaponId === "string") selectedWeaponId = getWeapon(weaponId).id;
  state = newState(selectedWeaponId);
  { const d = document.getElementById("dps-txt"); if (d) d.textContent = "0"; }
  state.debugUsed = !!(debugInfAsh || debugGod);
  updateWeaponHud(state.weaponId);
  recalcStats(state.player); // initialize effective stats
  closeInventory();
  resumeGame();
  spawnObstacles();
  cam.x = clamp(state.player.x - VW / 2, 0, Math.max(0, WORLD.w - VW));
  cam.y = clamp(state.player.y - VH / 2, 0, Math.max(0, WORLD.h - VH));
  if (WORLD.w < VW) cam.x = (WORLD.w - VW) / 2;
  if (WORLD.h < VH) cam.y = (WORLD.h - VH) / 2;
  state.running = true;
  state.over = false;
  clearKeyboardInput();
  focusGameCanvas();
  menuScreen.classList.add("hidden");
  document.body.classList.remove("in-menu");
  overScreen.classList.add("hidden");
  pauseScreen.classList.add("hidden");
  bossWrap.style.display = "none";
  interPanel.style.display = "none";
  warningEl.classList.remove("show");
  lootFeed.innerHTML = "";
  startWave(); // begin wave 1
  updateHud();
}

// Resumen de dano por ataque en la pantalla final: cantidad y barra con el porcentaje del total.
function renderDmgBreakdown() {
  const box = el("dmg-breakdown");
  const weapon = getWeapon(state.weaponId);
  const stats = state.dmgStats || [0, 0, 0];
  const total = stats[0] + stats[1] + stats[2];
  box.innerHTML = `<div class="dmg-title">Daño por ataque <span>${Math.round(total).toLocaleString()} en total</span></div>` +
    weapon.skills.map((sk, i) => {
      const pct = total > 0 ? stats[i] / total * 100 : 0;
      return `<div class="dmg-row">
        <div class="dmg-head"><span class="dmg-skill"><span class="ability-art" data-icon="${state.weaponId}-${i}" aria-hidden="true"></span>${escapeHtml(sk.name)}</span><span>${Math.round(stats[i]).toLocaleString()} · ${pct.toFixed(1)}%</span></div>
        <div class="dmg-bar"><div class="dmg-fill" style="width:${pct}%;background:${weapon.color}"></div></div>
      </div>`;
    }).join("") + renderRangeDps();
}

// DPS promedio por tramo de oleadas: dano real del tramo / segundos de combate del tramo (los intermedios no cuentan).
function renderRangeDps() {
  const rows = [];
  (state.dpsRanges || []).forEach((r, i) => {
    if (!r || r.time < 0.5) return;
    const from = i * DPS_RANGE_WAVES + 1, to = (i + 1) * DPS_RANGE_WAVES;
    const dps = Math.round(r.dmg / r.time);
    rows.push(`<div class="dps-row"><span>Oleadas ${from}–${to}</span><span><b>${dps.toLocaleString("es")}</b> DPS</span></div>`);
  });
  if (!rows.length) return "";
  return `<div class="dmg-title dps-title">DPS promedio por tramo <span>daño ÷ tiempo de combate</span></div>` + rows.join("");
}

function endGame(victory) {
  if (state.over) return;
  victory = victory === true;
  state.running = false;
  state.over = true;
  paused = false;
  pauseScreen.classList.add("hidden");
  const p = state.player;
  // score rewards waves reached, levels, bosses felled and ash collected (held + spent)
  const finalScore = state.score + state.wave * 150 + p.level * 100 + ashTotal() * ASH_SCORE_MULT + state.bossesDown * 1500 + (victory ? 10000 : 0);
  bossWrap.style.display = "none";
  interPanel.style.display = "none";
  el("over-title").textContent = victory ? "🏆 ¡Victoria!" : "Has caído";
  el("over-sub").textContent = victory
    ? "¡Superaste el Desafío final! Los tres jefes han caído y el infierno vuelve a la calma. Escribe tu nombre para entrar en el registro de puntuaciones:"
    : "La marea te ha consumido. Esto es lo que lograste:";
  el("final-level").textContent = p.level;
  el("final-wave").textContent = state.wave;
  el("final-kills").textContent = state.kills;
  el("final-loot").textContent = state.lootCount;
  el("final-ash").textContent = ashTotal().toLocaleString() + " (+" + (ashTotal() * ASH_SCORE_MULT).toLocaleString() + " pts)";
  el("final-score").textContent = finalScore.toLocaleString();
  renderDmgBreakdown();

  // stash this run so the player can name & save it
  pendingRun = {
    score: finalScore, level: p.level, wave: state.wave,
    kills: state.kills, ash: ashTotal(),
    weapon: state.weaponId, bosses: state.bossesDown, boss: state.bossesDown > 0, victory, date: Date.now(),
    difficulty: state.difficulty || "hard",
  };

  if (state.debugUsed) pendingRun = null; // debug runs never reach local/global rankings

  const runDiff = state.difficulty || "hard";
  const prevBest = bestScore(runDiff); // el record se compara dentro de la misma dificultad
  el("best-score").textContent = state.debugUsed
    ? "Debug usado: esta partida no se guarda"
    : finalScore > prevBest && prevBest > 0
    ? "🏆 ¡Nuevo récord en " + diffLabel(runDiff) + "! " + finalScore.toLocaleString()
    : "Mejor puntuación (" + diffLabel(runDiff) + "): " + Math.max(prevBest, finalScore).toLocaleString();

  // reset the save row
  const nameRow = el("name-row");
  nameRow.style.display = state.debugUsed ? "none" : "flex";
  const input = el("name-input");
  input.value = "";
  input.disabled = false;
  el("save-score-btn").disabled = false;
  el("save-score-btn").textContent = "Guardar";

  overScreen.classList.remove("hidden");
  if (victory && typeof startFireworks === "function") startFireworks();
  setTimeout(() => { try { input.focus(); } catch (e) {} }, 50);
}

function saveCurrentScore() {
  if (!pendingRun) return;
  const input = el("name-input");
  const name = (input.value || "").trim().slice(0, 14) || "Anónimo";
  const entry = addScore(Object.assign({ id: "r" + Date.now() + Math.random().toString(36).slice(2, 6), name }, pendingRun));
  pendingRun.saved = entry.id;
  pendingRun = null;
  input.disabled = true;
  const btn = el("save-score-btn");
  btn.disabled = true;
  btn.textContent = "✓ Guardado";
  el("name-row").style.display = "none";
  Sound.chest();
}

// ---- menu buttons
el("btn-play").addEventListener("click", () => showMenuView("weapons"));
// selector de dificultad (vista de armas): por defecto Normal
function setDifficulty(id) {
  // This selector initializes before enemigos.js defines DIFFICULTIES.
  // Validate the stable IDs without replacing Normal during script loading.
  if (!["easy", "normal", "hard"].includes(id)) id = "normal";
  selectedDifficulty = id;
  document.querySelectorAll("[data-diff]").forEach(b => {b.classList.toggle("active", b.dataset.diff === id);b.setAttribute('aria-pressed',String(b.dataset.diff===id));});
}
document.querySelectorAll("[data-diff]").forEach(b => b.addEventListener("click", () => setDifficulty(b.dataset.diff)));
setDifficulty(selectedDifficulty);
document.querySelectorAll("[data-weapon]").forEach(button => {
  button.addEventListener("click", () => startGame(button.dataset.weapon));
});
el("btn-how").addEventListener("click", () => showMenuView("howto"));
el("btn-scores").addEventListener("click", () => showMenuView("scores"));
el("scores-tab-local").addEventListener("click", () => openScoresTab("local"));
document.querySelectorAll("[data-sdiff]").forEach(b => b.addEventListener("click", () => {
  scoresDiff = DIFFICULTIES[b.dataset.sdiff] ? b.dataset.sdiff : "hard";
  openScoresTab(scoresMode);
}));
document.querySelectorAll("[data-back]").forEach(b => b.addEventListener("click", () => showMenuView("home")));
el("btn-clear-scores").addEventListener("click", () => {
  if (scoresMode !== "local") return;
  saveScores([]);
  renderScores();
});

// ---- pause buttons
el("btn-resume").addEventListener("click", resumeGame);
el("btn-pause-restart").addEventListener("click", () => startGame("axe"));
el("btn-pause-menu").addEventListener("click", () => { endGameToMenu(); });

// leaving to the menu mid-run: la partida se descarta, no se guarda ningun puntaje
function endGameToMenu() {
  if (state.running && !state.over) {
    state.running = false;
    state.over = true;
    pendingRun = null;
  }
  openMenu();
}

// ---- game over buttons
el("restart-btn").addEventListener("click", startGame);
el("over-scores-btn").addEventListener("click", () => {
  document.body.classList.add("in-menu");
  // el puntaje solo se guarda si el jugador pulsa "Guardar"; aqui la partida sin guardar se descarta
  pendingRun = null;
  overScreen.classList.add("hidden");
  menuScreen.classList.remove("hidden");
  showMenuView("scores");
});
el("over-menu-btn").addEventListener("click", () => {
  pendingRun = null; // sin guardar: se descarta
  openMenu();
});
el("save-score-btn").addEventListener("click", saveCurrentScore);
el("name-input").addEventListener("keydown", e => {
  if (e.key === "Enter") { e.preventDefault(); saveCurrentScore(); }
});

// initialize best score on the menu at load
el("menu-best").textContent = bestScore().toLocaleString();

// ---------------------------------------------------------------- Loop
var last = performance.now(), nextPresentation = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if(document.hidden){last=now;nextPresentation=0;Music.setPlaying(false);return;}
  const active=state&&state.running&&!state.over&&!paused&&!invOpen&&!debugToolsPaused;
  const interval=1000/(active?60:20);
  if(now+.1<nextPresentation)return;
  nextPresentation=(now-nextPresentation>interval?now:nextPresentation)+interval;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05; // clamp big frame gaps
  const inMenu = !menuScreen.classList.contains("hidden");
  if (inMenu) Music.selectMenu();
  else if (state) Music.selectForWave(state.wave, state.finalChallenge);
  Music.setPlaying(!document.hidden && !debugToolsPaused && (inMenu || !!(state && state.running && !state.over && !paused)));
  updateStagePortalPrompt();
  if (state && state.running) {
    if (!invOpen && !paused && !debugToolsPaused) update(dt);
    draw();
  } else if(window.Marea3D?.ready) draw();
}
