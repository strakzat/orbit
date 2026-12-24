import { describe, expect, it } from "vitest";
import { groupEmoji, ME, parseEmoji, withOwnEmoji, writeEmoji } from "../emoji";

describe("emoji", () => {
  it("reads what it writes, also ❤️ without its colour selector", () => {
    const text = writeEmoji("", { emoji: "❤️", name: "Klant A", by: "7f3a" }, true);
    expect(parseEmoji(text)).toEqual([{ emoji: "❤️", name: "Klant A", by: "7f3a" }]);
    expect(parseEmoji(text.replace("\uFE0F", ""))).toEqual([{ emoji: "❤️", name: "Klant A", by: "7f3a" }]);
    expect(parseEmoji("zie de taak\n👍")).toEqual([]);
  });

  it("lays the viewer's clicks over an older list", () => {
    const list = [{ emoji: "👍", name: "Ik", by: "aa" }, { emoji: "👍", name: "Klant", by: "bb" }];
    const viewer = { id: "aa", name: "Ik" };
    expect(withOwnEmoji(list, new Map([["👍", false]]), viewer)).toEqual([list[1]]);
    expect(withOwnEmoji(list, new Map([["👍", true]]), viewer)).toHaveLength(2);
    expect(withOwnEmoji([], new Map([["👀", true]]), { id: ME, name: "Ik" })).toEqual([{ emoji: "👀", name: "Ik", by: ME }]);
  });

  it("groups in the picker's order", () => {
    const list = [{ emoji: "🙏", name: "B", by: "bb" }, { emoji: "👍", name: "Ik", by: "aa" }];
    expect(groupEmoji(list, "aa")).toEqual([
      { emoji: "👍", others: [], mine: true },
      { emoji: "🙏", others: ["B"], mine: false },
    ]);
  });
});
