import { apiJson } from "./api";
import type { PostAttachment } from "../types";

export interface DocumentGrant {
  id: string;
  max_opens: number;
  opens_used: number;
  expires_at: string;
  created_at: string;
}

export interface DocumentAccessRequest {
  id: string;
  post_id: string;
  status: "pending" | "approved" | "declined" | "revoked";
  reason: string;
  submitted_at: string;
  decided_at?: string | null;
  decision_note?: string | null;
  post_title?: string;
  requester?: {
    id: string;
    username: string;
    full_name: string;
    avatar_url?: string | null;
    department_name?: string | null;
  };
}

export interface DocumentAccessStatus {
  postId: string;
  isOwner: boolean;
  isGuest: boolean;
  canReadFull: boolean;
  grant: DocumentGrant | null;
  latestRequest: DocumentAccessRequest | null;
  previewKeys: string[];
  pageCount: number | null;
  attachment: PostAttachment | null;
}

export function getDocumentAccessStatus(postId: string | number): Promise<DocumentAccessStatus> {
  return apiJson<DocumentAccessStatus>(`/document-access/posts/${encodeURIComponent(String(postId))}/status`);
}

export function requestDocumentAccess(postId: string | number, reason: string): Promise<DocumentAccessRequest> {
  return apiJson<DocumentAccessRequest>(`/document-access/posts/${encodeURIComponent(String(postId))}/requests`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function listIncomingDocumentRequests(postId?: string | number): Promise<{
  requests: DocumentAccessRequest[];
  grants: any[];
}> {
  const qs = postId ? `?postId=${encodeURIComponent(String(postId))}` : "";
  return apiJson(`/document-access/requests/incoming${qs}`);
}

export function decideDocumentRequest(
  requestId: string,
  decision: "approved" | "declined",
  options?: { max_opens?: number; expires_in_days?: number; note?: string }
): Promise<any> {
  return apiJson(`/document-access/requests/${encodeURIComponent(requestId)}/decision`, {
    method: "POST",
    body: JSON.stringify({
      decision,
      ...(options?.max_opens ? { max_opens: options.max_opens } : {}),
      ...(options?.expires_in_days ? { expires_in_days: options.expires_in_days } : {}),
      ...(options?.note ? { note: options.note } : {}),
    }),
  });
}

export function revokeDocumentGrant(grantId: string): Promise<any> {
  return apiJson(`/document-access/grants/${encodeURIComponent(grantId)}/revoke`, {
    method: "POST",
  });
}
