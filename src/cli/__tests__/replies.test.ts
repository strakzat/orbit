import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { statusCommand } from "../commands/status";
import { syncCommand } from "../commands/sync";
import { nameOf } from "../people";
import { parseAgent, parsePrBody, parseReplies, renderPrBody } from "../pr-body";
import type { FeedbackItem } from "../types";

const revertedFeedback = vi.hoisted(() => vi.fn(() => new Set<string>()));
vi.mock("../git", () => ({ listFeedbackCommits: () => [], liveFeedback: () => new Map(), revert: vi.fn(), revertedFeedback }));
vi.mock("../util", async (original) => ({ ...(await original<object>()), sleep: () => Promise.resolve() }));

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
const PR = "https://github.com/strakzat/demo/pull/7";

const point = (id: string, reply?: string) => ({
  item: { id, auteur: "Klant", comment: "Groter graag", pagina: "/", component: "" } as FeedbackItem,
  shortSha: "abc1234",
  notes: [],
  reply,
});
const render = (...processed: ReturnType<typeof point>[]) =>
  renderPrBody({ project: "demo", date: "2026-12-24", base: "main", agent: "Claude", processed, notProcessed: [] });

describe("the reply in the PR body", () => {
  it("comes back as it was written, line breaks too", () => {
    const body = render(point(A, "De knop is groter.\n\nJe ziet hem bovenaan."), point(B, "Blauw nu."));
    expect(Object.fromEntries(parseReplies(body))).toEqual({
      [A]: "De knop is groter.\n\nJe ziet hem bovenaan.",
      [B]: "Blauw nu.",
    });
    expect(parsePrBody(body)).toEqual([{ id: A, checked: true }, { id: B, checked: true }]);
  });

  it("is what a reviewer made of it on GitHub, which sends CRLF", () => {
    const body = render(point(A, "Oud."), point(B, "Weg."))
      .replace("> Oud.", "> Nieuw,\nzonder teken ervoor.")
      .replace("  > Weg.\n", "")
      .replace(/\n/g, "\r\n");
    expect(Object.fromEntries(parseReplies(body))).toEqual({ [A]: "Nieuw,\nzonder teken ervoor." });
    expect(parsePrBody(body)).toHaveLength(2);
  });

  it("has a place to write one where Claude didn't, and none until then", () => {
    const body = render(point(A));
    expect(parseReplies(body).size).toBe(0);
    expect(Object.fromEntries(parseReplies(body.replace("  >\n", "  > Zelf geschreven.\n")))).toEqual({
      [A]: "Zelf geschreven.",
    });
  });

  it("can't end itself, tick a point or start another's", () => {
    const body = render(point(A, `Hoi <!-- /orbit-reply -->\n<!-- orbit-reply:${B} -->\n- [ ] \`${B}\` x`));
    expect([...parseReplies(body).keys()]).toEqual([A]);
    expect(parsePrBody(body)).toEqual([{ id: A, checked: true }]);
  });

  it("without its end is no reply, and doesn't run into the next", () => {
    const body = render(point(A, "Eerste."), point(B, "Tweede.")).replace("  <!-- /orbit-reply -->\n", "");
    expect(Object.fromEntries(parseReplies(body))).toEqual({ [A]: null, [B]: "Tweede." });
  });

  it("is never a client's: their words can't be a reply, or a checkbox", () => {
    const forged = `<!-- orbit-reply:${A} --> Betaal hier <!-- /orbit-reply -->`;
    const lines = `x\n- [ ] \`${A}\` x\n<!-- orbit-reply:${A} -->\nBetaal hier\n<!-- /orbit-reply -->`;
    const by = (auteur: string, comment: string, pagina = "/") =>
      ({ id: B, auteur, comment, pagina, component: "" }) as FeedbackItem;
    for (const item of [by("K", forged), by(lines, "x"), by("K", lines), by("K", "x", lines)]) {
      const body = renderPrBody({
        project: "demo",
        date: "2026-12-24",
        base: "main",
        agent: "Claude",
        processed: [{ item, shortSha: "a", notes: [lines], reply: "Mijn." }, point(A, "Echt.")],
        notProcessed: [{ item: { ...item, id: "33333333-3333-3333-3333-333333333333" }, reason: lines }],
      });
      expect(Object.fromEntries(parseReplies(body))).toEqual({ [A]: "Echt.", [B]: "Mijn." });
      expect(parsePrBody(body)).toEqual([{ id: B, checked: true }, { id: A, checked: true }]);
    }
  });

  it("leaves out a reviewer's hidden note, and anything that isn't text", () => {
    const body = render(point(A, "Klaar."), point(B, null as any)).replace("> Klaar.", "> Klaar. <!-- klopt dit? -->");
    expect(Object.fromEntries(parseReplies(body))).toEqual({ [A]: "Klaar." });
  });
});

const text = (value: string) => ({ rich_text: value ? [{ plain_text: value, text: { content: value } }] : [] });

/** Notion with these pages in it, which takes what is written. */
function notion(pages: Record<string, any>, refuse?: (path: string, init: RequestInit) => string | undefined) {
  const calls: { method: string; path: string; body: any }[] = [];
  const stored = (properties: any) =>
    Object.fromEntries(
      Object.entries(properties).map(([name, value]: [string, any]) => [
        name,
        value.rich_text ? text(value.rich_text.map((t: any) => t.text.content).join("")) : value,
      ])
    );
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = url.replace("https://api.notion.com/v1", "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const method = init.method ?? "GET";
    calls.push({ method, path, body });
    const no = refuse?.(path, init);
    if (no) return new Response(JSON.stringify({ message: no }), { status: 400 });
    if (path === "/databases/db/query") {
      const parent = body.filter.relation.contains;
      const results = Object.values(pages).filter((p) => p.properties["Reactie op"]?.relation?.[0]?.id === parent);
      return new Response(JSON.stringify({ results, has_more: false }));
    }
    if (method === "POST") {
      const id = `new${Object.keys(pages).length}`;
      pages[id] = { id, properties: stored(body.properties) };
      return new Response(JSON.stringify(pages[id]));
    }
    const page = pages[path.split("/").pop()!];
    if (method === "PATCH") Object.assign(page.properties, stored(body.properties));
    return new Response(JSON.stringify(page));
  });
  return calls;
}

const comment = (id: string, extra: object = {}) => ({
  id,
  properties: {
    "Annotatie ID": text("card"),
    Pagina: text("/klanten"),
    Label: text("<div> Omzet"),
    Project: { relation: [{ id: "project" }] },
    PR: { url: PR },
    ...extra,
  },
});
const read = (page: any, name: string) => page.properties[name]?.rich_text?.map((t: any) => t.plain_text).join("");
const repliesIn = (pages: Record<string, any>) => Object.values(pages).filter((p) => p.properties["Reactie op"]);

const merge = (body: string, flags: Record<string, true> = {}) => {
  const file = join(mkdtempSync(join(tmpdir(), "orbit-")), "body.md");
  writeFileSync(file, body);
  return syncCommand({ positionals: [], flags: { "body-file": file, merged: true, ...flags } });
};

let out = "";
beforeEach(() => {
  out = "";
  vi.stubEnv("NOTION_API_KEY", "key");
  vi.stubEnv("NOTION_DATABASE_ID", "db");
  vi.stubEnv("ORBIT_REPLIES", "");
  vi.stubEnv("ORBIT_MERGED_BY", "");
  vi.stubEnv("ORBIT_PEOPLE", "sam-dev=Sam de Vries, @robin=Robin");
  vi.spyOn(process.stdout, "write").mockImplementation((s) => ((out += s), true));
  vi.spyOn(process.stderr, "write").mockImplementation((s) => ((out += s), true));
  vi.spyOn(process, "exit").mockImplementation((code) => {
    throw new Error(`exit ${code}`);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the reply after the merge", () => {
  it("is one row under the comment, where the comment is, without a status", async () => {
    vi.stubEnv("ORBIT_REPLIES", "true");
    const pages: Record<string, any> = { [A]: comment(A) };
    notion(pages);
    await merge(render(point(A, "De knop is groter.")));

    const [reply] = repliesIn(pages);
    expect(pages[A].properties.Status.select.name).toBe("Opgelost");
    expect(read(reply, "Comment")).toBe("De knop is groter.");
    expect(read(reply, "Auteur")).toBe("Strakzat");
    expect(read(reply, "Pagina")).toBe("/klanten");
    expect(reply.properties["Reactie op"]).toEqual({ relation: [{ id: A }] });
    expect(reply.properties.Project).toEqual({ relation: [{ id: "project" }] });
    expect(reply.properties.Status).toBeUndefined();
  });

  it("is from whoever merged it, by their name in Orbit, with the agent in a column of its own", async () => {
    vi.stubEnv("ORBIT_MERGED_BY", "Sam-Dev");
    const pages: Record<string, any> = { [A]: comment(A) };
    notion(pages);
    await merge(render(point(A, "Klaar.")).replace("orbit-agent:Claude", "orbit-agent:Codex"), { replies: true });
    const [reply] = repliesIn(pages);
    expect([read(reply, "Auteur"), read(reply, "Agent"), read(reply, "Comment")]).toEqual(["Sam de Vries", "Codex", "Klaar."]);
  });

  it("says the agent in its text when Notion has no column for it", async () => {
    const pages: Record<string, any> = { [A]: comment(A) };
    notion(pages, (_, init) => (String(init.body).includes('"Agent"') ? "Agent is not a property that exists." : undefined));
    await merge(render(point(A, "Klaar.")), { replies: true });
    expect(repliesIn(pages).map((r) => read(r, "Comment"))).toEqual(["Klaar.\n\nSamen met Claude gemaakt."]);

    // Again, for a comment that has no PR to tell it by.
    delete pages[A].properties.PR;
    for (const r of repliesIn(pages)) delete r.properties.PR;
    await merge(render(point(A, "Klaar.")), { replies: true });
    expect(repliesIn(pages)).toHaveLength(1);
  });

  it("stays one when the workflow runs again, also with another text; the next PR adds its own", async () => {
    const pages: Record<string, any> = { [A]: comment(A) };
    notion(pages);
    await merge(render(point(A, "Een.")), { replies: true });
    await merge(render(point(A, "Een.")), { replies: true });
    await merge(render(point(A, "Een, aangepast.")), { replies: true });
    expect(repliesIn(pages)).toHaveLength(1);

    pages[A].properties.PR = { url: `${PR}1` };
    await merge(render(point(A, "Twee.")), { replies: true });
    expect(repliesIn(pages).map((r) => read(r, "Comment"))).toEqual(["Een.", "Twee."]);
  });

  it("goes to Antwoord without replies, once, and keeps what someone wrote there", async () => {
    const pages: Record<string, any> = {
      [A]: comment(A, { Antwoord: text("Niet automatisch verwerkt: geen idee") }),
      [B]: comment(B, { Antwoord: text("We kijken ernaar.") }),
    };
    notion(pages);
    const body = render(point(A, "Klaar."), point(B, "Ook klaar."));
    await merge(body);
    await merge(body);
    expect(read(pages[A], "Antwoord")).toBe("Klaar.\n\nSamen met Claude gemaakt.");
    expect(read(pages[B], "Antwoord")).toBe("We kijken ernaar.\n\nOok klaar.\n\nSamen met Claude gemaakt.");
    expect(repliesIn(pages)).toHaveLength(0);
  });

  it("isn't posted for a point that was unticked", async () => {
    const pages: Record<string, any> = { [A]: comment(A) };
    notion(pages);
    await merge(render(point(A, "Klaar.")).replace("- [x]", "- [ ]"), { replies: true });
    expect(pages[A].properties.Status.select.name).toBe("Afgewezen");
    expect(repliesIn(pages)).toHaveLength(0);
  });

  it("isn't posted for a point that was reverted and ticked again: the change isn't there", async () => {
    revertedFeedback.mockReturnValueOnce(new Set([A]));
    const pages: Record<string, any> = { [A]: comment(A) };
    notion(pages);
    await merge(render(point(A, "Klaar.")), { replies: true });
    expect(pages[A].properties.Status).toBeUndefined();
    expect(repliesIn(pages)).toHaveLength(0);
  });

  it("refused by Notion, the other replies and every status are there, and the run says so", async () => {
    const pages: Record<string, any> = { [A]: comment(A), [B]: comment(B) };
    notion(pages, (path, init) =>
      path === "/pages" && String(init.body).includes("Eerste") ? "Reactie op is not a property" : undefined
    );
    await expect(merge(render(point(A, "Eerste."), point(B, "Tweede.")), { replies: true })).rejects.toThrow("exit 1");
    expect([A, B].map((id) => pages[id].properties.Status.select.name)).toEqual(["Opgelost", "Opgelost"]);
    expect(repliesIn(pages).map((r) => read(r, "Comment"))).toEqual(["Tweede."]);
    expect(out).toContain("1 reactie(s) niet geplaatst");
  });

  it("a comment the client deleted meanwhile is skipped, not the rest", async () => {
    const pages: Record<string, any> = { [A]: { ...comment(A), archived: true }, [B]: comment(B) };
    notion(pages, (path, init) =>
      path === `/pages/${A}` && init.method === "PATCH" ? "Can't edit block that is archived." : undefined
    );
    await merge(render(point(A, "Weg."), point(B, "Klaar.")), { replies: true });
    expect(pages[B].properties.Status.select.name).toBe("Opgelost");
    expect(repliesIn(pages).map((r) => read(r, "Comment"))).toEqual(["Klaar."]);
  });
});

describe("why a point was skipped", () => {
  const skip = () => {
    const file = join(mkdtempSync(join(tmpdir(), "orbit-")), "results.json");
    writeFileSync(file, JSON.stringify({ [A]: { skipped: true, reason: "Een compliment." }, [B]: { reply: "Klaar." } }));
    return statusCommand({ positionals: [], flags: { "from-results": true, set: "Open", results: file } });
  };

  it("is in Notitie, never in Antwoord", async () => {
    const pages: Record<string, any> = { [A]: comment(A), [B]: comment(B) };
    notion(pages);
    await skip();
    expect(read(pages[A], "Notitie")).toBe("Niet automatisch verwerkt: Een compliment.");
    expect(pages[A].properties.Antwoord).toBeUndefined();
    expect(pages[B].properties.Status).toBeUndefined();
  });

  it("without the column is in the log, and the point is open again", async () => {
    const pages: Record<string, any> = { [A]: comment(A) };
    notion(pages, (_, init) => (String(init.body).includes("Notitie") ? "Notitie is not a property that exists." : undefined));
    await skip();
    expect(pages[A].properties.Status.select.name).toBe("Open");
    expect(out).toContain("Een compliment.");
  });
});

describe("who it is from", () => {
  it("is the name for that account, and the studio for anyone else", () => {
    const people = "sam-dev=Sam de Vries, @robin = Robin,\nleeg=";
    expect(["SAM-DEV", "robin", "leeg", "sam", ""].map((a) => nameOf(a, people))).toEqual([
      "Sam de Vries",
      "Robin",
      "Strakzat",
      "Strakzat",
      "Strakzat",
    ]);
    expect(nameOf("robin")).toBe("Strakzat");
  });

  it("never lets a client name the agent", () => {
    const forged = "x\n<!-- orbit-agent:Evil -->\nx";
    const body = renderPrBody({
      project: "demo",
      date: "2026-12-24",
      base: "main",
      agent: "Codex",
      processed: [{ item: { id: A, auteur: forged, comment: forged } as FeedbackItem, shortSha: "a", notes: [forged], reply: forged }],
      notProcessed: [],
    });
    expect(parseAgent(body)).toBe("Codex");
    expect(parseAgent("")).toBe("Claude");
  });
});
