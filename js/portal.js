"use strict";

// Portal de etapa: solo se abre con la arena vacia y se cruza explicitamente.
function canOpenStagePortal() {
  return !!(state && state.running && !state.over && !state.finalChallenge && !state.victory
    && state.wave > 0 && state.wave % 10 === 0 && state.toSpawn === 0 && state.alive === 0
    && !state.boss && !state.bosses.some(b => b.hp > 0 && !b.dead)
    && !state.enemies.some(e => e.hp > 0));
}

function findStagePortalPosition() {
  const p = state.player;
  for (const distance of [150, 110, 70]) {
    for (let i = 0; i < 16; i++) {
      const angle = i * Math.PI / 8;
      const x = p.x + Math.cos(angle) * distance, y = p.y + Math.sin(angle) * distance;
      if (x < WALL + 65 || y < WALL + 65 || x > WORLD.w - WALL - 65 || y > WORLD.h - WALL - 65) continue;
      if (state.obstacles.some(o => x + 80 > o.x && x - 80 < o.x + o.w && y + 80 > o.y && y - 80 < o.y + o.h)) continue;
      // Comprobar tambien el camino: un hueco libre al otro lado de una pared no sirve.
      let reachable = true;
      for (let j = 1; j <= 12; j++) {
        const sx = p.x + (x - p.x) * j / 12, sy = p.y + (y - p.y) * j / 12;
        const corrected = resolveObstacles(sx, sy, p.r + 3);
        if (Math.hypot(corrected.x - sx, corrected.y - sy) > 0.1) { reachable = false; break; }
      }
      if (reachable) return { x, y };
    }
  }
  // En un rincon estrecho, el suelo que ya ocupa el jugador siempre es accesible.
  return { x: p.x, y: p.y };
}

function startStagePortal() {
  if (state.stagePortal || !canOpenStagePortal()) return false;
  restoreIntermissionResources();
  state.phase = "intermission";
  state.stagePortal = { ...findStagePortalPosition(), final: state.wave >= BOSS_FINAL_WAVE };
  state.bullets = []; state.bossBullets = []; state.aoes = []; state.beams = [];
  state.weaponEffects = []; state.trios = []; state.bossTrio = null;
  interPanel.style.display = "none";
  showWarning("¡Etapa completada!<br><span class='notice-md'>Acércate al portal y pulsa E o Enter para continuar</span>");
  Sound.goblinPortal(0.6);
  updateHud();
  return true;
}

function stagePortalGeometry() {
  if (!state || !state.stagePortal) return null;
  return {
    x: state.stagePortal.x,
    y: state.stagePortal.y,
    rx: 70,
    ry: 70
  };
}

function isNearStagePortal() {
  const shape = stagePortalGeometry();
  if (!shape) return false;
  const p = state.player;
  // El mismo centro y ovalo que se dibujan, con margen por el cuerpo del jugador.
  return ((p.x - shape.x) / (shape.rx + p.r * 0.5)) ** 2 + ((p.y - shape.y) / (shape.ry + p.r * 0.5)) ** 2 <= 1;
}

function tryUseStagePortal() {
  if (!state || !state.running || state.over || paused || invOpen || state.phase !== "intermission" || !isNearStagePortal()) return false;
  const final = state.stagePortal.final;
  state.stagePortal = null; // consumir antes de avanzar: una pulsacion solo cruza una vez
  state.bullets = []; state.bossBullets = []; state.aoes = []; state.beams = [];
  const p = state.player;
  p.x = WORLD.w / 2; p.y = WORLD.h / 2;
  p.dashTime = 0; p.blinkArrive = 0;
  clearKeyboardInput();
  if (final) startFinalChallenge(); else startWave();
  // La hueste acompaña al personaje al cambiar de arena.
  state.minions.forEach((m, i) => {
    const a = i * Math.PI * 2 / Math.max(1, state.minions.length);
    const pos = resolveObstacles(p.x + Math.cos(a) * 65, p.y + Math.sin(a) * 65, m.r || 12);
    m.x = pos.x; m.y = pos.y;
  });
  Sound.dash();
  updateStagePortalPrompt();
  return true;
}

function tryInteract() {
  if (!state || !state.running || state.over || paused || invOpen) return;
  if (!tryUseStagePortal()) tryOpenChest();
}

function updateStagePortalPrompt() {
  const prompt = el("portal-prompt");
  const visible = !!(state && state.running && !state.over && !paused && !invOpen && isNearStagePortal());
  prompt.hidden = !visible;
  if (visible) el("portal-prompt-title").textContent = state.stagePortal.final ? "Entrar al desafío final" : "Pasar a la siguiente etapa";
}


el("portal-enter").addEventListener("click", tryUseStagePortal);
