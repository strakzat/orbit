import { describe, expect, it } from "vitest";
import { buildThread, isOpen, repliesOf, visibleComments, type ThreadNode } from "../threads";
import type { Comment } from "../../types";

const comment = (id: string, extra: Partial<Comment> = {}): Comment => ({
  id,
  auteur: "Klant",
  comment: id,
  status: "Open",
  antwoord: null,
  aangemaakt: `2026-12-0${id.length}T00:00:00.000Z`,
  ...extra,
});
const reply = (id: string, parentId: string, extra: Partial<Comment> = {}) => comment(id, { parentId, ...extra });
const none = new Set<string>();

/** A tree as nested ids: `a(b(c) d)`. */
const shape = (nodes: ThreadNode[]): string =>
  nodes.map((n) => n.comment.id + (n.replies.length ? `(${shape(n.replies)})` : "")).join(" ");

describe("buildThread", () => {
  it("nests replies under what they answer, oldest first", () => {
    const list = [
      comment("a"),
      reply("late", "a", { aangemaakt: "2026-12-09" }),
      reply("early", "a", { aangemaakt: "2026-12-08" }),
      reply("deep", "early"),
      comment("b"),
    ];
    expect(shape(buildThread(list, "Strakzat"))).toBe("a(early(deep) late) b");
  });

  it("shows an old answer as the first reply, and answers to it hang on the comment", () => {
    const [node] = buildThread([comment("a", { antwoord: "Gedaan" }), reply("b", "a")], "Strakzat");
    expect(node.replies.map((r) => r.comment.comment)).toEqual(["Gedaan", "b"]);
    expect(node.replies[0].comment.auteur).toBe("Strakzat");
    expect(node.replies[0].target.id).toBe("a");
    expect(repliesOf(node)).toHaveLength(2);
  });

  it("leaves out a reply to nothing, and survives two that answer each other", () => {
    const list = [comment("a"), reply("b", "gone"), reply("c", "d"), reply("d", "c")];
    expect(shape(buildThread(list, "Strakzat"))).toBe("a");
  });
});

describe("visibleComments", () => {
  const list = [comment("a", { varianten: "Rol: x" }), reply("b", "a"), reply("c", "b"), comment("d")];

  it("keeps a deleted comment's place while there are replies, without its text or name", () => {
    const shown = visibleComments(list, { replies: true, deletedIds: new Set(["a", "d"]) });
    expect(shown.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(shown[0]).toMatchObject({ deleted: true, auteur: "", comment: "", varianten: undefined });
  });

  it("lets the place go with the last reply, however deep", () => {
    const deletedIds = new Set(["a", "b", "c"]);
    expect(visibleComments(list, { replies: true, deletedIds }).map((c) => c.id)).toEqual(["d"]);
  });

  it("shows only comments without replies", () => {
    expect(visibleComments(list, { replies: false, deletedIds: none }).map((c) => c.id)).toEqual(["a", "d"]);
    expect(visibleComments(list, { replies: false, deletedIds: new Set(["a"]) }).map((c) => c.id)).toEqual(["d"]);
  });

  it("ends when two deleted rows answer each other", () => {
    const loop = [reply("a", "b", { deleted: true }), reply("b", "a", { deleted: true })];
    expect(visibleComments(loop, { replies: true, deletedIds: none })).toEqual([]);
  });
});

describe("isOpen", () => {
  it("counts declined feedback as done", () => {
    expect(isOpen("In review")).toBe(true);
    expect(isOpen("Opgelost")).toBe(false);
    expect(isOpen("Afgewezen")).toBe(false);
  });
});
