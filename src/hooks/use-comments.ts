import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { renderWithHtmlToImage, screenshotFeedback } from "../utils/screenshot";
import { postComment } from "../utils/post-comment";
import { visibleComments } from "../utils/threads";
import { RETRY_MS } from "./use-all-comments";
import type { Comment } from "../types";

interface UseCommentsProps {
  apiBase: string;
  project: string;
  annotationId: string;
  label: string;
  enabled: boolean;
  /** Feedback on a component: its name, sent with the comment. */
  component?: string;
  /** The element the viewer picked, outlined in the screenshot: for a component, one of many. */
  target?: HTMLElement | null;
}

interface UseCommentsReturn {
  /** The thread, oldest first. With `comments.replies` on also the replies in it, by `parentId`. */
  comments: Comment[];
  isLoading: boolean;
  error: string | null;
  submitComment: (data: { auteur: string; comment: string }) => Promise<void>;
  sendComment: (data: { auteur: string; comment: string }) => void;
}

export function useComments({
  apiBase: apiBaseProp,
  project,
  annotationId,
  label,
  enabled,
  component,
  target,
}: UseCommentsProps): UseCommentsReturn {
  const [apiBase, setApiBase] = useState(apiBaseProp || "");
  const [comments, setComments] = useState<Comment[]>([]);

  useEffect(() => {
    if (!apiBaseProp) setApiBase(window.location.origin);
  }, [apiBaseProp]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    describeVariants,
    commentsConfig,
    rememberOwnComment,
    deletedCommentIds,
    tourStep,
    allComments,
    allReplies,
    addTourComment,
    sendFeedback,
  } = useAnnotationsSafe();
  // During the tour the threads are samples: nothing is fetched, and nothing leaves the browser.
  const touring = tourStep !== null;
  const setting = commentsConfig?.screenshot ?? true;
  const capture = setting === false ? null : setting === true ? renderWithHtmlToImage : setting;
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const failedAtRef = useRef(0);
  const requestRef = useRef(0);
  const warnedRef = useRef(false);

  const fetchComments = useCallback(async () => {
    if (!enabled || touring) return;
    // After a failure, again two minutes on: one blip must not end the thread until a remount.
    if (failedAtRef.current && Date.now() - failedAtRef.current < RETRY_MS) return;

    const url = `${apiBase}/api/comments?project=${encodeURIComponent(project)}&annotationId=${encodeURIComponent(annotationId)}`;
    // Only the latest request counts: a slow poll must not undo the fetch after a new comment.
    const request = ++requestRef.current;

    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: Comment[] = await res.json();
      if (request !== requestRef.current) return;
      setComments(data);
      setError(null);
      failedAtRef.current = 0;
    } catch (err) {
      if (request !== requestRef.current) return;
      const message = err instanceof Error ? err.message : "Fout bij ophalen comments";
      setError(message);
      failedAtRef.current = Date.now();
      if (!warnedRef.current) {
        warnedRef.current = true;
        console.warn(`[@strakzat/orbit] Comments API niet beschikbaar: ${message}`);
      }
    }
  }, [apiBase, project, annotationId, enabled, touring]);

  useEffect(() => {
    if (!enabled || touring) {
      setComments([]);
      return;
    }

    setIsLoading(true);
    fetchComments().finally(() => setIsLoading(false));

    intervalRef.current = setInterval(fetchComments, 30_000);
    return () => {
      requestRef.current += 1;
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchComments, enabled, touring]);

  /** What has to be read now, while the page is as the viewer saw it, and the sending itself. */
  const prepare = useCallback(
    (data: { auteur: string; comment: string }) => {
      const shooting = capture ? screenshotFeedback(annotationId, capture, label, target) : Promise.resolve(null);
      // The variants the comment was written in, as they stand when it is sent.
      const varianten = describeVariants();
      const pagina = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";

      const deliver = async () => {
        const created = await postComment(
          apiBase,
          {
            project,
            annotationId,
            auteur: data.auteur,
            comment: data.comment,
            pagina,
            label,
            ...(varianten ? { varianten } : {}),
            ...(component ? { component } : {}),
          },
          await shooting
        );
        // The API's key to delete it again; a route of a project's own may not give one.
        if (created?.deleteToken) rememberOwnComment(created.id, created.deleteToken);
        return created;
      };

      return { varianten, deliver };
    },
    [apiBase, project, annotationId, label, component, target, describeVariants, capture, rememberOwnComment]
  );

  /** Sends and waits: for a composer that stays open, under a thread. */
  const submitComment = useCallback(
    async (data: { auteur: string; comment: string }) => {
      if (touring) return addTourComment({ ...data, annotationId, label, component });
      await prepare(data).deliver();
      // The API just answered, and the viewer waits to see their comment.
      failedAtRef.current = 0;
      await fetchComments();
    },
    [annotationId, label, component, prepare, fetchComments, touring, addTourComment]
  );

  /** Sends in the background: the comment is on the page at once, and a failure comes back. */
  const sendComment = useCallback(
    (data: { auteur: string; comment: string }) => {
      if (touring) return addTourComment({ ...data, annotationId, label, component });
      const { varianten, deliver } = prepare(data);
      sendFeedback({ ...data, annotationId, label, component, varianten: varianten || undefined }, deliver);
    },
    [annotationId, label, component, prepare, sendFeedback, touring, addTourComment]
  );

  const withReplies = !!commentsConfig?.replies;
  const shown = useMemo(() => {
    if (!enabled) return [];
    const known = [...allComments, ...allReplies].filter((c) => c.annotationId === annotationId);
    // Oldest first, as a thread reads, from the context's newest-first list.
    if (touring) return known.reverse();
    // What the page's own list has and this one not yet: on its way, or just sent from here.
    const fetched = new Set(comments.map((c) => c.id));
    const thread = [...comments, ...known.filter((c) => !fetched.has(c.id))];
    // A comment deleted here leaves at once, not on the next poll.
    return visibleComments(thread, { replies: withReplies, deletedIds: deletedCommentIds });
  }, [comments, deletedCommentIds, touring, enabled, allComments, allReplies, annotationId, withReplies]);

  return { comments: shown, isLoading, error, submitComment, sendComment };
}
