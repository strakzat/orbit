import { isComponentWide, matchRoute } from "./route-matching";
import type { Annotation, Comment, PanelView } from "../types";

/** Opens the overview from a link: `?orbit.overview=feedback`. Not a variant, though it looks it. */
export const OVERVIEW_PARAM = "orbit.overview";

/** Everything one page has. `page` is its route, or null for what is on every page. */
export interface PageGroup {
  page: string | null;
  annotations: { annotation: Annotation; feedback: Comment[] }[];
  /** Feedback on something without an annotation. */
  other: Comment[];
}

/** One way to write a route: a trailing slash or a missing first one is no other page. */
function normalize(route: string): string {
  const [path, query] = route.split("?");
  return `/${path.replace(/^\/+|\/+$/g, "")}${query ? `?${query}` : ""}`;
}

/** Its page without the query, which says how the page stood. Null: on every page. */
function pageOfComment(comment: Comment): string | null {
  return isComponentWide(comment) || !comment.pagina ? null : normalize(comment.pagina.split("?")[0]);
}

/** What is everywhere first, then the pages by their route: home, and each next to what is under it. */
function inOrder<T extends { page: string | null }>(groups: Iterable<T>): T[] {
  return Array.from(groups).sort((a, b) =>
    a.page === null ? -1 : b.page === null ? 1 : a.page.localeCompare(b.page)
  );
}

export function feedbackByPage(comments: readonly Comment[]): { page: string | null; comments: Comment[] }[] {
  const groups = new Map<string | null, { page: string | null; comments: Comment[] }>();
  for (const c of comments) {
    const page = pageOfComment(c);
    const group = groups.get(page) ?? { page, comments: [] };
    group.comments.push(c);
    groups.set(page, group);
  }
  return inOrder(groups.values());
}

/**
 * The annotations of each page with the feedback on them, wherever it was given, and the page's other
 * feedback. An annotation's target can be a pattern (`/klanten/:id`) or a query (`?panel=planning`):
 * feedback goes with the narrowest one it matches, else it has its own page.
 */
export function annotationsByPage(
  annotations: readonly Annotation[],
  comments: readonly Comment[]
): PageGroup[] {
  const groups = new Map<string | null, PageGroup>();
  const groupOf = (page: string | null) => {
    let group = groups.get(page);
    if (!group) groups.set(page, (group = { page, annotations: [], other: [] }));
    return group;
  };

  const feedback = new Map<string, Comment[]>();
  for (const annotation of annotations) {
    // The same id twice is one bucket of feedback, shown with both.
    const own = feedback.get(annotation.id) ?? [];
    feedback.set(annotation.id, own);
    groupOf(annotation.target === "global" ? null : normalize(annotation.target)).annotations.push({
      annotation,
      feedback: own,
    });
  }

  const targets = Array.from(groups.keys())
    .filter((page): page is string => page !== null)
    // Without a wildcard first, and with a query before the page as a whole.
    .sort((a, b) => Number(a.includes(":")) - Number(b.includes(":")) || Number(b.includes("?")) - Number(a.includes("?")));
  for (const c of comments) {
    const own = c.annotationId ? feedback.get(c.annotationId) : undefined;
    if (own) {
      own.push(c);
      continue;
    }
    const page = pageOfComment(c);
    const target = page === null ? undefined : targets.find((t) => matchRoute(t, c.pagina!));
    groupOf(target ?? page).other.push(c);
  }
  return inOrder(groups.values());
}

let linked: PanelView | null = null;
let isRead = false;

/**
 * What the link the page was opened with asks for. Read in the first render, as `useVariant` does: a
 * redirect as the project mounts takes the query with it.
 */
export function readOverviewLink(): void {
  if (isRead || typeof window === "undefined") return;
  isRead = true;
  const value = new URL(window.location.href).searchParams.get(OVERVIEW_PARAM);
  if (value === "feedback" || value === "annotations") linked = value;
}

/** Off the address, so a reload doesn't open it again. */
export function clearOverviewParam(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(OVERVIEW_PARAM)) return;
  url.searchParams.delete(OVERVIEW_PARAM);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

/** Once: after that the viewer decides what is open. */
export function takeOverviewLink(): PanelView | null {
  const view = linked;
  linked = null;
  return view;
}

export function overviewLink(view: PanelView): string {
  const url = new URL(window.location.href);
  url.searchParams.set(OVERVIEW_PARAM, view);
  return url.toString();
}
