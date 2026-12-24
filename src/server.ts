/**
 * Server-side helpers for Notion comments API.
 * Import from "@strakzat/orbit/server"
 */

import { MAX_COMMENT_LENGTH } from "./limits";
import { knownEmoji, parseEmoji, writeEmoji } from "./utils/emoji";
import type { Comment } from "./types";

export { parseChangelog, sectionEntries } from "./utils/changelog";

interface CommentInput {
  annotationId: string;
  auteur?: string;
  comment: string;
  pagina?: string;
  label?: string;
  /** The variants the feedback was given in, a line each. Sent by Orbit when the project has any. */
  varianten?: string;
  /** Feedback on a component: its name (`data-orbit-component`). Sent by Orbit only then. */
  component?: string;
  /** The screenshot of the spot, a JPEG data URL. Sent by Orbit unless `comments.screenshot` is off. */
  screenshot?: string;
  /** A reply: the Notion page id of the comment, or the reply, it answers. */
  parentId?: string;
}

/** In a reply's name in Notion. Also how a reply that lost its relation is still known as one. */
const REPLY_MARK = "↳ ";
const REPLY_COLUMN = "Reactie op";
const EMOJI_COLUMN = "Emoji";
const MAX_NAME_LENGTH = 100;

const NOTION_BASE = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

const TEXT_OBJECT_LENGTH = 2000;
const MAX_TEXT_OBJECTS = 100;

/**
 * Notion takes at most 2000 characters in one text object, and 100 objects in one property, so a
 * long comment is several objects. parseNotionComment and the CLI join them again.
 */
function textObjects(value: string): { text: { content: string } }[] {
  const objects: { text: { content: string } }[] = [];
  for (let start = 0; objects.length < MAX_TEXT_OBJECTS && (start < value.length || !objects.length); ) {
    let end = start + TEXT_OBJECT_LENGTH;
    // Never between the two halves of an emoji.
    const high = value.charCodeAt(end - 1);
    if (end < value.length && high >= 0xd800 && high <= 0xdbff) end -= 1;
    objects.push({ text: { content: value.slice(start, end) } });
    start = end;
  }
  return objects;
}

/**
 * Builds Notion page properties for creating a comment.
 * Use this in your POST /api/comments handler to ensure all fields are included.
 *
 * `Varianten` is only written when the comment carries variants, so a database without that
 * column keeps working for a project without variants. A project with variants needs the column
 * (rich text), or Notion refuses the page. `Component` likewise, for feedback on a component: the
 * column `orbit-feedback init` makes.
 *
 * A reply (`parentId`) writes the relation `Reactie op`, and no `Status`: only a comment has one,
 * and without it the automation never picks a reply up as feedback of its own.
 */
export function buildNotionCommentProperties(
  input: CommentInput,
  projectId: string
): Record<string, unknown> {
  const properties: Record<string, unknown> = {
    // Only the row's name in Notion: the whole text is in Comment.
    Naam: {
      title: textObjects(input.parentId ? REPLY_MARK + input.comment : input.comment).slice(0, 1),
    },
    Auteur: {
      rich_text: textObjects(input.auteur || "Anoniem"),
    },
    Comment: {
      rich_text: textObjects(input.comment),
    },
    ...(input.parentId
      ? { [REPLY_COLUMN]: { relation: [{ id: input.parentId }] } }
      : { Status: { select: { name: "Open" } } }),
    Project: {
      relation: [{ id: projectId }],
    },
    "Annotatie ID": {
      rich_text: textObjects(input.annotationId),
    },
    Label: {
      rich_text: textObjects(input.label || ""),
    },
    Pagina: {
      rich_text: textObjects(input.pagina || ""),
    },
  };
  if (input.varianten) {
    properties.Varianten = { rich_text: textObjects(input.varianten) };
  }
  if (input.component) {
    properties.Component = { rich_text: textObjects(input.component) };
  }
  return properties;
}

/**
 * Uploads an image (a base64 data URL) to Notion through its File Upload API and returns the
 * upload's id, to be used in a block within the hour. Throws when Notion refuses it.
 */
export async function uploadNotionImage(dataUrl: string, apiKey: string): Promise<string> {
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Not a base64 image data URL");
  const [, contentType, base64] = match;
  const extension = contentType === "image/jpeg" ? "jpg" : contentType.slice("image/".length);
  const filename = `feedback.${extension}`;
  const headers = { Authorization: `Bearer ${apiKey}`, "Notion-Version": NOTION_VERSION };

  const created = await fetch(`${NOTION_BASE}/file_uploads`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "single_part", filename, content_type: contentType }),
  });
  const upload: any = await created.json();
  if (!created.ok) throw new Error(`Notion file upload: ${upload.message ?? created.status}`);

  // No Content-Type of our own: fetch sets the multipart boundary.
  const form = new FormData();
  // atob rather than Buffer, so an edge runtime can run this too.
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  form.append("file", new Blob([bytes], { type: contentType }), filename);
  const sent = await fetch(`${NOTION_BASE}/file_uploads/${upload.id}/send`, {
    method: "POST",
    headers,
    body: form,
  });
  if (!sent.ok) {
    const error: any = await sent.json().catch(() => ({}));
    throw new Error(`Notion file upload: ${error.message ?? sent.status}`);
  }
  return upload.id;
}

/**
 * Builds the body of the Notion page for a comment: the screenshot of the spot, when there is one.
 * Pass it as `children` next to the properties when creating the page.
 *
 * Uploading takes the API key. A screenshot that does not make it is left out with a warning:
 * the comment itself still lands.
 */
export async function buildNotionCommentChildren(
  input: CommentInput,
  apiKey: string
): Promise<Record<string, unknown>[]> {
  if (!input.screenshot) return [];
  try {
    const id = await uploadNotionImage(input.screenshot, apiKey);
    return [{ object: "block", type: "image", image: { type: "file_upload", file_upload: { id } } }];
  } catch (err) {
    console.warn("[@strakzat/orbit] Screenshot niet geupload, de feedback gaat zonder:", err);
    return [];
  }
}

export interface CommentsApiOptions {
  /** Defaults to `process.env.NOTION_API_KEY`, read on each request. */
  apiKey?: string;
  /** Defaults to `process.env.NOTION_DATABASE_ID`. */
  databaseId?: string;
  /** Defaults to `process.env.NOTION_PROJECT_ID`. */
  projectId?: string;
  /**
   * Signs the token that lets the writer of a comment delete it. Defaults to
   * `process.env.ORBIT_SECRET`, else the Notion API key, which never leaves the server either.
   */
  secret?: string;
}

export interface CommentsApiRequest {
  method?: string;
  query?: Record<string, unknown>;
  body?: any;
}

export interface CommentsApiResponse {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

/** The fields Orbit POSTs. Taken here, in one place, so a new one reaches every project's API. */
const COMMENT_FIELDS = [
  "annotationId",
  "auteur",
  "comment",
  "pagina",
  "label",
  "varianten",
  "component",
  "screenshot",
  "parentId",
] as const;

/**
 * Columns a database from before their feature lacks: a comment is sent without them rather than
 * lost. Not `Reactie op`: without it a reply would land as new feedback, so Notion's refusal stands.
 */
const OPTIONAL_COLUMNS = ["Varianten", "Component"];

async function subtle(): Promise<SubtleCrypto> {
  // A global in Node 19+ and edge runtimes; Node 18 has it under node:crypto.
  if (globalThis.crypto?.subtle) return globalThis.crypto.subtle;
  return ((await import("node:crypto")).webcrypto as unknown as Crypto).subtle;
}

/**
 * The token for deleting one comment: an HMAC of its page id, so the server keeps nothing. It
 * goes back to whoever POSTed the comment, and only to them; the GET never carries it.
 */
export async function commentDeleteToken(pageId: string, secret: string): Promise<string> {
  return sign(`orbit-delete:${pageId}`, secret);
}

/**
 * Who an emoji is from, next to it in Notion and in every GET. Made from a key only their browser
 * has: the id shows which are theirs, and doesn't let anyone else take them back.
 */
async function emojiViewerId(key: string, secret: string): Promise<string> {
  return (await sign(`orbit-emoji:${key}`, secret)).slice(0, 16);
}

async function sign(message: string, secret: string): Promise<string> {
  const crypto = await subtle();
  const encoder = new TextEncoder();
  const key = await crypto.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares two tokens in the same time whatever they share. */
function sameToken(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * The comments API, framework-free: GET lists the project's comments (one element's with
 * `?annotationId=`), POST creates one with every field Orbit sends, DELETE moves one to Notion's
 * trash for whoever wrote it, with every reply to it, PATCH gives
 * or takes back an emoji. `createCommentsHandler` wraps it for Node; call
 * this directly from a runtime with its own request shape.
 */
export async function handleCommentsRequest(
  request: CommentsApiRequest,
  options: CommentsApiOptions = {}
): Promise<CommentsApiResponse> {
  const apiKey = options.apiKey ?? process.env.NOTION_API_KEY;
  const databaseId = options.databaseId ?? process.env.NOTION_DATABASE_ID;
  const projectId = options.projectId ?? process.env.NOTION_PROJECT_ID;
  const secret = options.secret ?? process.env.ORBIT_SECRET ?? apiKey;
  if (!apiKey || !databaseId || !projectId) {
    return {
      status: 500,
      body: { error: "NOTION_API_KEY, NOTION_DATABASE_ID and NOTION_PROJECT_ID are required", code: "not_configured" },
    };
  }
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json",
  };

  if (request.method === "GET") {
    const annotationId = typeof request.query?.annotationId === "string" ? request.query.annotationId : "";
    const filter = {
      and: [
        { property: "Project", relation: { contains: projectId } },
        // The column buildNotionCommentProperties writes and parseNotionComment reads.
        ...(annotationId ? [{ property: "Annotatie ID", rich_text: { equals: annotationId } }] : []),
      ],
    };
    // Notion gives 100 rows at a time, oldest first: without the rest the newest feedback is gone.
    const pages: any[] = [];
    let cursor: string | undefined;
    do {
      const response = await fetch(`${NOTION_BASE}/databases/${databaseId}/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          filter,
          sorts: [{ timestamp: "created_time", direction: "ascending" }],
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        }),
      });
      const data: any = await response.json();
      if (!response.ok) return { status: 502, body: { error: data.message } };
      pages.push(...data.results);
      cursor = data.has_more ? data.next_cursor : undefined;
    } while (cursor);
    return { status: 200, body: pages.filter((page) => !isLostReply(page)).map(parseNotionComment) };
  }

  if (request.method === "POST") {
    const input = {} as CommentInput;
    for (const field of COMMENT_FIELDS) {
      const value = request.body?.[field];
      if (typeof value === "string" && value) (input as any)[field] = value;
    }
    if (!input.annotationId || !input.comment) {
      return { status: 400, body: { error: "annotationId and comment are required" } };
    }
    // The composer stops this too, but the route is open to anything that can POST.
    if (input.comment.length > MAX_COMMENT_LENGTH) {
      return { status: 413, body: { error: `comment is longer than ${MAX_COMMENT_LENGTH} characters` } };
    }

    const properties = buildNotionCommentProperties(input, projectId);
    // The screenshot of the spot, as the page's body.
    const children = await buildNotionCommentChildren(input, apiKey);
    const createPage = () =>
      fetch(`${NOTION_BASE}/pages`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          parent: { database_id: databaseId },
          properties,
          ...(children.length ? { children } : {}),
        }),
      });

    let response = await createPage();
    // Notion names one missing column at a time, in an order of its own.
    while (!response.ok) {
      const text = await response.clone().text();
      const missing = OPTIONAL_COLUMNS.filter((column) => column in properties && text.includes(column));
      if (missing.length === 0) break;
      for (const column of missing) {
        console.warn(
          `[@strakzat/orbit] De Notion-database heeft geen kolom "${column}" (tekst). De feedback is opgeslagen zonder.`
        );
        delete properties[column];
      }
      response = await createPage();
    }
    const page: any = await response.json();
    // Notion's code too: it says what the viewer can be told.
    if (!response.ok) return { status: 502, body: { error: page.message, code: page.code } };
    // The writer's key to delete it later: the browser that sent it keeps it.
    const deleteToken = await commentDeleteToken(page.id, secret!);
    return { status: 201, body: { ...parseNotionComment(page), deleteToken } };
  }

  if (request.method === "DELETE") {
    const id = typeof request.body?.id === "string" ? request.body.id : "";
    const token = typeof request.body?.token === "string" ? request.body.token : "";
    if (!id || !token) return { status: 400, body: { error: "id and token are required" } };
    if (!sameToken(token, await commentDeleteToken(id, secret!))) {
      return { status: 403, body: { error: "Only the writer of a comment can delete it" } };
    }
    const first = await repliesTo([id], databaseId, headers);
    if ("error" in first) return first.error;
    if (first.ids.length > 0) {
      const about = await commentOf(id, headers);
      if ("error" in about) return about.error;
      // A reply goes alone. What answers it, a row made in Notion, moves to the comment: the viewer
      // reads it as the next reply in the list, and without its relation it would be new feedback.
      const { parentId } = about;
      const failed = parentId
        ? await each(first.ids, (reply) => patchPage(reply, moveTo(parentId), headers))
        : await archiveThread(id, first.ids, databaseId, headers);
      if (failed) return failed;
    }
    return (await archive(id, headers)) ?? { status: 200, body: { id } };
  }

  if (request.method === "PATCH") {
    const { id, on, key } = request.body ?? {};
    const emoji = knownEmoji(request.body?.emoji);
    if (typeof id !== "string" || !id || !emoji || typeof on !== "boolean" || !/^[0-9a-f]{32}$/.test(String(key))) {
      return { status: 400, body: { error: "id, emoji, on and key are required" } };
    }
    const response = await fetch(`${NOTION_BASE}/pages/${encodeURIComponent(id)}`, { headers });
    const page: any = await response.json().catch(() => ({}));
    if (!response.ok) return notionError(page, response.status);
    // Anyone can send an id, and the key opens more than this project's feedback.
    if (!isOfProject(page, projectId)) return { status: 404, body: { error: "No such comment in this project" } };

    // A name is one line, and can't end in an id of its own.
    const sentName = typeof request.body.name === "string" ? request.body.name : "";
    const name = sentName.replace(/[\s·]+/g, " ").trim().slice(0, MAX_NAME_LENGTH) || "Anoniem";
    const by = await emojiViewerId(key, secret!);
    // Notion can't add to a text: two people in the same second, and the last one wins.
    const text = writeEmoji(getPlainText(page.properties[EMOJI_COLUMN]), { emoji, name, by }, on);
    const failed = await patchPage(
      id,
      { properties: { [EMOJI_COLUMN]: { rich_text: text ? textObjects(text) : [] } } },
      headers
    );
    return failed ?? { status: 200, body: { id, emoji: parseEmoji(text), viewerId: by } };
  }

  return { status: 405, body: { error: "Method not allowed" }, headers: { Allow: "GET, POST, PATCH, DELETE" } };
}

/** Notion writes an id with dashes or without. */
const plainId = (id: unknown) => String(id).replace(/-/g, "").toLowerCase();

const isOfProject = (page: any, projectId: string): boolean =>
  !!page.properties?.Project?.relation?.some((project: any) => plainId(project.id) === plainId(projectId));

const notionError = (error: any, status: number): CommentsApiResponse => ({
  status: 502,
  body: { error: error.message ?? `Notion ${status}`, code: error.code },
});

async function patchPage(id: string, body: object, headers: Record<string, string>): Promise<CommentsApiResponse | null> {
  const response = await fetch(`${NOTION_BASE}/pages/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(body),
  });
  return response.ok ? null : notionError(await response.json().catch(() => ({})), response.status);
}

/** To Notion's trash, as its own delete does: there for 30 days. Null when it worked. */
const archive = (id: string, headers: Record<string, string>) => patchPage(id, { archived: true }, headers);

const moveTo = (parentId: string) => ({ properties: { [REPLY_COLUMN]: { relation: [{ id: parentId }] } } });

/** A few at a time: Notion takes about three requests a second. Stops at the first that fails. */
async function each(
  ids: string[],
  run: (id: string) => Promise<CommentsApiResponse | null>
): Promise<CommentsApiResponse | null> {
  for (let start = 0; start < ids.length; start += 3) {
    const results = await Promise.all(ids.slice(start, start + 3).map(run));
    const failed = results.find((result) => result !== null);
    if (failed) return failed;
  }
  return null;
}

/**
 * Every reply under a comment, the deepest first and each level before the one above it: stopped
 * halfway, whatever is left can still be found from the comment to try again.
 */
async function archiveThread(
  id: string,
  replies: string[],
  databaseId: string,
  headers: Record<string, string>
): Promise<CommentsApiResponse | null> {
  const seen = new Set([id, ...replies]);
  const levels = [replies];
  for (let level = replies; level.length > 0; ) {
    const next = await repliesTo(level, databaseId, headers);
    if ("error" in next) return next.error;
    // Two rows can answer each other.
    level = next.ids.filter((reply) => !seen.has(reply));
    for (const reply of level) seen.add(reply);
    levels.push(level);
  }
  for (const level of levels.reverse()) {
    const failed = await each(level, (reply) => archive(reply, headers));
    if (failed) return failed;
  }
  return null;
}

/** The comment a page replies to, if it is a reply. */
async function commentOf(
  id: string,
  headers: Record<string, string>
): Promise<{ parentId?: string } | { error: CommentsApiResponse }> {
  const response = await fetch(`${NOTION_BASE}/pages/${encodeURIComponent(id)}`, { headers });
  const page: any = await response.json().catch(() => ({}));
  if (!response.ok) return { error: notionError(page, response.status) };
  return { parentId: page.properties?.[REPLY_COLUMN]?.relation?.[0]?.id };
}

/** The replies directly to any of these. */
async function repliesTo(
  parents: string[],
  databaseId: string,
  headers: Record<string, string>
): Promise<{ ids: string[] } | { error: CommentsApiResponse }> {
  const found = new Set<string>();
  // Notion takes a hundred conditions in one filter.
  for (let start = 0; start < parents.length; start += 100) {
    const some = parents.slice(start, start + 100);
    let cursor: string | undefined;
    do {
      const response = await fetch(`${NOTION_BASE}/databases/${databaseId}/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          filter: { or: some.map((id) => ({ property: REPLY_COLUMN, relation: { contains: id } })) },
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        }),
      });
      const data: any = await response.json().catch(() => ({}));
      if (!response.ok) {
        // A database without the column has no replies. Any other failure is not an answer.
        if (String(data.message).includes(REPLY_COLUMN)) return { ids: [] };
        return { error: notionError(data, response.status) };
      }
      for (const page of data.results ?? []) found.add(page.id);
      cursor = data.has_more ? data.next_cursor : undefined;
    } while (cursor);
  }
  return { ids: [...found] };
}

/**
 * A reply whose comment was deleted in Notion itself: without its relation it would read as new
 * feedback. Leave these out in a GET handler of your own.
 */
export function isLostReply(page: any): boolean {
  const { Status, Naam, [REPLY_COLUMN]: parent } = page.properties;
  return !Status?.select && !parent?.relation?.length && getPlainText(Naam).startsWith(REPLY_MARK);
}

type NodeRequest = import("http").IncomingMessage & { body?: unknown; query?: Record<string, unknown> };

/**
 * The comments API as a Node handler, for Vercel, Express or a Vite dev server alike. An
 * `api/comments.js` is then one line: `export default createCommentsHandler()`. It takes a body
 * a framework already parsed, and reads the stream when there is none.
 */
export function createCommentsHandler(options: CommentsApiOptions = {}) {
  return async (req: NodeRequest, res: import("http").ServerResponse): Promise<void> => {
    let result: CommentsApiResponse;
    try {
      const query = req.query ?? Object.fromEntries(new URL(req.url ?? "/", "http://localhost").searchParams);
      const body = ["POST", "PATCH", "DELETE"].includes(req.method ?? "") ? await readBody(req) : undefined;
      result = await handleCommentsRequest({ method: req.method, query, body }, options);
    } catch (err: any) {
      console.error("[@strakzat/orbit]", err);
      result = { status: 500, body: { error: err?.message ?? "Internal error" } };
    }
    res.writeHead(result.status, { "Content-Type": "application/json", ...result.headers });
    res.end(JSON.stringify(result.body));
  };
}

async function readBody(req: NodeRequest): Promise<unknown> {
  // Vercel parses the body lazily, through a getter that throws on invalid JSON.
  const parsed = req.body;
  if (parsed !== undefined) return typeof parsed === "string" ? JSON.parse(parsed || "{}") : parsed;
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

/**
 * Parses a Notion page result into a Comment object.
 * Use this in your GET /api/comments handler.
 */
export function parseNotionComment(page: any): Comment {
  const emoji = parseEmoji(getPlainText(page.properties[EMOJI_COLUMN]));
  return {
    id: page.id,
    parentId: page.properties[REPLY_COLUMN]?.relation?.[0]?.id,
    annotationId: getPlainText(page.properties["Annotatie ID"]),
    auteur: getPlainText(page.properties["Auteur"]),
    comment: getPlainText(page.properties["Comment"]),
    label: getPlainText(page.properties["Label"]),
    status: page.properties["Status"]?.select?.name ?? "Open",
    aangemaakt: page.properties["Aangemaakt"]?.created_time ?? page.created_time,
    antwoord: getPlainText(page.properties["Antwoord"]),
    pagina: getPlainText(page.properties["Pagina"]),
    varianten: getPlainText(page.properties["Varianten"]) || undefined,
    component: getPlainText(page.properties["Component"]) || undefined,
    ...(emoji.length ? { emoji } : {}),
  };
}

function getPlainText(property: any): string {
  if (!property) return "";
  if (property.rich_text) {
    return property.rich_text.map((t: any) => t.plain_text).join("");
  }
  if (property.title) {
    return property.title.map((t: any) => t.plain_text).join("");
  }
  return "";
}
