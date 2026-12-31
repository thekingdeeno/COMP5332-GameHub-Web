import { http, saveSession } from "../../api.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------- Validation ----------
// Each validator returns { fieldName: errorMessage } (empty object when valid)
export function validateLogin({ email, password }) {
  const errors = {};
  if (!email) errors.email = "Email is required";
  if (!password) errors.password = "Password is required";
  return errors;
}

export function validateSignup({ username, email, password, confirmPassword }) {
  const errors = {};
  if (username.length < 3) errors.username = "Username must be at least 3 characters";
  if (!EMAIL_PATTERN.test(email)) errors.email = "Enter a valid email address";
  if (password.length < 6) errors.password = "Password must be at least 6 characters";
  if (confirmPassword !== password) errors.confirmPassword = "Passwords do not match";
  return errors;
}

// ---------- Endpoints ----------
// Both resolve to the API response: { status, data, message, error, field }

// POST /auth/login — on success the token and user are saved for later requests
export async function login(email, password) {
  const result = await http.post("/auth/login", { email, password }, { auth: false });
  console.log({result});
  
  if (result.status) saveSession(result.data);
  return result;
}

// POST /users — creates the account (the user still needs to log in afterwards)
export function signup(username, email, password) {
  return http.post("/users", { username, email, password }, { auth: false });
}
