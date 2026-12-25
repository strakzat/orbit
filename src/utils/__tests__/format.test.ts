import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LABELS } from "../../labels";
import { relativeLuminance } from "../../styles/brand";
import { RULES_CSS } from "../../styles/rules";
import { ANNOTATION_TYPES, STATUS_SLUGS, TOKENS_CSS } from "../../styles/tokens";
import { AVATAR_COLORS, avatarColor, relativeTime } from "../format";

describe("avatarColor", () => {
  it("gives the studio its own blue, however it is typed", () => {
    expect(avatarColor("Strakzat")).toBe("blue");
    expect(avatarColor(" strakzat ")).toBe("blue");
  });

  it("gives a name one colour, however it was typed", () => {
    // Pinned: a change here recolours everybody.
    expect(avatarColor("Jasper")).toBe("blue");
    expect(avatarColor("  jasper ")).toBe(avatarColor("Jasper"));
    expect(avatarColor("Elwin  de Witte")).toBe(avatarColor("elwin de witte"));
    expect(avatarColor("Rene\u0301")).toBe(avatarColor("Ren\u00e9"));
  });

  it("leaves nobody in particular grey", () => {
    for (const name of ["", "  ", "Anonymous", "Anoniem"]) expect(avatarColor(name)).toBeUndefined();
  });

  it("uses every colour", () => {
    const names = Array.from({ length: 200 }, (_, i) => `Klant ${i}`);
    expect(new Set(names.map(avatarColor)).size).toBe(AVATAR_COLORS.length);
  });

  // Under the initials the glow is at most 0.6 of its strength (AVATARS in rules.ts); a tag has none.
  it.each([
    ["initials", true, ["grey", ...AVATAR_COLORS].map((color) => `avatar-${color}`)],
    ["tags", false, [...ANNOTATION_TYPES.map((type) => `type-${type}`), ...Object.values(STATUS_SLUGS).map((slug) => `status-${slug}`)]],
  ])("keeps %s readable", (_, lit, names) => {
    const glow = lit ? (parseInt(/--orbit-avatar-glow: (\d+)%/.exec(TOKENS_CSS)![1], 10) / 100) * 0.6 : 0;
    const mix = (bg: string, fg: string) =>
      "#" + [1, 3, 5].map((i) => Math.round(parseInt(bg.slice(i, i + 2), 16) * (1 - glow) + parseInt(fg.slice(i, i + 2), 16) * glow).toString(16).padStart(2, "0")).join("");
    for (const color of names) {
      const values = (part: string) =>
        Array.from(TOKENS_CSS.matchAll(new RegExp(`--orbit-${color}-${part}: (#\\w+)`, "g")), (m) => m[1]);
      const [bg, fg] = [values("bg"), values("fg")];
      expect(bg.length).toBeGreaterThanOrEqual(1);
      expect(fg.length).toBe(bg.length);
      bg.forEach((value, i) => {
        const [dark, light] = [relativeLuminance(mix(value, fg[i]))!, relativeLuminance(fg[i])!].sort((a, b) => a - b);
        expect((light + 0.05) / (dark + 0.05), `${color} ${value} ${fg[i]}`).toBeGreaterThanOrEqual(4.5);
      });
    }
  });
});

describe("a feedback pin", () => {
  // The fill of `.orbit-marker--feedback[data-orbit-avatar]`, over a white page: its worst case.
  it.each(AVATAR_COLORS)("keeps its initials readable in %s", (color) => {
    const [, lit, alpha] = /avatar-fg\) (\d+)%, var\(--orbit-avatar-bg\)\) (\d+)%/.exec(RULES_CSS)!.map(Number);
    const token = (part: string) => new RegExp(`--orbit-avatar-${color}-${part}: #(\\w+)`).exec(TOKENS_CSS)![1];
    const channels = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const [bg, fg] = [channels(token("bg")), channels(token("fg"))];
    const fill = bg.map((c, i) => ((c * (100 - lit) + fg[i] * lit) / 100) * (alpha / 100) + 255 * (1 - alpha / 100));
    const hex = "#" + fill.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
    const contrast = (relativeLuminance(`#${token("fg")}`)! + 0.05) / (relativeLuminance(hex)! + 0.05);
    expect(contrast, hex).toBeGreaterThanOrEqual(4.5);
  });
});

describe("relativeTime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-27T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("speaks the language of its labels", () => {
    expect(relativeTime("2026-10-27T11:59:50Z", LABELS.nl)).toBe("nu");
    expect(relativeTime("2026-10-27T11:59:50Z", LABELS.en)).toBe("now");
    expect(relativeTime("2026-10-27T09:00:00Z", LABELS.nl)).toBe("3u");
    expect(relativeTime("2026-10-27T09:00:00Z", LABELS.en)).toBe("3h");
    expect(relativeTime("2026-10-25T12:00:00Z", LABELS.en)).toBe("2d");
  });

  it("falls back to a date after a week", () => {
    expect(relativeTime("2026-10-01T12:00:00Z", LABELS.en)).toBe("1 Oct 2026");
  });
});
