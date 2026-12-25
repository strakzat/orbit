import { fill } from "../labels";
import { plainText, sectionEntries, sectionTitle } from "./changelog";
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

/** In all of a version, as it reads on the page: its number and what changed, with the titles over it. */
export const findsRelease = (query: string, r: OrbitRelease, labels: AnnotationLabels) =>
  matchesSearch(query, [
    fill(labels.changesVersion, { version: r.version }),
    `v${r.version}`,
    ...r.sections.flatMap((s) => [sectionTitle(s.title, labels), ...sectionEntries(s).map(plainText), ...(s.groups ?? []).map((g) => plainText(g.title))]),
  ]);
