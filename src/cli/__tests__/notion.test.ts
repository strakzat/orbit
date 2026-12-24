import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETED_NAME } from "../../limits";
import { queryOpen } from "../notion";

const text = (value: string) => ({ rich_text: value ? [{ plain_text: value }] : [] });
const row = (id: string, comment: string, extra: Record<string, unknown> = {}) => ({
  id,
  created_time: "2026-12-24T00:00:00.000Z",
  properties: { Auteur: text("Klant"), Comment: text(comment), ...extra },
});
const answers = (parent: string) => ({ "Reactie op": { relation: [{ id: parent }] } });

const notion = (...results: unknown[][]) => {
  const fetch = vi.fn();
  for (const rows of results) fetch.mockResolvedValueOnce(new Response(JSON.stringify({ results: rows })));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

beforeEach(() => {
  vi.stubEnv("NOTION_API_KEY", "key");
  vi.stubEnv("NOTION_DATABASE_ID", "db");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("queryOpen", () => {
  it("gives each comment its replies as a tree, and never a reply as a comment", async () => {
    const fetch = notion(
      [row("a", "Groter"), row("b", "Blauw")],
      [row("r1", "Hoeveel?", answers("a")), row("r2", "Twee keer", answers("r1")), row("loose", "Zonder status")]
    );

    const items = await queryOpen("proj");

    expect(items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(items[0].reacties).toMatchObject([{ comment: "Hoeveel?", reacties: [{ comment: "Twee keer" }] }]);
    expect(items[1].reacties).toEqual([]);
    // Never on `Reactie op`: a database without it would refuse the whole query.
    expect(fetch.mock.calls.map(([, init]) => init.body).join()).not.toContain("Reactie op");
  });

  it("skips a comment its writer deleted, and asks for no replies without comments", async () => {
    const fetch = notion([row("a", "", { Naam: { title: [{ plain_text: DELETED_NAME }] } })]);
    expect(await queryOpen("proj")).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
