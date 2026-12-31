import { http } from "./api.js";

// Reusable image upload. Cloudinary uploads are signed, so it takes three steps:
//   1. POST /upload/token      -> the backend signs the upload for this user
//   2. POST <Cloudinary>       -> the browser sends the file straight to Cloudinary
//   3. POST /upload/confirm    -> the backend records it (an "avatar" also becomes the profile picture)
//
// uploadImage() always resolves to the same envelope shape as api.js and never throws:
//   { status, data, message, error, statusCode }

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

function failure(error, message, statusCode = 0) {
  return { status: false, data: null, message, error, statusCode };
}

// Returns an error message, or "" when the file is fine
export function validateImage(file) {
  if (!file) return "Choose an image first.";
  if (!IMAGE_TYPES.includes(file.type)) return "Use a JPG, PNG, WebP or GIF image.";
  if (file.size > MAX_IMAGE_BYTES) {
    return `Image is too large. The limit is ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.`;
  }
  return "";
}

// POST /upload/token { folder, resourceType }
// -> { signature, payload: { timestamp, folder, public_id? }, apiKey, cloudName, uploadUrl }
export function requestUploadToken(folder, resourceType = "image") {
  return http.post("/upload/token", { folder, resourceType });
}

// POST /upload/confirm { uploads: [{ category, url, path, file_type, file_format, file_name }] }
export function confirmUploads(uploads) {
  return http.post("/upload/confirm", { uploads });
}

// Sends the file to Cloudinary using the signed token.
// Only the signed fields may be sent, and no Authorization header (Cloudinary would reject the CORS preflight).
export async function uploadToCloudinary(file, token) {
  const form = new FormData();
  Object.entries(token.payload).forEach(([key, value]) => form.append(key, value));
  form.append("api_key", token.apiKey);
  form.append("signature", token.signature);
  form.append("file", file);

  let response;
  try {
    response = await fetch(token.uploadUrl, { method: "POST", body: form });
  } catch {
    return failure("network_error", "Could not reach the image server. Check your connection.");
  }

  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.secure_url) {
    return failure(
      "cloudinary_error",
      body?.error?.message || "The image could not be uploaded.",
      response.status
    );
  }

  return { status: true, data: body, message: "Uploaded", error: null, statusCode: response.status };
}

// category: "avatar" (replaces the user's current avatar), "game" or "post"
// On success: data = { url, category }
export async function uploadImage(file, category) {
  const invalid = validateImage(file);
  if (invalid) return failure("invalid_file", invalid);

  const tokenResult = await requestUploadToken(category, "image");
  if (!tokenResult.status) return tokenResult;

  const uploaded = await uploadToCloudinary(file, tokenResult.data);
  if (!uploaded.status) return uploaded;

  const asset = uploaded.data;
  const confirmed = await confirmUploads([
    {
      category,
      url: asset.secure_url,
      path: asset.public_id,
      file_type: asset.resource_type,
      file_format: asset.format,
      file_name: asset.original_filename,
    },
  ]);
  if (!confirmed.status) return confirmed;

  return {
    status: true,
    data: { url: asset.secure_url, category },
    message: "Image uploaded",
    error: null,
    statusCode: 201,
  };
}
