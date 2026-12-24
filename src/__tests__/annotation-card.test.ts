import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnotationCard } from "../components/annotation-card";

const row = (target: string, hidePage = false) =>
  renderToStaticMarkup(
    React.createElement(AnnotationCard, {
      annotation: { id: "a", target, title: "Title", body: "Body", author: "Jasper", date: "2026-12-24" },
      isActive: false,
      isHovered: false,
      hidePage,
      onSelect: () => {},
      onHoverStart: () => {},
      onHoverEnd: () => {},
    })
  );

describe("where an annotation is, in its row", () => {
  it("tells pages apart that only differ in their query", () => {
    expect(row("?panel=kpi")).toContain("Home / ?panel=kpi<");
    expect(row("/projects/3?tab=kpi")).toContain("projects / 3 / ?tab=kpi<");
  });

  it("says nothing on a list of one page, or for an annotation that is everywhere", () => {
    expect(row("/projects", true)).not.toContain("orbit-card__foot");
    expect(row("global")).not.toContain("orbit-card__foot");
  });
});
