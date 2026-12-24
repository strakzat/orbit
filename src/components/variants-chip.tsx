import React from "react";
import { createPortal } from "react-dom";
import { SlidersIcon } from "../icons";
import { cx } from "../utils/cx";
import { splitVariantText } from "../utils/variants";
import { useStableId } from "../utils/use-stable-id";
import { useTip } from "../hooks/use-tip";

interface VariantsChipProps {
  label: string;
  /** The variants off their default, as they read. */
  lines: string[];
}

/** That a comment was written in other variants, and in a tooltip which. */
export function VariantsChip({ label, lines }: VariantsChipProps) {
  const { open, place, anchorRef, tipRef, anchorProps } = useTip<HTMLDivElement>();
  const descriptionId = useStableId("orbit-variants-chip");

  return React.createElement(
    "div",
    { className: "orbit-comment__variants" },
    React.createElement(
      "button",
      {
        ref: anchorRef,
        type: "button",
        className: "orbit-comment__variants-chip",
        "aria-describedby": descriptionId,
        ...anchorProps,
      },
      React.createElement(SlidersIcon, { size: 12 }),
      label
    ),
    React.createElement("span", { id: descriptionId, className: "orbit-sr-only" }, lines.join(", ")),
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
              place && "orbit-variants-tip--placed",
              open === "focus" && "orbit-variants-tip--now"
            ),
            style: place ?? undefined,
          },
          lines.map((line) => {
            const { title, value } = splitVariantText(line);
            return React.createElement(
              React.Fragment,
              { key: line },
              React.createElement("span", { className: "orbit-variants-tip__value" }, value),
              React.createElement("span", { className: "orbit-variants-tip__title" }, title)
            );
          })
        ),
        document.body
      )
  );
}
