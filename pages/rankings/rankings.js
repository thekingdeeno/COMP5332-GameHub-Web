import { http } from "../../api.js";

// ---------- Fetching ----------
// GET /games -> [{ game_id, title, ... }]
export function getGames() {
  return http.get("/games");
}

// GET /api/game/<id>/rankings -> { Games: [game], Rankings: [{ RankID, user_id, username, score, verification_status }] }
// Rankings belong to one game, so a game id is always required
export function getRankings(gameId) {
  return http.get(`/api/game/${encodeURIComponent(gameId)}/rankings`, { auth: false });
}

// ---------- Rendering ----------
const $ = (id) => document.getElementById(id);

function cell(text) {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

function showMessage(text) {
  const message = $("rankings-message");
  message.textContent = text;
  message.className = "form-message error";
  message.hidden = false;
}

function clearMessage() {
  $("rankings-message").hidden = true;
}

function resetTable(emptyText) {
  $("rankings-body").replaceChildren();
  $("rankings-table").hidden = true;
  $("rankings-empty").textContent = emptyText;
  $("rankings-empty").hidden = !emptyText;
}

export function renderRankings(game, rankings) {
  $("leaderboard-heading").textContent = `${game.title} Leaderboard`;

  if (!rankings.length) {
    resetTable(`No scores have been recorded for ${game.title} yet.`);
    return;
  }

  const rows = rankings.map((entry) => {
    const tr = document.createElement("tr");
    const player = cell(entry.username);
    tr.append(
      cell(entry.RankID),
      player,
      cell(entry.score),
      cell(entry.verification_status || "Unverified")
    );
    return tr;
  });

  $("rankings-body").replaceChildren(...rows);
  $("rankings-table").hidden = false;
  $("rankings-empty").hidden = true;
}

function renderGameOptions(games) {
  const select = $("game-select");
  const placeholder = new Option("Select a game", "");
  const options = games.map((game) => new Option(game.title, game.game_id));
  select.replaceChildren(placeholder, ...options);
  select.disabled = false;
}

// ---------- Page logic ----------
async function loadRankings(gameId) {
  clearMessage();
  $("leaderboard-heading").textContent = "Leaderboard";

  if (!gameId) {
    resetTable("Select a game to view its leaderboard.");
    return;
  }

  resetTable("");
  $("rankings-loading").hidden = false;
  const result = await getRankings(gameId);
  $("rankings-loading").hidden = true;

  // Ignore a slow response if the player has picked another game meanwhile
  if ($("game-select").value !== String(gameId)) return;

  if (!result.status) {
    resetTable("");
    showMessage(result.message || "Could not load rankings.");
    return;
  }

  const { Games: games, Rankings: rankings } = result.data;
  renderRankings(games[0], rankings);
}

function setUrlGame(gameId) {
  const url = new URL(window.location.href);
  if (gameId) url.searchParams.set("game", gameId);
  else url.searchParams.delete("game");
  history.replaceState(null, "", url);
}

async function init() {
  const result = await getGames();

  if (!result.status) {
    $("game-select").replaceChildren(new Option("Games unavailable", ""));
    showMessage(result.message || "Could not load games.");
    return;
  }

  renderGameOptions(result.data);

  $("game-select").addEventListener("change", (event) => {
    setUrlGame(event.target.value);
    loadRankings(event.target.value);
  });

  // ?game=ID opens straight to that game's leaderboard
  const requested = new URLSearchParams(window.location.search).get("game");
  if (requested && result.data.some((g) => String(g.game_id) === requested)) {
    $("game-select").value = requested;
    loadRankings(requested);
  }
}

$("rankings-form").addEventListener("submit", (event) => event.preventDefault());
init();
