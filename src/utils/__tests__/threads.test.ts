import { describe, expect, it } from "vitest";
import { flatThread, isOpen, visibleComments } from "../threads";
import type { Comment } from "../../types";

const comment = (id: string, extra: Partial<Comment> = {}): Comment => ({
  id,
  auteur: "Klant",
  comment: id,
  status: "Open",
  antwoord: null,
  aangemaakt: "2026-12-01T00:00:00.000Z",
  ...extra,
});
const reply = (id: string, parentId: string, extra: Partial<Comment> = {}) => comment(id, { parentId, ...extra });
const none = new Set<string>();
const ids = (list: Comment[]) => list.map((c) => c.id);

describe("flatThread", () => {
  it("is one list, oldest first", () => {
    const list = [
      reply("late", "a", { aangemaakt: "2026-12-09" }),
      reply("early", "a", { aangemaakt: "2026-12-08" }),
      comment("a"),
    ];
    expect(ids(flatThread(list, "Strakzat"))).toEqual(["a", "early", "late"]);
  });

  it("puts an old answer right after its comment, as a reply from us", () => {
    const list = [comment("a", { antwoord: "Gedaan" }), reply("b", "a", { aangemaakt: "2026-12-02" })];
    const thread = flatThread(list, "Strakzat");
    expect(thread.map((c) => c.comment)).toEqual(["a", "Gedaan", "b"]);
    expect(thread[1]).toMatchObject({ auteur: "Strakzat", parentId: "a", aangemaakt: "" });
  });
});

describe("visibleComments", () => {
  const list = [comment("a", { varianten: "Rol: x" }), reply("b", "a"), reply("c", "b"), comment("d")];

  it("hangs every reply on the comment itself, however deep its row is", () => {
    const shown = visibleComments(list, { replies: true, deletedIds: none });
    expect(shown.map((c) => c.parentId)).toEqual([undefined, "a", "a", undefined]);
  });

  it("puts a reply where its comment is, also when its row doesn't say", () => {
    const [, hung] = visibleComments([comment("a", { annotationId: "x", pagina: "/p" }), reply("b", "a")], {
      replies: true,
      deletedIds: none,
    });
    expect(hung).toMatchObject({ annotationId: "x", pagina: "/p" });
  });

  it("drops what hangs under something deleted", () => {
    expect(ids(visibleComments(list, { replies: true, deletedIds: new Set(["a"]) }))).toEqual(["d"]);
    expect(ids(visibleComments(list, { replies: true, deletedIds: new Set(["b"]) }))).toEqual(["a", "d"]);
    expect(ids(visibleComments(list, { replies: true, deletedIds: new Set(["c"]) }))).toEqual(["a", "b", "d"]);
  });

  it("shows only comments without replies", () => {
    expect(ids(visibleComments(list, { replies: false, deletedIds: none }))).toEqual(["a", "d"]);
    expect(ids(visibleComments(list, { replies: false, deletedIds: new Set(["a"]) }))).toEqual(["d"]);
  });

  it("leaves out a reply to nothing, and survives two that answer each other", () => {
    const loop = [comment("a"), reply("b", "gone"), reply("c", "d"), reply("d", "c")];
    expect(ids(visibleComments(loop, { replies: true, deletedIds: none }))).toEqual(["a"]);
  });
});

describe("isOpen", () => {
  it("counts declined feedback as done", () => {
    expect(isOpen("In review")).toBe(true);
    expect(isOpen("Opgelost")).toBe(false);
    expect(isOpen("Afgewezen")).toBe(false);
  });
});
