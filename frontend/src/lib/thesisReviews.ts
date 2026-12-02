import { apiJson } from "./api";

export type IsoDimensionKey =
  | "functional_suitability"
  | "reliability"
  | "usability"
  | "security"
  | "maintainability";

export const ISO_DIMENSIONS: { key: IsoDimensionKey; label: string; hint: string }[] = [
  { key: "functional_suitability", label: "Functional Suitability", hint: "Completeness & accuracy of core features" },
  { key: "reliability", label: "Reliability", hint: "Stability, error handling & recovery" },
  { key: "usability", label: "Usability", hint: "Clarity, learnability & accessibility" },
  { key: "security", label: "Security", hint: "Data protection, auth & access control" },
  { key: "maintainability", label: "Maintainability", hint: "Modularity, readability & testability" },
];

export type ThesisReview = {
  id: string;
  post_id: string;
  reviewer_id: string;
  functional_suitability: number;
  reliability: number;
  usability: number;
  security: number;
  maintainability: number;
  rating: number;
  endorsed: boolean;
  opinion: string;
  recommendations?: string | null;
  suggestions?: string | null;
  side_notes?: string | null;
  created_at: string;
  updated_at: string;
  reviewer_name?: string | null;
  reviewer_username?: string | null;
  reviewer_department?: string | null;
};

export type ThesisReviewSummary = {
  review_count?: number;
  mean_rating?: number | null;
  endorsed: boolean;
  department_name?: string | null;
  dimensions?: Record<IsoDimensionKey, number | null>;
};

export type ThesisReviewsResponse = {
  reviews: ThesisReview[];
  summary: ThesisReviewSummary;
  can_review: boolean;
};

export type ThesisReviewQueueItem = {
  id: string;
  title: string;
  content: string | null;
  author_id: string;
  author_department_id: string | null;
  created_at: string;
  author_name: string | null;
  author_username: string | null;
  department_name: string | null;
  my_review_id?: string | null;
  my_functional_suitability?: number | null;
  my_reliability?: number | null;
  my_usability?: number | null;
  my_security?: number | null;
  my_maintainability?: number | null;
  my_rating?: number | null;
  my_endorsed?: boolean | null;
  my_opinion?: string | null;
  my_recommendations?: string | null;
  my_suggestions?: string | null;
  my_side_notes?: string | null;
  my_reviewed_at?: string | null;
};

export type UpsertThesisReviewPayload = {
  rating: number;
  opinion: string;
  recommendations?: string;
  suggestions?: string;
  side_notes?: string;
};

export const getThesisReviews = (postId: string) =>
  apiJson<ThesisReviewsResponse>(`/posts/${postId}/reviews`);

export const getThesisReviewSummary = (postId: string) =>
  apiJson<ThesisReviewSummary>(`/posts/${postId}/reviews/summary`);

export const upsertThesisReview = (postId: string, payload: UpsertThesisReviewPayload) =>
  apiJson<ThesisReview>(`/posts/${postId}/reviews`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const deleteThesisReview = (postId: string, reviewId: string) =>
  apiJson<{ deleted: boolean; id: string }>(`/posts/${postId}/reviews/${reviewId}`, {
    method: "DELETE",
  });

export const getFacultyReviewQueue = (limit = 25) =>
  apiJson<{ items: ThesisReviewQueueItem[] }>(`/reviews/queue?limit=${limit}`);
