import { getToken, getUser } from "./api.js";

// Shared by every page.
//  - Links marked data-mod-only are hidden until a moderator is logged in.
//  - A page with <body data-mod-page> sends everyone else back to the home page.
//
// This only controls what is shown. The backend enforces the real permission
// on every moderator action.

const MODERATOR_ROLE = "moderator";

export function isModerator() {
  if (!getToken()) return false;
  const role = String(getUser()?.Role || "").toLowerCase();
  return role === MODERATOR_ROLE;
}

const allowed = isModerator();

document.querySelectorAll("[data-mod-only]").forEach((el) => {
  el.hidden = !allowed;
});

if (document.body.hasAttribute("data-mod-page") && !allowed) {
  location.replace(getToken() ? "../home/index.html" : "../auth/login.html");
}
