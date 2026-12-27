"use strict";
/*
 * Marea Infernal - personajes.js (jugador / personaje)
 * Estado y acciones del heroe: apuntado y proyectiles (spawnArrow),
 * habilidades (useSkill), progresion / subida de nivel (gainXp), esquive/dash
 * (tryDash). El dibujo y la animacion pertenecen a los modulos 3D.
 * Depende de simbolos globales definidos en mecanica.js (var/function).
 */

// Tajo frontal: 120 grados iniciales y hasta 160 al mejorar el dano.
// El golpe recorre el frente en la direccion fijada al comenzar el ataque.
var AXE_CONE_HALF_ANGLE = Math.PI / 3;
var AXE_SWEEP_MAX_ARC = Math.PI * 160 / 180;
var AXE_SWEEP_FULL_DMG = 100;      // dano con el que alcanza la apertura frontal maxima
var AXE_SWEEP_BASE_RANGE = 112;    // radio inicial del barrido (px)
var AXE_SWEEP_MAX_DMG = 380;       // <<< BALANCE: Dano maximo; con este Dano el radio llega a AXE_SWEEP_MAX_RANGE y ya no crece mas
var AXE_SWEEP_MAX_RANGE = 200;     // radio maximo del barrido frontal (px)
var AXE_SWEEP_TIME = 0.28;         // tiempo del movimiento del filo
var AXE_SWEEP_FADE = 0.15;         // desvanecimiento visual, sin nuevos impactos
// Dano con el que el Barbaro EMPIEZA la partida = Dano base del personaje + Dano base de la pieza Arma equipada
// (30 + 8 = 38). Con ese dano el barrido mide 120 grados.
function axeSweepStartDmg() {
  const w = getWeapon("axe");
  const st = (w.weaponStats || []).find(x => x.key === "dmg");
  return (w.baseDmg || 0) + (st ? st.base : 0);
}
// Opacidad del area del barrido segun la Cadencia: a mas ataques por segundo hay mas barridos superpuestos, asi que cada
// uno se ve mas transparente. 1 (opaco) con la cadencia inicial del Barbaro y AXE_SWEEP_MIN_OPACITY con AXE_MAX_RATE A/s.
var AXE_MAX_RATE = 25;             // <<< Cadencia maxima (A/s) de referencia
var AXE_SWEEP_MIN_OPACITY = 0.1;   // <<< BALANCE: fraccion de opacidad que queda a AXE_MAX_RATE A/s
function axeSweepOpacity() {
  const p = state.player, base = getWeapon("axe").baseRate || 1.6;
  const rate = 1 / weaponSkillCooldown(p, 0);                 // A/s actuales (nivel + guantes)
  const k = clamp((rate - base) / (AXE_MAX_RATE - base), 0, 1);
  return 1 - k * (1 - AXE_SWEEP_MIN_OPACITY);
}

// Arco (rad) del barrido segun el Dano actual.
function axeSweepArc(dmg) {
  const base = AXE_CONE_HALF_ANGLE * 2, full = AXE_SWEEP_MAX_ARC;
  const start = axeSweepStartDmg();
  if (AXE_SWEEP_FULL_DMG <= start) return full;
  const k = clamp((dmg - start) / (AXE_SWEEP_FULL_DMG - start), 0, 1);
  return base + (full - base) * k;
}
// Radio del barrido frontal: aumenta despues de alcanzar su apertura maxima.
function axeSweepRange(dmg) {
  if (AXE_SWEEP_MAX_DMG <= AXE_SWEEP_FULL_DMG) return AXE_SWEEP_MAX_RANGE;
  const k = clamp((dmg - AXE_SWEEP_FULL_DMG) / (AXE_SWEEP_MAX_DMG - AXE_SWEEP_FULL_DMG), 0, 1);
  return AXE_SWEEP_BASE_RANGE + (AXE_SWEEP_MAX_RANGE - AXE_SWEEP_BASE_RANGE) * k;
}

// Angulo de cada hacha de la Hacha arrojadiza respecto a la mira (rad); apertura total = el doble.
var AXE_THROW_ANGLE = 0.5;
// Golpe sismico: radio total y 3 anillos concentricos, cada uno de 1/3 del radio. Cada anillo
// multiplica el dano base del Barbaro: exterior x2, central x4, interior (el mas chico) x7.
// `r` = fraccion del radio total hasta donde llega el anillo (de dentro hacia fuera).
var SEISMIC_RADIUS = 195;
var SEISMIC_RINGS = [
  { r: 1 / 3, mult: 7 },
  { r: 2 / 3, mult: 4 },
  { r: 1,     mult: 2 },
];
// Sangrado de la Hacha arrojadiza: 16 ticks (cada 0,5 s) de 50 % del dano del Barbaro = 800 % en 8 s.
var BLEED_TICK_INTERVAL = 0.5;
var BLEED_TICKS = 16;
var BLEED_TICK_RATIO = 0.5;
var BLEED_REAPPLY_RATIO = 0.5; // al reaplicar sobre un objetivo que ya sangra: fraccion del sangrado restante que se inflige de golpe

// ---------------------------------------------------------------- Combat / loot
// Registro de dano por ataque (0 = basico, 1 = intermedio, 2 = definitivo) para el resumen de fin de partida.
// `dmgSkill` es el ataque al que se atribuye el dano que ocurre ahora mismo (-1 = ninguno). Se fija mientras
// se lanza una habilidad (useSkill), al golpear un proyectil (b.skill) y en el impacto del meteorito.
// Se cuenta el dano REAL: lo que sobra al rematar a un enemigo (sobreataque) no suma.
var dmgSkill = -1;
// DPS promedio por tramo de oleadas (1-10, 11-20, 21-30...): dano real hecho y segundos de combate (sin pausas ni intermedios).
var DPS_RANGE_WAVES = 10;
function rangeStat() {
  const i = Math.max(0, Math.floor((state.wave - 1) / DPS_RANGE_WAVES));
  return state.dpsRanges[i] || (state.dpsRanges[i] = { dmg: 0, time: 0 });
}
function logDamage(skill, hpBefore, dealt) {
  if (!state) return;
  const real = Math.max(0, Math.min(dealt, hpBefore));
  if (real > 0 && state.dpsLog) state.dpsLog.push({ t: state.time, d: real }); // DPS efectivo (ventana de 15 s)
  if (real > 0 && state.dpsRanges) rangeStat().dmg += real;                    // dano por tramo de oleadas (DPS promedio final)
  if (skill < 0 || !state.dmgStats) return;
  state.dmgStats[skill] += real;
}

// Multiplicador de critico (solo el Arquero tiene Critico). Cada 100 % es un critico ASEGURADO y cada critico suma +1
// al multiplicador base x1 (el super critico no suma el x2 del critico base aparte). La parte decimal es la
// probabilidad de un critico extra. Ej.: 40 % -> 40 % de x2; 100 % -> x2 siempre; 150 % -> x2 + 50 % de x3;
// 550 % -> 5 criticos asegurados = x6 + 50 % de x7; 300 % -> x4 siempre.
function critMultiplier(chance) {
  if (!(chance > 0)) return 1;
  const whole = Math.floor(chance + 1e-6);          // criticos asegurados
  const frac = Math.max(0, chance - whole);         // probabilidad de uno mas
  return 1 + whole + (frac > 1e-6 && Math.random() < frac ? 1 : 0);
}
function critMark(mult) { return mult >= 3 ? "!!" : mult > 1 ? "!" : ""; }

// Spawn a projectile heading at angle `ang`.
// opts: {dmg, r, spd, pierce, big, color, kind, splashRadius, splashDamage, homing, bleed}
// bleed = dano por tick del sangrado que el proyectil aplica a lo que golpea (0 = sin sangrado).
// attackId = identificador del lanzamiento: las hachas del MISMO ataque no se disparan el golpe instantaneo entre si.
// homing = velocidad maxima de giro (rad/s) para guiar el proyectil hacia el enemigo mas cercano.
function spawnArrow(ang, opts) {
  const p = state.player;
  const o = opts || {};
  const spd = o.spd || 620;
  const critMult = critMultiplier(p.crit); // each skill arrow rolls its own crit (x2, o super critico mayor)
  const crit = critMult > 1;
  state.bullets.push({
    x: p.x + Math.cos(ang) * p.r, y: p.y + Math.sin(ang) * p.r,
    vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
    r: o.r || 5, dmg: (o.dmg || p.dmg) * critMult, life: o.life || 0.55, crit, critMult,
    pierce: o.pierce || 0, big: !!o.big, color: o.color || null,
    kind: o.kind || "arrow", splashRadius: o.splashRadius || 0, splashDamage: o.splashDamage || 0,
    homing: o.homing || 0, target: null, bleed: o.bleed || 0, attackId: o.attackId || 0,
    skill: dmgSkill, // ataque que lo disparo (para el resumen de dano)
  });
}

// Elige blanco para un proyectil guiado: entre los enemigos (y el jefe) vivos dentro de `range`,
// el que tiene MENOS proyectiles guiados activos apuntandole; a igualdad, el mas cercano.
// Asi cada proyectil nuevo se reparte hacia un enemigo distinto en vez de amontonarse en uno.
function findHomingTarget(b, range) {
  const claims = new Map();                       // blanco -> proyectiles activos que lo persiguen
  for (const o of state.bullets) {
    if (o !== b && o.homing > 0 && o.life > 0 && o.target && o.target.hp > 0) {
      claims.set(o.target, (claims.get(o.target) || 0) + 1);
    }
  }
  let best = null, bestClaims = Infinity, bestD = Infinity;
  const consider = t => {
    if (!t || t.hp <= 0 || (b.hitSet && b.hitSet.has(t))) return;
    const d = dist2(b.x, b.y, t.x, t.y);
    if (d > range * range) return;
    const c = claims.get(t) || 0;
    if (c < bestClaims || (c === bestClaims && d < bestD)) { best = t; bestClaims = c; bestD = d; }
  };
  for (const e of state.enemies) consider(e);
  for (const bs of state.bosses) consider(bs);
  return best;
}

// Gira la velocidad del proyectil hacia su blanco (ver findHomingTarget), sin cambiar su rapidez.
// Si el blanco muere, busca otro; si no hay ninguno en rango, sigue recto.
function steerHomingBullet(b, dt) {
  let t = b.target;
  if (!t || t.hp <= 0 || (b.hitSet && b.hitSet.has(t))) t = b.target = findHomingTarget(b, 520);
  if (!t) return;
  const spd = Math.hypot(b.vx, b.vy);
  const cur = Math.atan2(b.vy, b.vx), want = Math.atan2(t.y - b.y, t.x - b.x);
  let diff = want - cur;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));            // diferencia en [-PI, PI]
  const maxStep = b.homing * dt;
  const a = cur + Math.max(-maxStep, Math.min(maxStep, diff));
  b.vx = Math.cos(a) * spd; b.vy = Math.sin(a) * spd;
}

function weaponBurst(x, y, radius, color, count) {
  const particles = count || 24;
  for (let i = 0; i < particles; i++) {
    const a = rand(0, Math.PI * 2), speed = rand(70, 260);
    state.particles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: rand(0.25, 0.65), r: rand(2, 5), color,
    });
  }
  state.shake = Math.max(state.shake, Math.min(14, radius / 14));
}

function showWeaponArea(x, y, radius, color, duration, kind, angle, range, halfAngle) {
  state.weaponEffects.push({
    kind, x, y, radius, color,
    duration, life: duration,
    angle, range, halfAngle,
  });
}

// Salva arcana: abanico de 5 orbes (separados SALVO_SPACING rad). Cada 10 % de Poder agrega un orbe,
// asi el abanico cubre mas angulo hasta cerrar un circulo completo (SALVO_MAX_ORBS orbes).
var SALVO_BASE_ORBS = 5;
var SALVO_SPACING = 0.155;
var SALVO_MAX_ORBS = Math.round(Math.PI * 2 / SALVO_SPACING); // 40
function salvoOrbCount(poder) {
  return Math.min(SALVO_MAX_ORBS, SALVO_BASE_ORBS + Math.floor(poder * 10 + 1e-6));
}

// Meteorito: dano = base * multiplicador segun la distancia al centro. x100 en el centro (d = 0) y cae de forma
// EXPONENCIAL (decaimiento rapido) hasta x2 en el borde del area, asi el dano grande queda concentrado en el
// centro. Los enemigos y jefes dentro del 1/3 central se empujan un poco hacia el centro ANTES de recibir el dano
// (el multiplicador usa la posicion en la que quedan).
var METEOR_MULT_CENTER = 100;
var METEOR_MULT_EDGE = 2;
var METEOR_DECAY_K = 4;         // rapidez de la caida: mayor = mas concentrado en el centro
var METEOR_PULL_ZONE = 1 / 3;   // fraccion del radio donde se aplica el empuje
var METEOR_PULL_STRENGTH = 0.35; // fraccion de la distancia al centro que se recorre (empuje ligero)
// Forma de la caida normalizada: 1 en el centro (frac = 0), 0 en el borde (frac = 1), decaimiento exponencial.
function meteorFalloff(frac) {
  const t = clamp(frac, 0, 1), eK = Math.exp(-METEOR_DECAY_K);
  return (Math.exp(-METEOR_DECAY_K * t) - eK) / (1 - eK);
}
function meteorMult(frac) { return METEOR_MULT_EDGE + (METEOR_MULT_CENTER - METEOR_MULT_EDGE) * meteorFalloff(frac); }
function meteorHit(x, y, radius, baseDamage) {
  const prevSkill = dmgSkill;
  dmgSkill = 2; // el meteorito es el ataque definitivo del Mago
  try { meteorHitInner(x, y, radius, baseDamage); } finally { dmgSkill = prevSkill; }
}
function meteorHitInner(x, y, radius, baseDamage) {
  const targets = [];
  for (const e of state.enemies) targets.push([e, false]);
  for (const b of state.bosses) targets.push([b, true]);
  for (const [t, isBoss] of targets) {
    if (t.hp <= 0) continue;
    let d = Math.sqrt(dist2(x, y, t.x, t.y));
    if (d > radius + t.r) continue;
    // 1) empuje ligero hacia el centro (enemigos normales y jefes), ANTES de calcular el dano
    if (d <= radius * METEOR_PULL_ZONE && d > 0) {
      const k = 1 - METEOR_PULL_STRENGTH;
      moveHostile(t,(x-t.x)*(1-k),(y-t.y)*(1-k));
      if (isBoss) {
        t.x = clamp(t.x, WALL + t.r, WORLD.w - WALL - t.r);
        t.y = clamp(t.y, WALL + t.r, WORLD.h - WALL - t.r);
      }
      d = Math.sqrt(dist2(x, y, t.x, t.y)); // posicion final tras el empuje
    }
    // 2) dano segun la posicion en la que queda el objetivo (siempre entre x100 y x2 dentro del area visible)
    const mult = meteorMult(Math.min(d, radius) / radius);
    if (isBoss) damageWeaponBoss(t, baseDamage * mult); else damageWeaponEnemy(t, baseDamage * mult);
  }
}

// Gradiente del area del Meteorito: intenso y claro en el centro (x100) y tenue en el borde (x2). Las paradas
// siguen la misma curva exponencial que meteorMult, asi lo que se ve coincide con el dano real.

// Radio del Meteorito: 145 px base, +% igual al Poder.
function meteorRadius(poder) { return 145 * (1 + poder); }

// Distancia de casteo del Meteorito: cae donde apunta la mira, limitado entre un minimo y un maximo.
// (Antes caia siempre a 320 px: minimo 160 = la mitad, maximo 640 = el doble.)
var METEOR_MIN_RANGE = 160;
var METEOR_MAX_RANGE = 500;
function castArcaneMeteor() {
  const p = state.player;
  const distance = clamp(p.aimDist != null ? p.aimDist : 320, METEOR_MIN_RANGE, METEOR_MAX_RANGE);
  state.weaponEffects.push({
    kind: "meteor",
    x: p.x + p.aimX * distance,
    y: p.y + p.aimY * distance,
    radius: meteorRadius(p.poder || 0),
    color: "#bd8cff",
    phase: "falling",
    fallDuration: 0.85,
    life: 0.85,
    impactDuration: 0.55,
    impactLife: 0,
    damage: p.dmg, // base: se multiplica x100 (centro) a x2 (borde), caida exponencial al impactar, ver meteorHit
  });
  Sound.bossdie();
}

// Barrido del Tajo: sigue al jugador y golpea una sola vez a cada objetivo cuando el filo (que gira en sentido
// horario, o sea angulo creciente en pantalla) pasa por su cuerpo.
function updateAxeSweep(effect, dt) {
  const p = state.player;
  effect.x = p.x; effect.y = p.y;
  effect.life = Math.max(0, effect.life - dt);
  const elapsed = effect.duration - effect.life - (effect.windup || 0);
  const k = clamp(elapsed / effect.sweepTime, 0, 1);
  const a0 = effect.prog, a1 = k;                          // velocidad angular constante
  effect.prog = a1;
  if (a1 <= a0) return; // la estela que se desvanece ya no puede golpear
  const s0 = a0 * effect.arc, s1 = a1 * effect.arc, TAU = Math.PI * 2;
  const prevSkill = dmgSkill;
  dmgSkill = 0; // el Tajo es el ataque basico del Barbaro
  try {
    const hits = t => {
      if (t.hp <= 0 || effect.hit.has(t)) return false;
      const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy);
      if (d > effect.range + t.r) return false;
      const inner = effect.inner || 0;                     // arco que empieza lejos del jugador (Nigromante): ignora lo que queda antes
      if (inner > 0 && d + t.r < inner) return false;
      if (inner <= 0 && d <= t.r) return true;            // el jugador esta dentro del cuerpo: lo golpea ya
      let rel = (Math.atan2(dy, dx) - effect.start) % TAU; // desplazamiento horario desde el inicio del barrido
      if (rel < 0) rel += TAU;
      const w = Math.asin(Math.min(1, t.r / d));           // semiancho angular del cuerpo
      for (let m = -1; m <= 1; m++) {
        const lo = rel + m * TAU - w, hi = rel + m * TAU + w;
        if (hi >= s0 && lo <= s1) return true;
      }
      return false;
    };
    for (const e of state.enemies.slice()) if (hits(e)) { effect.hit.add(e); damageWeaponEnemy(e, effect.damage); }
    for (const b of state.bosses.slice()) if (hits(b)) { effect.hit.add(b); damageWeaponBoss(b, effect.damage); }
  } finally { dmgSkill = prevSkill; }
  // chispas en el filo mientras gira
  if (k < 1) {
    const ang = effect.start + s1;
    for (let i = 0; i < 2; i++) {
      const rr = effect.range * rand(0.55, 1);
      state.particles.push({ x: p.x + Math.cos(ang) * rr, y: p.y + Math.sin(ang) * rr, vx: rand(-30, 30), vy: rand(-30, 30), life: rand(0.15, 0.3), r: rand(2, 4), color: effect.edgeColor || "#ff9a7a" });
    }
  }
}

function updateWeaponEffects(dt) {
  for (const effect of state.weaponEffects) {
    if(effect.kind==='axe-slam'){
      effect.life=Math.max(0,effect.life-dt);
      if(!effect.impacted){
        effect.x=state.player.x;effect.y=state.player.y;
        if(effect.duration-effect.life>=effect.impactAt){
          effect.impacted=true;
          const previousSkill=dmgSkill;dmgSkill=2;
          try{damageWeaponRings(effect.x,effect.y,effect.radius,SEISMIC_RINGS,effect.damage);}
          finally{dmgSkill=previousSkill;}
          showWeaponArea(effect.x,effect.y,effect.radius,'#ff6b16',2.2,'axe-ring');
          weaponBurst(effect.x,effect.y,effect.radius,'#ffc46b',48);
          Sound.bossdie();
        }
      }
      continue;
    }
    if (effect.kind === "axe-sweep") { updateAxeSweep(effect, dt); continue; }
    if (effect.kind !== "meteor") {
      effect.life = Math.max(0, effect.life - dt);
      continue;
    }
    if (effect.phase === "falling") {
      effect.life = Math.max(0, effect.life - dt);
      if (effect.life === 0) {
        effect.phase = "impact";
        effect.impactLife = effect.impactDuration;
        effect.life = effect.impactDuration;
        meteorHit(effect.x, effect.y, effect.radius, effect.damage);
        weaponBurst(effect.x, effect.y, effect.radius, "#bd8cff", 42);
        floatText(effect.x, effect.y - 45, "¡IMPACTO!", "#d7a5ff");
        Sound.bossdie();
      }
    } else {
      effect.impactLife = Math.max(0, effect.impactLife - dt);
      effect.life = effect.impactLife;
    }
  }
  state.weaponEffects = state.weaponEffects.filter(effect => effect.life > 0);
}

function damageWeaponEnemy(enemy, damage) {
  if (!enemy || enemy.hp <= 0) return;
  const critMult = critMultiplier(state.player.crit);
  const critical = critMult > 1;
  const dealt = damage * critMult;
  logDamage(dmgSkill, enemy.hp, dealt);
  enemy.hp -= dealt;
  enemy.flash = 0.08;
  floatText(enemy.x, enemy.y - enemy.r - 4, "-" + Math.round(dealt) + critMark(critMult), critical ? "#ff9d2e" : "#ffe08a");
  if (enemy.type === "goblin" && typeof onGoblinHit === "function") onGoblinHit(enemy);
  if (enemy.hp <= 0) killEnemy(enemy);
}

function damageWeaponBoss(boss, damage) {
  if (!boss || boss.hp <= 0) return;
  const critMult = critMultiplier(state.player.crit);
  const critical = critMult > 1;
  const dealt = damage * critMult;
  logDamage(dmgSkill, boss.hp, dealt);
  boss.hp -= dealt;
  boss.flash = 0.08;
  floatText(boss.x, boss.y - boss.r - 4, "-" + Math.round(dealt) + critMark(critMult), critical ? "#ff9d2e" : "#ffe08a");
  if (boss.hp <= 0) killBoss(boss);
}

function damageWeaponArea(x, y, radius, damage, excludedTarget) {
  for (const enemy of state.enemies) {
    if (enemy !== excludedTarget && enemy.hp > 0 &&
        dist2(x, y, enemy.x, enemy.y) <= (radius + enemy.r) ** 2) {
      damageWeaponEnemy(enemy, damage);
    }
  }
  for (const boss of state.bosses.slice()) {
    if (boss !== excludedTarget && boss.hp > 0 &&
        dist2(x, y, boss.x, boss.y) <= (radius + boss.r) ** 2) {
      damageWeaponBoss(boss, damage);
    }
  }
}

// Dano por anillos concentricos: cada enemigo recibe un solo golpe, el del anillo mas interior que
// toque su cuerpo (distancia al centro - radio del enemigo <= radio del anillo).
function damageWeaponRings(x, y, radius, rings, baseDamage) {
  const ringFor = t => {
    const d = Math.sqrt(dist2(x, y, t.x, t.y));
    if (d > radius + t.r) return null;
    for (const ring of rings) if (d - t.r <= radius * ring.r) return ring;
    return null;
  };
  for (const enemy of state.enemies.slice()) {
    if (enemy.hp <= 0) continue;
    const ring = ringFor(enemy);
    if (ring) damageWeaponEnemy(enemy, baseDamage * ring.mult);
  }
  for (const boss of state.bosses.slice()) {
    if (boss.hp <= 0) continue;
    const ring = ringFor(boss);
    if (ring) damageWeaponBoss(boss, baseDamage * ring.mult);
  }
}

// Automatic weapon kit: basic, intermediate and ultimate attacks share cooldown UI.
function useSkill(i) {
  dmgSkill = i;
  try {
    const ok=useSkillInner(i)!==false;
    if(ok&&state.weaponId==='axe'&&i>0)state.player.action={
      kind:i===1?'axe-throw':'axe-slam',startedAt:state.time,
      angle:Math.atan2(state.player.aimY,state.player.aimX),duration:i===1?.42:.72
    };
    if(ok&&state.weaponId!=='axe'){
      const p=state.player,id=state.weaponId;
      const kind=id==='bow'?['bow-shot','bow-fan','bow-power'][i]:id==='staff'?['mage-orb','mage-salvo','mage-meteor'][i]:i===1?'necro-summon':'necro-sweep';
      const duration=id==='bow'?[.24,.40,.60][i]:id==='staff'?[.32,.48,.78][i]:i===1?.65:.56;
      if(!p.action||state.time-p.action.startedAt>=p.action.duration||(p.action.skillIndex||0)<=i)
        p.action={kind,startedAt:state.time,duration,angle:Math.atan2(p.aimY,p.aimX),skillIndex:i};
      if(id==='necro'&&i===1)showWeaponArea(p.x,p.y,85,'#94f3b3',.8,'necro-summon');
    }
    return ok;
  } finally { dmgSkill = -1; }
}
function useSkillInner(i) {
  if (!state || !state.running || state.over || paused || invOpen) return false;
  const p = state.player;
  if (p.skillCd[i] > 0) return false;
  const base = Math.atan2(p.aimY, p.aimX);
  const weaponId = state.weaponId;

  if (weaponId === "bow") {
    if (i === 0) {
      spawnArrow(base, { dmg: p.dmg, spd: 700, life: 0.8, color: "#ffd84d" });
      Sound.shoot();
    } else if (i === 1) {
      const count = 7, spread = 0.9;
      for (let k = 0; k < count; k++) {
        const angle = base + (k - (count - 1) / 2) * (spread / (count - 1));
        spawnArrow(angle, { dmg: p.dmg * 0.75, spd: 640, life: 1.1, pierce: 1, color: "#ffd84d" }); // pierce 1: atraviesa al primer enemigo y se detiene en el segundo (o al alcanzar su alcance maximo)
      }
      Sound.shoot();
    } else {
      spawnArrow(base, { dmg: p.dmg * 6 + 60, r: 16, spd: 760, pierce: 999, big: true, life: 0.8, color: "#ff7a2a" });
      state.shake = Math.max(state.shake, 12);
      Sound.bossdie();
    }
  } else if (weaponId === "necro") {
    if (useNecromancerSkill(i, base) === false) return false;
  } else if (weaponId === "staff") {
    if (i === 0) {
      // Orbe guiado: sale hacia la mira y gira (hasta 6 rad/s) hacia el enemigo con menos orbes encima (a igualdad, el mas cercano).
      spawnArrow(base, { dmg: p.dmg, r: 9, spd: 430, life: 1.25, color: "#bd8cff", kind: "orb", homing: 6 });
      Sound.shoot();
    } else if (i === 1) {
      const count = salvoOrbCount(p.poder || 0);
      const full = count >= SALVO_MAX_ORBS;                       // circulo completo: reparte los orbes en 360 grados
      const step = full ? Math.PI * 2 / count : SALVO_SPACING;
      for (let k = 0; k < count; k++) {
        const angle = full ? base + k * step : base + (k - (count - 1) / 2) * step;
        spawnArrow(angle, {
          dmg: p.dmg * 0.75, r: 9, spd: 390, life: 1.35,
          color: "#d7a5ff", kind: "orb", splashRadius: 46, splashDamage: p.dmg * 0.35,
        });
      }
      Sound.levelup();
    } else {
      castArcaneMeteor();
    }
  } else {
    if (i === 0) {
      // Barrido horario: arco centrado en la mira (de base - arco/2 a base + arco/2, avanzando en sentido horario).
      // Arco y radio dependen del Dano (ver axeSweepArc / axeSweepRange). El dano se aplica mientras barre.
      const arc = axeSweepArc(p.dmg), range = axeSweepRange(p.dmg);
      const sweepTime = AXE_SWEEP_TIME;              // duracion fija
      state.weaponEffects.push({
        kind: "axe-sweep", x: p.x, y: p.y, radius: 0, color: "#ff7659",
        duration: sweepTime + AXE_SWEEP_FADE, life: sweepTime + AXE_SWEEP_FADE, sweepTime,
        start: base - arc / 2, arc, range, prog: 0, damage: p.dmg, hit: new Set(), opacity: axeSweepOpacity(),
      });
      Sound.swing();
    } else if (i === 1) {
      // Hacha arrojadiza: 2 hachas giratorias (circulos de 50 px) lanzadas en abanico a +-0,5 rad
      // de la mira, mas una hacha central del doble de tamano (100 px) que viaja 375 px (las laterales 250 px).
      // Recorren su trayecto atravesando enemigos; dano = 25 % del dano base, pero cada impacto
      // deja sangrado (50 % del dano del Barbaro cada 0,5 s durante 8 s, ver applyBleed).
      const spd = 500, bleed = p.dmg * BLEED_TICK_RATIO, attackId = ++bleedAttackSeq; // las 3 hachas comparten attackId
      const throws = [
        { angle: base - AXE_THROW_ANGLE, diameter: 50,  travel: 250 },
        { angle: base + AXE_THROW_ANGLE, diameter: 50,  travel: 250 },
        { angle: base,                   diameter: 100, travel: 375 },
      ];
      for (const t of throws) {
        spawnArrow(t.angle, {
          dmg: p.dmg * 0.25, r: t.diameter / 2, spd, life: t.travel / spd,
          pierce: 999, color: "#ff7659", kind: "axe", bleed, attackId,
        });
      }
      Sound.shoot();
    } else {
      const radius = SEISMIC_RADIUS;
      state.weaponEffects.push({kind:'axe-slam',x:p.x,y:p.y,radius,damage:p.dmg,
        duration:.72,life:.72,impactAt:.24,impacted:false,color:'#ffb43d'});
    }
  }
  p.skillCd[i] = weaponSkillCooldown(p, i);
}

function gainXp(amount) {
  const p = state.player;
  p.xp += amount;
  let levels = 0;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext; p.level++; levels++;
    p.xpNext = Math.round(p.xpNext * 1.35 + 10);
  }
  if (!levels) return;
  p.base.maxHp += 12 * levels; p.base.dmg += 2.5 * levels; p.base.speed += 2 * levels;
  recalcStats(p); p.hp = p.maxHp;
  state.shake = Math.max(state.shake, 10);
  Sound.levelup();
  floatText(p.x, p.y - 30, "¡NIVEL " + p.level + "!", "#ffd84d");
  // A multi-level collection gets one burst, without multiplying render work.
  for (let i = 0; i < 24; i++) {
    const a = rand(0, Math.PI * 2), speed = rand(60, 260);
    state.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: rand(0.4, 0.8), r: rand(2, 4), color: "#ffd84d" });
  }
}

function tryDash() {
  if (!state || !state.running || state.over || paused || invOpen || isTypingTarget(document.activeElement)) return;
  const p = state.player;
  if (p.dashCd > 0 || p.dashTime > 0) return;
  // dash in movement direction, else toward aim
  let mx = 0, my = 0;
  if (keys["w"] || keys["arrowup"]) my -= 1;
  if (keys["s"] || keys["arrowdown"]) my += 1;
  if (keys["a"] || keys["arrowleft"]) mx -= 1;
  if (keys["d"] || keys["arrowright"]) mx += 1;
  if (window.Marea3D) { const v = Marea3D.moveVector(mx, my); mx = v.x; my = v.y; }
  let dx = mx, dy = my;
  const l = Math.hypot(dx, dy);
  if (l < 0.1) { dx = p.aimX; dy = p.aimY; }
  else { dx /= l; dy /= l; }
  p.dashVX = dx; p.dashVY = dy;
  p.dashTime = p.dashDur;
  p.dashCd = p.dashMax;
  p.inv = Math.max(p.inv, p.dashDur + 0.1); // i-frames during dash
  Sound.dash();
  const blink = p.dashFx === "blink";
  if (blink) showWeaponArea(p.x, p.y, 38, "#bd8cff", MAGE_BLINK_TIME, "blink-out"); // desaparece: anillo que se expande
  for (let i = 0; i < (blink ? 18 : 12); i++) {
    state.particles.push({ x: p.x, y: p.y, vx: -dx * rand(60, 200) + rand(-40, 40), vy: -dy * rand(60, 200) + rand(-40, 40), life: rand(0.2, 0.4), r: rand(2, 4), color: blink ? (i % 2 ? "#bd8cff" : "#f4d4ff") : "#6ad1ff" });
  }
}

// Esquiva del mago (parpadeo arcano): al terminar reaparece con un anillo que se cierra y
// parpadea en violeta unos instantes (como los enemigos al reaparecer, pero violeta).
var MAGE_BLINK_TIME = 0.4;   // duracion de los anillos
var MAGE_BLINK_ARRIVE = 0.4; // segundos de parpadeo violeta al reaparecer
function endMageBlink(p) {
  p.blinkArrive = MAGE_BLINK_ARRIVE;
  showWeaponArea(p.x, p.y, 38, "#bd8cff", MAGE_BLINK_TIME, "blink-in");
  for (let i = 0; i < 16; i++) {
    const a = rand(0, Math.PI * 2), s = rand(40, 170);
    state.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.25, 0.5), r: rand(2, 4), color: i % 2 ? "#bd8cff" : "#f4d4ff" });
  }
}

// ---------------------------------------------------------------- Skins por clase
// Cada cuerpo se dibuja en coordenadas "de unidad" (jugador con r = 20) y se
// escala con p.r / 20, centrado en (p.x, p.y). El cuerpo NO rota con el
// apuntado; solo el arma gira hacia el raton (ver drawPlayer).

// Arquero: Explorador del bosque. Load once; keep the original drawing as fallback.
// Animaciones de skin: solo leen el reloj, las teclas y las recargas existentes.

// Pose exclusivamente visual: lee el movimiento y el barrido existente sin escribir en el jugador.

// Barbaro: postura pesada, botas alternadas, cuero y metal gastado.

// ---------------------------------------------------------------- Sangrado
// Aplica (o renueva) el sangrado a un enemigo o jefe: BLEED_TICKS ticks, uno cada
// BLEED_TICK_INTERVAL s, de `tickDmg` cada uno. Si el objetivo YA sangraba, al renovar se le
// inflige de golpe BLEED_REAPPLY_RATIO (50 %) del dano que le quedaba por sangrar (ticks restantes x
// dano por tick del sangrado anterior) y despues empieza un sangrado nuevo completo. No se apila.
// Ej.: con 4 s restantes (8 ticks de 50 % del dano) quedaban 400 % -> el golpe extra es 200 %.
// Excepcion: si el sangrado que ya tiene viene del MISMO lanzamiento (attackId igual: las 3 hachas de una misma
// Hacha arrojadiza), no hay golpe instantaneo ni renovacion; solo cuenta entre lanzamientos distintos.
// La muerte por este dano instantaneo la resuelve quien llama (killEnemy / killBoss).
var bleedAttackSeq = 0; // contador de lanzamientos de Hacha arrojadiza (cada lanzamiento = un attackId)
function applyBleed(target, tickDmg, skill, attackId) {
  if (!target || target.hp <= 0 || !(tickDmg > 0)) return;
  const b = target.bleed;
  if (b) {
    // Otra hacha del MISMO lanzamiento: el sangrado ya esta aplicado por este ataque, sin golpe instantaneo ni renovacion.
    if (attackId && b.attackId === attackId) return;
    const burst = b.ticks * b.dmg * BLEED_REAPPLY_RATIO;
    if (burst > 0) {
      logDamage(b.skill, target.hp, burst);
      target.hp -= burst;
      floatText(target.x + rand(-8, 8), target.y - target.r - 14, "-" + Math.round(burst) + " \u{1FA78}", "#ff3a4a");
    }
    b.ticks = BLEED_TICKS; b.dmg = tickDmg; b.skill = skill; b.attackId = attackId || 0;
  }
  else target.bleed = { ticks: BLEED_TICKS, next: BLEED_TICK_INTERVAL, dmg: tickDmg, skill, attackId: attackId || 0 };
}

// Avanza el sangrado de todos los enemigos y del jefe. Los ticks no hacen critico.
function updateBleeding(dt) {
  const tick = (t, isBoss) => {
    const b = t.bleed;
    if (!b) return;
    if (t.hp <= 0) { t.bleed = null; return; }
    b.next -= dt;
    while (b.next <= 0 && b.ticks > 0 && t.hp > 0) {
      b.next += BLEED_TICK_INTERVAL;
      b.ticks--;
      logDamage(b.skill, t.hp, b.dmg);
      t.hp -= b.dmg;
      floatText(t.x + rand(-8, 8), t.y - t.r - 4, "-" + Math.round(b.dmg), "#ff3a4a");
      if (t.hp <= 0) { if (isBoss) killBoss(t); else killEnemy(t); }
    }
    if (b.ticks <= 0 || t.hp <= 0) t.bleed = null;
  };
  for (const e of state.enemies.slice()) tick(e, false);
  for (const bs of state.bosses.slice()) tick(bs, true);
}

