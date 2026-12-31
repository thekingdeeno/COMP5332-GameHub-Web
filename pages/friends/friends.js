import { http, getToken, getUser } from "../../api.js";

// ---------- API ----------
// GET /users/by-username/<username>
// -> { UserID, Username, profile: { bio, avatar_url, ... } | null }  (404 if no such player)
export function findUserByUsername(username) {
  return http.get(`/users/by-username/${encodeURIComponent(username)}`, { auth: false });
}

// POST /api/friendship/<user_id> (login required)
// 409 if a request or friendship already exists, 400 if it is yourself
export function sendFriendRequest(userId) {
  return http.post(`/api/friendship/${encodeURIComponent(userId)}`);
}

// GET /api/friendship/<user_id> (login required) -> accepted friends only
// -> [{ friendship_id, user_id, username }]
export function getFriends(userId) {
  return http.get(`/api/friendship/${encodeURIComponent(userId)}`);
}

// GET /api/friendship/requests (login required) -> pending requests sent TO you
// -> [{ friendship_id, user_id, username }]  (user_id is the sender)
export function getIncomingRequests() {
  return http.get("/api/friendship/requests");
}

// PUT /api/friendship/<sender_user_id> (login required) -> accepts their request
export function acceptFriendRequest(userId) {
  return http.put(`/api/friendship/${encodeURIComponent(userId)}`);
}

// DELETE /api/friendship/<other_user_id> (login required)
// Declines a request sent to you, cancels one you sent, or removes an accepted friend
export function removeFriendship(userId) {
  return http.delete(`/api/friendship/${encodeURIComponent(userId)}`);
}

// GET /api/friendship/<friend_id>/messages (login required, accepted friends only)
// -> [{ message_id, sender_id, receiver_id, content }] oldest first (403 if not friends)
export function getMessages(friendId) {
  return http.get(`/api/friendship/${encodeURIComponent(friendId)}/messages`);
}

// POST /api/friendship/<friend_id>/messages { content } -> the saved message
export function sendMessage(friendId, content) {
  return http.post(`/api/friendship/${encodeURIComponent(friendId)}/messages`, { content });
}

// ---------- Rendering ----------
const $ = (id) => document.getElementById(id);

function showMessage(text, type = "error") {
  const message = $("friends-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function clearMessage() {
  $("friends-message").hidden = true;
}

export function renderPlayer(player) {
  const isSelf = String(getUser()?.UserID) === String(player.UserID);
  const card = document.createElement("article");

  if (player.profile?.avatar_url) {
    const avatar = document.createElement("img");
    avatar.src = player.profile.avatar_url;
    avatar.alt = `${player.Username}'s profile picture`;
    avatar.width = 48;
    avatar.height = 48;
    card.append(avatar);
  }

  const name = document.createElement("h3");
  name.textContent = player.Username;
  card.append(name);

  const bio = document.createElement("p");
  bio.textContent = player.profile?.bio || "";
  bio.hidden = !bio.textContent;
  card.append(bio);

  if (isSelf) {
    const note = document.createElement("p");
    note.textContent = "This is you.";
    card.append(note);
  }

  const view = document.createElement("a");
  view.href = isSelf
    ? "../profile/profile.html"
    : `../profile/profile.html?user=${encodeURIComponent(player.UserID)}`;
  view.textContent = "View profile";
  card.append(view);

  if (!isSelf) {
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = "Add friend";
    add.addEventListener("click", () => handleAddFriend(player, add));
    card.append(" ", add);
  }

  $("player-result").replaceChildren(card);
}

function friendCard(friend) {
  const card = document.createElement("article");

  const name = document.createElement("h3");
  name.textContent = friend.username;

  const view = document.createElement("a");
  view.href = `../profile/profile.html?user=${encodeURIComponent(friend.user_id)}`;
  view.textContent = "View profile";

  const unfriend = document.createElement("button");
  unfriend.type = "button";
  unfriend.textContent = "Unfriend";
  unfriend.addEventListener("click", async () => {
    if (!window.confirm(`Remove ${friend.username} from your friends?`)) return;

    unfriend.disabled = true;
    const result = await removeFriendship(friend.user_id);

    if (!result.status) {
      unfriend.disabled = false;
      showFriendsMessage(result.message || "Could not remove friend.");
      return;
    }

    card.remove();
    if (activeFriend?.user_id === friend.user_id) closeChat();
    $("friends-list-message").hidden = true;
    if (!$("friends-list").children.length) showNoFriends();
  });

  const message = document.createElement("button");
  message.type = "button";
  message.textContent = "Message";
  message.addEventListener("click", () => openChat(friend));

  card.append(name, view, " ", message, " ", unfriend);
  return card;
}

function showNoFriends() {
  const empty = $("friends-empty");
  empty.textContent = "You haven't added any friends yet. Search for a player above.";
  empty.hidden = false;
}

export function renderFriends(friends) {
  $("friends-list").replaceChildren(...friends.map(friendCard));
  if (friends.length) $("friends-empty").hidden = true;
  else showNoFriends();
}

function showFriendsMessage(text) {
  const message = $("friends-list-message");
  message.textContent = text;
  message.className = "form-message error";
  message.hidden = false;
}

export async function loadFriends() {
  const ownId = getUser()?.UserID;
  const loading = $("friends-loading");

  if (!getToken() || !ownId) {
    loading.hidden = true;
    const empty = $("friends-empty");
    empty.textContent = "Log in to see your friends.";
    empty.hidden = false;
    return;
  }

  const result = await getFriends(ownId);
  loading.hidden = true;

  if (!result.status) {
    showFriendsMessage(
      result.statusCode === 401
        ? "Your session has expired. Please log in again."
        : result.message || "Could not load friends."
    );
    return;
  }

  renderFriends(result.data);
}

function showRequestsMessage(text, type = "error") {
  const message = $("requests-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function showRequestsEmpty(text) {
  const empty = $("requests-empty");
  empty.textContent = text;
  empty.hidden = !text;
}

function requestCard(request) {
  const card = document.createElement("article");

  const name = document.createElement("h3");
  name.textContent = request.username;

  const view = document.createElement("a");
  view.href = `../profile/profile.html?user=${encodeURIComponent(request.user_id)}`;
  view.textContent = "View profile";

  const accept = document.createElement("button");
  accept.type = "button";
  accept.textContent = "Accept";
  accept.addEventListener("click", async () => {
    accept.disabled = true;
    const result = await acceptFriendRequest(request.user_id);

    if (!result.status) {
      accept.disabled = false;
      showRequestsMessage(result.message || "Could not accept the request.");
      return;
    }

    card.remove();
    showRequestsMessage(`You are now friends with ${request.username}.`, "success");
    if (!$("requests-list").children.length) showRequestsEmpty("No pending friend requests.");
    loadFriends();
  });

  const decline = document.createElement("button");
  decline.type = "button";
  decline.textContent = "Decline";
  decline.addEventListener("click", async () => {
    decline.disabled = true;
    accept.disabled = true;
    const result = await removeFriendship(request.user_id);

    if (!result.status) {
      decline.disabled = false;
      accept.disabled = false;
      showRequestsMessage(result.message || "Could not decline the request.");
      return;
    }

    card.remove();
    showRequestsMessage(`Declined the request from ${request.username}.`, "success");
    if (!$("requests-list").children.length) showRequestsEmpty("No pending friend requests.");
  });

  card.append(name, view, " ", accept, " ", decline);
  return card;
}

export function renderRequests(requests) {
  $("requests-list").replaceChildren(...requests.map(requestCard));
  showRequestsEmpty(requests.length ? "" : "No pending friend requests.");
}

export async function loadRequests() {
  const loading = $("requests-loading");

  if (!getToken()) {
    loading.hidden = true;
    showRequestsEmpty("Log in to see your friend requests.");
    return;
  }

  const result = await getIncomingRequests();
  loading.hidden = true;

  if (!result.status) {
    showRequestsMessage(
      result.statusCode === 401
        ? "Your session has expired. Please log in again."
        : result.message || "Could not load friend requests."
    );
    return;
  }

  renderRequests(result.data);
}

// ---------- Chat ----------
let activeFriend = null;

function showChatMessage(text, type = "error") {
  const message = $("chat-message");
  message.textContent = text;
  message.className = `form-message ${type}`;
  message.hidden = false;
}

function messageLine(message, friend) {
  const mine = String(message.sender_id) !== String(friend.user_id);
  const line = document.createElement("p");
  if (mine) line.className = "chat-mine";

  const who = document.createElement("strong");
  who.textContent = mine ? "You: " : `${friend.username}: `;

  const body = document.createElement("span");
  body.textContent = message.content;

  line.append(who, body);
  return line;
}

export function renderMessages(messages, friend) {
  const log = $("chat-log");
  log.replaceChildren(...messages.map((m) => messageLine(m, friend)));
  $("chat-empty").hidden = messages.length > 0;
  log.scrollTop = log.scrollHeight;
}

async function loadMessages() {
  if (!activeFriend) return;
  const friend = activeFriend;
  const result = await getMessages(friend.user_id);

  // The user may have opened a different chat while this request was running
  if (activeFriend !== friend) return;

  if (!result.status) {
    showChatMessage(
      result.statusCode === 401
        ? "Your session has expired. Please log in again."
        : result.message || "Could not load messages."
    );
    return;
  }

  $("chat-message").hidden = true;
  renderMessages(result.data, friend);
}

function openChat(friend) {
  activeFriend = friend;
  $("chat-heading").textContent = `Messages with ${friend.username}`;
  $("chat-message").hidden = true;
  $("chat-log").replaceChildren();
  $("chat-empty").hidden = true;
  $("chat-input").value = "";
  $("chat-section").hidden = false;
  $("chat-section").scrollIntoView({ behavior: "smooth", block: "start" });
  $("chat-input").focus();
  loadMessages();
}

function closeChat() {
  activeFriend = null;
  $("chat-section").hidden = true;
}

async function handleSendMessage(event) {
  event.preventDefault();
  if (!activeFriend) return;

  const content = $("chat-input").value.trim();
  if (!content) {
    showChatMessage("Write a message first.");
    return;
  }

  const friend = activeFriend;
  const button = $("chat-send");
  button.disabled = true;
  const result = await sendMessage(friend.user_id, content);
  button.disabled = false;

  if (!result.status) {
    showChatMessage(
      result.statusCode === 401
        ? "Your session has expired. Please log in again."
        : result.message || "Could not send message."
    );
    return;
  }

  $("chat-input").value = "";
  $("chat-message").hidden = true;
  // Reload so replies that arrived in the meantime show up too
  if (activeFriend === friend) loadMessages();
}

$("chat-form").addEventListener("submit", handleSendMessage);
$("chat-refresh").addEventListener("click", loadMessages);
$("chat-close").addEventListener("click", closeChat);

// ---------- Page logic ----------
async function handleAddFriend(player, button) {
  clearMessage();

  if (!getToken()) {
    showMessage("Please log in to add friends.");
    return;
  }

  button.disabled = true;
  const result = await sendFriendRequest(player.UserID);

  if (result.status) {
    button.textContent = "Request sent";
    showMessage(`Friend request sent to ${player.Username}.`, "success");
    return;
  }

  if (result.statusCode === 401) {
    showMessage("Your session has expired. Please log in again.");
  } else {
    // 409 -> "A friend request or friendship already exists between these users"
    showMessage(result.message || "Could not send friend request.");
    if (result.statusCode === 409) button.textContent = "Already requested";
    else button.disabled = false;
  }
}

async function handleSearch(event) {
  event.preventDefault();
  clearMessage();
  $("player-result").replaceChildren();

  const username = $("player-search").value.trim();

  if (!username) {
    showMessage("Enter a username to search for.");
    return;
  }

  const button = $("player-search-button");
  button.disabled = true;
  button.textContent = "Searching...";
  const result = await findUserByUsername(username);
  button.disabled = false;
  button.textContent = "Search";

  if (!result.status) {
    showMessage(
      result.statusCode === 404
        ? `No player found with the username "${username}".`
        : result.message || "Could not search for players."
    );
    return;
  }

  renderPlayer(result.data);
}

$("player-search-form").addEventListener("submit", handleSearch);
loadFriends();
loadRequests();
