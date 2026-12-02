const { z } = require("zod");
const { normalizeRole, SELECTABLE_ROLES } = require("../utils/roles");
const { parseKey } = require("../services/filePolicy");

/**
 * Request body schemas + a `validate` middleware.
 *
 * Rules (see Security_plan.md Phase 4):
 *  - every write endpoint declares an explicit shape;
 *  - unknown keys are rejected (`.strict()`), which blocks attempts to inject
 *    `author_id` / `user_id` / `uploader_id` / `role` / `id`;
 *  - identity is never accepted from the body — it is derived from the verified
 *    token in the controllers.
 */

/** http(s) URL only (blocks `javascript:`, `data:`, etc.). */
const HttpUrl = z
  .string()
  .trim()
  .max(2048)
  .transform((val) => (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(val) ? val : `https://${val}`))
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "Must be a valid http(s) URL");

/**
 * A bucket-relative storage object key, for example `posts/1/2.jpg`.
 *
 * The API stores *only* the object key, never the full public URL, so the
 * database can be rendered with the names the files actually have. Unsafe
 * paths and arbitrary external URLs are rejected.
 */
const StorageKey = z
  .string()
  .trim()
  .max(512)
  .refine(
    (value) =>
      /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+$/.test(value) &&
      !value.includes("..") &&
      !/^https?:\/\//i.test(value) &&
      !/^file:/i.test(value),
    "Must be a storage object key"
  );

const optionalText = (max) => z.string().trim().max(max).nullable().optional();
const optionalUrl = () => HttpUrl.nullable().optional();
const optionalStorageUrl = () => StorageKey.nullable().optional();
const stringArray = (maxItems, maxLen) =>
  z.array(z.string().trim().max(maxLen)).max(maxItems).nullable().optional();

/** UUID shape (catalog + profile references). */
const optionalUuid = () => z.string().uuid().nullable().optional();
const requiredUuid = () => z.string().uuid();

const previewMetadataSchema = z
  .object({
    title: z.string().max(300).nullable().optional(),
    description: z.string().max(2000).nullable().optional(),
    image: HttpUrl.nullable().optional(),
    siteName: z.string().max(200).nullable().optional(),
    site_name: z.string().max(200).nullable().optional(),
    url: HttpUrl,
    links: z.array(HttpUrl).max(5).optional(),
  })
  .strict()
  .nullable()
  .optional();

// ---- content visibility (posts & theses) -----------------------------------
// The enforcement lives in `visible_posts()` / `visible_theses()` in Postgres
// (migration 014); these schemas only validate what a client may ask for.
// `custom` must carry an explicit, non-empty audience.
const Visibility = z.enum(["public", "department", "friends", "custom", "private"]);
const Audience = z.array(z.string().uuid()).max(500);

const withCustomAudienceRule = (schema) =>
  schema.superRefine((value, ctx) => {
    if (
      value.visibility === "custom" &&
      !(Array.isArray(value.audience) && value.audience.length > 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["audience"],
        message: "A custom-visibility item needs at least one friend in its audience",
      });
    }
  });

// ---- attachments -----------------------------------------------------------
const AttachmentMime = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/msword",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "text/csv",
  "application/octet-stream",
]);

const normalizeAttachmentMime = (mime, fileName) => {
  const ext = (fileName || "").split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "application/pdf";
  if (ext === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (ext === "pptx") return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  if (ext === "doc") return "application/msword";
  if (ext === "ppt") return "application/vnd.ms-powerpoint";
  if (ext === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (ext === "xls") return "application/vnd.ms-excel";
  if (ext === "csv") return "text/csv";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  return mime && mime !== "application/octet-stream" ? mime : "application/pdf";
};

const attachmentSchema = z.preprocess(
  (val) => {
    if (val && typeof val === "object") {
      const mime = normalizeAttachmentMime(val.mime_type, val.file_name);
      return { ...val, mime_type: mime };
    }
    return val;
  },
  z
    .object({
      storage_key: StorageKey,
      file_name: z.string().trim().min(1).max(255),
      mime_type: AttachmentMime,
      size_bytes: z.number().int().min(0).nullable().optional(),
      sort_order: z.number().int().min(0).optional(),
      preview_keys: z.array(z.string().trim().min(1).max(255)).max(10).optional(),
      page_count: z.number().int().min(0).nullable().optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
      const isImageMime = data.mime_type.startsWith("image/");
      const isImageKey = data.storage_key.startsWith("posts/");
      const isDocMime = !isImageMime;
      const isDocKey =
        data.storage_key.startsWith("documents/") ||
        data.storage_key.startsWith("theses/");

      if (isImageMime && !isImageKey) {
        ctx.addIssue({
          code: "custom",
          path: ["storage_key"],
          message: "Image attachment storage_key must start with posts/",
        });
      } else if (isDocMime && !isDocKey) {
        ctx.addIssue({
          code: "custom",
          path: ["storage_key"],
          message: "Document attachment storage_key must start with documents/ or theses/",
        });
      }
    })
);

// ---- posts -----------------------------------------------------------------
const postFields = {
  content: z.string().max(5000).nullable().optional(),
  type: z.enum(["text", "image", "project", "capstone", "website", "thesis", "discussion"]).optional(),
  kind: z.enum(["discussion", "repository", "announcement"]).optional(),
  repository_type: z.enum(["project", "capstone", "thesis"]).nullable().optional(),
  repository_category: optionalText(100),
  live_url: optionalUrl(),
  title: optionalText(200),
  technologies: stringArray(30, 40),
  github_url: optionalUrl(),
  image_url: optionalStorageUrl(),
  image_urls: z.array(StorageKey).max(4).nullable().optional(),
  attachments: z.array(attachmentSchema).max(10).optional(),
  preview_metadata: previewMetadataSchema,
  visibility: Visibility.optional(),
  audience: Audience.optional(),
  allow_reposts: z.boolean().optional(),
  mention_ids: z.array(z.string().trim().min(1)).max(50).optional(),
};

const withPostContentRule = (schema) =>
  schema.superRefine((data, ctx) => {
    const isRepository = data.kind === "repository";
    if (isRepository) {
      if (!data.repository_type) {
        ctx.addIssue({
          code: "custom",
          path: ["repository_type"],
          message: "repository_type is required when kind is repository",
        });
      }
    } else if (data.kind && data.kind !== "repository") {
      if (data.repository_type) {
        ctx.addIssue({
          code: "custom",
          path: ["repository_type"],
          message: "repository_type is only allowed when kind is repository",
        });
      }
    }

    if (data.kind === "repository" && data.repository_type === "thesis") {
      const hasDoc =
        Array.isArray(data.attachments) &&
        data.attachments.some((a) => !a.mime_type.startsWith("image/"));
      if (!hasDoc) {
        ctx.addIssue({
          code: "custom",
          path: ["attachments"],
          message: "A thesis must have at least one document attachment",
        });
      }
    }

    if (Array.isArray(data.attachments)) {
      const imageCount = data.attachments.filter((a) =>
        a.mime_type.startsWith("image/")
      ).length;
      if (imageCount > 4) {
        ctx.addIssue({
          code: "custom",
          path: ["attachments"],
          message: "Cannot attach more than 4 images",
        });
      }
    }

    const hasContent = Boolean(data.content && data.content.trim().length > 0);
    const hasTitle = Boolean(data.title && data.title.trim().length > 0);
    const hasImage = Boolean(
      data.image_url ||
        (Array.isArray(data.image_urls) && data.image_urls.length > 0)
    );
    const hasPreview = Boolean(
      data.preview_metadata || data.github_url || data.live_url
    );
    const hasAttachment = Boolean(
      Array.isArray(data.attachments) && data.attachments.length > 0
    );

    if (!hasContent && !hasTitle && !hasImage && !hasPreview && !hasAttachment) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message:
          "A post must have at least content, an image, a title, a link, or an attachment",
      });
    }
  });

const createPostSchema = withPostContentRule(withCustomAudienceRule(z.object(postFields).strict()));
const updatePostSchema = withCustomAudienceRule(z.object(postFields).strict());

// ---- comments --------------------------------------------------------------
const createCommentSchema = z
  .object({
    content: z.string().trim().min(1).max(2000),
    mention_ids: z.array(z.string().trim().min(1)).max(50).optional(),
  })
  .strict();

// Author edit: same shape as creation — identity is never accepted from the
// body, so `.strict()` rejects an attempted `user_id`/`post_id` override.
const updateCommentSchema = z
  .object({
    content: z.string().trim().min(1).max(2000),
    mention_ids: z.array(z.string().trim().min(1)).max(50).optional(),
  })
  .strict();

// ---- catalog: departments & courses (admin-managed runtime data) -----------
const departmentFields = {
  name: z.string().trim().min(1).max(200),
  code: optionalText(20),
  sort_order: z.number().int().min(0).max(100000).optional(),
};

const createDepartmentSchema = z.object(departmentFields).strict();
const updateDepartmentSchema = z.object(departmentFields).partial().strict();

const courseFields = {
  department_id: requiredUuid(),
  name: z.string().trim().min(1).max(200),
  code: optionalText(20),
  sort_order: z.number().int().min(0).max(100000).optional(),
};

const createCourseSchema = z.object(courseFields).strict();
const updateCourseSchema = z
  .object({
    department_id: requiredUuid().optional(),
    name: z.string().trim().min(1).max(200).optional(),
    code: optionalText(20),
    sort_order: z.number().int().min(0).max(100000).optional(),
  })
  .strict();

const createAcademicLevelSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    code: optionalText(50),
    sort_order: z.number().int().min(0).max(100000).optional(),
  })
  .strict();

const updateAcademicLevelSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100).optional(),
    code: optionalText(50),
    sort_order: z.number().int().min(0).max(100000).optional(),
    active: z.boolean().optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

// ---- identity verification (migrations 016, 042) -----------------------------
// Student ID: 4-20 chars of [A-Za-z0-9-], stored uppercased. No roster exists
// to validate against, so the admin review *is* the identity check.
const studentIdSchema = z
  .string()
  .trim()
  .min(4, "Student ID must be at least 4 characters")
  .max(20, "Student ID must be at most 20 characters")
  .regex(/^[A-Za-z0-9-]+$/, "Student ID may only contain letters, numbers, and hyphens")
  .transform((v) => v.toUpperCase());

// Staff ID format is temporary — one constant to change when the real format
// arrives. Kept separate from the student shape so the two can diverge.
const STAFF_ID_RE = /^[A-Z]{2,4}-\d{4,8}$/;
const STAFF_ID_MESSAGE = "Staff ID must look like ADM-00123";
const staffIdSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => STAFF_ID_RE.test(v), STAFF_ID_MESSAGE);

/**
 * The submitted fields are the union of every role's form; which ones are
 * required depends on the caller's role, so that split lives in the controller
 * (it is the layer that knows the role). `verification_otp` must have been
 * issued to the same school account and is single-use.
 */
const verificationSubmitSchema = z
  .object({
    // Which role the requester is asking for. Required in practice for a
    // 'user' account (the controller enforces it); optional for an account
    // whose profile already fixes the role.
    role: z.enum(SELECTABLE_ROLES).optional(),
    full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(200),
    student_id: studentIdSchema,
    department_id: requiredUuid().nullable().optional(),
    course_id: requiredUuid().nullable().optional(),
    year_level: z.string().trim().min(1).max(50).nullable().optional().or(z.literal("")),
    birthdate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Birthdate must be YYYY-MM-DD").refine((d) => {
      const [yearStr, monthStr, dayStr] = d.split("-");
      const year = parseInt(yearStr, 10);
      const month = parseInt(monthStr, 10);
      const day = parseInt(dayStr, 10);
      if (month < 1 || month > 12 || day < 1 || day > 31) return false;
      const date = new Date(year, month - 1, day);
      if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return false;
      const today = new Date();
      return date < today && date > new Date("1900-01-01");
    }, "Birthdate must be a valid calendar date in the past"),
    otp_code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit code we emailed you")
      .optional()
      .or(z.literal("")),
  })
  .strict();

// Sending a verification code takes no body: the address is the caller's own
// school account, never a value from the client.
const verificationOtpSchema = z.object({}).strict();

// Used by the decline endpoint only: the note is optional but, when present,
// must explain why so the student can fix and resubmit.
const verificationDecisionSchema = z
  .object({
    note: z.string().trim().min(3, "Give a reason of at least 3 characters").max(300),
    kind: z.enum(["campus", "guest"]).optional(),
  })
  .strict();

const guestDeclarationSchema = z
  .object({
    purpose: z.string().trim().min(1, "Purpose is required").max(500),
    affiliation_type: z.enum([
      "student_elsewhere",
      "faculty_elsewhere",
      "professional",
      "researcher",
      "other",
    ]),
    affiliation_name: z.string().trim().min(1, "Affiliation name is required").max(200),
    location: z.string().trim().max(200).optional().nullable(),
  })
  .strict();

// Login identifier: email or student ID. Branching on "@" happens in the
// controller, so the schema accepts either shape. Bounds are deliberately loose:
// a malformed password must fall through to the generic 401, not a validation
// error that tells the caller their guess was the right shape.
const loginIdentifierSchema = z
  .object({
    identifier: z.string().trim().min(1).max(254),
    password: z.string().min(1).max(200),
  })
  .strict();

// Signup OTP verification. The password is re-submitted here and compared
// against the bcrypt hash captured at request time: nothing decryptable is ever
// stored, and the hash cannot be replayed as the password.
const verifySignupSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Must be a valid email address"),
    token: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
    password: z.string().min(1).max(72),
  })
  .strict();

// Resend signup OTP: same email validation as signup verification.
const resendSignupSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Must be a valid email address"),
  })
  .strict();

  /** Request signup: stores a pending row and sends the code.
  * The password is bcrypt-hashed before it touches the database.
  */
 const requestSignupSchema = z
   .object({
     email: z
       .string()
       .trim()
       .toLowerCase()
       .email("Must be a valid email address"),
     password: z
       .string()
       .min(8, "Password must be at least 8 characters")
       .max(72, "Password too long"),
     full_name: z
       .string()
       .trim()
       .min(2, "Full name must be at least 2 characters")
       .max(200, "Full name too long"),
   })
   .strict();

 /** Password reset request: email only. The response is identical whether or
  * not the address is registered, so the shape is deliberately minimal.
  */
 const requestPasswordResetSchema = z
   .object({
     email: z
       .string()
       .trim()
       .toLowerCase()
       .email("Must be a valid email address"),
   })
   .strict();

 /** Password reset verify: code + new password. The password is re-submitted
  * and handed straight to the admin client; nothing recoverable is stored.
  */
 const verifyPasswordResetSchema = z
   .object({
     email: z
       .string()
       .trim()
       .toLowerCase()
       .email("Must be a valid email address"),
     token: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
     password: z.string().min(8, "Password must be at least 8 characters").max(72, "Password too long"),
   })
   .strict();

/**
 * MFA challenge: verifies a TOTP code during login.
 * Uses a short-lived challenge token returned by the first-factor login.
 */
const mfaChallengeSchema = z
  .object({
    challenge_token: z.string().min(1),
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
  })
  .strict();

// ---- profiles --------------------------------------------------------------
const profileFields = {
  username: optionalText(50),
  full_name: optionalText(200),
  avatar_url: optionalStorageUrl(),
  bio: optionalText(1000),
  course: optionalText(100),
  year_level: optionalText(50),
  skills: stringArray(30, 40),
  // Catalog references. A non-admin may CLAIM these once while unset (the
  // profile-completion gate); changing an existing value is admin-only, which
  // the controller enforces.
  department_id: optionalUuid(),
  course_id: optionalUuid(),
  contact_email: optionalText(255),
  facebook_url: optionalText(255),
  instagram_url: optionalText(255),
  twitter_url: optionalText(255),
  relationship_status: optionalText(50),
  gender: optionalText(50),
  contact_scope: z.enum(["public", "organization", "private"]).optional(),
};

// Self-provisioning: no `role`/`id` accepted (server assigns them).
const createProfileSchema = z.object(profileFields).strict();

// Profile edit: `role` is allowed through the schema so admins can change it;
// the controller strips it for non-admins.
const updateProfileSchema = z
  .object({
    ...profileFields,
    role: z
      .enum([
        "user",
        "student",
        "faculty",
        "departmentAdmin",
        "department_admin",
        "admin",
        "superadmin",
        "superAdmin",
      ])
      .optional(),
    // Per-user "who can message me" preference (Messaging_plan.md §4).
    message_policy: z.enum(["everyone", "department", "selected", "nobody"]).optional(),
  })
  .strict();

// ---- messaging, friends & social settings (Messaging_plan.md §4–§11) -------
// Identity (sender_id / recipient_id / user_id) is never accepted here: it comes
// from the verified token. `.strict()` rejects an attempted override.

const createConversationSchema = z.object({ peer_id: requiredUuid() }).strict();

const sendMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(4000),
    client_msg_id: z.string().uuid(),
  })
  .strict();

const markReadSchema = z
  .object({ upto_seq: z.number().int().min(0).optional().default(0) })
  .strict();

// `mute_minutes: null` clears the mute (see messageModel.muteConversation).
const muteConversationSchema = z
  .object({ mute_minutes: z.number().int().min(1).max(525600).nullable() })
  .strict();

const reportMessageSchema = z
  .object({ reason: z.string().trim().max(500).optional() })
  .strict();

const messagePolicySchema = z
  .object({
    message_policy: z.enum(["everyone", "department", "selected", "nobody"]),
    department_ids: z.array(z.string().uuid()).max(200).optional(),
  })
  .strict();

const presenceModes = ["online", "away", "busy", "dnd", "invisible"];

const presenceSchema = z.object({ mode: z.enum(presenceModes) }).strict();

const noteSchema = z
  .object({
    note: z.string().trim().max(60).nullable().optional(),
    visibility: z.enum(["public", "friends", "custom", "private"]).optional(),
    audience: z.array(z.string().min(1)).max(200).optional(),
  })
  .strict();

const heartbeatSchema = z
  .object({
    mode: z.enum(presenceModes).optional(),
    last_seen_visible: z.boolean().optional(),
  })
  .strict();

const deviceTokenSchema = z
  .object({
    token: z.string().trim().min(1).max(500),
    platform: z.enum(["ios", "android", "web"]),
  })
  .strict();

const deleteDeviceTokenSchema = z
  .object({ token: z.string().trim().min(1).max(500) })
  .strict();

const snapReactionSchema = z
  .object({
    reaction: z.string().trim().min(1).max(30).optional().default("heart"),
  })
  .strict();

/**
 * A snap's media must be a key the uploader produced: `snaps/<32-hex>.<ext>`.
 *
 * Anything else — an absolute URL, another category's key, a traversal path —
 * is refused. Without this a snap could point at an off-platform host, turning
 * every viewer into a beacon for whoever owns that URL.
 */
const SnapMediaKey = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((value) => parseKey(value)?.category === "snaps", {
    message: "media_key must be a snaps/ storage key",
  });

const createSnapSchema = z
  .object({
    media_key: SnapMediaKey,
    media_type: z.enum(["image", "video"]),
    caption: z.string().trim().max(300).nullable().optional(),
    visibility: z.enum(["public", "friends", "department", "private"]).optional().default("public"),
  })
  .strict();

/**
 * A comment body: required, trimmed, and bounded. Trimming happens here so the
 * stored value and the rendered value can never disagree on whitespace.
 */
const createSnapCommentSchema = z
  .object({
    body: z.string().trim().min(1, "Comment cannot be empty").max(500),
    parent_id: requiredUuid().nullable().optional(),
  })
  .strict();

const friendRequestSchema = z.object({ addressee_id: requiredUuid() }).strict();

// ---- admin console (SPEC-superadmin-console.md) ----------------------------
const CanonicalRole = z.enum([
  "user",
  "student",
  "alumni",
  "faculty",
  "departmentAdmin",
  "admin",
  "superadmin",
]);

const reasonField = z.string().trim().min(3, "Give a reason of at least 3 characters").max(500);

const roleChangeSchema = z
  .object({ role: CanonicalRole, reason: reasonField })
  .strict();

const renameUserSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(200),
    reason: reasonField,
  })
  .strict();

const suspendUserSchema = z
  .object({
    reason: reasonField,
    until: z.string().trim().datetime({ offset: true }).nullable().optional(),
  })
  .strict();

const reasonBodySchema = z.object({ reason: reasonField }).strict();

// Account deletion removed per policy. Manual DB query only.

const announcementAudienceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("all") }).strict(),
  z.object({ type: z.literal("role"), role: CanonicalRole }).strict(),
  z
    .object({ type: z.literal("department"), department_id: requiredUuid() })
    .strict(),
  z.object({ type: z.literal("course"), course_id: requiredUuid() }).strict(),
  z
    .object({
      type: z.literal("year_level"),
      year_level: z.string().trim().min(1).max(50),
    })
    .strict(),
]);

const announcementSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    body: z.string().trim().min(3).max(2000),
    audience: announcementAudienceSchema,
    pinned: z.boolean().optional().default(false),
    expires_at: z
      .string()
      .trim()
      .datetime({ offset: true })
      .nullable()
      .optional()
      .default(null),
  })
  .strict();

/**
 * Editing an announcement after it was sent. Every field is optional; the
 * audience is absent on purpose — the notification fan-out is a snapshot, so
 * changing who it was for is a delete-and-repost, not an edit.
 */
const announcementUpdateSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    body: z.string().trim().min(3).max(2000).optional(),
    pinned: z.boolean().optional(),
    expires_at: z.string().trim().datetime({ offset: true }).nullable().optional(),
  })
  .strict();

/**
 * Validates `req.body` against `schema`. On success the parsed (typed, trimmed)
 * value replaces `req.body`. On failure returns 400 with per-field messages and
 * never touches the database.
 */
// Schemas whose forms are driven by the admin console, which sends a few extra
// UI-only keys. Those keys are stripped and the remaining body is still
// validated against the schema — the schema itself is never bypassed.
const ADMIN_LENIENT_SCHEMAS = new Set([
  createPostSchema,
  updatePostSchema,
  createCommentSchema,
  updateCommentSchema,
]);

const validate = (schema) => (req, res, next) => {
  let result = schema.safeParse(req.body ?? {});

  // Tolerate unknown keys from admin forms without weakening field validation.
  // An earlier version called next() on any failure that carried content or a
  // title, which let an admin request send an invalid `visibility`,
  // `image_urls`, or `department_id` straight into the model.
  if (!result.success && ADMIN_LENIENT_SCHEMAS.has(schema)) {
    const role = normalizeRole(req.profile?.role);
    const isAdmin = role === "superadmin" || role === "admin";
    const issues = result.error.issues;

    if (
      isAdmin &&
      issues.length > 0 &&
      issues.every((issue) => issue.code === "unrecognized_keys")
    ) {
      const body = { ...(req.body ?? {}) };
      for (const issue of issues) {
        for (const key of issue.keys ?? []) delete body[key];
      }
      result = schema.safeParse(body);
    }
  }

  if (!result.success) {
    // `unrecognized_keys` carries an empty path, so expand it into one entry per
    // rejected key — the caller needs to know exactly which key was refused.
    const fields = result.error.issues.flatMap((issue) => {
      if (issue.code === "unrecognized_keys" && Array.isArray(issue.keys)) {
        return issue.keys.map((key) => ({
          path: key,
          message: `Unrecognized key: "${key}" is not accepted here`,
        }));
      }
      return [{ path: issue.path.join(".") || "(root)", message: issue.message }];
    });

    return res.status(400).json({ error: "Validation failed", fields });
  }
  req.body = result.data;
  return next();
};

  /**
   * Brevo webhook payload validation.
   * POST /api/email/webhook/brevo
   */
  const brevoWebhookSchema = z
    .object({
      event: z.string(), // "bounce"
      email: z.string().email(),
      reason: z.string().optional(),
      code: z.union([z.string(), z.number()]).optional(),
      type: z.string().optional(), // "hard" | "soft"
      timestamp: z.number().optional(),
    })
    .strict();

  const isoScoreSchema = z.number().int().min(1, "Score must be between 1 and 5").max(5, "Score must be between 1 and 5");

const thesisReviewSubmitSchema = z
  .object({
    rating: isoScoreSchema.optional(),
    functional_suitability: isoScoreSchema.optional(),
    reliability: isoScoreSchema.optional(),
    usability: isoScoreSchema.optional(),
    security: isoScoreSchema.optional(),
    maintainability: isoScoreSchema.optional(),
    opinion: z
      .string()
      .trim()
      .min(20, "Opinion must be at least 20 characters")
      .max(2000, "Opinion must be at most 2000 characters"),
    recommendations: z.string().trim().max(2000).optional().nullable(),
    suggestions: z.string().trim().max(2000).optional().nullable(),
    side_notes: z.string().trim().max(2000).optional().nullable(),
  })
  .strict()
  .refine(
    (v) =>
      typeof v.rating === "number" ||
      (typeof v.functional_suitability === "number" &&
        typeof v.reliability === "number" &&
        typeof v.usability === "number" &&
        typeof v.security === "number" &&
        typeof v.maintainability === "number"),
    { message: "Please provide a rating between 1 and 5" }
  );

module.exports = {
  validate,
  attachmentSchema,
  createPostSchema,
  updatePostSchema,
  createCommentSchema,
  updateCommentSchema,
  createProfileSchema,
  updateProfileSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  createCourseSchema,
  updateCourseSchema,
  createAcademicLevelSchema,
  updateAcademicLevelSchema,
  createConversationSchema,
  sendMessageSchema,
  markReadSchema,
  muteConversationSchema,
  reportMessageSchema,
  messagePolicySchema,
  noteSchema,
  presenceSchema,
  heartbeatSchema,
  deviceTokenSchema,
  deleteDeviceTokenSchema,
  friendRequestSchema,
  roleChangeSchema,
  renameUserSchema,
  suspendUserSchema,
  reasonBodySchema,
  announcementSchema,
  announcementAudienceSchema,
  announcementUpdateSchema,
  studentIdSchema,
  staffIdSchema,
  verificationSubmitSchema,
  verificationOtpSchema,
  verificationDecisionSchema,
  guestDeclarationSchema,
  loginIdentifierSchema,
  verifySignupSchema,
  resendSignupSchema,
  requestSignupSchema,
    requestPasswordResetSchema,
    verifyPasswordResetSchema,
      brevoWebhookSchema,
    mfaChallengeSchema,
    createSnapSchema,
    snapReactionSchema,
    createSnapCommentSchema,
    thesisReviewSubmitSchema,
  };
