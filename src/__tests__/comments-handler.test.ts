import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_COMMENT_LENGTH } from "../limits";
import { buildNotionCommentProperties, commentDeleteToken, createCommentsHandler, handleCommentsRequest, parseNotionComment } from "../server";

const options = { apiKey: "key", databaseId: "db", projectId: "proj" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const notionPage = (properties: Record<string, any>) => ({ id: "page-1", created_time: "2026-11-03T00:00:00.000Z", properties });

/** The body of the n-th call to Notion. */
const sent = (fetch: ReturnType<typeof vi.fn>, n: number) => JSON.parse(fetch.mock.calls[n][1].body);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("handleCommentsRequest", () => {
  it("POST passes Notion's code on, for what the viewer gets told", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ message: "Slow down", code: "rate_limited" }, 429)));

    const result = await handleCommentsRequest({ method: "POST", body: { annotationId: "a", comment: "b" } }, options);

    expect(result).toEqual({ status: 502, body: { error: "Slow down", code: "rate_limited" } });
  });

  it("GET reads every page of Notion's results", async () => {
    const page = (id: string) => ({ ...notionPage({}), id });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ results: [page("a")], has_more: true, next_cursor: "next" }))
      .mockResolvedValueOnce(json({ results: [page("b")], has_more: false, next_cursor: null }));
    vi.stubGlobal("fetch", fetch);

    const result = await handleCommentsRequest({ method: "GET", query: {} }, options);

    expect((result.body as { id: string }[]).map((c) => c.id)).toEqual(["a", "b"]);
    expect(sent(fetch, 1).start_cursor).toBe("next");
  });

  it("POST refuses a comment over the limit, without calling Notion", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const body = { annotationId: "a", comment: "x".repeat(MAX_COMMENT_LENGTH + 1) };
    const result = await handleCommentsRequest({ method: "POST", body }, options);

    expect(result.status).toBe(413);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("splits long text into Notion's 2000 characters, and keeps emoji whole", () => {
    const comment = "x".repeat(1999) + "😀" + "y".repeat(2500);

    const { Naam, Comment } = buildNotionCommentProperties({ annotationId: "a", comment }, "proj") as any;

    const parts: string[] = Comment.rich_text.map((t: any) => t.text.content);
    expect(parts.join("")).toBe(comment);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(2000);
    expect(parts[1].startsWith("😀")).toBe(true);
    expect(Naam.title).toHaveLength(1);
  });

  it("POST survives both optional columns missing, whichever Notion names first", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ message: "Component is not a property" }, 400))
      .mockResolvedValueOnce(json({ message: "Varianten is not a property" }, 400))
      .mockResolvedValueOnce(json(notionPage({}), 200));
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await handleCommentsRequest(
      { method: "POST", body: { annotationId: "a", comment: "b", varianten: "Rol: x", component: "Metric" } },
      options
    );

    expect(result.status).toBe(201);
    expect(sent(fetch, 2).properties).not.toHaveProperty("Varianten");
    expect(sent(fetch, 2).properties).not.toHaveProperty("Component");
  });

  it("POST writes every field Orbit sends, component included", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json(notionPage({ Component: { rich_text: [{ plain_text: "Metric" }] } }), 200));
    vi.stubGlobal("fetch", fetch);

    const result = await handleCommentsRequest(
      {
        method: "POST",
        body: {
          annotationId: '[data-orbit-component="Metric"]',
          auteur: "Elwin",
          comment: "Te druk",
          pagina: "/assets/1",
          label: "Metric",
          varianten: "Rol: Beheer",
          component: "Metric",
          ignored: "x",
        },
      },
      options
    );

    expect(result.status).toBe(201);
    expect((result.body as any).component).toBe("Metric");
    const { parent, properties, children } = sent(fetch, 0);
    expect(parent).toEqual({ database_id: "db" });
    expect(properties.Component).toEqual({ rich_text: [{ text: { content: "Metric" } }] });
    expect(properties.Varianten).toEqual({ rich_text: [{ text: { content: "Rol: Beheer" } }] });
    expect(properties.Pagina).toEqual({ rich_text: [{ text: { content: "/assets/1" } }] });
    expect(properties.Project).toEqual({ relation: [{ id: "proj" }] });
    expect(children).toBeUndefined();
  });

  it("POST puts the screenshot in the page's body", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ id: "up-1" }))
      .mockResolvedValueOnce(json({ id: "up-1" }))
      .mockResolvedValueOnce(json(notionPage({})));
    vi.stubGlobal("fetch", fetch);

    await handleCommentsRequest(
      { method: "POST", body: { annotationId: "a", comment: "c", screenshot: "data:image/jpeg;base64,aGk=" } },
      options
    );
    expect(sent(fetch, 2).children).toEqual([
      { object: "block", type: "image", image: { type: "file_upload", file_upload: { id: "up-1" } } },
    ]);
  });

  it("POST sends again without a column the database lacks", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ message: "Component is not a property that exists." }, 400))
      .mockResolvedValueOnce(json(notionPage({})));
    vi.stubGlobal("fetch", fetch);

    const result = await handleCommentsRequest(
      { method: "POST", body: { annotationId: "a", comment: "c", component: "Metric" } },
      options
    );
    expect(result.status).toBe(201);
    expect("Component" in sent(fetch, 0).properties).toBe(true);
    expect("Component" in sent(fetch, 1).properties).toBe(false);
  });

  it("POST refuses a comment without annotationId or text", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await handleCommentsRequest({ method: "POST", body: { comment: "c" } }, options)).status).toBe(400);
  });

  it("GET filters on the project, and on the element when asked", async () => {
    const fetch = vi.fn(async (_url?: string, _init?: RequestInit) => json({ results: [notionPage({ Comment: { rich_text: [{ plain_text: "Hoi" }] } })] }));
    vi.stubGlobal("fetch", fetch);

    const result = await handleCommentsRequest({ method: "GET", query: { annotationId: "a" } }, options);
    expect(result.status).toBe(200);
    expect((result.body as any)[0].comment).toBe("Hoi");
    expect(fetch.mock.calls[0][0]).toBe("https://api.notion.com/v1/databases/db/query");
    expect(sent(fetch, 0).filter.and).toEqual([
      { property: "Project", relation: { contains: "proj" } },
      { property: "Annotatie ID", rich_text: { equals: "a" } },
    ]);

    await handleCommentsRequest({ method: "GET", query: {} }, options);
    expect(sent(fetch, 1).filter.and).toHaveLength(1);
  });

  it("POST gives the writer a token to delete the comment, and only theirs", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json(notionPage({}))));
    const result = await handleCommentsRequest({ method: "POST", body: { annotationId: "a", comment: "c" } }, options);
    const token = (result.body as any).deleteToken;
    expect(token).toBe(await commentDeleteToken("page-1", "key"));
    expect(token).not.toBe(await commentDeleteToken("page-2", "key"));
    expect(token).not.toBe(await commentDeleteToken("page-1", "other"));
  });

  it("DELETE archives the page with its token, and refuses without", async () => {
    const fetch = vi.fn(async (url?: string, _init?: RequestInit) =>
      json(url?.endsWith("/query") ? { results: [] } : { id: "page-1", archived: true })
    );
    vi.stubGlobal("fetch", fetch);
    const token = await commentDeleteToken("page-1", "key");

    expect((await handleCommentsRequest({ method: "DELETE", body: { id: "page-1" } }, options)).status).toBe(400);
    expect((await handleCommentsRequest({ method: "DELETE", body: { id: "page-2", token } }, options)).status).toBe(403);
    expect((await handleCommentsRequest({ method: "DELETE", body: { id: "page-1", token: "x" } }, options)).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();

    const result = await handleCommentsRequest({ method: "DELETE", body: { id: "page-1", token } }, options);
    expect(result).toEqual({ status: 200, body: { id: "page-1" } });
    expect(sent(fetch, 0).filter).toEqual({ or: [{ property: "Reactie op", relation: { contains: "page-1" } }] });
    expect(fetch.mock.calls[1][0]).toBe("https://api.notion.com/v1/pages/page-1");
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "PATCH" });
    expect(sent(fetch, 1)).toEqual({ archived: true });
  });

  it("DELETE takes the whole thread, the replies first and the comment last", async () => {
    const under: Record<string, string[]> = { "page-1": ["r1", "r2"], r1: ["r3"] };
    const fetch = vi.fn(async (url?: string, init?: RequestInit) => {
      if (!url?.endsWith("/query")) return json({});
      const { filter } = JSON.parse(init!.body as string);
      const asked = filter.or.flatMap((c: any) => under[c.relation.contains] ?? []);
      return json({ results: asked.map((id: string) => ({ id })) });
    });
    vi.stubGlobal("fetch", fetch);

    const token = await commentDeleteToken("page-1", "key");
    const result = await handleCommentsRequest({ method: "DELETE", body: { id: "page-1", token } }, options);

    expect(result).toEqual({ status: 200, body: { id: "page-1" } });
    const archived = fetch.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([url]) => url!.split("/").pop());
    expect(archived).toEqual(["r3", "r1", "r2", "page-1"]);
  });

  it("DELETE of a reply moves what answers it to the comment", async () => {
    const fetch = vi.fn(async (url?: string, init?: RequestInit) => {
      if (url?.endsWith("/query")) return json({ results: [{ id: "r2" }] });
      return json(init?.method === "PATCH" ? {} : notionPage({ "Reactie op": { relation: [{ id: "root" }] } }));
    });
    vi.stubGlobal("fetch", fetch);
    const token = await commentDeleteToken("r1", "key");
    const result = await handleCommentsRequest({ method: "DELETE", body: { id: "r1", token } }, options);

    expect(result.status).toBe(200);
    const patched = fetch.mock.calls.filter(([, init]) => init?.method === "PATCH");
    expect(patched.map(([url, init]) => [url!.split("/").pop(), JSON.parse(init!.body as string)])).toEqual([
      ["r2", { properties: { "Reactie op": { relation: [{ id: "root" }] } } }],
      ["r1", { archived: true }],
    ]);
  });

  it("DELETE leaves the comment when a reply won't go, so it can be tried again", async () => {
    const fetch = vi.fn(async (url?: string, init?: RequestInit) => {
      if (url?.endsWith("/r1")) return json({ message: "Slow down", code: "rate_limited" }, 429);
      const asksRoot = url?.endsWith("/query") && String(init?.body).includes("page-1");
      return json({ results: asksRoot ? [{ id: "r1" }] : [] });
    });
    vi.stubGlobal("fetch", fetch);
    const token = await commentDeleteToken("page-1", "key");
    const result = await handleCommentsRequest({ method: "DELETE", body: { id: "page-1", token } }, options);
    expect(result).toMatchObject({ status: 502, body: { code: "rate_limited" } });
    expect(fetch.mock.calls.some(([url, init]) => url?.endsWith("/page-1") && init?.method === "PATCH")).toBe(false);
  });

  it("DELETE archives in a database without replies, and stops when it can't tell", async () => {
    const token = await commentDeleteToken("page-1", "key");
    const request = { method: "DELETE", body: { id: "page-1", token } };

    const without = vi
      .fn()
      .mockResolvedValueOnce(json({ message: "Could not find property with name or id: Reactie op" }, 400))
      .mockResolvedValueOnce(json({ id: "page-1" }));
    vi.stubGlobal("fetch", without);
    expect((await handleCommentsRequest(request, options)).status).toBe(200);
    expect(sent(without, 1)).toEqual({ archived: true });

    const busy = vi.fn().mockResolvedValueOnce(json({ message: "Slow down", code: "rate_limited" }, 429));
    vi.stubGlobal("fetch", busy);
    expect((await handleCommentsRequest(request, options)).status).toBe(502);
    expect(busy).toHaveBeenCalledTimes(1);
  });

  const BROWSER = "0123456789abcdef".repeat(2);
  const emojiRow = (text: string, project = "proj") =>
    notionPage({ Project: { relation: [{ id: project }] }, Emoji: { rich_text: text ? [{ plain_text: text }] : [] } });
  const patch = (body: object) => handleCommentsRequest({ method: "PATCH", body: { id: "page-1", key: BROWSER, ...body } }, options);

  it("PATCH adds an emoji under what others gave, and takes back only the viewer's own", async () => {
    let column = "zelf getypt\n👍 Klant · 00ff";
    const fetch = vi.fn(async (_url?: string, init?: RequestInit) => {
      if (init?.method !== "PATCH") return json(emojiRow(column));
      column = JSON.parse(init.body as string).properties.Emoji.rich_text.map((t: any) => t.text.content).join("");
      return json({});
    });
    vi.stubGlobal("fetch", fetch);

    const given = await patch({ emoji: "👍", on: true, name: " Jasper ·\nx " });
    const { viewerId, emoji } = given.body as any;
    expect(emoji).toEqual([{ emoji: "👍", name: "Klant", by: "00ff" }, { emoji: "👍", name: "Jasper x", by: viewerId }]);
    expect(column).not.toContain(BROWSER);
    // Twice is once.
    await patch({ emoji: "👍", on: true, name: "Jasper" });
    expect(column.split("\n")).toHaveLength(3);
    // Another browser, under the same name, takes nothing of theirs away.
    await patch({ emoji: "👍", on: false, name: "Jasper", key: BROWSER.replace("0", "f") });
    expect(column.split("\n")).toHaveLength(3);
    await patch({ emoji: "👍", on: false });
    expect(column).toBe("zelf getypt\n👍 Klant · 00ff");
  });

  it("PATCH refuses another project's row, an emoji outside the set and a request without a key", async () => {
    const fetch = vi.fn(async () => json(emojiRow("", "other")));
    vi.stubGlobal("fetch", fetch);
    expect((await patch({ emoji: "👍", on: true })).status).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((await patch({ emoji: "💩", on: true })).status).toBe(400);
    expect((await patch({ emoji: "👍", on: true, key: "x" })).status).toBe(400);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("POST writes a reply as a relation without a status, and reads it back", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json(notionPage({ "Reactie op": { relation: [{ id: "page-0" }] } })));
    vi.stubGlobal("fetch", fetch);

    const body = { annotationId: "a", comment: "Eens", parentId: "page-0" };
    const result = await handleCommentsRequest({ method: "POST", body }, options);

    expect((result.body as any).parentId).toBe("page-0");
    const { properties } = sent(fetch, 0);
    expect(properties["Reactie op"]).toEqual({ relation: [{ id: "page-0" }] });
    expect(properties).not.toHaveProperty("Status");
  });

  it("POST refuses a reply without the column, rather than saving it as feedback", async () => {
    const refusal = { message: "Reactie op is not a property that exists.", code: "validation_error" };
    const fetch = vi.fn().mockResolvedValueOnce(json(refusal, 400));
    vi.stubGlobal("fetch", fetch);

    const body = { annotationId: "a", comment: "Eens", parentId: "page-0" };
    const result = await handleCommentsRequest({ method: "POST", body }, options);

    expect(result).toMatchObject({ status: 502, body: { code: "validation_error" } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("GET leaves out a reply that lost its comment, and keeps a row without a status", async () => {
    const row = (id: string, name: string, parent?: string) => ({
      ...notionPage({
        Naam: { title: [{ plain_text: name }] },
        Status: { select: null },
        "Reactie op": { relation: parent ? [{ id: parent }] : [] },
      }),
      id,
    });
    const results = [row("typed-in-notion", "Graag groter"), row("reply", "↳ Eens", "x"), row("lost", "↳ Eens")];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ results })));

    const result = await handleCommentsRequest({ method: "GET", query: {} }, options);
    expect((result.body as { id: string }[]).map((c) => c.id)).toEqual(["typed-in-notion", "reply"]);
  });

  it("signs with ORBIT_SECRET when there is one", async () => {
    vi.stubEnv("ORBIT_SECRET", "s3cret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json(notionPage({}))));
    const result = await handleCommentsRequest({ method: "POST", body: { annotationId: "a", comment: "c" } }, options);
    expect((result.body as any).deleteToken).toBe(await commentDeleteToken("page-1", "s3cret"));
    vi.unstubAllEnvs();
  });

  it("refuses other methods, and says so without the Notion settings", async () => {
    expect(await handleCommentsRequest({ method: "PUT" }, options)).toMatchObject({ status: 405, headers: { Allow: "GET, POST, PATCH, DELETE" } });
    vi.stubEnv("NOTION_API_KEY", "");
    expect((await handleCommentsRequest({ method: "GET" }, { databaseId: "db", projectId: "proj" })).status).toBe(500);
    vi.unstubAllEnvs();
  });
});

describe("createCommentsHandler", () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

  /** A real Node server, as Vite's dev server runs it: no parsed body, the query in the url. */
  async function listen() {
    server = createServer(createCommentsHandler(options));
    await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  it("reads the body and query off a plain Node request", async () => {
    const base = await listen();
    const realFetch = globalThis.fetch;
    const notion = vi.fn(async (_url?: string, _init?: RequestInit) => json(notionPage({})));
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      url.startsWith(base) ? realFetch(url, init) : notion(url, init)
    );

    const posted = await fetch(`${base}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ annotationId: "a", comment: "c", component: "Metric" }),
    });
    expect(posted.status).toBe(201);
    expect(sent(notion, 0).properties.Component).toEqual({ rich_text: [{ text: { content: "Metric" } }] });

    notion.mockResolvedValueOnce(json({ results: [] }));
    const got = await fetch(`${base}/?annotationId=a`);
    expect(await got.json()).toEqual([]);
    expect(sent(notion, 1).filter.and[1]).toEqual({ property: "Annotatie ID", rich_text: { equals: "a" } });

    const { id, deleteToken } = await posted.json();
    const deleted = await fetch(`${base}/`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, token: deleteToken }),
    });
    expect(deleted.status).toBe(200);
    expect(sent(notion, 3)).toEqual({ archived: true });
  });

  it("takes a body the framework already parsed, as Vercel does", async () => {
    const notion = vi.fn(async (_url?: string, _init?: RequestInit) => json(notionPage({})));
    vi.stubGlobal("fetch", notion);
    const res = { writeHead: vi.fn(), end: vi.fn() };
    await createCommentsHandler(options)(
      { method: "POST", url: "/api/comments", query: {}, body: { annotationId: "a", comment: "c", component: "Metric" } } as any,
      res as any
    );
    expect(res.writeHead).toHaveBeenCalledWith(201, { "Content-Type": "application/json" });
    expect(sent(notion, 0).properties.Component).toBeDefined();
  });
});
