import { isComponentWide } from "./route-matching";
import type { Annotation, AnnotationLabels, Comment, PanelView } from "../types";

/** Opens the overview from a link: `?orbit.overview=feedback`. Not a variant, though it looks it. */
export const OVERVIEW_PARAM = "orbit.overview";

/** What one page has. `page` is its route, or null for what is on every page. */
export interface PageGroup<T> {
  page: string | null;
  items: T[];
}

/** One way to write a route: a trailing slash or a missing first one is no other page. */
function normalize(route: string): string {
  const [path, query] = route.split("?");
  return `/${path.replace(/^\/+|\/+$/g, "")}${query ? `?${query}` : ""}`;
}

/** Its page without the query, which says how the page stood. Null: on every page. */
export function pageOfComment(comment: Comment): string | null {
  return isComponentWide(comment) || !comment.pagina ? null : normalize(comment.pagina.split("?")[0]);
}

/** By target, which can be a pattern (`/klanten/:id`) or have a query (`?panel=planning`). */
export const pageOfAnnotation = (a: Annotation): string | null => (a.target === "global" ? null : normalize(a.target));

/** A page as it is called above its group, and as it is searched for. */
export function pageName(page: string | null, labels: Pick<AnnotationLabels, "placeHome" | "overviewEverywhere">): string {
  if (page === null) return labels.overviewEverywhere;
  return page === "/" ? labels.placeHome : page.slice(1).replace(/\//g, " / ");
}

/** What is everywhere first, then the pages by their route: home, and each next to what is under it. */
function byPage<T>(items: readonly T[], pageOf: (item: T) => string | null): PageGroup<T>[] {
  const groups = new Map<string | null, PageGroup<T>>();
  for (const item of items) {
    const page = pageOf(item);
    const group = groups.get(page) ?? { page, items: [] };
    group.items.push(item);
    groups.set(page, group);
  }
  return Array.from(groups.values()).sort((a, b) =>
    a.page === null ? -1 : b.page === null ? 1 : a.page.localeCompare(b.page)
  );
}

export const feedbackByPage = (comments: readonly Comment[]) => byPage(comments, pageOfComment);

export const annotationsByPage = (annotations: readonly Annotation[]) => byPage(annotations, pageOfAnnotation);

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
  if (value === "feedback" || value === "annotations" || value === "changes") linked = value;
}

/** Off the address, so a reload doesn't open it again. */
export function clearOverviewParam(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(OVERVIEW_PARAM)) return;
  url.searchParams.delete(OVERVIEW_PARAM);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

export const peekOverviewLink = () => linked;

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
