import { http } from "../../api.js";

const LOGIN_URL = "../auth/login.html";

// ---------- API ----------
// POST /games (moderators only)
// body: { title, description, genre, platform, release_date, developer, publisher, storefront_url }
// -> the new game (201). 400 "Title is required", 401 no/expired login, 403 not a moderator.
export function addGame(game) {
  return http.post("/games", game);
}

// PATCH /moderation/users/<username>/role { role: "moderator" | "user" } (moderators only)
// -> { user_id, username, role }. 404 unknown player, 409 already that role,
// 400 your own account, 403 account is suspended or banned (when promoting).
export function setUserRole(username, role) {
  return http.patch(`/moderation/users/${encodeURIComponent(username)}/role`, { role });
}

// ---------- Validation ----------
// Returns { title?: message, storefront_url?: message }
export function validateGame({ title, storefront_url }) {
  const errors = {};
  if (!title) errors.title = "Title is required";
  if (storefront_url && !/^https?:\/\//i.test(storefront_url)) {
    errors.storefront_url = "Store link must start with http:// or https://";
  }
  return errors;
}

// ---------- Add game form ----------
const $ = (id) => document.getElementById(id);

const FIELDS = {
  title: "game-title",
  description: "game-description",
  genre: "game-genre",
  platform: "game-platform",
  release_date: "game-release-date",
  developer: "game-developer",
  publisher: "game-publisher",
  storefront_url: "game-storefront-url",
};

function readGame() {
  const game = {};
  for (const [key, id] of Object.entries(FIELDS)) game[key] = $(id).value.trim();
  return game;
}

function showMessage(text, type = "error") {
  const message = $("add-game-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function setFieldErrors(errors) {
  $("error-game-title").textContent = errors.title || "";
  $("error-game-storefront-url").textContent = errors.storefront_url || "";
}

async function handleAddGame(event) {
  event.preventDefault();
  $("add-game-message").hidden = true;

  const game = readGame();
  const errors = validateGame(game);
  setFieldErrors(errors);
  if (Object.keys(errors).length) return;

  // Leave out blank optional fields so the API applies its own defaults
  const body = Object.fromEntries(Object.entries(game).filter(([, value]) => value));

  const button = event.submitter || $("add-game-form").querySelector("button[type=submit]");
  button.disabled = true;
  button.textContent = "Adding...";
  const result = await addGame(body);
  button.disabled = false;
  button.textContent = "Add Game";

  if (!result.status) {
    if (result.statusCode === 401) {
      showMessage("Your session has expired. Please log in again.");
      setTimeout(() => (location.href = LOGIN_URL), 1500);
    } else if (result.field === "title") {
      setFieldErrors({ title: result.message });
    } else {
      showMessage(result.message || "Could not add the game.");
    }
    return;
  }

  $("add-game-form").reset();
  showMessage(`"${result.data.title}" was added to the games list.`, "success");
}

$("add-game-form").addEventListener("submit", handleAddGame);

// ---------- Make / remove a moderator ----------
// Both forms work the same way, so one handler is built for each
function roleFormHandler({ role, usernameId, errorId, messageId, buttonText, busyText }) {
  return async (event) => {
    event.preventDefault();
    const message = $(messageId);
    message.hidden = true;
    $(errorId).textContent = "";

    const username = $(usernameId).value.trim();
    if (!username) {
      $(errorId).textContent = "Username is required";
      return;
    }

    const button = event.submitter || event.target.querySelector("button[type=submit]");
    button.disabled = true;
    button.textContent = busyText;
    const result = await setUserRole(username, role);
    button.disabled = false;
    button.textContent = buttonText;

    if (!result.status) {
      if (result.statusCode === 401) {
        showFormMessage(messageId, "Your session has expired. Please log in again.");
        setTimeout(() => (location.href = LOGIN_URL), 1500);
      } else if (result.field === "username") {
        // e.g. "No player found with that username." or "nova is already a moderator."
        $(errorId).textContent = result.message;
      } else {
        showFormMessage(messageId, result.message || "Could not update the role.");
      }
      return;
    }

    $(usernameId).value = "";
    showFormMessage(messageId, result.message, "success");
  };
}

function showFormMessage(id, text, type = "error") {
  const message = $(id);
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

$("make-mod-form").addEventListener(
  "submit",
  roleFormHandler({
    role: "moderator",
    usernameId: "make-mod-username",
    errorId: "error-make-mod-username",
    messageId: "make-mod-message",
    buttonText: "Make Moderator",
    busyText: "Updating...",
  })
);

$("remove-mod-form").addEventListener(
  "submit",
  roleFormHandler({
    role: "user",
    usernameId: "remove-mod-username",
    errorId: "error-remove-mod-username",
    messageId: "remove-mod-message",
    buttonText: "Remove Moderator",
    busyText: "Updating...",
  })
);
