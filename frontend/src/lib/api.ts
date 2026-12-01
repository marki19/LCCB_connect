import { create, isAxiosError } from "axios";
import { getSession, isExpired, clearSession } from "./session";
import { refreshSession } from "./sessionRefresh";
import { ApiError } from "./errors";
import type { ContentVisibility, PostKind, RepositoryType, PostAttachment } from "../types";
import { fileUrl, resolveFileUrl, resolveFileUrls } from "./files";

const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000/api"
).replace(/\/+$/, "");

// ─── Axios instance ───────────────────────────────────────────────────────────
// One shared instance so the interceptor is registered once.
// Default timeout is 60s to accommodate free-tier cold starts (Render spin-up takes 30-50s); uploads extend to 120s.
const client = create({ baseURL: API_URL, timeout: 60000 });

// Attach the Bearer token before every request and rewrite
// guest GET paths to the public read-only endpoints.
client.interceptors.request.use(async (config) => {
  // Allow uploads / FormData to take up to 120s
  const isUpload =
    (typeof FormData !== "undefined" && config.data instanceof FormData) ||
    (typeof config.url === "string" && config.url.includes("/upload"));
  if (isUpload && (config.timeout === undefined || config.timeout === 60000)) {
    config.timeout = 120000;
  }

  let session = await getSession();

  // If token is expired or within 60s of expiring, proactively refresh it
  // (skip if the request is to /auth/refresh or /auth/logout)
  const isAuthPath =
    typeof config.url === "string" &&
    (config.url.includes("/auth/refresh") || config.url.includes("/auth/logout"));
  if (!isAuthPath && session?.access_token && isExpired(session, 60)) {
    try {
      await refreshSession();
      session = await getSession();
    } catch {
      // Continue with current session or fallback
    }
  }

  const method = (config.method || "get").toUpperCase();

  // If there is no active session (guest visitor) and this is a read request,
  // route to the dedicated public read-only endpoints. Guests must call
  // `/public/*` explicitly for anything else; `/users/:id` has no public
  // equivalent, so it must not be rewritten to a different resource shape.
  if (!session?.access_token && method === "GET") {
    if (typeof config.url === "string") {
      if (
        config.url.startsWith("/posts") ||
        config.url.startsWith("/theses")
      ) {
        config.url = `/public${config.url}`;
      }
    }
  }

  const existingAuth =
    typeof (config.headers as any)?.get === "function"
      ? (config.headers as any).get("Authorization")
      : (config.headers as any)?.["Authorization"];

  if (!existingAuth && session?.access_token) {
    config.headers["Authorization"] = `Bearer ${session.access_token}`;
  }
  return config;
});

// Auto-refresh token on 401 and retry idempotent GET/HEAD on 429 rate limits
client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as any;
    const isAuthPath =
      typeof originalRequest?.url === "string" &&
      (originalRequest.url.includes("/auth/refresh") ||
        originalRequest.url.includes("/auth/login"));

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthPath
    ) {
      originalRequest._retry = true;
      try {
        const newAccessToken = await refreshSession();
        if (newAccessToken) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;
          return client(originalRequest);
        }
        await clearSession();
      } catch {
        await clearSession();
      }
    }

    const method = String(originalRequest?.method || "GET").toUpperCase();
    const isIdempotent = method === "GET" || method === "HEAD";
    const retryCount = Number(originalRequest?._rateLimitRetries || 0);
    if (error.response?.status === 429 && originalRequest && isIdempotent && retryCount < 2) {
      originalRequest._rateLimitRetries = retryCount + 1;
      const retryAfterHeader = error.response.headers?.["retry-after"];
      const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
      const baseDelayMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 5000)
          : 1000 * Math.pow(2, retryCount);
      const jitterMs = Math.floor(Math.random() * 250);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs + jitterMs));
      return client(originalRequest);
    }

    return Promise.reject(error);
  }
);

/**
 * Axios-backed drop-in for the old `fetch` wrapper. Returns a Fetch-Response-
 * shaped shim `{ ok, status, json }` so every existing caller (e.g.
 * AuthContext) works without modification.
 *
 * All backend calls must go through this so the API can authenticate and
 * authorize the caller — the server derives identity from the token, not from
 * the request body.
 */
/**
 * POST multipart/form-data through the authenticated client.
 *
 * Axios sets the `Content-Type` boundary itself when given a FormData object,
 * so the caller must NOT set a Content-Type header — doing so would drop the
 * boundary and the server would reject the upload.
 */
export async function apiFetchMultipart(
  path: string,
  formData: FormData
): Promise<{ ok: boolean; status: number; json: () => Promise<any> }> {
  const res = await client.request({
    url: path,
    method: "POST",
    data: formData,
    validateStatus: () => true,
  });
  return {
    ok: res.status >= 200 && res.status < 300,
    status: res.status,
    json: async () => res.data,
  };
}

export async function apiFetch(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; json: () => Promise<any> }> {
  const headers = { ...((init.headers || {}) as Record<string, string>) };
  if (typeof init.body === "string" && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await client.request({
    url: path,
    method: (init.method as any) || "GET",
    data: init.body,
    headers: headers as any,
    // Never throw on non-2xx — mirror native fetch behaviour for this shim so
    // callers that check `.ok` keep working as expected.
    validateStatus: () => true,
  });
  return {
    ok: res.status >= 200 && res.status < 300,
    status: res.status,
    json: async () => res.data,
  };
}

/**
 * apiFetch + JSON parsing + throw on non-2xx (uses the server's error message).
 *
 * An API failure that carries the HTTP status, so callers can tell a permanent
 * rejection (4xx — e.g. a blocked send) from a transient one (network / 5xx)
 * and avoid retrying something that will never succeed.
 */
export async function apiJson<T = any>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  try {
    const headers = { ...(init.headers || {}) as Record<string, string> };
    if (typeof init.body === "string") {
      headers["Content-Type"] = "application/json";
    }
    const res = await client.request<T>({
      url: path,
      method: (init.method as any) || "GET",
      data: init.body,
      headers,
    });
    return res.data;
  } catch (err) {
      if (isAxiosError(err) && err.response) {
      const body = err.response.data as any;
      throw new ApiError(
        body?.error || body?.message || `Request failed (${err.response.status})`,
        err.response.status,
        body?.code,
        body
      );
    }
    throw err;
  }
}

/**
 * An API failure that carries the HTTP status, so callers can tell a permanent
 * rejection (4xx — e.g. a blocked send) from a transient one (network / 5xx)
 * and avoid retrying something that will never succeed.
 */
export { ApiError } from "./errors";

export async function updatePost(
  id: string | number,
  data: {
    content?: string;
    title?: string | null;
    technologies?: string[] | null;
    github_url?: string | null;
    image_url?: string | null;
    image_urls?: string[] | null;
    type?: string;
    kind?: PostKind;
    repository_type?: RepositoryType | null;
    repository_category?: string | null;
    live_url?: string | null;
    attachments?: PostAttachment[];
    mention_ids?: string[];
    preview_metadata?: any;
    visibility?: ContentVisibility;
    audience?: string[];
    allow_reposts?: boolean;
  }
): Promise<void> {
  return apiJson(`/posts/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deletePost(id: string | number): Promise<void> {
  return apiJson(`/posts/${id}`, { method: "DELETE" });
}

export async function updateComment(
  postId: string | number,
  commentId: string | number,
  content: string,
  mention_ids?: string[]
): Promise<void> {
  return apiJson(`/posts/${postId}/comments/${commentId}`, {
    method: "PUT",
    body: JSON.stringify({ content, ...(mention_ids ? { mention_ids } : {}) }),
  });
}

export async function deleteComment(
  postId: string | number,
  commentId: string | number
): Promise<void> {
  return apiJson(`/posts/${postId}/comments/${commentId}`, { method: "DELETE" });
}

export async function updateThesis(
  id: string | number,
  data: {
    title?: string;
    abstract?: string;
    category?: string;
    pdf_url?: string | null;
    visibility?: ContentVisibility;
    audience?: string[];
  }
): Promise<void> {
  return updatePost(id, {
    title: data.title,
    content: data.abstract,
    repository_category: data.category,
    visibility: data.visibility,
    audience: data.audience,
  });
}

export async function deleteThesis(id: string | number): Promise<void> {
  return deletePost(id);
}

export async function deleteAvatar(): Promise<{ message: string; avatar_url: null }> {
  return apiJson<{ message: string; avatar_url: null }>("/users/me/avatar", {
    method: "DELETE",
  });
}

/**
 * Fetches a short-lived signed URL for a thesis' manuscript.
 */
export async function getThesisFileUrl(id: string | number): Promise<string> {
  const data = await apiJson<{ url?: string; urls?: string[] }>(`/posts/${id}/file`);
  if (!data?.url) {
    throw new ApiError("Could not generate file URL", 404);
  }
  return data.url;
}

/**
 * Fetches a short-lived signed URL for a post's image.
 *
 * Post images live in the private `assets` bucket (migration 015), so the
 * client asks the backend, which checks visibility first, and gets back a
 * URL that expires after 5 minutes.
 */
export async function getPostImageUrl(id: string | number): Promise<string> {
  const data = await apiJson<{ url?: string; urls?: string[] }>(`/posts/${id}/file`);
  if (!data?.url) {
    throw new ApiError("Could not generate image URL", 404);
  }
  return data.url;
}

export async function getPostImageUrls(id: string | number): Promise<string[]> {
  const data = await apiJson<{ url?: string; urls?: string[] }>(`/posts/${id}/file`);
  if (data?.urls && Array.isArray(data.urls) && data.urls.length > 0) {
    return data.urls;
  }
  if (data?.url) {
    return [data.url];
  }
  return [];
}

/**
 * Absolute URL for a stored file key.
 *
 * The backend authorises the request and answers with a redirect to a
 * short-lived presigned URL, so the client never holds storage credentials and
 * the URL it renders stays valid as long as it keeps being requested. That is
 * why this is a plain string rather than a signed URL fetched ahead of time.
 *
 * @param key A `<category>/<filename>` key, as returned by `uploadToStorage`.
 */
export { fileUrl, resolveFileUrl, resolveFileUrls };

// ============================================================================
// Repost endpoints
// ============================================================================

export async function createRepost(postId: string | number, caption?: string): Promise<any> {
  return apiJson(`/posts/${postId}/repost`, {
    method: "POST",
    body: JSON.stringify({ caption }),
  });
}

export async function undoRepost(postId: string | number): Promise<any> {
  return apiJson(`/posts/${postId}/repost`, { method: "DELETE" });
}

export async function getReposts(postId: string | number): Promise<any[]> {
  return apiJson(`/posts/${postId}/reposts`);
}

// ============================================================================
// Report endpoints
// ============================================================================

export async function createReport(
  targetType: string,
  targetId: string | number,
  reason: string,
  note?: string
): Promise<any> {
  return apiJson("/reports", {
    method: "POST",
    body: JSON.stringify({ targetType, targetId, reason, note }),
  });
}

// ============================================================================
// Block endpoints
// ============================================================================

export async function blockUser(userId: string | number): Promise<any> {
  return apiJson("/blocks", {
    method: "POST",
    body: JSON.stringify({ blockedId: userId }),
  });
}

export async function unblockUser(userId: string | number): Promise<any> {
  return apiJson(`/blocks/${userId}`, { method: "DELETE" });
}

export async function listBlocked(): Promise<any[]> {
  return apiJson("/blocks");
}

// ============================================================================
// Profile endpoints
// ============================================================================

export async function dismissBanner(): Promise<any> {
  return apiJson("/users/me/banner-dismissed", { method: "PATCH" });
}

// ============================================================================
// Saved Posts endpoints
// ============================================================================

export async function savePost(postId: string | number): Promise<{ saved: boolean }> {
  return apiJson<{ saved: boolean }>(`/posts/${postId}/save`, { method: "POST" });
}

export async function unsavePost(postId: string | number): Promise<{ saved: boolean }> {
  return apiJson<{ saved: boolean }>(`/posts/${postId}/save`, { method: "DELETE" });
}

export async function getSavedPosts(
  limit: number = 20,
  cursor?: string | null
): Promise<{ posts: any[]; nextCursor: string | null }> {
  const params = new URLSearchParams();
  if (limit) params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  const q = params.toString();
  return apiJson<{ posts: any[]; nextCursor: string | null }>(`/posts/saved${q ? `?${q}` : ""}`);
}

// ============================================================================
// Search endpoints
// ============================================================================

export async function searchEverything(
  query: string,
  type: "all" | "people" | "posts" | "theses" = "all",
  limit: number = 20
): Promise<any> {
  const params = new URLSearchParams();
  params.set("q", query);
  params.set("type", type);
  params.set("limit", String(limit));
  return apiJson(`/search?${params.toString()}`);
}

export async function getSearchSuggestions(query: string, limit: number = 6): Promise<any[]> {
  const params = new URLSearchParams();
  params.set("q", query);
  params.set("limit", String(limit));
  return apiJson<any[]>(`/search/suggestions?${params.toString()}`);
}

// ============================================================================
// Post Adapter Helper
// ============================================================================

export function adaptPost(row: any): any {
  if (!row) return null;
  const authorName = row.author?.full_name || row.author?.name || "Unknown Author";
  const initials = (authorName.split(" ").map((n: string) => n[0]).join("").substring(0, 2) || "LC").toUpperCase();
  const authorAvatarUrl = resolveFileUrl(row.author?.avatar_url || row.author?.avatarUrl);
  return {
    id: String(row.id),
    author: {
      id: row.author?.id || row.author_id,
      name: authorName,
      initials,
      avatarColor: row.author?.avatarColor || "#BFDBFE",
      avatarUrl: authorAvatarUrl,
      course: row.author?.department_name || row.department_name || "—",
      yearLevel: row.author?.year_level || "—",
      username: row.author?.username,
    },
    title: row.title || "",
    description: row.content || row.description || "",
    content: row.content || undefined,
    type: row.type || "text",
    tags: row.technologies || row.tags || [],
    previewUrl: row.github_url || row.preview_url || row.previewUrl,
    imageUrl: resolveFileUrl(row.image_url || row.imageUrl) || undefined,
    image_urls: resolveFileUrls(
      Array.isArray(row.image_urls)
        ? row.image_urls
        : Array.isArray(row.imageUrls)
        ? row.imageUrls
        : row.image_url
        ? [row.image_url]
        : []
    ),
    preview_metadata: row.preview_metadata || null,
    likes: Number(row.like_count ?? row.likes ?? 0),
    comments: Number(row.comment_count ?? row.comments ?? 0),
    createdAt: row.created_at ? new Date(row.created_at).toLocaleDateString() : (row.createdAt || "Just now"),
    rawDate: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    isLiked: Boolean(row.is_liked ?? row.isLiked),
    is_saved: Boolean(row.is_saved),
    visibility: row.visibility || "public",
    repost_count: row.repost_count || 0,
    allow_reposts: row.allow_reposts !== false,
    edited_at: row.edited_at || null,
    deleted_at: row.deleted_at || null,
    kind: row.kind || "post",
    post_kind: row.post_kind,
    repository_type: row.repository_type || null,
    repository_category: row.repository_category || null,
    live_url: row.live_url || null,
    attachments: Array.isArray(row.attachments)
      ? row.attachments.map((att: any) => ({
          ...att,
          url: resolveFileUrl(att.url || att.storage_key),
        }))
      : [],
    mentions: Array.isArray(row.mentions) ? row.mentions : [],
    repost: row.repost
      ? {
          id: row.repost.id,
          caption: row.repost.caption,
          created_at: row.repost.created_at,
          reposter: {
            ...(row.repost.reposter || row.reposter || {}),
            id: row.repost.reposter?.id || row.reposter?.id || row.repost.reposter_id || row.author_id,
            name:
              row.repost.reposter?.full_name ||
              row.repost.reposter?.name ||
              row.reposter?.full_name ||
              authorName,
            initials: (
              (
                row.repost.reposter?.full_name ||
                row.repost.reposter?.name ||
                row.reposter?.full_name ||
                authorName
              )
                .split(" ")
                .map((n: string) => n[0])
                .join("")
                .substring(0, 2) || "LC"
            ).toUpperCase(),
            avatarUrl: resolveFileUrl(
              row.repost.reposter?.avatar_url ||
                row.repost.reposter?.avatarUrl ||
                row.reposter?.avatar_url
            ),
            course: row.repost.reposter?.department_name || row.reposter?.department_name || "—",
            yearLevel: row.repost.reposter?.year_level || row.reposter?.year_level || "—",
            username: row.repost.reposter?.username || row.reposter?.username,
          },
        }
      : undefined,
  };
}

// ============================================================================
// User Profile endpoints
// ============================================================================

export interface UserProfileData {
  id: string;
  username: string;
  email?: string | null;
  full_name: string;
  avatar_url?: string | null;
  cover_url?: string | null;
  note?: string | null;
  note_updated_at?: string | null;
  note_visibility?: "public" | "friends" | "custom" | "private" | null;
  note_audience?: string[];
  bio?: string | null;
  year_level?: string | null;
  role: string;
  skills: string[];
  department_id?: string | null;
  course_id?: string | null;
  department_name?: string | null;
  course_name?: string | null;
  contact_email?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  twitter_url?: string | null;
  relationship_status?: string | null;
  gender?: string | null;
  created_at: string;
  verified_status?: string | null;
  friendship: "friend" | "pending_out" | "pending_in" | "none";
  is_self: boolean;
  stats: {
    posts_count: number;
    theses_count: number;
    friends_count: number;
  };
}

export async function getUserProfile(userId: string): Promise<UserProfileData> {
  return apiJson<UserProfileData>(`/users/${userId}/profile`);
}

export interface UserPhoto {
  id: string;
  image_url: string | null;
  image_urls: string[] | null;
  created_at: string;
}

export async function updateCover(coverUrl: string): Promise<{ message: string; cover_url: string }> {
  return apiJson<{ message: string; cover_url: string }>('/users/me/cover', {
    method: 'PUT',
    body: JSON.stringify({ cover_url: coverUrl }),
  });
}

export async function removeCover(): Promise<{ message: string; cover_url: null }> {
  return apiJson<{ message: string; cover_url: null }>('/users/me/cover', {
    method: 'DELETE',
  });
}

export async function updateNote(
  note: string | null,
  visibility?: "public" | "friends" | "custom" | "private",
  audience?: string[]
): Promise<UserProfileData> {
  return apiJson<UserProfileData>('/users/me/note', {
    method: 'PUT',
    body: JSON.stringify({
      note,
      ...(visibility ? { visibility } : {}),
      ...(visibility === 'custom' && Array.isArray(audience) ? { audience } : {}),
    }),
  });
}

export async function deleteNote(): Promise<{ message: string; note: null }> {
  return apiJson<{ message: string; note: null }>('/users/me/note', {
    method: 'DELETE',
  });
}

export async function getUserFriends(userId: string, limit: number = 50): Promise<any[]> {
  return apiJson<any[]>(`/users/${userId}/friends?limit=${limit}`);
}

export async function getUserPhotos(userId: string, limit: number = 30): Promise<UserPhoto[]> {
  return apiJson<UserPhoto[]>(`/users/${userId}/photos?limit=${limit}`);
}

// ============================================================================
// Saved Collections endpoints
// ============================================================================

export interface SavedCollection {
  id: string;
  name: string;
  is_private: boolean;
  item_count: number;
  cover_image?: string | null;
  created_at: string;
}

export async function getSavedCollections(): Promise<SavedCollection[]> {
  const data = await apiJson<SavedCollection[]>("/posts/saved/collections");
  return Array.isArray(data) ? data : [];
}

export async function createSavedCollection(name: string, isPrivate = true): Promise<SavedCollection> {
  return apiJson<SavedCollection>("/posts/saved/collections", {
    method: "POST",
    body: JSON.stringify({ name, is_private: isPrivate }),
  });
}

export async function addItemToCollection(collectionId: string, postId: string): Promise<any> {
  return apiJson(`/posts/saved/collections/${collectionId}/items`, {
    method: "POST",
    body: JSON.stringify({ postId }),
  });
}

export async function removeItemFromCollection(collectionId: string, postId: string): Promise<any> {
  return apiJson(`/posts/saved/collections/${collectionId}/items/${postId}`, {
    method: "DELETE",
  });
}

export async function deleteSavedCollection(collectionId: string): Promise<any> {
  return apiJson(`/posts/saved/collections/${collectionId}`, {
    method: "DELETE",
  });
}
