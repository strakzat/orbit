import React from "react";
import { useAnnotations } from "../context/use-annotations";
import { useComments } from "../hooks/use-comments";
import { ChevronLeftIcon, XIcon } from "../icons";
import { fill } from "../labels";
import { isComponentWide } from "../utils/route-matching";
import { ThreadSections } from "./annotation-popover";
import { InstanceComments } from "./instance-comments";
import { PlaceTrail } from "./place-trail";
import type { Annotation, Comment } from "../types";

/** A thread opened from the panel: an annotation with its feedback, or feedback. By `threadIdOf`,
    that is one comment, or with `comments.replies` off everything on its element. */
export type PanelThread =
  | { kind: "annotation"; annotation: Annotation }
  | { kind: "feedback"; id: string; annotationId: string; label: string; component?: string; pagina?: string };

export const panelThreadOf = (comment: Comment, id: string): PanelThread => ({
  kind: "feedback",
  id,
  annotationId: comment.annotationId ?? "",
  // No label is no label: the selector is not one, and would be sent as one.
  label: comment.label ?? "",
  component: comment.component,
  pagina: comment.pagina,
});

interface ThreadPageProps {
  thread: PanelThread;
  /** In a popover on the page instead of the panel: it is already where the viewer is, and the open
      thread there is `activeAnnotationId`. */
  onPin?: boolean;
  /** In the overview, beside its list: its bar says where it is, and Back is only for where there is
      no list beside it (the stylesheet hides it). */
  beside?: boolean;
  /** The view it was opened from: the back button's text. */
  backLabel: string;
  backRef: React.Ref<HTMLButtonElement>;
  onBack: () => void;
  onClose: () => void;
  /** The comment it is about was deleted: there is no thread left. */
  onGone: () => void;
  /** Goes from a component's thread to the thread of one of its instances. */
  onOpenInstance: (comment: Comment) => void;
}

/**
 * A thread as a page of the panel, pushed over the list it was opened from. The panel is where
 * you browse; reading one item stays there too, rather than in a popover on the page that the
 * panel can sit on top of. The panel keeps the element in the spotlight while it is open, so the
 * page still says where it is.
 */
export function ThreadPage({ thread, onPin, beside, backLabel, backRef, onBack, onClose, onGone, onOpenInstance }: ThreadPageProps) {
  const { labels, commentsConfig, refreshComments, markSeen, setPanelThreadId, panelExpanded, allComments, threadIdOf } =
    useAnnotations();

  const annotationId = thread.kind === "annotation" ? thread.annotation.id : thread.annotationId;
  const threadId = thread.kind === "annotation" ? annotationId : thread.id;

  // The comment it is about, and the last there was of it: deleted, it still has to slide out.
  const withReplies = !!commentsConfig?.replies;
  const found =
    withReplies && thread.kind === "feedback" ? allComments.find((c) => threadIdOf(c) === threadId) : undefined;
  const lastRef = React.useRef(found);
  if (found) lastRef.current = found;
  const isGone = !found && !!lastRef.current;
  const onGoneRef = React.useRef(onGone);
  onGoneRef.current = onGone;
  React.useEffect(() => {
    if (isGone) onGoneRef.current();
  }, [isGone]);

  // Open, its thread is read: also what arrives while it is (markSeen follows the comments).
  React.useEffect(() => markSeen(threadId), [threadId, markSeen]);

  const isLeaving = !!beside && !panelExpanded;
  // Open, the viewer sees the prototype as the thread was written in it.
  React.useEffect(() => {
    // On its way out with the overview, it is the small panel's to say.
    if (onPin || isLeaving) return;
    setPanelThreadId(threadId);
    return () => setPanelThreadId(null);
  }, [onPin, isLeaving, threadId, setPanelThreadId]);
  const label = thread.kind === "annotation" ? thread.annotation.title : thread.label;

  const { comments, isLoading, error, submitComment } = useComments({
    apiBase: commentsConfig?.apiBase ?? "",
    project: commentsConfig?.project ?? "",
    annotationId,
    threadId: thread.kind === "feedback" ? threadId : undefined,
    label,
    // Also while it slides out after Back: emptied then, it would slide out blank. The panel
    // unmounts it once it is out.
    enabled: !!commentsConfig,
    component: thread.kind === "feedback" ? thread.component : undefined,
  });

  const header =
    thread.kind === "feedback"
      ? // Old feedback without a label: the selector, to show something, never to send.
        React.createElement(
          PlaceTrail,
          isComponentWide(thread)
            ? { className: "orbit-mono", component: thread.component }
            : {
                className: "orbit-mono",
                component: thread.component,
                pagina: onPin ? undefined : thread.pagina,
                element: thread.label || thread.annotationId,
              }
        )
      : undefined;

  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "div",
      { className: "orbit-panel__header" },
      React.createElement(
        "button",
        {
          ref: backRef,
          type: "button",
          className: "orbit-back",
          onClick: onBack,
          "aria-label": fill(labels.threadBack, { view: backLabel }),
        },
        React.createElement(ChevronLeftIcon, { size: 16 }),
        backLabel
      ),
      !beside && React.createElement(
        "button",
        {
          type: "button",
          className: "orbit-icon-button",
          onClick: onClose,
          "aria-label": onPin ? labels.close : labels.closePanel,
        },
        React.createElement(XIcon, { size: 16 })
      )
    ),
    React.createElement(
      "div",
      { className: "orbit-thread-page orbit-thread-page--composed" },
      React.createElement(ThreadSections, {
        draftKey: threadId,
        bar: beside,
        about: lastRef.current,
        annotation: thread.kind === "annotation" ? thread.annotation : undefined,
        header,
        extra:
          thread.kind === "feedback" && thread.component && isComponentWide(thread)
            ? React.createElement(InstanceComments, { component: thread.component, onOpen: onOpenInstance })
            : undefined,
        showComments: !!commentsConfig,
        comments,
        isLoading,
        error,
        // The list behind it, its tab and the rail count the new comment at once, not at the next poll.
        onSubmit: async (data) => {
          await submitComment(data);
          void refreshComments();
        },
      })
    )
  );
}
