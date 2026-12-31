import { http, getToken, getUser } from "../../api.js";

const STATUSES = ["owned", "playing", "completed", "wishlist"];
const $ = (id) => document.getElementById(id);

// ---------- API ----------
const getGame = (id) => http.get(`/games/${encodeURIComponent(id)}`);
const getReviews = (id) => http.get(`/review/game/${encodeURIComponent(id)}`, { auth: false });
// Trailing slash matters: the backend route is "/review/"
const postReview = (gameId, rating, text) =>
  http.post("/review/", { game_id: Number(gameId), rating: Number(rating), review_text: text });
const putReview = (reviewId, rating, text) =>
  http.put(`/review/${reviewId}`, { rating: Number(rating), review_text: text });
const deleteReview = (reviewId) => http.delete(`/review/${reviewId}`);

const getMyCollection = () => http.get("/collection/me");
const addToCollection = (gameId, status) =>
  http.post("/collection", { game_id: Number(gameId), status });
const updateCollection = (gameId, status) =>
  http.patch(`/collection/${encodeURIComponent(gameId)}`, { status });
const removeFromCollection = (gameId) => http.delete(`/collection/${encodeURIComponent(gameId)}`);

// ---------- Helpers ----------
const params = new URLSearchParams(location.search);
const gameId = params.get("id");

let myReview = null;      // the logged in player's review of this game, if any
let inCollection = false;

function el(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function say(id, text, type = "error") {
  const node = $(id);
  node.textContent = text;
  node.className = `form-message ${type}`;
  node.hidden = !text;
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function loggedIn() {
  return Boolean(getToken());
}

function stars(rating) {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

// ---------- Game details ----------
function renderGame(game) {
  document.title = `GameHub - ${game.title}`;
  $("game-title").textContent = game.title;
  $("game-meta").textContent = [game.genre, game.platform, game.release_date].filter(Boolean).join(" · ");
  $("game-description").textContent = game.description || "No description yet.";
  $("game-credits").textContent = [
    game.developer && `Developer: ${game.developer}`,
    game.publisher && `Publisher: ${game.publisher}`,
  ].filter(Boolean).join(" | ");

  const store = $("game-store-link");
  if (game.storefront_url && /^https?:\/\//i.test(game.storefront_url)) {
    store.href = game.storefront_url;
    store.hidden = false;
  }
  $("game-rankings-link").href = `../rankings/rankings.html?game=${encodeURIComponent(game.game_id)}`;
  $("game-details").hidden = false;
}

// ---------- Reviews ----------
function renderReviews(reviews) {
  const list = $("reviews-list");
  list.replaceChildren();

  const average = reviews.length
    ? reviews.reduce((sum, r) => sum + r.Rating, 0) / reviews.length
    : null;
  $("game-rating-summary").textContent = reviews.length
    ? `${stars(Math.round(average))} ${average.toFixed(1)} / 5 (${reviews.length} review${reviews.length === 1 ? "" : "s"})`
    : "No ratings yet.";

  if (!reviews.length) {
    list.append(el("p", "No reviews yet. Be the first to write one!"));
    return;
  }

  const ownId = getUser()?.UserID;
  reviews.forEach((review) => {
    const card = document.createElement("article");
    const who = review.UserID === ownId ? "You" : review.Username || `Player ${review.UserID}`;
    card.append(el("h3", who), el("p", stars(review.Rating) + ` (${review.Rating}/5)`), el("p", review.ReviewText));
    list.append(card);
  });
}

async function loadReviews() {
  const result = await getReviews(gameId);
  $("reviews-loading").hidden = true;
  if (!result.status) {
    $("reviews-list").replaceChildren(el("p", result.message || "Could not load reviews."));
    return;
  }
  const reviews = result.data;
  const ownId = getUser()?.UserID;
  myReview = loggedIn() ? reviews.find((r) => r.UserID === ownId) || null : null;
  renderReviews(reviews);
  syncReviewForm();
}

function syncReviewForm() {
  $("review-heading").textContent = myReview ? "Your Review" : "Write a Review";
  $("review-button").textContent = myReview ? "Update review" : "Post review";
  $("review-delete").hidden = !myReview;
  if (myReview) {
    $("review-rating").value = String(myReview.Rating);
    $("review-text").value = myReview.ReviewText;
  }
}

function sessionExpired(result, messageId) {
  if (result.statusCode !== 401) return false;
  say(messageId, "Your session has expired. Please log in again.");
  setTimeout(() => location.replace("../auth/login.html"), 1500);
  return true;
}

$("review-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  say("review-message", "");
  $("error-review-rating").textContent = "";
  $("error-review-text").textContent = "";

  const rating = $("review-rating").value;
  const text = $("review-text").value.trim();
  let bad = false;
  if (!rating) { $("error-review-rating").textContent = "Choose a rating"; bad = true; }
  if (!text) { $("error-review-text").textContent = "Write a short review"; bad = true; }
  if (bad) return;

  const button = $("review-button");
  button.disabled = true;
  const result = myReview ? await putReview(myReview.ReviewID, rating, text) : await postReview(gameId, rating, text);
  button.disabled = false;

  if (!result.status) {
    if (sessionExpired(result, "review-message")) return;
    if (result.field === "rating") $("error-review-rating").textContent = result.message;
    else if (result.field === "review_text") $("error-review-text").textContent = result.message;
    else say("review-message", result.message || "Could not save your review");
    return;
  }
  say("review-message", myReview ? "Review updated." : "Review posted.", "success");
  await loadReviews();
});

$("review-delete").addEventListener("click", async () => {
  if (!myReview || !window.confirm("Delete your review?")) return;
  const result = await deleteReview(myReview.ReviewID);
  if (!result.status) {
    if (sessionExpired(result, "review-message")) return;
    say("review-message", result.message || "Could not delete your review");
    return;
  }
  myReview = null;
  $("review-form").reset();
  say("review-message", "Review deleted.", "success");
  await loadReviews();
});

// ---------- Collection ----------
function syncCollectionForm(status) {
  inCollection = Boolean(status);
  if (status) $("collection-status").value = status;
  $("collection-state").textContent = status
    ? `In your collection as: ${capitalise(status)}`
    : "This game is not in your collection yet.";
  $("collection-button").textContent = status ? "Update status" : "Add to collection";
  $("collection-remove").hidden = !status;
}

async function loadCollection() {
  const result = await getMyCollection();
  if (!result.status) {
    if (result.statusCode === 401) return;
    say("collection-message", result.message || "Could not load your collection");
    return;
  }
  const entry = result.data.find((e) => String(e.game_id) === String(gameId));
  syncCollectionForm(entry ? entry.status : null);
}

$("collection-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  say("collection-message", "");
  const status = $("collection-status").value;
  const result = inCollection ? await updateCollection(gameId, status) : await addToCollection(gameId, status);
  if (!result.status) {
    if (sessionExpired(result, "collection-message")) return;
    say("collection-message", result.message || "Could not update your collection");
    return;
  }
  say("collection-message", inCollection ? "Status updated." : "Added to your collection.", "success");
  syncCollectionForm(status);
});

$("collection-remove").addEventListener("click", async () => {
  const result = await removeFromCollection(gameId);
  if (!result.status) {
    if (sessionExpired(result, "collection-message")) return;
    say("collection-message", result.message || "Could not remove the game");
    return;
  }
  say("collection-message", "Removed from your collection.", "success");
  syncCollectionForm(null);
});

// ---------- Page load ----------
async function init() {
  if (!gameId) {
    $("game-loading").hidden = true;
    say("game-message", "No game selected. Go back to the games list and pick one.");
    return;
  }

  STATUSES.forEach((s) => {
    const option = el("option", capitalise(s));
    option.value = s;
    $("collection-status").append(option);
  });

  const result = await getGame(gameId);
  $("game-loading").hidden = true;
  if (!result.status) {
    say("game-message", result.message || "Could not load this game");
    $("reviews-loading").hidden = true;
    return;
  }
  renderGame(result.data);

  if (loggedIn()) {
    $("collection-section").hidden = false;
    $("review-section").hidden = false;
    loadCollection();
  } else {
    $("guest-note").hidden = false;
  }
  loadReviews();
}

init();
