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
    expect(groups.map((g) => [g.page, g.comments.map((c) => c.id)])).toEqual([
      [null, ["d", "e"]], ["/", ["b"]], ["/klanten", ["a", "c"]],
    ]);
  });
});

describe("annotationsByPage", () => {
  const read = (annotations: Annotation[], comments: Comment[]) =>
    annotationsByPage(annotations, comments).map((g) => [
      g.page,
      g.annotations.map((a) => [a.annotation.id, a.feedback.map((c) => c.id)]),
      g.other.map((c) => c.id),
    ]);

  it("has feedback under its annotation, whichever page it was given on, and the rest with its page", () => {
    expect(
      read(
        [annotation("1", "/klanten"), annotation("2", "global")],
        [comment("a", "/x", { annotationId: "2" }), comment("b", "/klanten"), comment("c", "/leeg"), comment("d", "/klanten", { annotationId: "1" })]
      )
    ).toEqual([
      [null, [["2", ["a"]]], []],
      ["/klanten", [["1", ["d"]]], ["b"]],
      ["/leeg", [], ["c"]],
    ]);
  });

  it("puts feedback with the narrowest target it matches", () => {
    expect(
      read(
        [annotation("1", "/k/:id"), annotation("2", "/k/nieuw"), annotation("3", "/?panel=plan"), annotation("4", "/")],
        [comment("a", "/k/jan"), comment("b", "/k/nieuw"), comment("c", "/?panel=plan"), comment("d", "/?panel=x")]
      )
    ).toEqual([
      ["/", [["4", []]], ["d"]],
      ["/?panel=plan", [["3", []]], ["c"]],
      ["/k/:id", [["1", []]], ["a"]],
      ["/k/nieuw", [["2", []]], ["b"]],
    ]);
  });
});
