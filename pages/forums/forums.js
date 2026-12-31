import { http, getToken } from "../../api.js";

const MAX_TITLE = 150;
const MAX_MESSAGE = 5000;
const LOGIN_URL = "../auth/login.html";

// ---------- API calls ----------
// GET /forum -> { forums: [{ forum_id, created_by, title, description, created_at }], next_cursor }
export function getDiscussions(cursor) {
  return http.get("/forum", { cursor });
}

// POST /forum (login required) -> the created discussion
export function createDiscussion(title, message) {
  return http.post("/forum", { title, description: message });
}

// POST /forum/<id>/posts (login required) -> the created reply
// For a discussion page: this is a reply inside an existing discussion
export function createPost(forumId, content) {
  return http.post(`/forum/${encodeURIComponent(forumId)}/posts`, { content });
}

// ---------- Validation ----------
// Returns { fieldName: errorMessage } (empty when valid)
export function validateDiscussion({ title, message }) {
  const errors = {};
  if (!title) errors.title = "Title is required";
  else if (title.length > MAX_TITLE) errors.title = `Title must be ${MAX_TITLE} characters or fewer`;

  if (!message) errors.message = "Message is required";
  else if (message.length > MAX_MESSAGE) errors.message = `Message must be ${MAX_MESSAGE} characters or fewer`;
  return errors;
}

// ---------- Rendering ----------
const $ = (id) => document.getElementById(id);

function el(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function showMessage(text, type = "error") {
  const message = $("forum-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function setFieldError(name, text) {
  $(`error-${name}`).textContent = text || "";
}

function clearErrors() {
  $("forum-message").hidden = true;
  setFieldError("title", "");
  setFieldError("message", "");
}

function createDiscussionCard(forum) {
  const card = document.createElement("article");
  card.dataset.forumId = forum.forum_id;
  card.append(el("h3", forum.title));
  card.append(el("p", forum.description));
  // created_at is "YYYY-MM-DD HH:MM:SS" in UTC
  card.append(el("p", `Posted ${forum.created_at.replace("T", " ").replace("Z", "")} UTC`));
  return card;
}

export function renderDiscussions(forums) {
  const list = $("discussion-list");
  list.replaceChildren();
  if (forums.length === 0) {
    list.append(el("p", "No discussions yet. Be the first to start one!"));
    return;
  }
  forums.forEach((forum) => list.append(createDiscussionCard(forum)));
}

function addDiscussion(forum) {
  const list = $("discussion-list");
  // Drop the "no discussions" placeholder if it is showing
  if (!list.querySelector("article")) list.replaceChildren();
  list.prepend(createDiscussionCard(forum));
}

// ---------- Page behaviour ----------
export async function loadDiscussions() {
  const result = await getDiscussions();
  $("discussion-loading").hidden = true;

  if (!result.status) {
    showMessage(result.message || "Could not load discussions");
    return;
  }
  renderDiscussions(result.data.forums);
}

async function handleSubmit(event) {
  event.preventDefault();
  clearErrors();

  if (!getToken()) {
    showMessage("Please log in to start a discussion.");
    return;
  }

  const form = event.currentTarget;
  const values = {
    title: form.elements["post-title"].value.trim(),
    message: form.elements["post-content"].value.trim(),
  };

  const errors = validateDiscussion(values);
  if (Object.keys(errors).length) {
    Object.entries(errors).forEach(([name, text]) => setFieldError(name, text));
    return;
  }

  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  submit.textContent = "Posting...";

  const result = await createDiscussion(values.title, values.message);

  submit.disabled = false;
  submit.textContent = "Create Post";

  if (!result.status) {
    // api.js clears the saved session on a 401, so the token is gone here
    if (result.statusCode === 401) showMessage("Your session has expired. Please log in again.");
    // The API names the offending field: "title" or "description" (our message box)
    else if (result.field === "title") setFieldError("title", result.message);
    else if (result.field === "description") setFieldError("message", result.message);
    else showMessage(result.message || "Could not create discussion");
    return;
  }

  addDiscussion(result.data);
  form.reset();
  showMessage("Discussion posted!", "success");
}

$("discussion-form").addEventListener("submit", handleSubmit);
loadDiscussions();
