import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { XIcon } from "../icons";
import { ORBIT_UI_ATTR } from "../constants";
import { useStableId } from "../utils/use-stable-id";

interface ConfirmDialogProps {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  busy: boolean;
  /** What went wrong the last time, said and shown above the buttons. */
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A question before something that can't be undone. The browser's own modal dialog, so the rest of the
 * page is inert, whatever the project stacks on it. It opens on Cancel, the safe answer; Escape, the
 * close button and a click beside it are the same answer.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { labels, language } = useAnnotationsSafe();
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useStableId("orbit-dialog-title");
  const bodyId = useStableId("orbit-dialog-body");

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    cancelRef.current?.focus();
  }, []);

  // On its way it can't be called back.
  const cancel = () => {
    if (!busy) onCancel();
  };

  return createPortal(
    React.createElement(
      "dialog",
      {
        ref,
        className: "orbit-root orbit-dialog orbit-glass-pane",
        role: "alertdialog",
        // A click on its text keeps the focus in here, and so the keys.
        tabIndex: -1,
        lang: language,
        "aria-labelledby": titleId,
        "aria-describedby": bodyId,
        [ORBIT_UI_ATTR]: "",
        onCancel: (e: React.SyntheticEvent) => {
          e.preventDefault();
          cancel();
        },
        // Neither the thread behind it nor Orbit's shortcuts hear what is typed here.
        onKeyDown: (e: React.KeyboardEvent) => {
          e.stopPropagation();
          if (e.key !== "Escape") return;
          e.preventDefault();
          cancel();
        },
        // The dialog's own box is all content: a click on the element itself is on its backdrop.
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          if (e.target === e.currentTarget) cancel();
        },
      },
      React.createElement(
        "div",
        { className: "orbit-dialog__content" },
        React.createElement(
          "div",
          { className: "orbit-dialog__head" },
          React.createElement("h2", { id: titleId, className: "orbit-dialog__title" }, title),
          React.createElement(
            "button",
            { type: "button", className: "orbit-icon-button", onClick: cancel, "aria-label": labels.close },
            React.createElement(XIcon, { size: 16 })
          )
        ),
        React.createElement("p", { id: bodyId, className: "orbit-dialog__body" }, body),
        error && React.createElement("p", { className: "orbit-error orbit-dialog__error", role: "alert" }, error),
        React.createElement(
          "div",
          { className: "orbit-dialog__actions" },
          React.createElement(
            "button",
            { ref: cancelRef, type: "button", className: "orbit-dialog__button", onClick: cancel },
            cancelLabel
          ),
          React.createElement(
            "button",
            {
              type: "button",
              className: "orbit-dialog__button orbit-dialog__button--danger",
              onClick: () => {
                if (!busy) onConfirm();
              },
              // Not `disabled`: that would drop the focus out of the dialog while it waits.
              "aria-disabled": busy || undefined,
            },
            confirmLabel
          )
        )
      )
    ),
    document.body
  );
}
