"use strict";

var scoresMode = "global";
var globalScores = null, globalLoading = false, globalScoresError = false;
var globalScoresRequest = 0, globalScoresController = null;

async function fetchGlobalScores(difficulty, signal) {
  const query = new URLSearchParams({
    select: "name,score,wave,level,kills,ash,boss,bosses,victory,weapon,difficulty,created_at",
    difficulty: "eq." + difficulty,
    order: "score.desc",
    limit: String(MAX_SCORES)
  });
  const response = await fetch(GLOBAL_RANKING_CONFIG.url + "/rest/v1/scores?" + query, {
    headers: { apikey: GLOBAL_RANKING_CONFIG.publicKey, Accept: "application/json" },
    signal
  });
  if (!response.ok) throw new Error("Ranking HTTP " + response.status);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("Respuesta de ranking invalida");
  return rows.map(row => ({ ...row, date: Date.parse(row.created_at) || null }));
}

async function openScoresTab(mode) {
  const request = ++globalScoresRequest;
  if (globalScoresController) globalScoresController.abort();
  globalScoresController = null;
  scoresMode = mode === "local" ? "local" : "global";
  globalLoading = false;
  if (scoresMode === "local") { renderScores(); return; }
  const difficulty = scoresDiff, controller = new AbortController();
  globalScoresController = controller;
  globalScores = null; globalScoresError = false; globalLoading = true;
  renderScores();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const rows = await fetchGlobalScores(difficulty, controller.signal);
    if (request === globalScoresRequest) globalScores = rows;
  } catch {
    if (request === globalScoresRequest) globalScoresError = true;
  } finally {
    clearTimeout(timeout);
    if (request === globalScoresRequest) {
      globalScoresController = null; globalLoading = false;
      if (!menuViews.scores.classList.contains("hidden")) renderScores();
    }
  }
}

el("scores-tab-global").addEventListener("click", () => openScoresTab("global"));
el("scores-retry").addEventListener("click", () => openScoresTab("global"));
