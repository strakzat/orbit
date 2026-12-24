import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { useTip } from "../hooks/use-tip";
import { SmileIcon } from "../icons";
import { cx } from "../utils/cx";
import { EMOJIS, groupEmoji } from "../utils/emoji";

interface EmojiPickerProps {
  open: boolean;
  /** The emoji the viewer already gave here. */
  mine: ReadonlySet<string>;
  buttonRef: React.RefObject<HTMLButtonElement>;
  onOpenChange: (open: boolean) => void;
  onPick: (emoji: string) => void;
}

/** The smiley in a comment's head, and the row of emoji that opens over that head. */
export function EmojiPicker({ open, mine, buttonRef, onOpenChange, onPick }: EmojiPickerProps) {
  const { labels } = useAnnotationsSafe();
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) rowRef.current?.querySelector("button")?.focus();
  }, [open]);

  const close = () => {
    onOpenChange(false);
    buttonRef.current?.focus();
  };

  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "button",
      {
        ref: buttonRef,
        type: "button",
        className: cx("orbit-icon-button", "orbit-comment__action", "orbit-comment__emoji-add"),
        onClick: () => onOpenChange(true),
        "aria-label": labels.emojiAdd,
        "aria-expanded": open,
        title: labels.emojiAdd,
      },
      React.createElement(SmileIcon, { size: 14 })
    ),
    open &&
      React.createElement(
        "div",
        {
          ref: rowRef,
          // Safari gives a clicked button no focus: then this has it, and it isn't a click beside.
          tabIndex: -1,
          role: "group",
          "aria-label": labels.emojiAdd,
          className: "orbit-emoji-picker",
          onBlur: (e: React.FocusEvent<HTMLElement>) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onOpenChange(false);
          },
          // Escape closes the innermost first: the row, not the thread around it.
          onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              close();
              return;
            }
            const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (!step) return;
            e.preventDefault();
            const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
            const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
            buttons[(at + step + buttons.length) % buttons.length].focus();
          },
        },
        EMOJIS.map((emoji) =>
          React.createElement(
            "button",
            {
              key: emoji,
              type: "button",
              className: "orbit-emoji-picker__option",
              "aria-pressed": mine.has(emoji),
              onClick: (e: React.MouseEvent) => {
                // The second half of a double click on the smiley, which is under this row now.
                if (e.detail > 1) return;
                close();
                onPick(emoji);
              },
            },
            emoji
          )
        )
      )
  );
}

interface EmojiChipsProps {
  groups: ReturnType<typeof groupEmoji>;
  onToggle: (emoji: string) => void;
}

/** What was given, under the comment: per emoji how many, and in a tooltip who. */
export function EmojiChips({ groups, onToggle }: EmojiChipsProps) {
  return React.createElement(
    "div",
    { className: "orbit-comment__emoji" },
    groups.map((group) =>
      React.createElement(EmojiChip, { key: group.emoji, ...group, onToggle: () => onToggle(group.emoji) })
    )
  );
}

function EmojiChip({ emoji, others, mine, onToggle }: EmojiChipsProps["groups"][number] & { onToggle: () => void }) {
  const { labels } = useAnnotationsSafe();
  const { open, place, anchorRef, tipRef, anchorProps } = useTip<HTMLDivElement>();
  const names = [...(mine ? [labels.emojiYou] : []), ...others].join(", ");
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "button",
      {
        ref: anchorRef,
        type: "button",
        className: "orbit-emoji-chip",
        "aria-pressed": mine,
        "aria-label": `${emoji} ${names}`,
        onClick: onToggle,
        ...anchorProps,
      },
      React.createElement("span", { className: "orbit-emoji-chip__sign" }, emoji),
      others.length + (mine ? 1 : 0)
    ),
    open &&
      createPortal(
        React.createElement(
          "div",
          {
            ref: tipRef,
            "aria-hidden": true,
            className: cx(
              "orbit-root",
              "orbit-variants-tip",
              "orbit-emoji-tip",
              place && "orbit-variants-tip--placed",
              open === "focus" && "orbit-variants-tip--now"
            ),
            style: place ?? undefined,
          },
          names
        ),
        document.body
      )
  );
}
