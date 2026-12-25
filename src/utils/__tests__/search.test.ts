import { describe, expect, it } from "vitest";
import { LABELS } from "../../labels";
import type { Annotation, Comment, OrbitRelease } from "../../types";
import { findsAnnotation, findsComment, findsRelease, matchesSearch } from "../search";

const comment = (over: Partial<Comment>): Comment => ({
  id: "1",
  auteur: "Klant A",
  comment: "Kan dit doel een einddatum krijgen?",
  status: "Open",
  antwoord: null,
  aangemaakt: "2026-12-24",
  pagina: "/klanten/jan-de-vries/dossier?tab=doelen",
  ...over,
});

describe("search", () => {
  it("finds feedback by its page, as typed or as in the address", () => {
    for (const q of ["klanten", "Jan de Vries", "jan-de-vries", "klanten / jan", "/klanten/jan-de-vries"]) {
      expect(findsComment(q, comment({}), LABELS.nl)).toBe(true);
    }
    expect(findsComment("instellingen", comment({}), LABELS.nl)).toBe(false);
  });

  it("takes a page and a word of the feedback together", () => {
    expect(findsComment("dossier einddatum", comment({}), LABELS.nl)).toBe(true);
    expect(findsComment("dossier omzet", comment({}), LABELS.nl)).toBe(false);
  });

  it("knows home and everywhere by the name they are shown with", () => {
    expect(findsComment("home", comment({ pagina: "/" }), LABELS.nl)).toBe(true);
    expect(findsComment("overal", comment({ pagina: undefined }), LABELS.nl)).toBe(true);
    const everywhere = { id: "a", target: "global", title: "T", body: "B", author: "X", date: "" } as Annotation;
    expect(findsAnnotation("everywhere", everywhere, LABELS.en)).toBe(true);
  });

  it("leaves the page out where everything is on it", () => {
    expect(findsComment("klanten", comment({}))).toBe(false);
  });

  it("finds everything with nothing typed, and accents either way", () => {
    expect(matchesSearch("  ", ["x"])).toBe(true);
    expect(matchesSearch("cafe", ["Café"])).toBe(true);
    expect(matchesSearch("café", ["cafe"])).toBe(true);
  });
});

it("a version, by its number, a change or a title over it", () => {
  const release: OrbitRelease = {
    version: "1.2.0",
    sections: [{ title: "Added", entries: ["**Map** on the portfolio"], groups: [{ title: "Customers", entries: ["Filter by `status`"] }] }],
  };
  for (const query of ["1.2.0", "v1.2.0", "versie 1.2.0", "map portfolio", "customers", "status toegevoegd"]) {
    expect(findsRelease(query, release, LABELS.nl)).toBe(true);
  }
  expect(findsRelease("version added", release, LABELS.en)).toBe(true);
  expect(findsRelease("1.3.0", release, LABELS.nl)).toBe(false);
});
