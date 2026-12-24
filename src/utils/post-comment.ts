import { SendFailureError, failureFromResponse } from "./send-failure";
import type { Comment } from "../types";

// A Notion upload takes seconds, not this: past it, the viewer hears about it.
export const SEND_TIMEOUT_MS = 30_000;

type CommentBody = { project: string } & Pick<
  Comment,
  "annotationId" | "auteur" | "comment" | "pagina" | "label" | "varianten" | "component" | "parentId"
>;

/**
 * POSTs a comment or a reply. Throws a `SendFailureError` when the API refuses it. Whoever calls it
 * checks for the tour first: nothing leaves the browser then.
 */
export async function postComment(
  apiBase: string,
  body: CommentBody,
  screenshot?: string | null
): Promise<{ id: string; deleteToken?: string } | null> {
  const send = (withScreenshot: boolean) => {
    // A server that never answers would leave the comment on "Versturen…" for ever.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
    return fetch(`${apiBase || window.location.origin}/api/comments`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, ...(withScreenshot && screenshot ? { screenshot } : {}) }),
    }).finally(() => clearTimeout(timeout));
  };
  let res = await send(true);
  // A route with a body limit (Next.js: 1 MB) refuses the screenshot; the comment goes without.
  if (res.status === 413 && screenshot) res = await send(false);
  if (!res.ok) {
    const refusal = await res.json().catch(() => null);
    throw new SendFailureError(
      failureFromResponse(res.status, refusal?.code),
      `HTTP ${res.status}${refusal?.error ? `: ${refusal.error}` : ""}`
    );
  }
  const created = await res.json().catch(() => null);
  return typeof created?.id === "string" ? created : null;
}
