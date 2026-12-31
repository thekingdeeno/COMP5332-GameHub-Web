import { http, getToken, getUser } from "../../api.js";
import { uploadImage, validateImage } from "../../upload.js";

const LOGIN_URL = "../auth/login.html";

// ---------- Fetching ----------
// GET /users/me/profile (login required)
// -> { UserID, Username, Email, Role, AccountStatus, ReviewerVerified, profile: { bio, avatar_url, visibility, ... } }
export function getMyProfile() {
  return http.get("/users/me/profile");
}

// GET /users/<id>/profile (public profiles only)
// -> { UserID, Username, profile: { bio, avatar_url, visibility, ... } }
export function getPublicProfile(userId) {
  return http.get(`/users/${encodeURIComponent(userId)}/profile`);
}

// ---------- Collection API ----------
// Statuses the backend accepts
export const COLLECTION_STATUSES = ["owned", "playing", "completed", "wishlist"];

// GET /collection/me (login required)
// -> [{ collection_id, user_id, game_id, status, game: { game_id, title, genre, platform, ... } }]
export function getMyCollection() {
  return http.get("/collection/me");
}

// GET /collection/user/<id> (public profiles only; 403 if the profile is private)
export function getPublicCollection(userId) {
  return http.get(`/collection/user/${encodeURIComponent(userId)}`, { auth: false });
}

// POST /collection { game_id, status } (409 if the game is already in the collection)
export function addToCollection(gameId, status = "owned") {
  return http.post("/collection", { game_id: Number(gameId), status });
}

// PATCH /collection/<game_id> { status }
export function updateCollectionStatus(gameId, status) {
  return http.patch(`/collection/${encodeURIComponent(gameId)}`, { status });
}

// DELETE /collection/<game_id>
export function removeFromCollection(gameId) {
  return http.delete(`/collection/${encodeURIComponent(gameId)}`);
}

// ---------- Rendering ----------
const $ = (id) => document.getElementById(id);

function setText(id, value, fallback = "Not provided") {
  $(id).textContent = value || fallback;
}

function showMessage(text, type = "error") {
  const message = $("profile-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function setLoading(isLoading) {
  $("profile-details").hidden = isLoading;
  $("profile-loading").hidden = !isLoading;
}

// `isOwn` controls the private fields (email, role, account status)
export function renderProfile(data, isOwn) {
  const profile = data.profile || {};

  setText("profile-username", data.Username);
  setText(
    "profile-bio",
    profile.bio,
    isOwn ? "You haven't written a bio yet." : "This user hasn't written a bio yet."
  );

  const avatar = $("profile-avatar");
  avatar.hidden = !profile.avatar_url;
  if (profile.avatar_url) avatar.src = profile.avatar_url;

  $("avatar-form").hidden = !isOwn;
  $("profile-private-fields").hidden = !isOwn;
  if (isOwn) {
    setText("profile-email", data.Email);
    setText("profile-role", data.Role);
    setText("profile-status", data.AccountStatus);
    setText("profile-visibility", profile.visibility);
  }

  $("profile-heading").textContent = isOwn ? "My Profile" : `${data.Username}'s Profile`;
  document.title = `GameHub - ${isOwn ? "My Profile" : data.Username}`;
}

// ---------- Collection rendering ----------
function showCollectionMessage(text, type = "error") {
  const message = $("collection-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function collectionCard(entry, isOwn) {
  const game = entry.game || {};
  const card = document.createElement("article");

  const title = document.createElement("h3");
  title.textContent = game.title || `Game #${entry.game_id}`;

  const details = document.createElement("p");
  details.textContent = [game.genre, game.platform].filter(Boolean).join(" · ");

  card.append(title, details);

  if (!isOwn) {
    const status = document.createElement("p");
    status.textContent = `Status: ${capitalise(entry.status || "owned")}`;
    card.append(status);
    return card;
  }

  const select = document.createElement("select");
  select.setAttribute("aria-label", `Status for ${game.title || "game"}`);
  select.append(
    ...COLLECTION_STATUSES.map((s) => {
      const option = new Option(capitalise(s), s);
      option.selected = s === entry.status;
      return option;
    })
  );

  select.addEventListener("change", async () => {
    const previous = entry.status;
    select.disabled = true;
    const result = await updateCollectionStatus(entry.game_id, select.value);
    select.disabled = false;
    if (result.status) {
      entry.status = select.value;
      $("collection-message").hidden = true;
    } else {
      select.value = previous;
      showCollectionMessage(result.message || "Could not update status.");
    }
  });

  const remove = document.createElement("button");
  remove.type = "button";
  remove.textContent = "Remove";
  remove.addEventListener("click", async () => {
    remove.disabled = true;
    const result = await removeFromCollection(entry.game_id);
    if (!result.status) {
      remove.disabled = false;
      showCollectionMessage(result.message || "Could not remove game.");
      return;
    }
    card.remove();
    $("collection-message").hidden = true;
    if (!$("collection-list").children.length) showEmptyCollection(true);
  });

  card.append(select, remove);
  return card;
}

function showEmptyCollection(isOwn) {
  const empty = $("collection-empty");
  empty.textContent = isOwn
    ? "Your collection is empty. Add games from the Games page."
    : "This user hasn't added any games yet.";
  empty.hidden = false;
}

export function renderCollection(entries, isOwn) {
  const list = $("collection-list");
  list.replaceChildren(...entries.map((entry) => collectionCard(entry, isOwn)));
  $("collection-empty").hidden = entries.length > 0;
  if (!entries.length) showEmptyCollection(isOwn);
}

export async function loadCollection(userId, isOwn) {
  $("collection-heading").textContent = isOwn ? "My Game Collection" : "Game Collection";
  $("collection-loading").hidden = false;
  const result = isOwn ? await getMyCollection() : await getPublicCollection(userId);
  $("collection-loading").hidden = true;

  if (!result.status) {
    showCollectionMessage(result.message || "Could not load collection.");
    return;
  }

  renderCollection(result.data, isOwn);
}

// ---------- Avatar upload ----------
function showAvatarMessage(text, type = "error") {
  const message = $("avatar-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

async function handleAvatarUpload(event) {
  event.preventDefault();
  $("avatar-message").hidden = true;

  const file = $("avatar-file").files[0];
  const invalid = validateImage(file);
  if (invalid) {
    showAvatarMessage(invalid);
    return;
  }

  const button = $("avatar-button");
  button.disabled = true;
  button.textContent = "Uploading...";
  const result = await uploadImage(file, "avatar");
  button.disabled = false;
  button.textContent = "Upload";

  if (!result.status) {
    showAvatarMessage(
      // A 401 from Cloudinary is an upload problem, not an expired GameHub login
      result.statusCode === 401 && result.error !== "cloudinary_error"
        ? "Your session has expired. Please log in again."
        : result.message || "Could not upload the image."
    );
    return;
  }

  const avatar = $("profile-avatar");
  avatar.src = result.data.url;
  avatar.hidden = false;
  $("avatar-form").reset();
  showAvatarMessage("Profile picture updated!", "success");
}

$("avatar-form").addEventListener("submit", handleAvatarUpload);

// ---------- Page load ----------
// profile.html          -> your own profile (redirects to login if signed out)
// profile.html?user=3   -> public profile of user 3
export async function loadProfile() {
  const requestedId = new URLSearchParams(location.search).get("user");
  const ownId = getUser()?.UserID;
  const isOwn = !requestedId || String(requestedId) === String(ownId);

  if (isOwn && !getToken()) {
    location.href = LOGIN_URL;
    return;
  }

  $("profile-heading").textContent = isOwn ? "My Profile" : "Profile";
  setLoading(true);
  const result = isOwn ? await getMyProfile() : await getPublicProfile(requestedId);
  setLoading(false);

  if (!result.status) {
    $("profile-details").hidden = true;
    // No profile to show means no collection to show either
    $("collection-loading").hidden = true;
    $("collection-heading").closest("section").hidden = true;
    // 401 means the saved token was rejected (api.js has already cleared it)
    if (isOwn && result.statusCode === 401) {
      location.href = LOGIN_URL;
      return;
    }
    showMessage(result.message || "Could not load profile");
    return;
  }

  renderProfile(result.data, isOwn);
  loadCollection(isOwn ? ownId : requestedId, isOwn);
}

loadProfile();
