import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { answerId } from "../utils/threads";
import type { Comment } from "../types";

/**
 * What the viewer has read, per project on this origin: for each thread, the comments that were
 * in it when it was last open. `{ [project]: { [annotationId]: key[] } }`.
 */
const STORAGE_KEY = "@strakzat/orbit:seen";

type Seen = Record<string, string[]>;

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** A comment, and again once it has an answer: an answer is something new to read as well. */
function keyOf(comment: Comment): string {
  return comment.antwoord ? answerId(comment.id) : comment.id;
}

function loadAll(): Record<string, Seen> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function save(project: string, seen: Seen) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadAll(), [project]: seen }));
  } catch {
    // Storage refused: what was read is remembered as long as the page.
  }
}

/**
 * Which threads have something the viewer has not read: a comment that was not there when they
 * last had the thread open, or an answer that came since. Their own comments do not count. Read
 * after mount, so a server-rendered page and its first client render agree; until then nothing
 * is unread.
 */
export function useSeen(
  project: string,
  comments: Comment[],
  viewerName: string,
  /** By id, what this browser wrote: without a name, the viewer's own comment is "Anonymous" too. */
  ownIds: Record<string, unknown>
) {
  const [seen, setSeen] = useState<Seen | null>(null);

  useIsomorphicLayoutEffect(() => setSeen(loadAll()[project] ?? {}), [project]);

  const { unseen, unseenReplies } = useMemo(() => {
    const unseen = new Set<string>();
    // Of those, the replies themselves, an old `Antwoord` among them.
    const unseenReplies = new Set<string>();
    if (!seen) return { unseen, unseenReplies };
    for (const comment of comments) {
      if (!comment.annotationId || comment.deleted || comment.delivery) continue;
      if (seen[comment.annotationId]?.includes(keyOf(comment))) continue;
      const own = comment.id in ownIds || (!!viewerName && comment.auteur === viewerName);
      if (!own) unseen.add(comment.annotationId);
      if (comment.antwoord) unseenReplies.add(answerId(comment.id));
      if (comment.parentId && !own) unseenReplies.add(comment.id);
    }
    return { unseen, unseenReplies };
  }, [seen, comments, viewerName, ownIds]);

  /** A thread is open: everything in it now is read. The other threads on its element are not. */
  const markSeen = useCallback(
    (inThread: (comment: Comment) => boolean) => {
      setSeen((prev) => {
        if (!prev) return prev;
        let next = prev;
        for (const id of new Set(comments.filter(inThread).map((c) => c.annotationId))) {
          if (!id) continue;
          const before = prev[id] ?? [];
          const keys = comments
            .filter((c) => c.annotationId === id && (inThread(c) || before.includes(keyOf(c))))
            .map(keyOf);
          if (keys.length === before.length && keys.every((k) => before.includes(k))) continue;
          next = { ...next, [id]: keys };
        }
        if (next !== prev) save(project, next);
        return next;
      });
    },
    [comments, project]
  );

  return { unseen, unseenReplies, markSeen };
}
