# Orbit

`@strakzat/orbit` — central annotation & feedback engine. One package, many projects.

Orbit does three things, and you can adopt them one at a time:

1. **An in-app overlay** clients use on a staging build — annotations you write for
   them, and a feedback Inspector where they click any element and leave a comment.
2. **A comments API** (on Vercel, or the built-in Vite dev plugin locally) that
   stores those comments in a Notion database.
3. **A feedback → PR automation** (a GitHub Action) that, daily or on demand, turns
   the open Notion feedback into a branch with one commit per point and a pull
   request with a checklist you review, tweak and merge.

## How the feedback loop works

```
Client clicks an element on staging, leaves a comment
        │
        ▼
Comments API (Vercel / Vite dev plugin)  ──►  Notion "Feedback" database  (status: Open)
        │
        ▼
GitHub Action "Orbit feedback"  (weekdays 18:00, or Run workflow)
   • claims the open points (status: In behandeling)
   • AI makes one commit per point on a feedback/<date> branch
   • opens a PR with a checklist                            (status: In review)
        │
        ▼
You review the PR
   • uncheck a point  ──►  its commit is reverted           (status: Afgewezen)
   • edit the text under a point: what the client reads about it
   • merge            ──►  checked points kept, text posted   (status: Opgelost)
```

Every point is tied to its commit by a `Orbit-Feedback: <notion-page-id>` trailer,
so unchecking a box in the PR body maps back to exactly one commit and one Notion
row.

---

## Environment variables — where each one goes

The three parts run in three places, so the same Notion values are set in more than
one spot. Nothing here is optional unless marked.

**Vercel** (the comments API deployment) — Project → Settings → Environment Variables:

| Variable | What it is |
|---|---|
| `NOTION_API_KEY` | Secret of a Notion internal integration (starts with `ntn_`) |
| `NOTION_DATABASE_ID` | The Feedback database's id (32 chars from its URL) |
| `NOTION_PROJECT_ID` | The project's page id in your Projects database (the relation target) |

**GitHub Actions** (the client repo) — Settings → Secrets and variables → Actions → **Secrets**:

| Secret | What it is |
|---|---|
| `NOTION_API_KEY` | Same value as in Vercel |
| `NOTION_DATABASE_ID` | Same value as in Vercel |
| `NOTION_PROJECT_ID` | Same value as in Vercel |
| `CLAUDE_CODE_OAUTH_TOKEN` | From `claude setup-token` — lets the Action run Claude on your subscription |
| `ORBIT_GH_TOKEN` | *Optional.* A PAT (repo scope). Needed if the repo can't create PRs with the default token, or if you want CI to run on the feedback PR |
| `ORBIT_NPM_TOKEN` | *Optional.* A PAT with `read:packages`. Needed only if the repo can't read the `@strakzat/orbit` package with its default token |

**Local development** (the client app) — a `.env` in the project root, read by the
Vite dev plugin so feedback works without deploying the API:

```dotenv
NOTION_API_KEY=ntn_...
NOTION_DATABASE_ID=...
NOTION_PROJECT_ID=...
```

Two GitHub **repository settings** also matter for the automation (not env vars):

- **Package read access** — set the `@strakzat/orbit` package to **Internal**
  visibility, or add the repo under the package's **Manage Actions access**, so the
  Action's token may install it. (Otherwise use `ORBIT_NPM_TOKEN`.)
- **PR creation** — enable **Allow GitHub Actions to create and approve pull
  requests** under Settings → Actions → General → Workflow permissions. (Otherwise
  use `ORBIT_GH_TOKEN`.)

---

## Install

### 1. Install the package

```bash
npm install @strakzat/orbit
```

The package lives on GitHub Packages, so your project's `.npmrc` needs:

```
@strakzat:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NPM_TOKEN}
```

Set `NPM_TOKEN` in your shell (and, for CI, as the `ORBIT_NPM_TOKEN` secret) to a
GitHub PAT with at least `read:packages`.

### 2. Add the overlay to the app

```bash
npx orbit-init
```

This finds your root layout, adds the imports and wraps it in `<AnnotationProvider>`
and `<OrbitShell>`: the app on top, the rail under it with Orbit's controls. It's idempotent. See
[Manual setup](#manual-setup) if you'd rather wire it up yourself, and enable the
feedback Inspector by passing a `comments` config (below).

### 3. Create the Notion database and integration

- Create (or reuse) a **Feedback** database with the [schema below](#notion-schema).
  `Project` is a **relation** to your Projects database.
- Create a Notion **internal integration** (notion.so/my-integrations) and copy its
  secret — this is `NOTION_API_KEY`.
- **Share both databases** with that integration (the Feedback DB *and* the Projects
  DB it relates to) via each database's ••• → Connections. Without access to the
  Projects DB, Notion hides the `Project` relation from the API.

### 4. Deploy the comments API

The widget POSTs comments to `/api/comments` and reads them back with GET. Orbit ships
that endpoint; deploy it (e.g. on Vercel), setting the three Notion variables there:

```js
// api/comments.js
import { createCommentsHandler } from "@strakzat/orbit/server";

export default createCommentsHandler();
```

It takes every field the widget sends, so a field Orbit adds later (like `component` or
`screenshot`) reaches Notion with a package update, without touching the route. `orbit-init`
writes this file. See [Server helpers](#server-helpers-for-the-comments-api) to build your
own instead. For local development you don't need the deployed API — add the Vite dev plugin instead:

```ts
// vite.config.ts
import { annotationsDevApi } from "@strakzat/orbit/vite";
export default defineConfig({ plugins: [annotationsDevApi(), react()] });
```

It serves `/api/comments` from your `.env` during `vite dev`.

Point the overlay at the API and enable the Inspector:

```tsx
<AnnotationProvider
  annotations={annotations}
  currentRoute={pathname}
  comments={{
    enabled: true,
    apiBase: "",                       // same-origin; or your Vercel URL
    project: import.meta.env.VITE_NOTION_PROJECT_ID,
  }}
>
```

### 5. Set up the feedback → PR automation

In the client repo:

```bash
npx orbit-feedback init
```

This copies two GitHub workflows and a Claude Code skill into the project. Then:

1. Add the GitHub **secrets** from the table above (`NOTION_*`,
   `CLAUDE_CODE_OAUTH_TOKEN`, and the optional PATs).
2. Enable the two repo **settings** (package access, PR creation).
3. Verify everything:

   ```bash
   npx orbit-feedback init --check
   ```

   This checks the Notion schema (properties and statuses) and whether GitHub
   Actions is allowed to open PRs, and tells you exactly what's missing.

The scheduled run fires on weekdays at 18:00 Amsterdam time; start it by hand from
the Actions tab ("Orbit feedback" → Run workflow). The `orbit-feedback` label is
created automatically on the first run.

---

## Notion schema

The Feedback database needs these properties (Dutch names, exactly):

| Property | Type | Holds |
|---|---|---|
| `Naam` | Title | Auto-filled summary |
| `Project` | **Relation** | Link to the Projects database (keyed by `NOTION_PROJECT_ID`) |
| `Annotatie ID` | Text | CSS path or annotation id of the element |
| `Comment` | Text | The client's comment |
| `Auteur` | Text | Client name |
| `Status` | Select | `Open`, `In behandeling`, `In review`, `Opgelost`, `Afgewezen` |
| `Pagina` | Text | The page/route the comment is on |
| `Label` | Text | Tag + text of the element |
| `Component` | Text | React component name (when available) |
| `Bron` | Text | `file:line` of the element (when available) |
| `Antwoord` | Text | Reply shown back to the client. The automation's too, without `ORBIT_REPLIES` |
| `Agent` | Text | On a reply from the automation: the agent it was written with, shown beside the name |
| `Notitie` | Text | Why the automation skipped a point. For you: the client never sees it |
| `PR` | URL | Link to the feedback PR |
| `Reactie op` | Relation (this database) | On a reply: the comment or reply it answers. Only needed with `comments.replies`: without the column a reply is refused. Make it two-way and Notion fills in the other side, `Reacties` |
| `Emoji` | Text | The emoji people gave, a line each: `👍 Jasper · 7f3a…`. Only needed with `comments.emoji` |
| `Varianten` | Text | The variants the feedback was given in, a line each. Only needed once the project has variants: without the column Notion refuses a comment that carries them |

`npx orbit-feedback init --check` validates all of this.

---

## The automation in detail

- **Scale.** The bot addresses each point the way a developer would — a new
  component, a modal, multiple files — not the smallest possible edit. Everything
  lands as a reviewable, revertable PR, so it can be eager.
- **Caveats.** When it makes an assumption about approach, scope or place, it makes
  the change anyway and records a `Kanttekening:` line in the commit body. These are
  collected into a **Kanttekeningen** section at the bottom of the PR.
- **Replies to the client.** For each point it solves it writes one to three sentences on
  what changed and where to see it. They are under the point's checkbox in the PR body: edit
  them there, or empty them for no reply. The merge posts what is there then, once per point. By default in `Antwoord`; if the project has `comments.replies` on, set the
  repository **variable** `ORBIT_REPLIES` to `true` (Settings → Secrets and variables →
  Actions → Variables) and it is a reply in the thread. The automation can't see that setting
  itself, and a reply in a project that has them off would be read by nobody.
- **Who a reply is from.** Whoever merged the PR, with the agent named beside them: "Sam de
  Vries met Claude". Set the repository variable `ORBIT_PEOPLE` to your team, as
  `account=Name, other=Other Name`: the GitHub account, then the name exactly as they type it
  in Orbit, which gives the reply their avatar. Anyone else's merge is from Strakzat. Another
  agent than Claude? Set `ORBIT_AGENT`, or run `pr-body --agent <name>`. In `Antwoord` there is
  no sender, only "Samen met Claude gemaakt." at the end of the text.
- **Skips.** It only skips genuinely non-code points (a compliment, a question) or a
  target it truly can't locate; a point needing a new dependency is skipped with a
  reason (it never touches `package.json` or lockfiles). Skip reasons are written
  to `Notitie` in Notion, which the client doesn't see, and every run uploads its `.orbit/` folder (manifest,
  results, PR body) as a run artifact so you can read them — the AI step hides its
  own output.
- **No changes.** If every point is skipped, no PR is opened and each point is
  released back to `Open` with its reason.
- **Cleanup & self-healing.** A merged PR's `feedback/<date>` branch is deleted, and
  a cancelled run's claims recover: both workflows release `In behandeling` points
  older than six hours back to `Open` at the start of the next run.

### Run it locally

```bash
# with NOTION_API_KEY, NOTION_DATABASE_ID and NOTION_PROJECT_ID set
/orbit-feedback
```

Reject a point outside the PR flow:

```bash
npx orbit-feedback sync --pr 42 && git push
```

### CLI

| Command | Does |
|---------|------|
| `orbit-feedback fetch` | Pulls open feedback → `.orbit/feedback.json` (`--claim` sets In behandeling) |
| `orbit-feedback status` | Updates Notion status (`--set`, `--pr`, `--antwoord`, `--stale <hours>`) |
| `orbit-feedback pr-body` | Builds the PR checklist (with the replies, and Kanttekeningen) from the manifest + git trailers |
| `orbit-feedback sync` | Handles check/uncheck: revert + status update, and after a merge the replies (`--replies` for the thread) |
| `orbit-feedback init` | Copies skill + workflows (`--check` validates schema and PR permission) |

> **Source capture** (sending the React component name and source file with a
> comment, so the AI maps feedback to code more precisely) is a planned follow-up;
> the AI currently falls back to the label, page and element path.

---

## Manual setup

### 1. Provider + shell in your root layout

```tsx
import { AnnotationProvider, OrbitShell } from "@strakzat/orbit";
import { useLocation } from "react-router-dom";
import { annotations } from "@/annotations/data";

export default function RootLayout() {
  const { pathname } = useLocation();

  return (
    <AnnotationProvider annotations={annotations} currentRoute={pathname}>
      <OrbitShell>
        <Outlet />
      </OrbitShell>
    </AnnotationProvider>
  );
}
```

`OrbitShell` puts the app in a frame on top and the rail behind it, on black, in the
studio's Radial look. The app scrolls in the frame: size its root with `100%`, not
`100vh` or `h-screen`, or it runs 48px under the rail. **Feedback plaatsen** is the inspector;
**Annotaties** and **Feedback** each open their list, bottom right above it. It renders the panels itself.

**The app's own popups.** Fixed elements inside the frame stay in it. Dialogs,
popovers and toasts that portal to `document.body` would cover the rail; point them
at the frame:

```tsx
import { useOrbitFrame } from "@strakzat/orbit";
import { UNSAFE_PortalProvider } from "react-aria"; // or Radix's `container`, a createPortal target

function Portals({ children }) {
  const frame = useOrbitFrame();
  return <UNSAFE_PortalProvider getContainer={() => frame}>{children}</UNSAFE_PortalProvider>;
}
```

**A site that scrolls the window** (scroll effects, a sticky header on `window`):
`<OrbitShell frame={false}>` lays the rail over the foot of the window and leaves the
page as it was.

**Variants (opt-in).** A prototype that compares variants passes them; the rail then
gets **Varianten** on the left: a pane titled Varianten with two tabs, *Deze pagina*
for what changes the current page and *Alle pagina's* for the rest:

```tsx
const [tasks, setTasks] = useVariant("tasks", "a"); // kept by Orbit, and on a shared link
const [rows, setRows] = useVariant("rows", 12);

const variants: OrbitVariant[] = [
  {
    type: "choice",
    id: "tasks",
    title: "Variant Taken",
    hint: "Waar de taken staan.",
    options: [{ id: "a", label: "In Berichten" }, { id: "b", label: "Los" }],
    value: tasks,
    defaultValue: "a",
    onChange: setTasks,
    pages: (route) => route.startsWith("/taken"), // left out: under Alle pagina's
  },
  { type: "multi", id: "mods", title: "Modules", options, value: mods, onChange: setMods },
  { type: "switch", id: "empty", title: "Lege staat", value: empty, onChange: setEmpty },
  { type: "range", id: "rows", title: "Berichten", min: 0, max: 200, value: rows, onChange: setRows,
    format: (n) => `${n} berichten` },
  { type: "action", id: "toast", title: "Toon een melding", onRun: () => toast("Opgeslagen") },
];

<OrbitShell variants={variants}>…</OrbitShell>
```

| Type | Drawn as | For |
|---|---|---|
| `choice` | Segments while every option fits its equal share of the pill, radios when one does not, a select from 7 options. `display` forces one | One of a few |
| `multi` | Checkboxes | Any number at once |
| `switch` | A switch | One thing on or off |
| `range` | A slider, its value (`format`) beside the title | How many, how long |
| `action` | A button, held while a returned promise runs | Something the prototype does |

Every variant takes a `hint`; an option of a `choice` or `multi` can be `disabled`.

- **`defaultValue`** makes a variant resettable: *Standaard herstellen* puts every variant
  on the page back, and the Varianten button carries a dot while one is off its default.
- The id `overview` is taken: `?orbit.overview=feedback` opens the overview (see below).
- **`useVariant(id, default)`** keeps the value for the tab (through reloads and page
  changes) and reads it from a link: *Link kopiëren* writes those variants onto the
  address as `?orbit.<id>=<value>`, and Orbit takes them off again once read. Without
  `useVariant` the values stay the project's alone and there is no link button.
- **Feedback carries the variants.** A comment sent while there are variants gets them
  as `varianten`, a line each (`Rol: Administratie`), shown under the comment and saved
  in Notion's `Varianten` column.

Without `variants` there is no Varianten button. With it, the button is on every page,
in the same place, also where the array is empty or nothing in it applies; the pane then
says there is nothing to switch. Elements of your own that belong to
Orbit's interface, rather than the page, carry `ORBIT_UI_ATTR` so the inspector lets a
click on them through.

#### Changes and the version

Pass a `changelog` and the rail shows Changes, with the version and the number of changes new to the viewer. Read it at build time, so `[Unreleased]` never reaches the browser:

```ts
// vite.config.ts
import { readChangelog } from "@strakzat/orbit/vite";
define: { "import.meta.env.CHANGELOG": JSON.stringify(readChangelog(new URL("./CHANGELOG.md", import.meta.url))) }
```

```tsx
<OrbitShell
  variants={isProduction ? undefined : variants}
  changelog={isProduction ? import.meta.env.CHANGELOG : undefined}
>
```

Orbit has no production or staging of its own: the project decides by what it passes. `comments={{ enabled: false, … }}` leaves the annotations only. Viewers read the changelog, so put what means nothing to them under `### Internal`: that section is left out. Reading is strict: only `## [1.1.0] - 2026-12-01` headings, the sections Added, Changed, Deprecated, Removed, Fixed and Security, and lists right under a version show. A `####` in a section groups what is under it, a page or a feature each (`#### Overview`), shown under its own title; a `#### Internal` stays hidden too. The build warns about every other line it leaves out (of a code block, the first); what isn't recognised hides what follows it, up to the next heading. What a viewer has read is kept per browser, under `comments.project` (also with feedback off), else `settings.projectName`: set one when projects share an origin. Outside Vite, use `parseChangelog()` from `@strakzat/orbit/server`.

#### The overview

**Vergroten** in the head of either panel, or of the changes, opens everything on every page. The rail moves up to become the top bar and
takes the prototype out of the way. It reads like a mailbox: the list on the left, the open thread beside it, and the
page it is about, with the element lit. Or as a board: a column for each status of the feedback, or each type of
annotation. The search is for the view you are on. With
a `changelog`, the changes are a third view: the versions on the left, the one you pick beside them. Send someone straight there with `?orbit.overview=feedback` (or `annotations`, or `changes`), or with
*Link kopiëren* in the overview. On a first visit the tour comes first.
It stays where you left it, also while you place feedback, until you choose *Terug naar prototype* or press Escape.

### 2. Annotations data in your project

```ts
// src/annotations/data.ts
import type { Annotation } from "@strakzat/orbit";

export const annotations: Annotation[] = [
  {
    id: "1",
    target: "dashboard",
    title: "Welcome to the dashboard",
    body: "Here you'll find an overview of all the relevant data.",
    author: "Elwin",
    date: "2026-03-30",
    type: "info",
  },
  {
    id: "2",
    target: "dashboard/orders",
    elementId: "order-table",
    title: "New column: status",
    body: "We added a status column so you can see at a glance where each order stands.",
    author: "Jasper",
    date: "2026-03-31",
    type: "new",
  },
];
```

### 3. AnnotationMarker on elements

```tsx
import { AnnotationMarker } from "@strakzat/orbit";

function OrderTable() {
  return (
    <AnnotationMarker annotationId="2" position="top-right">
      <table>{/* ... */}</table>
    </AnnotationMarker>
  );
}
```

### 4. Context stack for dialogs/panels

```tsx
import { useAnnotations } from "@strakzat/orbit";

function ConversationDialog() {
  const { pushContext, popContext } = useAnnotations();

  useEffect(() => {
    pushContext("dialog:conversation");
    return () => popContext();
  }, [pushContext, popContext]);

  return <div>{/* dialog content */}</div>;
}
```

### 5. Add annotation IDs automatically

Run the scanner to find UI elements and add `data-annotation-id` attributes automatically:

```bash
npx orbit-scan
```

This scans your `src/` folder for navigation, tables, forms, cards, modals, etc. and offers to add stable IDs. The feedback inspector recognises these IDs automatically when users leave comments.

> **Tip:** after `orbit-init`, `orbit-scan` is the logical next step to label your UI elements.

### Server helpers for the comments API

`createCommentsHandler()` is the whole API as a Node handler (Vercel, Express, a Vite dev
server): it reads a body the framework parsed, or the request stream, and the query. Options
`apiKey`, `databaseId` and `projectId` override the `NOTION_*` variables. For a runtime with
its own request shape, `handleCommentsRequest({ method, query, body }, options)` returns
`{ status, body, headers? }`. The Vite plugin uses the same handler, so dev and production
take the same fields.

**Deleting your own comment.** A POST answers with a `deleteToken`: an HMAC of the new page's
id, signed with `ORBIT_SECRET` (option `secret`), else the Notion API key. The browser that
wrote the comment keeps it in `localStorage` and shows a bin on that comment in its thread;
`DELETE /api/comments` with `{ id, token }` moves the page to Notion's trash (restorable for
30 days). Nothing is stored on the server, and a comment written in another browser, or before
4.10, has no token and stays. Setting `ORBIT_SECRET` later invalidates the tokens handed out
before.

A handler of your own is built from the helpers below. It has to pass on each field, and
keep doing so as Orbit adds them:

```ts
import {
  buildNotionCommentChildren,
  buildNotionCommentProperties,
  isLostReply,
  parseNotionComment,
} from "@strakzat/orbit/server";
```

**POST handler**: builds all the Notion properties (including the `pagina` field), and the
page's body: the screenshot of the spot, uploaded to Notion.

```ts
const { annotationId, auteur, comment, pagina, label, varianten, component, screenshot, parentId } = req.body;
const properties = buildNotionCommentProperties(
  { annotationId, auteur, comment, pagina, label, varianten, component, parentId },
  NOTION_PROJECT_ID
);
const children = await buildNotionCommentChildren({ annotationId, comment, screenshot }, NOTION_API_KEY);

await fetch(`https://api.notion.com/v1/pages`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${NOTION_API_KEY}`,
    "Notion-Version": "2022-06-28",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    parent: { database_id: NOTION_DATABASE_ID },
    properties,
    children,
  }),
});
```

### Replies

`comments={{ …, replies: true }}` lets everyone reply to a comment or an annotation. Add the relation
`Reactie op` to the Notion database first (see the schema above; `npx orbit-feedback init --check`
says whether it is there).

- A thread is about one annotation or one comment, with the replies under it as one list. Each comment
  has its own pin, also when there are more on one element.
- A reply to a comment is a row of its own, with `Reactie op` and no `Status`. The automation reads it as part of the
  conversation (`reacties` in `.orbit/feedback.json`) and never picks it up as feedback.
- A reply to an annotation is a comment like any other, with a `Status`: it is feedback, and there is no
  row for the annotation to hang it on.
- `useAnnotations()` gives comments and replies apart, `allComments` and `allReplies`, so a count of
  `allComments` stays a count of feedback. `useComments()` gives a whole thread, a reply by its
  `parentId`, always the comment's id: a row in Notion that answers a reply shows in the same list.
- A handler of your own passes `parentId` on to `buildNotionCommentProperties`. `createCommentsHandler`
  already does.
- Deleting a comment moves every reply to it to Notion's trash too, whoever wrote them.

### Emoji

`comments={{ …, emoji: true }}` lets everyone give a comment or a reply one of six emoji. Add the text
column `Emoji` to the Notion database first.

- It is a line in that column, not a row: who gave it, and an id. The id comes from a key that stays in the
  viewer's browser, so only that browser can take the emoji back. Another device counts as someone else.
- `PATCH /api/comments` with `{ id, emoji, on, name, key }`. `createCommentsHandler` does it; a route that
  names its methods, as in Next.js, has to pass PATCH on too.
- Notion can't add to a text, so of two people in the same second one emoji can get lost.
- An annotation takes none: it has no row in Notion.

### The screenshot with each comment

Every new comment carries a screenshot of the app: Orbit's own interface hidden, cropped to
what the viewer saw, the commented element outlined in blue. It lands in the body of the
comment's Notion page as an image. Nothing to install or configure: Orbit renders it with
[html-to-image](https://github.com/bubkoo/html-to-image), bundled in and loaded only when
feedback is sent.

- html-to-image rebuilds the page from the DOM rather than taking the screen's pixels, so
  no browser prompt. What it can't rebuild stays blank: cross-origin images without CORS
  headers, iframes, video.
- `comments.screenshot: false` turns it off. A function renders it with a library of the
  project's own; it gets the `target` (the app's scroll container, or `document.body` with
  `frame={false}`) and `options` (`width`, `height`, `style`, as html-to-image and
  modern-screenshot take them) and returns a canvas, an image `Blob` or a data URL:

  ```tsx
  comments={{ enabled: true, apiBase: "", project, screenshot: ({ target, options }) => myRender(target, options) }}
  ```
- It is a JPEG of at most 1600px wide, sent as a data URL in the POST (`screenshot`). A
  route that refuses the body as too large (413; Next.js API routes stop at 1 MB) gets the
  comment again without it. An upload Notion refuses is left out with a warning: the
  comment still lands.
- A route without `buildNotionCommentChildren` keeps working; it just has no screenshot.

**GET handler**: filters on the project, and on the element when the overlay asks with
`?annotationId=` (it does when a comment's thread opens), then parses Notion pages into
Comment objects. The element's column is `Annotatie ID`:

```ts
const filter = {
  and: [
    { property: "Project", relation: { contains: NOTION_PROJECT_ID } },
    ...(annotationId ? [{ property: "Annotatie ID", rich_text: { equals: annotationId } }] : []),
  ],
};
const response = await fetch(`https://api.notion.com/v1/databases/${NOTION_DATABASE_ID}/query`, {
  method: "POST",
  headers,
  body: JSON.stringify({ filter }),
});
const data = await response.json();
const comments = data.results.filter((page) => !isLostReply(page)).map(parseNotionComment);
```

---

## Annotation types

| Type            | Colour  | Use                               |
|-----------------|---------|-----------------------------------|
| `documentation` | Grey    | Explanation and documentation     |
| `pro`           | Green   | A positive point, what works well |
| `question`      | Blue    | An open question or unclear point |
| `con`           | Red     | A negative point, a problem       |
| `suggestion`    | Purple  | A proposal or improvement         |
| `critical`      | Orange  | Urgent, needs fixing              |
| `user-insight`  | Pink    | An insight from user testing/feedback |

---

## Configuration

### Settings

```tsx
<AnnotationProvider
  annotations={data}
  currentRoute={pathname}
  settings={{
    defaultVisible: true,            // pins on the page until the viewer chooses in their profile
    accentColor: "#1567a4",          // accent colour
    panelWidth: 420,                 // panel width in px
    panelHeight: 640,                // panel height in px, and the variants pane's
    zIndex: 9000,                    // base z-index
    keyboardShortcut: true,          // Cmd+. / Ctrl+. show/hide pins, C to give feedback
    tour: true,                      // the tour starts once for a new viewer; replay stays in the profile
    projectName: "Praktijkdata",     // optional: the tour's welcome names the project, else "this prototype"
  }}
>
```

### Language and labels

Orbit speaks Dutch and English. `language` is where it starts; the viewer can switch in the
profile at the right end of the rail, where they also set the name their feedback goes out
under. Both are kept in `localStorage`.

```tsx
<AnnotationProvider annotations={data} currentRoute={pathname} language="en">
```

Only Orbit's own interface is translated. Annotations, feedback and your variants are your
content. To give your variants both languages, build them from `useOrbitLanguage()`:

```tsx
const en = useOrbitLanguage() === "en";
const variants = [{ type: "switch", id: "leeg", title: en ? "Empty state" : "Lege staat", … }];
```

`labels` overrides Orbit's texts: flat for every language, or keyed by language so each
follows the switch. A text in `{braces}` is a template (`"{count} open feedback"`).

```tsx
<AnnotationProvider
  annotations={data}
  currentRoute={pathname}
  labels={{ nl: { viewAnnotations: "Notities" }, en: { viewAnnotations: "Notes" } }}
>
```

---

## Route matching

Annotations are filtered by `target` against `currentRoute`:

- **Exact match**: `"dashboard/orders"` matches `/dashboard/orders`
- **Wildcards**: `"projects/:id/details"` matches `/projects/123/details`
- **Global**: `"global"` always matches, on every page
- **Context**: `"dialog:conversation"` matches when `pushContext("dialog:conversation")` is active

---

## Deploying an update

```bash
# In this package:
npm version patch --no-git-tag-version   # bug fix
npm version minor --no-git-tag-version   # new feature
npm version major --no-git-tag-version   # breaking change
# Add an entry to CHANGELOG.md and open a PR. Merging it publishes the package
# and creates the GitHub release (.github/workflows/release.yml).

# In each project:
npm update @strakzat/orbit
```
