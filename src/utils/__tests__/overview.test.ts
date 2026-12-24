import { describe, expect, it } from "vitest";
import { annotationsByPage, feedbackByPage } from "../overview";
import type { Annotation, Comment } from "../../types";

const annotation = (id: string, target: string) => ({ id, target, title: id, body: "", author: "S", date: "2026-12-24" }) as Annotation;
const comment = (id: string, pagina?: string, extra: Partial<Comment> = {}) =>
  ({ id, pagina, auteur: "K", comment: id, status: "Open", antwoord: null, aangemaakt: "", annotationId: `#${id}`, ...extra }) as Comment;
const wide = { component: "Bar", annotationId: '[data-orbit-component="Bar"]' };

describe("feedbackByPage", () => {
  it("is a group per page, what is everywhere first, a query no page of its own", () => {
    const groups = feedbackByPage([
      comment("a", "/klanten?tab=2"), comment("b", "/"), comment("c", "/klanten/"), comment("d"), comment("e", "/x", wide),
    ]);
    expect(groups.map((g) => [g.page, g.items.map((c) => c.id)])).toEqual([
      [null, ["d", "e"]], ["/", ["b"]], ["/klanten", ["a", "c"]],
    ]);
  });
});

describe("annotationsByPage", () => {
  it("is a group per target, one way to write a route", () => {
    const groups = annotationsByPage([
      annotation("1", "/k/:id"), annotation("2", "global"), annotation("3", "?panel=plan"), annotation("4", "/"), annotation("5", "k/:id/"),
    ]);
    expect(groups.map((g) => [g.page, g.items.map((a) => a.id)])).toEqual([
      [null, ["2"]], ["/", ["4"]], ["/?panel=plan", ["3"]], ["/k/:id", ["1", "5"]],
    ]);
  });
});
