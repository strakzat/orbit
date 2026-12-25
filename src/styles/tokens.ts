/**
 * Design tokens as CSS custom properties.
 *
 * The naming mirrors the Untitled UI semantic layer (`bg-primary`, `text-tertiary`,
 * `border-brand`, `*_hover`, `*_on-brand`) so the vocabulary matches the rest of our
 * projects, even though this package ships plain CSS instead of Tailwind. The dark
 * *values*, the default, are Radial's (strakzat/radial): its neutral ladder, white films
 * with a lit top edge for glass, a near-white primary and its blue focus ring. The light
 * values are still Geist's, for a project that asks for light.
 *
 * Every variable is prefixed `--orbit-` and lives on `:root`. They are a public API:
 * a consuming project may override any of them. Renaming one is a breaking change.
 *
 * Orbit is dark by default, whatever the OS or the project's theme: it is the studio's
 * chrome around a project, not the project. `[data-orbit-theme="light"]` on `<html>`
 * turns it light.
 */

import type { AnnotationType, CommentStatus } from "../types";

export const PREFIX = "orbit";
export const THEME_ATTR = "data-orbit-theme";

/** Slug used in `data-orbit-status`, because the status values contain spaces. */
export const STATUS_SLUGS: Record<CommentStatus, string> = {
  "Open": "open",
  "In behandeling": "pending",
  "In review": "review",
  "Opgelost": "resolved",
  "Afgewezen": "declined",
};

export const ANNOTATION_TYPES: AnnotationType[] = [
  "documentation",
  "pro",
  "question",
  "con",
  "suggestion",
  "critical",
  "user-insight",
];

type Vars = Record<string, string>;

// ── Light ────────────────────────────────────────────────────────────────────

const LIGHT: Vars = {
  // Surfaces
  "--orbit-bg-primary": "#FFFFFF",
  "--orbit-bg-primary_hover": "#FAFAFA",
  "--orbit-bg-secondary": "#FAFAFA",
  "--orbit-bg-secondary_hover": "#F2F2F2",
  "--orbit-bg-tertiary": "#F2F2F2",
  "--orbit-bg-quaternary": "#EBEBEB",
  "--orbit-bg-disabled": "#FAFAFA",

  // Foreground. Content greys stay >= 4.5:1 on bg-primary — timestamps, authors and
  // breadcrumbs are real text, not decoration, so they clear WCAG 1.4.3.
  "--orbit-text-primary": "#171717",
  // How much of the text colour goes into the pins' hues for an icon on a pane: they are light.
  "--orbit-hue-shade": "45%",
  "--orbit-text-secondary": "#525252", // 8.0:1
  "--orbit-text-tertiary": "#666666",  // 5.7:1
  "--orbit-text-quaternary": "#737373", // 4.74:1 — the muted grey, still readable
  "--orbit-text-disabled": "#A1A1A1",   // decorative only

  // Structure — Geist hairlines
  "--orbit-border-primary": "#E5E5E5",
  "--orbit-border-secondary": "#EDEDED",
  // Vercel's input border is a hairline that does not, on its own, clear the 3:1 of
  // WCAG 1.4.11; the 2px focus ring below carries the weight. Override to darken it.
  "--orbit-border-input": "#E0E0E0",

  // Focus — the Vercel blue, 2px ring
  "--orbit-outline-focus-ring": "#0070F3",

  // Statuses
  "--orbit-bg-error-primary": "#FEECEB",
  "--orbit-border-error": "#F5C4C0",
  "--orbit-text-error-primary": "#C4342B",
  "--orbit-bg-error-solid": "#D92D20",
  "--orbit-bg-error-solid_hover": "#B42318",
  "--orbit-text-on-error-solid": "#FFFFFF",
  "--orbit-bg-warning-primary": "#FFF7E6",
  "--orbit-border-warning": "#F5D98A",
  "--orbit-text-warning-primary": "#946200",
  "--orbit-bg-success-primary": "#E8F6EE",
  "--orbit-border-success": "#A9DEBE",
  "--orbit-text-success-primary": "#0F7A3D",

  // Feedback accent — the blue the inspector and comment badges share
  "--orbit-bg-feedback": "#EDF4FF",
  "--orbit-border-feedback": "#B3D3FF",
  "--orbit-text-feedback": "#0060D1",
  "--orbit-bg-feedback-solid": "#0070F3",
  "--orbit-text-feedback_on-solid": "#FFFFFF",

  // Fills for the boxes drawn over host elements while pointing at them
  "--orbit-overlay-fill": "rgba(0, 112, 243, 0.05)",
  "--orbit-overlay-fill-strong": "rgba(0, 112, 243, 0.09)",
  "--orbit-overlay-ring": "rgba(0, 112, 243, 0.20)",

  // The inspector's spotlight: the app dimmed around the element being picked
  "--orbit-scrim": "rgba(0, 0, 0, 0.4)",
  "--orbit-spotlight-ring": "rgba(255, 255, 255, 0.6)",
  "--orbit-spotlight-glow": "rgba(255, 255, 255, 0.12)",
  // A soft grey shade inside the ring, so it reads on a white element as well as on a dark one.
  "--orbit-spotlight-edge":
    "inset 0 0 0 1px rgba(0, 0, 0, 0.06), inset 0 1px 12px 0 rgba(0, 0, 0, 0.16)",
  // The tag above the ring: Radial's dark chrome in both themes.
  "--orbit-spotlight-tag": "#121926",
  "--orbit-spotlight-tag-text": "#FCFCFD",

  // Components (\`data-orbit-component\`): Figma's purple, apart from the suggestion type's.
  "--orbit-component": "#9747FF",
  // Dark purple glass for what names a component (chip, tag), in both themes like the
  // spotlight's tag: dense enough over a white page that its light text keeps 4.5:1.
  "--orbit-component-glass": "rgba(59, 22, 120, 0.88)",
  "--orbit-component-glass-edge":
    "inset 0 1px 0 0 rgba(255, 255, 255, 0.14), inset 0 0 0 1px rgba(201, 168, 255, 0.22)",
  "--orbit-text-component_on-glass": "#E2D1FF",

  // Annotation types — kept colour-coded (icon + text carry the meaning too), toned
  // to sit quietly next to the monochrome chrome.
  "--orbit-type-documentation-bg": "#202939",
  "--orbit-type-documentation-border": "#4B5361",
  "--orbit-type-documentation-fg": "#E3E8EF",
  "--orbit-type-pro-bg": "#0C3B21",
  "--orbit-type-pro-border": "#336348",
  "--orbit-type-pro-fg": "#BFF3D0",
  "--orbit-type-question-bg": "#112E66",
  "--orbit-type-question-border": "#3B5588",
  "--orbit-type-question-fg": "#CFE1FF",
  "--orbit-type-con-bg": "#5A1420",
  "--orbit-type-con-border": "#7E3F49",
  "--orbit-type-con-fg": "#FFD6DC",
  "--orbit-type-suggestion-bg": "#2E2470",
  "--orbit-type-suggestion-border": "#544B8F",
  "--orbit-type-suggestion-fg": "#DAD6FF",
  "--orbit-type-critical-bg": "#55260B",
  "--orbit-type-critical-border": "#7A4E33",
  "--orbit-type-critical-fg": "#FFDDC2",
  "--orbit-type-user-insight-bg": "#581441",
  "--orbit-type-user-insight-border": "#7D3E67",
  "--orbit-type-user-insight-fg": "#FFD3EE",

  // Elevation — Vercel's soft, wide shadow, always over a hairline ring
  "--orbit-shadow-xs": "0 1px 2px 0 rgba(0, 0, 0, 0.04)",
  "--orbit-shadow-sm":
    "0 1px 2px 0 rgba(0, 0, 0, 0.06), 0 1px 1px 0 rgba(0, 0, 0, 0.04)",
  "--orbit-shadow-md":
    "0 2px 8px -1px rgba(0, 0, 0, 0.08), 0 1px 3px -1px rgba(0, 0, 0, 0.06)",
  "--orbit-shadow-lg":
    "0 8px 30px -4px rgba(0, 0, 0, 0.12), 0 2px 6px -2px rgba(0, 0, 0, 0.06)",
  "--orbit-shadow-xl":
    "0 12px 40px -6px rgba(0, 0, 0, 0.16), 0 4px 10px -4px rgba(0, 0, 0, 0.08)",
  "--orbit-shadow-border": "0 0 0 1px rgba(0, 0, 0, 0.08)",

  // The chrome in light: a pale rail, dark films.
  "--orbit-bg-chrome": "#EBEBEB",
  "--orbit-glass-film": "rgba(0, 0, 0, 0.04)",
  "--orbit-glass-film-strong": "rgba(0, 0, 0, 0.07)",
  "--orbit-glass-film-faint": "rgba(0, 0, 0, 0.02)",
  "--orbit-glass-edge": "inset 0 0 0 1px rgba(0, 0, 0, 0.06)",
  "--orbit-glass-chip": "#FFFFFF",
  "--orbit-glass-chip-edge": "0 0 0 1px rgba(0, 0, 0, 0.06), 0 1px 2px 0 rgba(0, 0, 0, 0.06)",
  "--orbit-glass-field-edge": "inset 0 0 0 1px #E0E0E0",
  "--orbit-glass-pane": "rgba(255, 255, 255, 0.92)",
  "--orbit-glass-pane-sheen": "rgba(255, 255, 255, 0)",
  "--orbit-glass-pane-sheen-foot": "rgba(255, 255, 255, 0)",
  "--orbit-glass-pane-edge": "inset 0 0 0 1px rgba(0, 0, 0, 0.08)",
  "--orbit-glass-hairline": "rgba(0, 0, 0, 0.08)",
  "--orbit-shadow-pane": "0 12px 40px -6px rgba(0, 0, 0, 0.16), 0 4px 10px -4px rgba(0, 0, 0, 0.08)",
  "--orbit-glass-blur": "blur(24px) saturate(150%)",
};

// ── Dark ─────────────────────────────────────────────────────────────────────

const DARK: Vars = {
  "--orbit-hue-shade": "0%",
  // Radial's neutral ladder: 900 for a surface, 800 for its hover and the tertiary fill.
  "--orbit-bg-primary": "#121926",
  "--orbit-bg-primary_hover": "#202939",
  "--orbit-bg-secondary": "#070A10",
  "--orbit-bg-secondary_hover": "#202939",
  "--orbit-bg-tertiary": "#202939",
  "--orbit-bg-quaternary": "#364152",
  "--orbit-bg-disabled": "#202939",

  "--orbit-text-primary": "#F8FAFC",
  "--orbit-text-secondary": "#E3E8EF",
  "--orbit-text-tertiary": "#CDD5DF",
  "--orbit-text-quaternary": "#9AA4B2",
  "--orbit-text-disabled": "#697586",

  "--orbit-border-primary": "#364152",
  "--orbit-border-secondary": "#202939",
  "--orbit-border-input": "#4B5565",

  "--orbit-outline-focus-ring": "#3A81FC",

  "--orbit-bg-error-primary": "#2A1210",
  "--orbit-border-error": "#7A2420",
  "--orbit-text-error-primary": "#FF6166",
  "--orbit-bg-error-solid": "#D92D20",
  "--orbit-bg-error-solid_hover": "#B42318",
  "--orbit-text-on-error-solid": "#FFFFFF",
  "--orbit-bg-warning-primary": "#241A02",
  "--orbit-border-warning": "#6B4E07",
  "--orbit-text-warning-primary": "#F5C13B",
  "--orbit-bg-success-primary": "#08210F",
  "--orbit-border-success": "#12572B",
  "--orbit-text-success-primary": "#5FD08A",

  "--orbit-bg-feedback": "#0A1B33",
  "--orbit-border-feedback": "#17417A",
  "--orbit-text-feedback": "#669EFF",
  "--orbit-bg-feedback-solid": "#005BE4",
  "--orbit-text-feedback_on-solid": "#FFFFFF",

  "--orbit-overlay-fill": "rgba(58, 129, 252, 0.10)",
  "--orbit-overlay-fill-strong": "rgba(58, 129, 252, 0.16)",
  "--orbit-overlay-ring": "rgba(58, 129, 252, 0.40)",

  "--orbit-scrim": "rgba(0, 0, 0, 0.55)",
  "--orbit-spotlight-ring": "rgba(255, 255, 255, 0.6)",
  "--orbit-spotlight-glow": "rgba(255, 255, 255, 0.12)",
  // A soft grey shade inside the ring, so it reads on a white element as well as on a dark one.
  "--orbit-spotlight-edge":
    "inset 0 0 0 1px rgba(0, 0, 0, 0.06), inset 0 1px 12px 0 rgba(0, 0, 0, 0.16)",
  // The tag above the ring: Radial's dark chrome in both themes.
  "--orbit-spotlight-tag": "#121926",
  "--orbit-spotlight-tag-text": "#FCFCFD",

  "--orbit-component": "#9747FF",
  // Dark purple glass for what names a component (chip, tag), in both themes like the
  // spotlight's tag: dense enough over a white page that its light text keeps 4.5:1.
  "--orbit-component-glass": "rgba(59, 22, 120, 0.88)",
  "--orbit-component-glass-edge":
    "inset 0 1px 0 0 rgba(255, 255, 255, 0.14), inset 0 0 0 1px rgba(201, 168, 255, 0.22)",
  "--orbit-text-component_on-glass": "#E2D1FF",

  // Radial's chrome: the black the rail is, and its glass. A film is a few percent of white
  // with a lit top edge; the chip is what is on, a shade brighter than the film it sits on.
  "--orbit-bg-chrome": "#000000",
  "--orbit-glass-film": "rgba(252, 252, 253, 0.05)",
  "--orbit-glass-film-strong": "rgba(252, 252, 253, 0.08)",
  "--orbit-glass-film-faint": "rgba(252, 252, 253, 0.03)",
  "--orbit-glass-edge":
    "inset 0 1px 0 0 rgba(255, 255, 255, 0.08), inset 0 0 0 1px rgba(255, 255, 255, 0.04)",
  "--orbit-glass-chip": "rgba(252, 252, 253, 0.08)",
  "--orbit-glass-chip-edge":
    "inset 0 1px 0 0 rgba(255, 255, 255, 0.11), inset 0 0 0 1px rgba(255, 255, 255, 0.04)",
  "--orbit-glass-field-edge":
    "inset 0 1px 0 0 rgba(255, 255, 255, 0.10), inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
  // A pane that opens over the project: Radial's chrome glass with its tint made dense. Over a
  // white page Radial's own 40% would leave light text under 3:1; at 88% it keeps 4.5:1.
  "--orbit-glass-pane": "rgba(18, 25, 38, 0.88)",
  "--orbit-glass-pane-sheen": "rgba(255, 255, 255, 0.07)",
  "--orbit-glass-pane-sheen-foot": "rgba(255, 255, 255, 0.025)",
  "--orbit-glass-pane-edge":
    "inset 0 1px 0 0 rgba(255, 255, 255, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
  "--orbit-glass-hairline": "rgba(252, 252, 253, 0.08)",
  "--orbit-shadow-pane":
    "0 12px 16px -4px rgba(0, 0, 0, 0.36), 0 4px 6px -2px rgba(0, 0, 0, 0.2)",
  "--orbit-glass-blur": "blur(24px) saturate(190%)",

  "--orbit-type-documentation-bg": "#202939",
  "--orbit-type-documentation-border": "#4B5361",
  "--orbit-type-documentation-fg": "#E3E8EF",
  "--orbit-type-pro-bg": "#0C3B21",
  "--orbit-type-pro-border": "#336348",
  "--orbit-type-pro-fg": "#BFF3D0",
  "--orbit-type-question-bg": "#112E66",
  "--orbit-type-question-border": "#3B5588",
  "--orbit-type-question-fg": "#CFE1FF",
  "--orbit-type-con-bg": "#5A1420",
  "--orbit-type-con-border": "#7E3F49",
  "--orbit-type-con-fg": "#FFD6DC",
  "--orbit-type-suggestion-bg": "#2E2470",
  "--orbit-type-suggestion-border": "#544B8F",
  "--orbit-type-suggestion-fg": "#DAD6FF",
  "--orbit-type-critical-bg": "#55260B",
  "--orbit-type-critical-border": "#7A4E33",
  "--orbit-type-critical-fg": "#FFDDC2",
  "--orbit-type-user-insight-bg": "#581441",
  "--orbit-type-user-insight-border": "#7D3E67",
  "--orbit-type-user-insight-fg": "#FFD3EE",

  // A ring reads the elevation on a dark surface; the drop shadow only deepens it.
  "--orbit-shadow-xs": "0 0 0 1px rgba(255, 255, 255, 0.06)",
  "--orbit-shadow-sm":
    "0 0 0 1px rgba(255, 255, 255, 0.08), 0 1px 3px 0 rgba(0, 0, 0, 0.50)",
  "--orbit-shadow-md":
    "0 0 0 1px rgba(255, 255, 255, 0.08), 0 4px 12px -2px rgba(0, 0, 0, 0.55)",
  "--orbit-shadow-lg":
    "0 0 0 1px rgba(255, 255, 255, 0.08), 0 12px 34px -6px rgba(0, 0, 0, 0.65)",
  "--orbit-shadow-xl":
    "0 0 0 1px rgba(255, 255, 255, 0.10), 0 20px 48px -8px rgba(0, 0, 0, 0.70)",
  "--orbit-shadow-border": "0 0 0 1px rgba(255, 255, 255, 0.08)",
};

// The solid brand surface is Vercel's primary button: pure high-contrast, inverted
// per theme (near-black on light, near-white on dark). It is deliberately *not*
// derived from `--orbit-brand`, so it stays legible in both themes whatever accent a
// consumer sets. `--orbit-brand` (from settings.accentColor) still tints the quiet
// brand tokens below — subtle fill, border, secondary text.
const BRAND_LIGHT = `
  --orbit-brand: #171717;
  --orbit-bg-brand-solid: #171717;
  --orbit-bg-brand-solid_hover: #000000;
  --orbit-bg-brand-primary: #F2F2F2;
  --orbit-bg-brand-primary: color-mix(in oklab, var(--orbit-brand), white 92%);
  --orbit-border-brand: var(--orbit-brand);
  --orbit-text-brand-secondary: var(--orbit-brand);
  --orbit-text-primary_on-brand: #FFFFFF;
`;

const BRAND_DARK = `
  --orbit-bg-brand-solid: #F8FAFC;
  --orbit-bg-brand-solid_hover: #E3E8EF;
  --orbit-bg-brand-primary: #1F1F1F;
  --orbit-bg-brand-primary: color-mix(in oklab, var(--orbit-brand), black 78%);
  --orbit-border-brand: #8F8F8F;
  --orbit-border-brand: color-mix(in oklab, var(--orbit-brand), white 45%);
  --orbit-text-brand-secondary: #B4B4B4;
  --orbit-text-brand-secondary: color-mix(in oklab, var(--orbit-brand), white 58%);
  --orbit-text-primary_on-brand: #0D121C;
`;

// ── Scales ───────────────────────────────────────────────────────────────────

// Theme-independent, so they are declared once.
const SCALES = `
  --orbit-space-0-5: 2px;
  --orbit-space-1: 4px;
  --orbit-space-1-5: 6px;
  --orbit-space-2: 8px;
  --orbit-space-2-5: 10px;
  --orbit-space-3: 12px;
  --orbit-space-4: 16px;
  --orbit-space-5: 20px;
  --orbit-space-6: 24px;
  --orbit-space-8: 32px;

  --orbit-radius-xs: 4px;
  --orbit-radius-sm: 5px;
  --orbit-radius-md: 6px;
  --orbit-radius-lg: 8px;
  --orbit-radius-xl: 10px;
  --orbit-radius-2xl: 16px;
  --orbit-radius-full: 9999px;

  /* Inter, as Radial, bundled (styles/font.ts); the project's own Inter, then the system's. */
  --orbit-font-body: "Orbit Inter", "Inter Variable", "Inter", -apple-system, BlinkMacSystemFont,
    "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;

  /* The rail's height; the panel and the variants pane keep clear of it. */
  --orbit-rail-height: 48px;
  /* The frame's own ground, behind a project that paints none: the browser's page colour.
     A project with its own sets it, or paints its root. */
  --orbit-frame-bg: Canvas;
  /* Geist Mono, bundled (styles/font.ts); the project's own Geist Mono, then the system's. */
  --orbit-font-mono: "Orbit Geist Mono", "Geist Mono", ui-monospace, SFMono-Regular, "SF Mono", Menlo,
    Consolas, "Liberation Mono", monospace;

  --orbit-text-2xs: 11px;
  --orbit-text-xs: 12px;
  --orbit-text-sm: 13px;
  --orbit-text-md: 14px;
  --orbit-text-lg: 18px;

  --orbit-leading-none: 1;
  --orbit-leading-snug: 1.4;
  --orbit-leading-normal: 1.5;

  --orbit-duration-fast: 100ms;
  --orbit-duration: 150ms;
  --orbit-duration-slow: 200ms;
  --orbit-duration-stage: 480ms;
  --orbit-duration-boot: 800ms;
  --orbit-ease: cubic-bezier(0.2, 0, 0, 1);
  --orbit-ease-stage: cubic-bezier(0.32, 0.72, 0, 1);

  --orbit-boot-bg: #000000;
  --orbit-star-amber: #FF9640;
  --orbit-star-peach: #FFD49E;
  --orbit-star-ice: #B2D0FF;
  --orbit-star-cyan: #60E2FF;
  --orbit-star-blue: #6078FF;

  /* Base is rewritten at runtime from settings.zIndex; the rest are offsets on it. */
  --orbit-z-base: 9000;
  --orbit-z-badge-feedback: 19;
  --orbit-z-badge: 20;
  --orbit-z-overlay: 40;
  --orbit-z-highlight: 45;
  --orbit-z-toolbar: 999;
  /* Popovers are the modal layer: they sit above the panel, so opening one next to
     an element the panel overlaps is never hidden behind it. */
  --orbit-z-popover: 1000;
  --orbit-z-inspector-popover: 1010;
  --orbit-z-tour-black: 997;
  --orbit-z-tour-stars: 998;
  --orbit-z-tour: 1020;
`;

// ── Avatars ──────────────────────────────────────────────────────────────────

// The avatars, in both themes like the pins: dark glass in a colour per name (`avatarColor()`),
// grey without one, lit from the top left in the colour of the initials. The rim is brightest where
// the light falls, with a second glint opposite. Under the initials the glow is at most about 0.6 of
// its strength, so they keep 4.5:1; a stronger one has to be measured again.
const AVATARS = `
  --orbit-avatar-grey-bg: #202939;
  --orbit-avatar-grey-fg: #E3E8EF;
  --orbit-avatar-red-bg: #7F1D2D;
  --orbit-avatar-red-fg: #FFD6DC;
  --orbit-avatar-orange-bg: #7A3410;
  --orbit-avatar-orange-fg: #FFDDC2;
  --orbit-avatar-yellow-bg: #5E4A08;
  --orbit-avatar-yellow-fg: #FBE9A6;
  --orbit-avatar-green-bg: #14532D;
  --orbit-avatar-green-fg: #BFF3D0;
  --orbit-avatar-teal-bg: #0F4F55;
  --orbit-avatar-teal-fg: #B5EFF2;
  --orbit-avatar-blue-bg: #1B4080;
  --orbit-avatar-blue-fg: #CFE1FF;
  --orbit-avatar-violet-bg: #4A2C8F;
  --orbit-avatar-violet-fg: #E2D6FF;
  --orbit-avatar-pink-bg: #7A1F5C;
  --orbit-avatar-pink-fg: #FFD3EE;
  /* A comment's status, in the tones of the types: open is grey, as nothing happened yet. */
  --orbit-status-open-bg: #202939;
  --orbit-status-open-fg: #E3E8EF;
  --orbit-status-pending-bg: #112E66;
  --orbit-status-pending-fg: #CFE1FF;
  --orbit-status-review-bg: #2E2470;
  --orbit-status-review-fg: #DAD6FF;
  --orbit-status-resolved-bg: #0C3B21;
  --orbit-status-resolved-fg: #BFF3D0;
  --orbit-status-declined-bg: #5A1420;
  --orbit-status-declined-fg: #FFD6DC;
  /* The lit top edge of a tag, the component chip's. */
  --orbit-tag-lit: inset 0 1px 0 0 rgba(255, 255, 255, 0.14);
  --orbit-avatar-glow: 26%;
  --orbit-avatar-rim: conic-gradient(
    from 315deg,
    rgba(255, 255, 255, 0.42),
    rgba(255, 255, 255, 0.07) 22%,
    rgba(255, 255, 255, 0.07) 34%,
    rgba(255, 255, 255, 0.2) 50%,
    rgba(255, 255, 255, 0.07) 66%,
    rgba(255, 255, 255, 0.07) 78%,
    rgba(255, 255, 255, 0.42)
  );
`;

// ── Pins ─────────────────────────────────────────────────────────────────────

// The pins on the page are glass, like the component chip: a dark film with light text, in
// both themes, so they read on whatever the project paints. Each kind brings one hue, which
// tints the glass, the edge and the glyph (see `.orbit-marker` in rules.ts).
const PINS = `
  /* Radial's neutral 900, the film every pin is made of. */
  --orbit-pin-glass: #121926;
  --orbit-pin-fg: #F8FAFC;
  /* Feedback without a name. With one, its pin has the colour of the author's avatar. Resolved is
     the same pin at half opacity. */
  --orbit-pin-feedback: #CDD5DF;
  /* Drop shadows, not box shadows: they follow the tail. */
  --orbit-pin-shadow: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.32)) drop-shadow(0 2px 6px rgba(0, 0, 0, 0.14));
  --orbit-pin-shadow_hover: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.36)) drop-shadow(0 4px 10px rgba(0, 0, 0, 0.2));
  /* The annotation types in their dark-theme tone: light enough to tint a dark film. */
  --orbit-pin-documentation: #B4B4B4;
  --orbit-pin-pro: #5FD08A;
  --orbit-pin-question: #5EA8FF;
  --orbit-pin-con: #FF6166;
  --orbit-pin-suggestion: #B39DFF;
  --orbit-pin-critical: #F5A15B;
  --orbit-pin-user-insight: #F09BD0;
`;

// The overview is Radial Studio's: near black without a hue, its surfaces a few percent of white. Dark
// whatever the theme, so it also takes the dark tokens where a project is light.
const STUDIO: Vars = {
  "--orbit-bg-primary": "#040405",
  "--orbit-bg-primary_hover": "#141415",
  "--orbit-bg-secondary": "#0C0C0D",
  "--orbit-bg-secondary_hover": "#1A1A1B",
  "--orbit-bg-tertiary": "#1A1A1B",
  "--orbit-bg-quaternary": "#2E2E30",
  "--orbit-bg-disabled": "#1A1A1B",
  "--orbit-text-primary": "#FAFAFB",
  "--orbit-text-secondary": "#D2D2D4",
  "--orbit-text-tertiary": "#B4B4B8",
  "--orbit-text-quaternary": "#A2A2A7",
  "--orbit-text-disabled": "#6A6A6E",
  "--orbit-border-primary": "#343436",
  "--orbit-border-secondary": "#1F1F21",
  "--orbit-border-input": "#4A4A4D",
  "--orbit-glass-pane": "#0C0C0D",
  "--orbit-status-open-bg": "#29292B",
  "--orbit-status-open-fg": "#E6E6E8",
  "--orbit-type-documentation-bg": "#29292B",
  "--orbit-type-documentation-border": "#545457",
  "--orbit-type-documentation-fg": "#E6E6E8",
};

function declarations(vars: Vars): string {
  return Object.entries(vars)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n");
}

const LIGHT_DECLS = `${declarations(LIGHT)}\n${BRAND_LIGHT.trim()}`;
const DARK_DECLS = `${declarations(DARK)}\n${BRAND_DARK.trim()}`;

export const TOKENS_CSS = `
:root {
${SCALES.trim()}
${PINS.trim()}
${AVATARS.trim()}
${DARK_DECLS}
}

:root[${THEME_ATTR}="light"] {
${LIGHT_DECLS}
}

.orbit-overview,
.orbit-rail--top {
${DARK_DECLS}
${declarations(STUDIO)}
}
`;
