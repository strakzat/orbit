import { plainText, sectionEntries } from "./changelog";
import type { Annotation, AnnotationLabels, Comment, OrbitRelease } from "../types";
import { pageName, pageOfAnnotation, pageOfComment } from "./overview";

type PlaceLabels = Pick<AnnotationLabels, "placeHome" | "overviewEverywhere">;

/** As someone types it: "jan de vries" is also `jan-de-vries`, and an accent can be left out. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_/\s]+/g, " ")
    .trim();

/** Every word of the query somewhere in the texts, so a page and a word from the feedback go together. */
export function matchesSearch(query: string, texts: readonly (string | undefined)[]): boolean {
  const all = plain(texts.filter(Boolean).join(" "));
  return plain(query)
    .split(" ")
    .every((word) => all.includes(word));
}

/** With `places`, also by the name of its page: not where everything is on the same one. */
export const findsComment = (query: string, c: Comment, places?: PlaceLabels) =>
  matchesSearch(query, [c.comment, c.auteur, c.label, c.component, places && pageName(pageOfComment(c), places)]);

export const findsAnnotation = (query: string, a: Annotation, places?: PlaceLabels) =>
  matchesSearch(query, [a.title, a.body, a.author, places && pageName(pageOfAnnotation(a), places)]);

/** In all of a version: its number and what changed, with the titles over it. */
export const findsRelease = (query: string, r: OrbitRelease) =>
  matchesSearch(query, [
    r.version,
    ...r.sections.flatMap((s) => [s.title, ...sectionEntries(s).map(plainText), ...(s.groups ?? []).map((g) => plainText(g.title))]),
  ]);
