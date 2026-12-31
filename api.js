// HTTP client for the GameHub backend.
//
//   import { http } from "../../api.js";
//   const res = await http.get("/games");
//   const res = await http.post("/review/", { game_id: 1, rating: 5, review_text: "Great" });
//
// Every call resolves to the backend's response envelope and never throws:
//   { status, data, message, error, field, statusCode }
// so callers check `res.status` (true/false) instead of using try/catch.

// export const API_BASE_URL = "http://127.0.0.1:5000";
export const API_BASE_URL = "https://5664-80-4-132-235.ngrok-free.app";

// Free ngrok tunnels answer browsers with a warning page (HTML) instead of the API.
// Sending this header makes ngrok pass the request through to the backend.
const IS_NGROK = /\.ngrok(-free)?\.(app|io|dev)$/i.test(new URL(API_BASE_URL).hostname);

const TOKEN_KEY = "gamehub_token";
const USER_KEY = "gamehub_user";

// ---------- Session (token) storage ----------
export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
}

// Pass the `data` object returned by POST /auth/login (it contains jwtToken)
export function saveSession(user) {
  const { jwtToken, ...rest } = user;
  localStorage.setItem(TOKEN_KEY, jwtToken);
  localStorage.setItem(USER_KEY, JSON.stringify(rest));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// ---------- Core request ----------
// Options: { method, body, params, auth, headers }
//   params: object turned into a query string (null/undefined values are skipped)
//   auth:   true sends the saved token as a Bearer header (default: sent if a token exists)
export async function request(path, { method = "GET", body, params, auth, headers = {} } = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== null && value !== undefined) url.searchParams.set(key, value);
    });
  }

  const finalHeaders = { ...headers };
  if (IS_NGROK) finalHeaders["ngrok-skip-browser-warning"] = "true";
  if (body !== undefined) finalHeaders["Content-Type"] = "application/json";

  const token = getToken();
  if (token && auth !== false) finalHeaders.Authorization = `Bearer ${token}`;

  try {
    const response = await fetch(url, {
      method,
      headers: finalHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const result = await response.json();

    // An expired or invalid token means the saved session is no longer usable
    if (response.status === 401 && token) clearSession();

    return result;
  } catch {
    return {
      status: false,
      error: "network_error",
      message: "Could not reach the server. Please try again.",
      field: null,
      statusCode: 0,
    };
  }
}

// ---------- Shorthand helpers ----------
export const http = {
  get: (path, params, options) => request(path, { ...options, method: "GET", params }),
  post: (path, body, options) => request(path, { ...options, method: "POST", body }),
  put: (path, body, options) => request(path, { ...options, method: "PUT", body }),
  patch: (path, body, options) => request(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => request(path, { ...options, method: "DELETE" }),
};
