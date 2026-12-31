import { http } from "../../api.js";

// ---------- Fetching ----------
// GET /games -> [{ game_id, title, description, genre, platform, release_date, developer, publisher, storefront_url }]
export function getGames() {
  return http.get("/games");
}

// GET /games/<id> -> a single game (404 "Game not found." if missing)
export function getGameById(gameId) {
  return http.get(`/games/${encodeURIComponent(gameId)}`);
}

// ---------- Filtering ----------
// The API has no search parameter, so matching happens in the browser
export function filterGames(games, query) {
  const term = query.trim().toLowerCase();
  if (!term) return games;
  return games.filter((game) =>
    [game.title, game.genre, game.platform, game.developer, game.publisher]
      .filter(Boolean)
      .some((field) => field.toLowerCase().includes(term))
  );
}

// ---------- Rendering ----------
const $ = (id) => document.getElementById(id);

function el(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function showMessage(text, type = "error") {
  const message = $("games-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function createGameCard(game) {
  const card = document.createElement("article");
  card.dataset.gameId = game.game_id;

  // The title opens the game's own page
  const heading = el("h3");
  const titleLink = el("a", game.title);
  titleLink.href = `./game.html?id=${encodeURIComponent(game.game_id)}`;
  heading.append(titleLink);
  card.append(heading);

  const meta = [game.genre, game.platform, game.release_date].filter(Boolean).join(" · ");
  if (meta) card.append(el("p", meta));

  if (game.description) card.append(el("p", game.description));

  const credits = [
    game.developer && `Developer: ${game.developer}`,
    game.publisher && `Publisher: ${game.publisher}`,
  ].filter(Boolean);
  if (credits.length) card.append(el("p", credits.join(" | ")));

  const details = el("a", "View details");
  details.href = `./game.html?id=${encodeURIComponent(game.game_id)}`;
  card.append(details);

  // Only allow web links (the value comes from the database)
  if (game.storefront_url && /^https?:\/\//i.test(game.storefront_url)) {
    const link = el("a", "View in store");
    link.href = game.storefront_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    card.append(link);
  }

  return card;
}

export function renderGames(games, query = "") {
  const list = $("games-list");
  list.replaceChildren();

  if (games.length === 0) {
    list.append(el("p", query ? `No games match "${query}".` : "No games available yet."));
  } else {
    games.forEach((game) => list.append(createGameCard(game)));
  }

  $("games-count").textContent = games.length
    ? `Showing ${games.length} game${games.length === 1 ? "" : "s"}`
    : "";
}

// ---------- Page load ----------
let allGames = [];

export async function loadGames() {
  const result = await getGames();
  $("games-loading").hidden = true;

  if (!result.status) {
    showMessage(result.message || "Could not load games");
    return;
  }

  allGames = result.data;
  renderGames(allGames);
}

function applySearch() {
  const query = $("game-search").value;
  renderGames(filterGames(allGames, query), query.trim());
}

$("games-search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  applySearch();
});
$("game-search").addEventListener("input", applySearch);

loadGames();
