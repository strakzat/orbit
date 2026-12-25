/**
 * Component rules — Geist / Vercel idiom.
 *
 * Every selector carries the `orbit-` prefix and every element we render also carries
 * `.orbit-root`. That is what keeps a host application's CSS out of this module and
 * this module's CSS out of the host: `.orbit-root *` outweighs a bare `button {}` or
 * `* {}` from the page around us.
 *
 * The reset block comes first on purpose. `.orbit-root *` and `.orbit-comment__text`
 * have the same specificity, so source order decides, and the component rules have
 * to win.
 *
 * The look: near-monochrome surfaces, hairline borders, one blue reserved for the
 * comment/feedback layer, a big soft shadow on anything that floats, and a primary
 * button that inverts per theme (black on light, white on dark).
 */

import { AVATAR_COLORS } from "../utils/format";
import { ANNOTATION_TYPES, STATUS_SLUGS } from "./tokens";

// ── Reset and base ───────────────────────────────────────────────────────────

const BASE = `
.orbit-root,
.orbit-root *,
.orbit-root *::before,
.orbit-root *::after {
  /* The one !important in the sheet. A host page forcing content-box on every
     element would otherwise break every width in this module; the rest of the
     reset can lose that fight without anything breaking structurally. */
  box-sizing: border-box !important;
  margin: 0;
  padding: 0;
  border: 0 solid transparent;
  outline: 0;
  font: inherit;
  letter-spacing: normal;
  text-transform: none;
  text-align: start;
  text-decoration: none;
  text-indent: 0;
  color: inherit;
  background: transparent;
  list-style: none;
  float: none;
  min-width: 0;
}

.orbit-root {
  font-family: var(--orbit-font-body);
  font-size: var(--orbit-text-md);
  font-weight: 400;
  font-style: normal;
  line-height: var(--orbit-leading-normal);
  color: var(--orbit-text-primary);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

.orbit-root button,
.orbit-root input,
.orbit-root textarea {
  -webkit-appearance: none;
  appearance: none;
}

.orbit-root button {
  cursor: pointer;
}

.orbit-root button:disabled {
  cursor: not-allowed;
}

.orbit-root :focus-visible,
.orbit-root:focus-visible {
  outline: 2px solid var(--orbit-outline-focus-ring);
  outline-offset: 2px;
}

/* Keeps a wrapper out of its parent's layout entirely. */
.orbit-contents {
  display: contents;
}

.orbit-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border-width: 0;
}

/* After the app in the page: left where it stands, it lies under a full-height shell, and its
   1px makes the window scroll. */
.orbit-sr-only--pinned {
  position: fixed;
  top: 0;
  left: 0;
}

@keyframes orbit-enter {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.orbit-animate-in {
  animation: orbit-enter var(--orbit-duration-slow) var(--orbit-ease) both;
  transform-origin: top center;
}

/* The copy of a closed popover that goes back into its pin (usePinMorph): only to look at. */
.orbit-popover--leaving {
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  .orbit-root,
  .orbit-root * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
`;

// ── Type and status token bridges ────────────────────────────────────────────

// A `data-orbit-type` / `data-orbit-status` attribute maps the palette for that
// variant onto local variables, so the rules below stay variant-agnostic. The hue is its pin's.
const TYPE_BRIDGE = ANNOTATION_TYPES.map(
  (type) => `[data-orbit-type="${type}"] {
  --orbit-variant-bg: var(--orbit-type-${type}-bg);
  --orbit-variant-border: var(--orbit-type-${type}-border);
  --orbit-variant-fg: var(--orbit-type-${type}-fg);
  --orbit-variant-hue: var(--orbit-pin-${type});
}`
).join("\n");

// One glass for a viewer wherever they show: beside a comment, on the rail, in the profile. Lit
// from the top left, in layers: a wide soft light there, a fainter one where it leaves at the
// bottom right, the tint, and the rim in the transparent border. Under the initials the two lights
// add up to at most 0.6 of the glow, which format.test.ts counts on: measure the contrast again after
// changing a position, size or stop here.
const AVATARS = `
.orbit-avatar,
.orbit-rail__monogram,
.orbit-profile__avatar {
  --orbit-avatar-tint: var(--orbit-avatar-bg, var(--orbit-avatar-grey-bg));
  --orbit-avatar-light: var(--orbit-avatar-fg, var(--orbit-avatar-grey-fg));
  border: 1px solid transparent;
  background-color: var(--orbit-avatar-tint);
  background-image:
    radial-gradient(
      120% 120% at 12% 6%,
      color-mix(in srgb, var(--orbit-avatar-light) var(--orbit-avatar-glow), transparent),
      color-mix(in srgb, var(--orbit-avatar-light) calc(var(--orbit-avatar-glow) * 0.35), transparent) 34%,
      transparent 62%
    ),
    radial-gradient(
      90% 90% at 92% 96%,
      color-mix(in srgb, var(--orbit-avatar-light) calc(var(--orbit-avatar-glow) * 0.55), transparent),
      transparent 48%
    ),
    linear-gradient(var(--orbit-avatar-tint), var(--orbit-avatar-tint)),
    var(--orbit-avatar-rim);
  background-origin: padding-box, padding-box, padding-box, border-box;
  background-clip: padding-box, padding-box, padding-box, border-box;
  color: var(--orbit-avatar-light);
}

${AVATAR_COLORS.map(
  (color) => `[data-orbit-avatar="${color}"] {
  --orbit-avatar-bg: var(--orbit-avatar-${color}-bg);
  --orbit-avatar-fg: var(--orbit-avatar-${color}-fg);
}`
).join("\n\n")}
`;

// The hue is for an icon on its own, on the pane; the pair is a tag's.
const STATUS_HUE: Record<string, string> = {
  open: "documentation",
  pending: "question",
  review: "suggestion",
  resolved: "pro",
  declined: "con",
};

const STATUS_BRIDGE = Object.values(STATUS_SLUGS)
  .map(
    (slug) => `[data-orbit-status="${slug}"] {
  --orbit-variant-bg: var(--orbit-status-${slug}-bg);
  --orbit-variant-border: color-mix(in srgb, var(--orbit-status-${slug}-fg) 22%, var(--orbit-status-${slug}-bg));
  --orbit-variant-fg: var(--orbit-status-${slug}-fg);
  --orbit-variant-hue: var(--orbit-pin-${STATUS_HUE[slug]});
}`
  )
  .join("\n");

// ── Shell and rail ───────────────────────────────────────────────────────────

const CHROME = `
/* The app on top, its corners rounded off at the foot, the rail behind it on black. The
   frame's transform makes it the containing block of every fixed element inside, so the
   project's own fixed layers stay in it; its portals go there through useOrbitFrame(). */
.orbit-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--orbit-bg-chrome);
}

/* Two boxes, so a fixed element stays put while the app scrolls: the frame carries the
   transform and clips, the box inside it scrolls. A fixed child of a transformed box that
   scrolls itself would be placed against its scrolled content, and scroll away with it. */
.orbit-frame {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  transform: translateZ(0);
  transform-origin: 0 0;
  border-radius: 0 0 24px 24px;
  background: var(--orbit-frame-bg);
  transition: transform var(--orbit-duration-stage) var(--orbit-ease-stage);
}

/* The overview: the bar goes up to the top, the prototype out ahead of it and the overview along
   behind, as one sheet. One distance, one time, one curve: they never come apart. */
.orbit-shell--away {
  background: var(--orbit-boot-bg);
}

.orbit-shell--away > .orbit-frame {
  transform: translateY(-100%);
}

@media (prefers-reduced-motion: reduce) {
  .orbit-frame {
    transition: none;
  }
}

.orbit-frame__scroll {
  height: 100%;
  overflow-y: auto;
}

.orbit-rail {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--orbit-space-2);
  height: var(--orbit-rail-height);
  padding: 0 var(--orbit-space-3);
  background: var(--orbit-bg-chrome);
  color: var(--orbit-text-primary);
  transition: transform var(--orbit-duration-stage) var(--orbit-ease-stage);
}

/* As the top bar: what the overview needs, its search in the middle whatever is beside it: as wide as the
   wider side leaves on both. */
.orbit-rail--top {
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-popover));
  display: grid;
  grid-template-columns: minmax(max-content, 1fr) clamp(180px, 100vw - 1012px, 420px) minmax(max-content, 1fr);
  gap: var(--orbit-space-4);
  box-shadow: inset 0 -1px var(--orbit-glass-hairline);
  transform: translateY(calc(var(--orbit-rail-height) - 100vh));
  transform: translateY(calc(var(--orbit-rail-height) - 100dvh));
}

.orbit-rail--top > .orbit-rail__group:last-of-type {
  justify-content: flex-end;
}

.orbit-rail--top [data-orbit-slot] {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1);
  animation: orbit-slot-in var(--orbit-duration-slow) var(--orbit-ease) 120ms backwards;
}

@keyframes orbit-slot-in {
  from {
    opacity: 0;
  }
}

.orbit-rail--top .orbit-search {
  flex: 1;
  margin: 0;
}

.orbit-rail--top .orbit-search .orbit-input {
  height: 34px;
  padding-left: 36px;
  border-radius: var(--orbit-radius-full);
}

.orbit-rail--top .orbit-search__icon {
  left: var(--orbit-space-3);
}

/* The profile hangs from the bar, over the overview. */
.orbit-rail--top ~ .orbit-profile {
  top: calc(var(--orbit-rail-height) + var(--orbit-space-2));
  bottom: auto;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-popover));
}

@media (max-width: 1240px) {
  .orbit-rail--top {
    grid-template-columns: minmax(max-content, 1fr) clamp(180px, 100vw - 718px, 420px) minmax(max-content, 1fr);
  }

  .orbit-rail--top .orbit-rail__back .orbit-rail__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

/* With the changes there are three views: the same, sooner. */
.orbit-rail--top.orbit-rail--three {
  grid-template-columns: minmax(max-content, 1fr) clamp(180px, 100vw - 1360px, 420px) minmax(max-content, 1fr);
}

@media (max-width: 1560px) {
  .orbit-rail--top.orbit-rail--three {
    grid-template-columns: minmax(max-content, 1fr) clamp(180px, 100vw - 1036px, 420px) minmax(max-content, 1fr);
  }

  .orbit-rail--top.orbit-rail--three .orbit-rail__back .orbit-rail__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

@media (max-width: 1220px) {
  .orbit-rail--top.orbit-rail--three {
    grid-template-columns: minmax(max-content, 1fr) clamp(180px, 100vw - 560px, 420px) minmax(max-content, 1fr);
  }

  .orbit-rail--top.orbit-rail--three .orbit-rail__item--panel .orbit-rail__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

/* No room between the two groups: the search gets a line of its own, over the overview's head. */
@media (max-width: 767px) {
  .orbit-rail--top {
    display: flex;
  }

  .orbit-rail--top [data-orbit-slot="search"] {
    position: absolute;
    top: calc(100% + var(--orbit-space-3));
    right: var(--orbit-space-3);
    left: var(--orbit-space-3);
    z-index: 1;
  }
}

/* The version on the Changes button: what the changes are up to, quieter than the name. */
.orbit-rail__version {
  color: var(--orbit-text-tertiary);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

/* Without room the words give way to the icons, the two panels' first and Feedback plaatsen last:
   out of sight, but still each button's name. With Changes it is sooner. */
@media (max-width: 840px) {
  .orbit-rail--changes .orbit-rail__item--panel .orbit-rail__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

@media (max-width: 700px) {
  .orbit-rail__item--panel .orbit-rail__label,
  .orbit-rail--changes .orbit-rail__item:not(.orbit-rail__item--inspector) .orbit-rail__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

@media (max-width: 520px) {
  /* On the newest card of Changes too. */
  .orbit-root .orbit-rail__version {
    display: none;
  }

  .orbit-rail__item:not(.orbit-rail__item--avatar) {
    padding: 0 var(--orbit-space-2);
  }

  .orbit-rail__item:not(.orbit-rail__item--inspector) .orbit-rail__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

@media (max-width: 450px) {
  .orbit-rail .orbit-rail__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}

/* Without a frame: over the foot of the window, the page scrolling under it as before. */
.orbit-rail--overlay {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-toolbar));
}

/* Over the overview: on a phone its search hangs there. */
.orbit-rail--overlay.orbit-rail--top {
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-popover));
}

.orbit-rail__group {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1);
}

/* Radial's tertiary button: no film at rest, the chip on hover, on it in semibold while on. */
.orbit-rail__item {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--orbit-space-1-5);
  height: 32px;
  padding: 0 var(--orbit-space-3);
  border-radius: var(--orbit-radius-full);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  font-weight: 500;
  white-space: nowrap;
  transition:
    background-color var(--orbit-duration-slow) var(--orbit-ease),
    box-shadow var(--orbit-duration-slow) var(--orbit-ease),
    color var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-rail__item svg {
  color: var(--orbit-text-quaternary);
}

.orbit-rail__item:hover,
.orbit-rail__item--on {
  background: var(--orbit-glass-chip);
  box-shadow: var(--orbit-glass-chip-edge);
  color: var(--orbit-text-primary);
}

.orbit-rail__item--on {
  font-weight: 600;
}

.orbit-rail__item--on svg {
  color: var(--orbit-text-primary);
}

/* The × at the end of the feedback button while picking. Its track opens from 0fr to 1fr,
   so the button widens smoothly instead of jumping, and the × turns in as it gets room.
   The negative margin takes back the button's gap while the track is shut; the gap lives
   inside the track instead. Reduced motion makes it a plain show and hide. */
.orbit-rail__close {
  display: grid;
  grid-template-columns: minmax(0, 0fr);
  margin-left: calc(var(--orbit-space-1-5) * -1);
  transition: grid-template-columns var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-rail__close > span {
  display: flex;
  align-items: center;
  min-width: 0;
  overflow: hidden;
  padding-left: var(--orbit-space-1-5);
}

.orbit-rail__close svg {
  flex: none;
  opacity: 0;
  transform: rotate(-90deg) scale(0.6);
  transition:
    opacity var(--orbit-duration-slow) var(--orbit-ease),
    transform var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-rail__item--on .orbit-rail__close {
  grid-template-columns: minmax(0, 1fr);
}

.orbit-rail__item--on .orbit-rail__close svg {
  opacity: 1;
  transform: none;
}

.orbit-rail__count {
  min-width: 20px;
  margin-right: calc(var(--orbit-space-1) * -1);
  padding: 0 var(--orbit-space-1-5);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
  color: var(--orbit-text-primary_on-brand);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 18px;
  text-align: center;
}

/* On the Varianten button while a variant is off its default: the prototype is not as it starts. */
.orbit-rail__dot {
  width: 6px;
  height: 6px;
  margin-right: calc(var(--orbit-space-1) * -1);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
}

/* New replies: on the icon, with a black edge to keep it off the lines. */
.orbit-rail__icon {
  position: relative;
  display: flex;
}

.orbit-rail__dot--icon {
  position: absolute;
  top: -3px;
  right: -3px;
  box-sizing: content-box !important;
  margin: 0;
  border: 2px solid var(--orbit-bg-chrome);
}

/* The profile: the viewer's monogram, a round chip the height of the rail's buttons. */
.orbit-rail__item--avatar {
  justify-content: center;
  width: 32px;
  padding: 0;
}

.orbit-rail__monogram {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: var(--orbit-radius-full);
  font-size: var(--orbit-text-2xs);
  font-weight: 600;
  /* None: at 24px "WW" would touch the rim. */
  letter-spacing: 0;
}

/* A pane over the project: Radial's chrome glass, made dense. The panel and the popovers
   take it too. */
.orbit-glass-pane {
  background-color: var(--orbit-glass-pane);
  background-image: linear-gradient(
    to bottom,
    var(--orbit-glass-pane-sheen),
    transparent 50%,
    var(--orbit-glass-pane-sheen-foot)
  );
  -webkit-backdrop-filter: var(--orbit-glass-blur);
  backdrop-filter: var(--orbit-glass-blur);
  box-shadow: var(--orbit-glass-pane-edge), var(--orbit-shadow-pane);
}

/* The variants pane: as high and as far in from the window's edge as the panel on the
   other side. Its height is settings.panelHeight, inline. */
.orbit-variants {
  position: fixed;
  bottom: calc(var(--orbit-rail-height) + var(--orbit-space-4));
  left: var(--orbit-space-4);
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-toolbar));
  display: flex;
  flex-direction: column;
  max-width: calc(100vw - var(--orbit-space-8));
  max-height: calc(100vh - var(--orbit-rail-height) - var(--orbit-space-8));
  max-height: calc(100dvh - var(--orbit-rail-height) - var(--orbit-space-8));
  overflow: hidden;
  border-radius: var(--orbit-radius-2xl);
}

/* The tour's card: over everything Orbit opens, a thread included, because it says what's next.
   Where it stands is a measurement, inline; between steps it travels there. */
.orbit-tour {
  position: fixed;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-tour));
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-3);
  width: 340px;
  max-width: calc(100vw - var(--orbit-space-8));
  max-height: calc(100vh - var(--orbit-space-8));
  max-height: calc(100dvh - var(--orbit-space-8));
  padding: var(--orbit-space-4);
  overflow-y: auto;
  border-radius: var(--orbit-radius-2xl);
  transition:
    left var(--orbit-duration-slow) var(--orbit-ease),
    top var(--orbit-duration-slow) var(--orbit-ease),
    opacity var(--orbit-duration-boot) var(--orbit-ease),
    transform var(--orbit-duration-boot) var(--orbit-ease);
}

/* Until the stars are in. Still in the page: it has a size for them to land around. */
.orbit-tour--waiting {
  opacity: 0;
  transform: scale(0.96);
  pointer-events: none;
}

/* The boot: everything starts black, the rail too, and comes up under the stars. */
.orbit-tour__black {
  position: fixed;
  inset: 0;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-tour-black));
  background: var(--orbit-boot-bg);
  transition: opacity var(--orbit-duration-boot) var(--orbit-ease);
}

.orbit-tour__black--up {
  opacity: 0;
  pointer-events: none;
}

.orbit-tour__title {
  font-size: var(--orbit-text-md);
  font-weight: 600;
  color: var(--orbit-text-primary);
}

/* It takes the focus so the step is read out, by script: nothing to act on, so no ring. */
.orbit-root .orbit-tour__title:focus-visible {
  outline: none;
}

.orbit-tour__body {
  font-size: var(--orbit-text-sm);
  line-height: 1.5;
  color: var(--orbit-text-secondary);
}

/* Closer to the text it qualifies than the card's gap. */
.orbit-tour__note {
  margin-top: calc(var(--orbit-space-1) * -1);
  font-size: var(--orbit-text-xs);
  line-height: 1.5;
  color: var(--orbit-text-quaternary);
}

.orbit-tour__foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--orbit-space-2);
  margin-top: var(--orbit-space-1);
}

/* Under the fields, the buttons need more air than under a line of text. */
.orbit-tour--welcome .orbit-tour__foot {
  margin-top: var(--orbit-space-4);
}

.orbit-tour__progress {
  margin-right: auto;
  font-size: var(--orbit-text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--orbit-text-quaternary);
}

.orbit-tour__foot button {
  flex-shrink: 0;
  white-space: nowrap;
}

.orbit-tour__quiet {
  min-height: 36px;
  padding: 0 var(--orbit-space-3);
  border-radius: var(--orbit-radius-full);
  font-size: var(--orbit-text-sm);
  font-weight: 500;
  color: var(--orbit-text-secondary);
  transition:
    background-color var(--orbit-duration) var(--orbit-ease),
    color var(--orbit-duration) var(--orbit-ease);
}

.orbit-tour__quiet:hover:not(:disabled) {
  background: var(--orbit-glass-chip);
  color: var(--orbit-text-primary);
}

.orbit-tour__quiet:disabled {
  color: var(--orbit-text-disabled);
}

/* Over the frame, or the window, as the spotlight's scrim is: the rail stays lit. It takes the
   clicks, so nothing happens to the project during the tour. */
.orbit-tour__scrim {
  position: fixed;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-overlay));
  background: var(--orbit-scrim);
  transition: background-color var(--orbit-duration) var(--orbit-ease);
}

.orbit-tour__scrim--framed {
  border-radius: 0 0 24px 24px;
}

/* Clear, and under the pins, where the viewer is meant to click those and not the project. */
.orbit-tour__scrim--clear {
  z-index: calc(var(--orbit-z-base) + 1);
  background: transparent;
}

/* Above the page and the rail, under what opens: the panel, a thread, the card. */
.orbit-tour__stars {
  position: fixed;
  inset: 0;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-tour-stars));
  width: 100%;
  height: 100%;
  pointer-events: none;
}

/* Without a frame the rail is laid over the window: under the stars while they're around it. */
[data-orbit-tour] .orbit-rail--overlay {
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-tour-black) - 1);
}

/* The profile's way back to the tour: quiet, under the settings it isn't one of. */
.orbit-profile__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--orbit-space-3);
  /* On the same lines as the switches above it. */
  padding: 0 var(--orbit-space-3);
}

.orbit-profile__tour {
  padding: var(--orbit-space-1) 0;
  white-space: nowrap;
  border-radius: var(--orbit-radius-xs);
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-tertiary);
  transition: color var(--orbit-duration) var(--orbit-ease);
}

.orbit-profile__tour:hover {
  color: var(--orbit-text-primary);
}

/* Real content, so a tint that reads, and text a client can select. */
.orbit-profile__version {
  font-family: var(--orbit-font-mono);
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-quaternary);
  white-space: nowrap;
  user-select: text;
}

/* The profile pane: over the rail's right end, where its button is, as the variants pane is
   over the left. Only as high as what it holds. */
.orbit-profile {
  position: fixed;
  right: var(--orbit-space-4);
  bottom: calc(var(--orbit-rail-height) + var(--orbit-space-4));
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-toolbar));
  display: flex;
  flex-direction: column;
  width: 320px;
  max-width: calc(100vw - var(--orbit-space-8));
  overflow: hidden;
  border-radius: var(--orbit-radius-2xl);
}

/* No title row: the close floats in the corner, over the monogram's padding. */
.orbit-profile .orbit-profile__close {
  position: absolute;
  top: var(--orbit-space-2);
  right: var(--orbit-space-2);
  z-index: 1;
}

.orbit-profile__body {
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-4);
  /* As the variants pane's body: titles sit in from the controls, on the controls' text. */
  padding: var(--orbit-space-5) var(--orbit-space-3) var(--orbit-space-4);
}

/* Without the name the first row is a title: clear of the close in the corner. */
.orbit-profile__body--bare {
  padding-top: var(--orbit-space-3);
}

/* The monogram, centred, with the name under it: what the rail and a comment will show. */
.orbit-profile__identity {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--orbit-space-2);
  padding: var(--orbit-space-2) var(--orbit-space-3) var(--orbit-space-4);
  border-bottom: 1px solid var(--orbit-glass-hairline);
}

.orbit-profile__avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: var(--orbit-space-1);
  border-radius: var(--orbit-radius-full);
  font-size: var(--orbit-text-lg);
  font-weight: 600;
  letter-spacing: 0.5px;
}

/* Typed straight onto the pane, no field around it. Focus shows as a line under the name, in
   the focus ring's blue, rather than a ring that would make it a field again. */
.orbit-profile__name {
  width: 100%;
  padding: var(--orbit-space-1) 0;
  border: 0;
  border-bottom: 1px solid transparent;
  background: transparent;
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-lg);
  font-weight: 600;
  text-align: center;
  transition: border-color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-profile__name::placeholder {
  color: var(--orbit-text-quaternary);
  font-weight: 500;
}

.orbit-profile__name:hover {
  border-bottom-color: var(--orbit-glass-hairline);
}

.orbit-root .orbit-profile__name:focus-visible {
  outline: none;
  border-bottom-color: var(--orbit-outline-focus-ring);
}

.orbit-profile__hint {
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-xs);
  text-align: center;
}

/* A list's name and its close, on one row as the panel's tabs and close are. */
.orbit-panel__actions {
  display: flex;
  flex: none;
  gap: var(--orbit-space-1);
}

.orbit-variants__header {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--orbit-space-2);
  min-height: 48px;
  padding: var(--orbit-space-2) var(--orbit-space-2) var(--orbit-space-2) var(--orbit-space-4);
  border-bottom: 1px solid var(--orbit-glass-hairline);
}

.orbit-variants__heading {
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-md);
  font-weight: 600;
}

/* The tab's variants scroll; the tabs and the foot stay. */
.orbit-variants__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--orbit-space-4);
  min-height: 0;
  overflow-y: auto;
  padding: var(--orbit-space-3) var(--orbit-space-3) var(--orbit-space-4);
}

/* What the tab holds, in a line, before what it holds. */
.orbit-variants__intro {
  padding: 0 var(--orbit-space-3);
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-xs);
}

.orbit-variants__list {
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-4);
}

.orbit-variants__empty {
  padding: var(--orbit-space-6) var(--orbit-space-3);
  color: var(--orbit-text-tertiary);
  font-size: var(--orbit-text-sm);
  text-align: center;
}

/* Nothing to switch: the line is all there is, on the close's row. */
.orbit-variants__empty--only {
  flex: 1;
  padding: var(--orbit-space-1-5) var(--orbit-space-2);
  text-align: left;
}

.orbit-variants__field {
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-1-5);
}

/* The title, and what stands beside it: a slider's value. */
.orbit-variants__label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--orbit-space-3);
  padding: 0 var(--orbit-space-3);
}

.orbit-variants__title {
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  font-weight: 500;
}

.orbit-variants__hint {
  margin-top: calc(var(--orbit-space-1) * -1);
  padding: 0 var(--orbit-space-3);
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-xs);
  line-height: var(--orbit-leading-normal);
}

/* Under a switch's title, beside its track: it stops where the track's column starts. */
.orbit-variants__hint--switch {
  padding-right: calc(var(--orbit-space-3) + 36px + var(--orbit-space-6));
}

/* A shortcut, a chip per key: the profile's hint under the pins switch. */
.orbit-keys {
  display: inline-flex;
  gap: var(--orbit-space-1);
  margin-left: var(--orbit-space-1-5);
  vertical-align: middle;
}

.orbit-key {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 var(--orbit-space-1-5);
  border-radius: var(--orbit-radius-sm);
  background: var(--orbit-glass-chip);
  box-shadow: var(--orbit-glass-chip-edge);
  color: var(--orbit-text-secondary);
  font-family: var(--orbit-font-body);
  font-size: var(--orbit-text-xs);
  line-height: 1;
}

/* Holds the measuring copy of a choice's pill. */
.orbit-variants__measure {
  position: relative;
}

/* A box of no size: what is in it is laid out and measured, never seen, and widens nothing. */
.orbit-probe {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
}

/* Every option as wide as the widest, the grid's way: the pill's width at equal shares. Two
   classes, so it outweighs the pill's own flex, which comes later in the sheet. */
.orbit-segments.orbit-segments--probe {
  display: grid;
  grid-auto-columns: 1fr;
  grid-auto-flow: column;
  width: max-content;
}

.orbit-segments--probe .orbit-segment {
  display: flex;
  align-items: center;
  font-weight: 600;
}

/* The pane's foot: back to the defaults, a link to this state. */
.orbit-variants__footer {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: var(--orbit-space-1);
  padding: var(--orbit-space-2);
  border-top: 1px solid var(--orbit-glass-hairline);
}

/* Radial's tertiary button, as on the rail, a size down. */
.orbit-variants__footer-button {
  display: inline-flex;
  align-items: center;
  gap: var(--orbit-space-1-5);
  height: 32px;
  padding: 0 var(--orbit-space-3);
  border-radius: var(--orbit-radius-full);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-sm);
  font-weight: 500;
  white-space: nowrap;
  transition:
    background-color var(--orbit-duration-slow) var(--orbit-ease),
    color var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-variants__footer-button svg {
  color: var(--orbit-text-quaternary);
}

.orbit-variants__footer-button:hover:not(:disabled) {
  background: var(--orbit-glass-chip);
  box-shadow: var(--orbit-glass-chip-edge);
  color: var(--orbit-text-primary);
}

.orbit-variants__footer-button:disabled {
  color: var(--orbit-text-disabled);
}

.orbit-variants__footer-button:disabled svg {
  color: var(--orbit-text-disabled);
}

/* Radial's pill, the options side by side on it, as its variant switch. */
.orbit-segments {
  display: flex;
  gap: var(--orbit-space-1);
  padding: var(--orbit-space-1);
  border-radius: var(--orbit-radius-full);
  background-color: var(--orbit-glass-film);
  box-shadow: var(--orbit-glass-edge);
}

.orbit-segment {
  flex: 1 1 0;
  height: 32px;
  padding: 0 var(--orbit-space-3);
  border-radius: var(--orbit-radius-full);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  font-weight: 500;
  /* The reset sets every element to start; a stretched segment centres its label. */
  text-align: center;
  white-space: nowrap;
  transition: color var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-segment:hover {
  color: var(--orbit-text-primary);
}

.orbit-segment[aria-disabled="true"] {
  color: var(--orbit-text-disabled);
  cursor: not-allowed;
}

.orbit-segment[aria-checked="true"] {
  background: var(--orbit-glass-chip);
  box-shadow: var(--orbit-glass-chip-edge);
  color: var(--orbit-text-primary);
  font-weight: 600;
}

/* The component the popover is about: its pill, above the element. */
.orbit-root .orbit-segment:focus-visible {
  outline-offset: -2px;
}

.orbit-switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--orbit-space-6);
  /* Tight round the title, so the hint sits close under it; 24px tall, the least a target may be (WCAG 2.5.8). */
  min-height: 24px;
  padding: 0 var(--orbit-space-3);
  border-radius: var(--orbit-radius-full);
  /* The title as every other variant's: a choice's or a slider's, over its control. */
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  font-weight: 500;
  line-height: var(--orbit-leading-normal);
  text-align: start;
}

.orbit-switch:hover {
  color: var(--orbit-text-primary);
}

.orbit-switch__track {
  display: flex;
  flex: none;
  align-items: center;
  width: 36px;
  height: 20px;
  padding: 2px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-tertiary);
  box-shadow: inset 0 0 0 1px var(--orbit-glass-hairline);
  transition: background-color var(--orbit-duration) var(--orbit-ease);
}

.orbit-switch__knob {
  width: 16px;
  height: 16px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-text-primary);
  box-shadow: var(--orbit-shadow-xs);
  transition: transform var(--orbit-duration) var(--orbit-ease);
}

.orbit-switch[aria-checked="true"] .orbit-switch__track {
  background: var(--orbit-bg-brand-solid);
}

.orbit-switch[aria-checked="true"] .orbit-switch__knob {
  transform: translateX(16px);
  background: var(--orbit-bg-primary);
}

/* Radios and checkboxes, a row each, as Untitled UI's in Radial: a ring, filled near-white when
   on, a dark dot or tick on it. */
.orbit-options {
  display: flex;
  flex-direction: column;
}

.orbit-option {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-2-5);
  min-height: 32px;
  padding: var(--orbit-space-1) var(--orbit-space-3);
  border-radius: var(--orbit-radius-lg);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  font-weight: 500;
  cursor: pointer;
  transition: color var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-option:hover {
  color: var(--orbit-text-primary);
}

.orbit-option:has(:checked) {
  color: var(--orbit-text-primary);
}

.orbit-option--disabled,
.orbit-option--disabled:hover {
  color: var(--orbit-text-disabled);
  cursor: not-allowed;
}

.orbit-option__mark {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  background: var(--orbit-glass-film);
  box-shadow: inset 0 0 0 1px var(--orbit-border-input), var(--orbit-glass-field-edge);
  transition:
    background-color var(--orbit-duration) var(--orbit-ease),
    box-shadow var(--orbit-duration) var(--orbit-ease);
}

.orbit-option__mark--radio {
  border-radius: var(--orbit-radius-full);
}

.orbit-option__mark--checkbox {
  border-radius: var(--orbit-radius-xs);
}

/* The native input, over its mark: the click, the keyboard and the state are the browser's. */
.orbit-root .orbit-option__input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}

.orbit-option:has(:checked) .orbit-option__mark {
  background: var(--orbit-bg-brand-solid);
  box-shadow: none;
}

.orbit-option--disabled .orbit-option__mark {
  background: var(--orbit-bg-disabled);
}

.orbit-option:has(:focus-visible) .orbit-option__mark {
  outline: 2px solid var(--orbit-outline-focus-ring);
  outline-offset: 2px;
}

.orbit-option__dot {
  width: 6px;
  height: 6px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-text-primary_on-brand);
  opacity: 0;
  pointer-events: none;
}

.orbit-option__check {
  display: flex;
  color: var(--orbit-text-primary_on-brand);
  opacity: 0;
  pointer-events: none;
}

.orbit-option:has(:checked) .orbit-option__dot,
.orbit-option:has(:checked) .orbit-option__check {
  opacity: 1;
}

/* A native select in Radial's glass field, its own arrow over the browser's. */
.orbit-select {
  position: relative;
}

.orbit-root .orbit-select__field {
  -webkit-appearance: none;
  appearance: none;
  padding-right: var(--orbit-space-8);
  font-weight: 500;
  cursor: pointer;
}

.orbit-select__field option {
  background: var(--orbit-bg-primary);
  color: var(--orbit-text-primary);
}

.orbit-select__chevron {
  position: absolute;
  top: 50%;
  right: var(--orbit-space-3);
  display: flex;
  color: var(--orbit-text-quaternary);
  transform: translateY(-50%);
  pointer-events: none;
}

/* Radial's slider: a rounded track filled near-white up to the value, a knob on it. */
.orbit-variants__label .orbit-range__value {
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.orbit-root .orbit-range {
  -webkit-appearance: none;
  appearance: none;
  width: calc(100% - var(--orbit-space-6));
  height: 24px;
  margin: 0 var(--orbit-space-3);
  background: transparent;
  cursor: pointer;
}

.orbit-range::-webkit-slider-runnable-track {
  height: 6px;
  border-radius: var(--orbit-radius-full);
  background: linear-gradient(
    to right,
    var(--orbit-bg-brand-solid) var(--orbit-range-progress, 0%),
    var(--orbit-bg-quaternary) var(--orbit-range-progress, 0%)
  );
}

.orbit-range::-moz-range-track {
  height: 6px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-quaternary);
}

.orbit-range::-moz-range-progress {
  height: 6px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
}

.orbit-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  margin-top: -6px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
  box-shadow: 0 0 0 2px var(--orbit-bg-primary), var(--orbit-shadow-sm);
}

.orbit-range::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
  box-shadow: 0 0 0 2px var(--orbit-bg-primary), var(--orbit-shadow-sm);
}

.orbit-root .orbit-range:focus-visible {
  outline: 0;
}

.orbit-range:focus-visible::-webkit-slider-thumb {
  outline: 2px solid var(--orbit-outline-focus-ring);
  outline-offset: 2px;
}

.orbit-range:focus-visible::-moz-range-thumb {
  outline: 2px solid var(--orbit-outline-focus-ring);
  outline-offset: 2px;
}

/* Radial's secondary button: the glass film and its lit edge, a pill the width of the pane. */
.orbit-action {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  padding: 0 var(--orbit-space-4);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-glass-film);
  box-shadow: var(--orbit-glass-edge);
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-sm);
  font-weight: 600;
  text-align: center;
  transition:
    background-color var(--orbit-duration) var(--orbit-ease),
    transform var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-action:hover:not(:disabled) {
  background: var(--orbit-glass-film-strong);
}

.orbit-action:active:not(:disabled) {
  transform: scale(0.98);
}

.orbit-action:disabled {
  color: var(--orbit-text-disabled);
  cursor: progress;
}
`;

// ── Marker badges (pins) ──────────────────────────────────────────────────────

const MARKER = `
/* A pin is glass, like the component chip: a dark film tinted by one hue, a lit edge in that
   hue, a light glyph. The outline is an SVG behind the glyph (\`.orbit-marker__shape\`), so the
   tail and the circle are one surface. */
.orbit-marker,
.orbit-marker__behind {
  --orbit-marker-hue: var(--orbit-pin-documentation);
  --orbit-marker-fill: color-mix(
    in oklab,
    color-mix(in oklab, var(--orbit-marker-hue) 30%, var(--orbit-pin-glass)) 88%,
    transparent
  );
  --orbit-marker-edge: color-mix(in oklab, var(--orbit-marker-hue) 40%, transparent);
}

.orbit-marker {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: var(--orbit-radius-full);
  color: color-mix(in oklab, var(--orbit-marker-hue) 45%, var(--orbit-pin-fg));
  cursor: pointer;
  transition: transform var(--orbit-duration) var(--orbit-ease);
}

${ANNOTATION_TYPES.map(
  (type) => `.orbit-marker[data-orbit-type="${type}"],
.orbit-marker__behind[data-orbit-type="${type}"] {
  --orbit-marker-hue: var(--orbit-pin-${type});
}`
).join("\n")}

/* Behind the glyph, inside the pin's own stacking context (it always has a z-index). */
.orbit-marker__shape {
  position: absolute;
  z-index: -1;
  inset: 0;
  overflow: visible;
  filter: var(--orbit-pin-shadow);
  transition: filter var(--orbit-duration) var(--orbit-ease);
}

.orbit-marker__body {
  fill: var(--orbit-marker-fill);
  stroke: var(--orbit-marker-edge);
  stroke-width: 1px;
}

/* The pins under the front one, in a stack: each a little further out, on the side away from the
   tail. Under the mouse they fan out a bit more. */
.orbit-marker__behind {
  position: absolute;
  z-index: -1;
  inset: 0;
  overflow: visible;
  filter: var(--orbit-pin-shadow);
  transform: translateX(calc(var(--orbit-stack-n) * 7px)) scale(0.92);
  transition: transform var(--orbit-duration) var(--orbit-ease);
}

.orbit-marker:hover .orbit-marker__behind {
  transform: translateX(calc(var(--orbit-stack-n) * 9px)) scale(0.92);
}

/* Extends the hit area to ~38px without growing the visible pin, which would
   cover the very element being annotated. */
.orbit-marker::before {
  content: "";
  position: absolute;
  inset: -6px;
  border-radius: inherit;
}

/* It grows from its tip, which stays on the spot it is pinned to. */
.orbit-marker--tail-bottom-left { transform-origin: left bottom; }
.orbit-marker--tail-bottom-right { transform-origin: right bottom; }
.orbit-marker--tail-top-left { transform-origin: left top; }
.orbit-marker--tail-top-right { transform-origin: right top; }

.orbit-marker:hover {
  transform: scale(1.12);
}

.orbit-marker:hover .orbit-marker__shape {
  filter: var(--orbit-pin-shadow_hover);
}

.orbit-marker:active {
  transform: scale(0.96);
}

/* Mirrors of what the panel already lists take no hit area and no pointer. */
.orbit-marker--static {
  pointer-events: none;
}

.orbit-marker--static::before {
  content: none;
}

.orbit-marker--feedback,
.orbit-marker__behind--feedback {
  --orbit-marker-hue: var(--orbit-pin-feedback);
}

/* The avatar of who started the thread, as a pin. The initials' colour lights it a little, evenly,
   where the avatar is lit from one side: an SVG fill takes no CSS gradient. */
.orbit-marker--feedback[data-orbit-avatar],
.orbit-marker__behind--feedback[data-orbit-avatar] {
  --orbit-marker-hue: var(--orbit-avatar-fg);
  --orbit-marker-fill: color-mix(
    in srgb,
    color-mix(in srgb, var(--orbit-avatar-fg) 10%, var(--orbit-avatar-bg)) 94%,
    transparent
  );
  color: var(--orbit-avatar-fg);
}

/* Everything on it is resolved: the same pin, half there. Whole again under the mouse or the
   keyboard, to be read. The profile can hide these (showResolvedPins). */
.orbit-marker--resolved {
  opacity: 0.5;
  transition:
    transform var(--orbit-duration) var(--orbit-ease),
    opacity var(--orbit-duration) var(--orbit-ease);
}

.orbit-marker--resolved:hover,
.orbit-marker--resolved:focus-visible {
  opacity: 1;
}

/* Open, the pin is its thread: the popover grows out of it and lies on top of it. Gone from
   sight but not from the page, so closing can put the focus back on it. After the resolved
   pin's hover, which it beats. */
.orbit-marker--active,
.orbit-marker--active:hover,
.orbit-marker--active:focus-visible {
  opacity: 0;
}

/* Something in its thread the viewer has not read: a white dot on the rim, top right, like the
   one on Varianten. A ring of the pin's film keeps it apart from the rim. */
.orbit-marker__dot {
  position: absolute;
  top: 0;
  right: 0;
  width: 7px;
  height: 7px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-pin-fg);
  box-shadow: 0 0 0 1.5px var(--orbit-pin-glass);
}

/* Who started the thread, as on their avatar beside a comment. */
.orbit-marker__monogram {
  font-size: var(--orbit-text-2xs);
  font-weight: 600;
  letter-spacing: 0.3px;
  line-height: var(--orbit-leading-none);
}

.orbit-marker__count {
  font-size: var(--orbit-text-2xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: var(--orbit-leading-none);
}

.orbit-marker--fixed {
  position: fixed;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-badge));
}

.orbit-marker--absolute {
  position: absolute;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-badge));
}

/* A dashed edge says this pin points at nothing in particular — the annotation is
   page-level, or its element is not rendered right now. It has no tail either. */
.orbit-marker--unplaced .orbit-marker__body {
  stroke: color-mix(in oklab, var(--orbit-marker-hue) 70%, transparent);
  stroke-dasharray: 3 2.5;
}

/* Around a wrapped element: the box its pin hangs from. Lit, it is in the spotlight. */
.orbit-marker-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
}

`;

// ── Popover ──────────────────────────────────────────────────────────────────

const POPOVER = `
.orbit-popover {
  display: flex;
  flex-direction: column;
  position: relative;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-popover));
  min-width: 300px;
  max-width: 360px;
  /* The inline maxHeight from popover-position.ts is the real cap; this only
     stops a popover from running past the viewport when there is no anchor. */
  max-height: calc(100vh - var(--orbit-space-8));
  overflow: hidden;
  border-radius: var(--orbit-radius-2xl);
}

/* What was said scrolls; the composer under it stays where it is, however much that is. */
.orbit-thread__scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}

/* Above what scrolls, so nothing passes under the close button at its end. */
.orbit-popover__bar {
  display: flex;
  flex: none;
  align-items: center;
  min-height: 48px;
  padding: var(--orbit-space-2) 48px var(--orbit-space-2) var(--orbit-space-4);
  border-bottom: 1px solid var(--orbit-glass-hairline);
}

.orbit-popover__bar + .orbit-thread__scroll .orbit-popover__about > .orbit-comment {
  margin-top: 0;
}

/* Inside: the popover would clip a ring around it. */
.orbit-root .orbit-thread__scroll:focus-visible {
  outline-offset: -2px;
}

.orbit-thread .orbit-comment {
  scroll-margin: var(--orbit-space-4);
}

/* Too little room between the pin and the edge for a composer that stays. */
.orbit-popover--low {
  display: block;
  overflow-y: auto;
}

.orbit-popover--low .orbit-thread__scroll {
  overflow: visible;
}

.orbit-popover__compose {
  flex: none;
  border-top: 1px solid var(--orbit-glass-hairline);
}

.orbit-popover--inspector {
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-inspector-popover));
  min-width: 320px;
  max-width: 360px;
}

/* Pinned to the popover's top-right corner. The compound selector outweighs the
   .orbit-icon-button base (which sets position: relative and is declared later), so
   the absolute positioning wins. */
.orbit-popover .orbit-popover__close {
  position: absolute;
  /* Centred in the 48px bar. */
  top: 10px;
  right: var(--orbit-space-2);
  z-index: 2;
}

.orbit-popover__section {
  padding: var(--orbit-space-4);
}

.orbit-popover__section + .orbit-popover__section {
  border-top: 1px solid var(--orbit-glass-hairline);
}

.orbit-popover__section > .orbit-type-badge {
  margin-bottom: var(--orbit-space-2);
}

/* The Vercel breadcrumb bar: a thin strip carrying the element reference and the
   close button, its own quiet background. */
.orbit-popover__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--orbit-space-2);
}

.orbit-popover__title {
  margin-bottom: var(--orbit-space-1);
  font-size: var(--orbit-text-md);
  font-weight: 600;
  color: var(--orbit-text-primary);
  text-wrap: balance;
}

.orbit-popover__body {
  font-size: var(--orbit-text-md);
  line-height: var(--orbit-leading-normal);
  color: var(--orbit-text-secondary);
  white-space: pre-wrap;
  text-wrap: pretty;
}

.orbit-popover__meta {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1-5);
  margin-top: var(--orbit-space-3);
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-quaternary);
}

.orbit-mono {
  overflow: hidden;
  font-family: var(--orbit-font-mono);
  font-size: var(--orbit-text-sm);
  color: var(--orbit-text-tertiary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.orbit-section-heading {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1-5);
  margin-bottom: var(--orbit-space-3);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  color: var(--orbit-text-tertiary);
}

.orbit-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 var(--orbit-space-1-5);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-glass-chip);
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-2xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: normal;
}
`;

// ── Badges and pills ─────────────────────────────────────────────────────────

const BADGES = `
/* The tags, as the component's chip: dark glass in one hue, a thin edge, light words. A filter
   that is on is one too. */
.orbit-type-badge,
.orbit-status,
.orbit-filter.orbit-filter--active {
  background-color: color-mix(in srgb, var(--orbit-variant-bg) 88%, transparent);
  box-shadow:
    var(--orbit-tag-lit),
    inset 0 0 0 1px var(--orbit-variant-border);
  color: var(--orbit-variant-fg);
}

.orbit-type-badge,
.orbit-status {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  height: 20px;
  border-radius: var(--orbit-radius-full);
  font-size: var(--orbit-text-xs);
  font-weight: 500;
  line-height: var(--orbit-leading-none);
  white-space: nowrap;
}

/* An icon and a word: the colour never carries the meaning alone. */
.orbit-type-badge,
.orbit-status {
  gap: var(--orbit-space-1);
  padding: 0 var(--orbit-space-2) 0 var(--orbit-space-1-5);
}

.orbit-type-badge {
  text-transform: capitalize;
}

.orbit-type-badge svg {
  opacity: 0.8;
}

/* What is cut out of a filled icon, the check or the cross, in what is behind it: a pane, or in a tag
   its dark glass. */
.orbit-icon__cut {
  stroke: var(--orbit-bg-primary);
}

.orbit-status .orbit-icon__cut,
.orbit-filter--active .orbit-icon__cut {
  stroke: var(--orbit-variant-bg);
}

/* In front of a row of the panel's lists: the type or the status as an icon alone, on the first
   line of the title. */
.orbit-row__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 20px;
  color: color-mix(in srgb, var(--orbit-text-primary) var(--orbit-hue-shade), var(--orbit-variant-hue));
}

/* Small round monogram standing in for a user, in a thread and the composer. */
.orbit-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: var(--orbit-radius-full);
  font-size: var(--orbit-text-2xs);
  font-weight: 600;
  letter-spacing: 0.3px;
  text-transform: uppercase;
}
`;

// ── Panel ────────────────────────────────────────────────────────────────────

const PANEL = `
/* Bottom right above the rail, where its button is; settings.panelWidth and panelHeight are
   applied inline, and these caps keep it inside a small window. It does not drag: it stays
   by the button that opens it. */
.orbit-panel {
  position: fixed;
  right: var(--orbit-space-4);
  bottom: calc(var(--orbit-rail-height) + var(--orbit-space-4));
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-toolbar));
  max-width: calc(100vw - var(--orbit-space-8));
  max-height: calc(100vh - var(--orbit-rail-height) - var(--orbit-space-8));
  max-height: calc(100dvh - var(--orbit-rail-height) - var(--orbit-space-8));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  /* Not only out of sight: the page beside it can't be scrolled to either. */
  overflow: clip;
  border-radius: var(--orbit-radius-2xl);
}

/*
 * The panel's two pages, over each other: the list, and a thread pushed over it from the right.
 * The list gives way to the left, at half the distance, so the thread reads as the next page
 * and Back as the way to the one before. The page going out fades quicker than the one coming in. Transitions, not keyframes: a quick Back mid-push turns
 * around from where it is. The page out of view goes hidden once it has slid away, so it leaves
 * the tab order; coming in, it is visible at once.
 */
.orbit-panel__page {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  /* Out quicker than in: the panel is glass, and two pages through each other read as noise. */
  transition:
    transform var(--orbit-duration-slow) var(--orbit-ease),
    opacity var(--orbit-duration-fast) var(--orbit-ease),
    visibility 0s linear var(--orbit-duration-slow);
}

.orbit-panel__page--list {
  transform: translateX(-12%);
}

.orbit-panel__page--thread {
  transform: translateX(24%);
}

.orbit-panel__page--in {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
  transform: none;
  transition:
    transform var(--orbit-duration-slow) var(--orbit-ease),
    opacity var(--orbit-duration-slow) var(--orbit-ease),
    visibility 0s;
}

/* Less motion: no sliding, the pages still cross-fade so the change is not a jump. */
@media (prefers-reduced-motion: reduce) {
  .orbit-root .orbit-panel__page {
    transform: none;
    transition-duration: var(--orbit-duration-slow) !important;
  }
}

/* The panel enlarged: all of the window under the bar, its corners round where the frame's are above
   one. Opaque, as the page is gone; only the opening for the preview shows it. */
.orbit-overview {
  position: fixed;
  inset: var(--orbit-rail-height) 0 0;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-toolbar));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--orbit-text-primary);
  transition: transform var(--orbit-duration-stage) var(--orbit-ease-stage);
}

.orbit-overview--out {
  transform: translateY(100%);
}

/* The page has left the opening, on its way to its place. */
.orbit-overview--out .orbit-preview {
  background: var(--orbit-glass-pane);
}

/* A browser without it shows the overview in place, and the bar arriving. */
@starting-style {
  .orbit-overview {
    transform: translateY(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .orbit-root.orbit-overview {
    transition: opacity var(--orbit-duration-slow) var(--orbit-ease) !important;
  }

  .orbit-overview--out {
    transform: none;
    opacity: 0;
  }

  @starting-style {
    .orbit-overview {
      transform: none;
      opacity: 0;
    }
  }
}

.orbit-overview--board,
.orbit-split__list,
.orbit-split__thread {
  background: var(--orbit-glass-pane);
}

/* Studio's pill: the choices side by side on one film. */
.orbit-pills {
  display: flex;
  flex: none;
  padding: 3px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-glass-film-faint);
  box-shadow: var(--orbit-glass-edge);
}

.orbit-pills .orbit-tab {
  height: 28px;
  font-size: var(--orbit-text-sm);
}

/* A mailbox: the list, the thread, and the page it is about. */
.orbit-split {
  display: grid;
  flex: 1;
  grid-template: minmax(0, 1fr) / minmax(300px, 360px) minmax(340px, 1fr) minmax(0, 1.4fr);
  min-height: 0;
}

.orbit-split--bare {
  grid-template-columns: minmax(300px, 400px) minmax(0, 1fr);
}

.orbit-split__list,
.orbit-split__thread {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border-right: 1px solid var(--orbit-glass-hairline);
}

.orbit-split--bare .orbit-split__thread {
  border-right: 0;
}

.orbit-split__list > .orbit-filters {
  padding-top: var(--orbit-space-4);
}

.orbit-split__thread {
  position: relative;
}

.orbit-root .orbit-split__open {
  position: absolute;
  top: 8px;
  right: var(--orbit-space-3);
  z-index: 1;
}

/* Nothing to show beside it yet. */
.orbit-split:not(.orbit-split--open) .orbit-split__thread {
  grid-area: 1 / 2 / -1 / -1;
  border: 0;
}

.orbit-split__pick {
  margin: auto;
}

/* Back is for where the list isn't beside it: from the board, and in a narrow window. */
.orbit-split__thread > .orbit-panel__header {
  display: none;
}

.orbit-split--from-board .orbit-split__thread > .orbit-panel__header {
  display: flex;
}

.orbit-split--from-board .orbit-popover__bar {
  padding-right: var(--orbit-space-4);
}

.orbit-overview__scroll {
  flex: 1;
  min-height: 0;
  padding: 0 var(--orbit-space-2) var(--orbit-space-4);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.orbit-overview__scroll--changes {
  padding-top: var(--orbit-space-2);
}

/* A line that reads well, however wide the window. */
.orbit-split .orbit-changes__page > * {
  max-width: 680px;
  margin-right: auto;
  margin-left: auto;
}

.orbit-overview__progress {
  padding: var(--orbit-space-3) var(--orbit-space-2) 0;
}

.orbit-overview__total {
  margin-bottom: var(--orbit-space-2);
  color: var(--orbit-text-tertiary);
  font-size: var(--orbit-text-xs);
  font-variant-numeric: tabular-nums;
}

.orbit-overview__bar {
  display: flex;
  gap: 2px;
  height: 4px;
  overflow: hidden;
  border-radius: var(--orbit-radius-full);
}

.orbit-overview__bar > span {
  flex-basis: 0;
  min-width: 4px;
  background: var(--orbit-variant-hue);
}

/* What is left to do is the track. */
.orbit-overview__bar > [data-orbit-status="open"] {
  background: color-mix(in srgb, var(--orbit-text-primary) 16%, transparent);
}

.orbit-overview__amount {
  font-variant-numeric: tabular-nums;
}

.orbit-overview__group {
  padding-top: var(--orbit-space-5);
}

/* Lit under the mouse beside the open one, two rows stay two cards. */
.orbit-overview__group > [data-orbit-row] + [data-orbit-row] {
  margin-top: var(--orbit-space-1);
}

.orbit-overview__page {
  display: flex;
  align-items: baseline;
  gap: var(--orbit-space-1-5);
  margin: 0 var(--orbit-space-2) var(--orbit-space-1);
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-xs);
  font-weight: 500;
  overflow-wrap: anywhere;
}

.orbit-overview .orbit-card--active,
.orbit-overview .orbit-comment--active {
  border-color: transparent;
  background: var(--orbit-glass-chip);
  box-shadow: var(--orbit-glass-chip-edge);
}

/* The board: a pane for each status or type, side by side as long as they fit. */
.orbit-overview--board > .orbit-overview__progress {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-3);
  padding: var(--orbit-space-4) var(--orbit-space-5) 0;
}

.orbit-overview--board > .orbit-overview__progress > .orbit-overview__total {
  flex: none;
  margin: 0;
}

.orbit-overview--board > .orbit-overview__progress > .orbit-overview__bar {
  flex: 0 1 240px;
}

.orbit-board {
  display: flex;
  flex: 1;
  gap: var(--orbit-space-3);
  min-height: 0;
  padding: var(--orbit-space-4);
  overflow-x: auto;
}

.orbit-board__column {
  display: flex;
  flex: 1 0 248px;
  flex-direction: column;
  min-height: 0;
  border-radius: var(--orbit-radius-2xl);
  background: var(--orbit-glass-film-faint);
  box-shadow: var(--orbit-glass-edge);
}

.orbit-board__title {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--orbit-space-2);
  height: 44px;
  padding: 0 var(--orbit-space-4);
  font-size: var(--orbit-text-sm);
  font-weight: 500;
}

.orbit-board__cards {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--orbit-space-2);
  min-height: 0;
  padding: var(--orbit-space-1) var(--orbit-space-2) var(--orbit-space-2);
  overflow-y: auto;
}

.orbit-board .orbit-comment--row,
.orbit-board .orbit-card--row {
  grid-template-columns: minmax(0, 1fr);
  padding: var(--orbit-space-3);
  border-radius: var(--orbit-radius-xl);
  background: var(--orbit-glass-film);
  box-shadow: var(--orbit-glass-edge);
}

.orbit-board .orbit-comment--short:hover,
.orbit-board .orbit-card--row:hover {
  background: var(--orbit-glass-film-strong);
}

/* The column says it. */
.orbit-board .orbit-comment--row > .orbit-row__icon,
.orbit-board .orbit-card--row > .orbit-row__icon {
  display: none;
}

.orbit-board .orbit-comment__text,
.orbit-board .orbit-card__body {
  -webkit-line-clamp: 4;
}

/* What the panes leave open of the page behind them (page-preview.tsx). */
.orbit-preview {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.orbit-preview__ring {
  position: absolute;
  border-radius: var(--orbit-spotlight-radius, var(--orbit-radius-xs));
  outline: 1px solid var(--orbit-spotlight-ring);
  box-shadow: 0 0 0 200vmax var(--orbit-scrim);
  transition: all 320ms var(--orbit-ease);
  animation: orbit-ring-in 320ms var(--orbit-ease);
}

@keyframes orbit-ring-in {
  from {
    opacity: 0;
  }
}

.orbit-preview__note:not(:empty) {
  position: absolute;
  bottom: var(--orbit-space-4);
  left: 50%;
  width: max-content;
  max-width: calc(100% - 32px);
  transform: translateX(-50%);
  padding: var(--orbit-space-2) var(--orbit-space-4);
  border-radius: var(--orbit-radius-2xl);
  background: var(--orbit-bg-secondary);
  box-shadow: var(--orbit-glass-edge);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-sm);
}

.orbit-frame[data-orbit-preview] {
  border-radius: 0;
  transition:
    transform 320ms var(--orbit-ease),
    clip-path 320ms var(--orbit-ease);
}

@media (prefers-reduced-motion: reduce) {
  .orbit-frame[data-orbit-preview] {
    transition: none;
  }
}

/* No room for three: the page goes over the thread. */
@media (max-width: 1099px) {
  .orbit-split:not(.orbit-split--bare) {
    grid-template: minmax(0, 2fr) minmax(0, 3fr) / minmax(280px, 340px) minmax(0, 1fr);
  }

  .orbit-split:not(.orbit-split--bare) .orbit-split__list {
    grid-row: 1 / 3;
  }

  .orbit-split--open:not(.orbit-split--bare) .orbit-split__thread {
    grid-row: 2;
    border-top: 1px solid var(--orbit-glass-hairline);
    border-right: 0;
  }

  .orbit-split .orbit-preview {
    grid-area: 1 / 2;
  }
}

/* Nor for two: the list, or the thread in its place. */
@media (max-width: 767px), (max-height: 480px) {
  .orbit-split.orbit-split {
    display: flex;
  }

  .orbit-split__list,
  .orbit-split__thread {
    flex: 1;
    border: 0;
  }

  .orbit-split .orbit-preview,
  .orbit-split:not(.orbit-split--open) .orbit-split__thread,
  .orbit-split--open .orbit-split__list {
    display: none;
  }

  .orbit-split__thread > .orbit-panel__header {
    display: flex;
  }

}

/* Under the search, which hangs from the bar. */
@media (max-width: 767px) {
  .orbit-overview {
    padding-top: 58px;
    background: var(--orbit-glass-pane);
  }
}

/* A phone's one line is for the views and the way out. */
@media (max-width: 480px) {
  .orbit-overview__link {
    display: none;
  }
}

/* What changed: a card for each version, and the version as the pane's next page. */
.orbit-changes__new {
  flex: none;
  padding: 0 var(--orbit-space-1-5);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
  color: var(--orbit-text-primary_on-brand);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  line-height: 18px;
}

.orbit-changes__preview {
  -webkit-line-clamp: 3;
}

.orbit-changes__page:focus-visible {
  outline-offset: -3px;
}

.orbit-changes__head {
  padding: var(--orbit-space-4) var(--orbit-space-5) 0;
}

.orbit-changes__version {
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-lg);
  font-weight: 600;
}

.orbit-changes__date {
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-sm);
}

.orbit-changes__section {
  padding: var(--orbit-space-5) var(--orbit-space-5) 0;
}

.orbit-changes__section:last-child {
  padding-bottom: var(--orbit-space-5);
}

.orbit-changes__title {
  margin-bottom: var(--orbit-space-2);
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-md);
  font-weight: 600;
}

.orbit-changes__group {
  margin-top: var(--orbit-space-4);
}

.orbit-changes__title + .orbit-changes__group {
  margin-top: var(--orbit-space-3);
}

.orbit-changes__group-title {
  margin-bottom: var(--orbit-space-1);
  color: var(--orbit-text-tertiary);
  font-size: var(--orbit-text-sm);
  font-weight: 500;
}

.orbit-changes__group-title .orbit-changes__bold {
  color: inherit;
  font-weight: inherit;
}

.orbit-changes__list {
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-2);
  padding-left: var(--orbit-space-4);
}

.orbit-changes__item {
  display: list-item;
  list-style: disc;
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  line-height: var(--orbit-leading-normal);
  overflow-wrap: anywhere;
  text-wrap: pretty;
}

.orbit-changes__item::marker {
  color: var(--orbit-text-quaternary);
}

.orbit-changes__code {
  font-family: var(--orbit-font-mono);
  font-size: var(--orbit-text-sm);
}

.orbit-changes__bold {
  color: var(--orbit-text-primary);
  font-weight: 600;
}

.orbit-changes__link {
  color: var(--orbit-text-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* The thread scrolls under its header, as the list does. */
.orbit-thread-page {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

/* A thread's composer stays at the foot of the panel, so here only what is above it scrolls. */
.orbit-thread-page--composed {
  --orbit-composer-max: var(--orbit-thread-composer-max, 30vh);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* What a stack of pins opens: the panel's two pages, in a box as high as the one in view (inline),
   which moves along with their slide. */
.orbit-stack .orbit-panel__page {
  bottom: auto;
  max-height: var(--orbit-stack-max);
}

.orbit-stack--resizing {
  transition: height var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-stack .orbit-list {
  min-height: 0;
}

.orbit-stack--low .orbit-thread-page--composed {
  display: block;
  overflow-y: auto;
}

.orbit-stack--low .orbit-thread__scroll {
  overflow: visible;
}

/* A very low window has no room for a composer that stays: there the whole thread scrolls. */
@media (max-height: 480px) {
  .orbit-popover,
  .orbit-thread-page--composed {
    display: block;
    overflow-y: auto;
  }

  .orbit-thread__scroll {
    overflow: visible;
  }
}

/* Back to the list: the view it came from, after a chevron. */
.orbit-back {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1);
  height: 32px;
  margin-right: auto;
  padding: 0 var(--orbit-space-3) 0 var(--orbit-space-1-5);
  border-radius: var(--orbit-radius-full);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  font-weight: 500;
  transition:
    background-color var(--orbit-duration-fast) var(--orbit-ease),
    color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-back:hover {
  background: var(--orbit-glass-chip);
  color: var(--orbit-text-primary);
}

/* The tabs and the close share one row. */
.orbit-panel__header {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1);
  padding: var(--orbit-space-2);
  border-bottom: 1px solid var(--orbit-glass-hairline);
}

.orbit-panel__header .orbit-icon-button {
  align-self: center;
}

.orbit-icon-button {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: var(--orbit-radius-full);
  color: var(--orbit-text-tertiary);
  transition:
    background-color var(--orbit-duration-fast) var(--orbit-ease),
    color var(--orbit-duration-fast) var(--orbit-ease),
    transform var(--orbit-duration-fast) var(--orbit-ease);
}

/* 28px is the visible box; the pseudo-element brings the hit area to 40px. */
.orbit-icon-button::before {
  content: "";
  position: absolute;
  inset: -6px;
}

.orbit-icon-button:hover {
  background: var(--orbit-glass-chip);
  color: var(--orbit-text-primary);
}

.orbit-icon-button:disabled {
  opacity: 0.4;
  pointer-events: none;
}

.orbit-icon-button:active {
  transform: scale(0.94);
}

.orbit-tabs {
  display: flex;
  flex: 0 1 auto;
  gap: var(--orbit-space-1);
  margin-right: auto;
}

.orbit-tab {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1-5);
  height: 32px;
  padding: 0 var(--orbit-space-3);
  border-radius: var(--orbit-radius-full);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-md);
  font-weight: 500;
  white-space: nowrap;
  transition: color var(--orbit-duration) var(--orbit-ease);
}

/* Both tabs, their counts and the close button on one line of a phone. */
@media (max-width: 400px) {
  .orbit-root .orbit-tab {
    gap: var(--orbit-space-1);
    padding: 0 var(--orbit-space-2);
    font-size: var(--orbit-text-xs);
  }
}

.orbit-tab:hover {
  color: var(--orbit-text-primary);
}

.orbit-tab--active {
  background: var(--orbit-glass-chip);
  box-shadow: var(--orbit-glass-chip-edge);
  color: var(--orbit-text-primary);
  font-weight: 600;
}

.orbit-tab__count {
  min-width: 14px;
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-2xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.orbit-tab--active .orbit-tab__count {
  color: var(--orbit-text-secondary);
}

.orbit-tab__dot {
  width: 6px;
  height: 6px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-text-primary);
}

.orbit-search {
  position: relative;
  margin: var(--orbit-space-3) var(--orbit-space-4) var(--orbit-space-1);
}

.orbit-search__icon {
  position: absolute;
  top: 50%;
  left: var(--orbit-space-2-5);
  display: flex;
  transform: translateY(-50%);
  color: var(--orbit-text-quaternary);
  pointer-events: none;
}

.orbit-search .orbit-input {
  height: 32px;
  min-height: 0;
  padding-left: var(--orbit-space-8);
  font-size: var(--orbit-text-sm);
}

.orbit-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--orbit-space-1-5);
  padding: var(--orbit-space-2) var(--orbit-space-4);
}

.orbit-filter {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1);
  height: 28px;
  padding: 0 var(--orbit-space-3);
  border: 1px solid transparent;
  border-radius: var(--orbit-radius-full);
  background-color: var(--orbit-glass-film);
  box-shadow: var(--orbit-glass-edge);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-xs);
  font-weight: 500;
  transition:
    background-color var(--orbit-duration-fast) var(--orbit-ease),
    border-color var(--orbit-duration-fast) var(--orbit-ease),
    color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-filter:not(.orbit-filter--active):hover {
  color: var(--orbit-text-primary);
}

.orbit-filter--active:hover {
  filter: brightness(1.12);
}

.orbit-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--orbit-space-0-5);
  overflow-y: auto;
  padding: var(--orbit-space-1) var(--orbit-space-2) var(--orbit-space-2);
}

.orbit-empty {
  padding: var(--orbit-space-8) var(--orbit-space-4);
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-sm);
  text-align: center;
}

.orbit-empty--error {
  color: var(--orbit-text-error-primary);
}
`;

// ── Annotation card ──────────────────────────────────────────────────────────

const CARD = `
.orbit-card {
  position: relative;
  padding: var(--orbit-space-3);
  border: 1px solid transparent;
  border-radius: var(--orbit-radius-xl);
  transition:
    background-color var(--orbit-duration-fast) var(--orbit-ease),
    border-color var(--orbit-duration-fast) var(--orbit-ease);
}

/* The card's one action, as large as the card. */
.orbit-card__target {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  cursor: pointer;
}

.orbit-card__target:focus-visible {
  outline-offset: -3px;
}

.orbit-card:hover,
.orbit-card--hovered {
  background: var(--orbit-glass-film);
}

.orbit-card--active {
  border-color: var(--orbit-glass-hairline);
  background: var(--orbit-glass-film);
}

.orbit-card__head {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-2);
  margin-bottom: var(--orbit-space-1-5);
}

.orbit-card__title {
  flex: 1;
  overflow: hidden;
  font-size: var(--orbit-text-md);
  font-weight: 600;
  color: var(--orbit-text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.orbit-card__body {
  display: -webkit-box;
  margin-bottom: var(--orbit-space-2);
  overflow: hidden;
  font-size: var(--orbit-text-sm);
  line-height: var(--orbit-leading-normal);
  color: var(--orbit-text-tertiary);
  text-wrap: pretty;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.orbit-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--orbit-space-2);
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-quaternary);
}

.orbit-meta {
  flex-shrink: 0;
}

/* An annotation in the panel's list, on the same grid as a comment there. */
.orbit-card--row {
  display: grid;
  grid-template-columns: 16px 1fr;
  gap: var(--orbit-space-2-5);
  /* Its border counts too: beside a row of feedback their texts line up. */
  padding: calc(var(--orbit-space-2) - 1px);
  border-radius: var(--orbit-radius-lg);
}

.orbit-card__main {
  min-width: 0;
}

.orbit-card--row .orbit-card__head {
  flex-wrap: wrap;
  align-items: baseline;
  row-gap: 0;
  margin-bottom: 0;
}

/* Without room for both, who and when go under the title. */
.orbit-card--row .orbit-card__title {
  flex: 1 1 140px;
  font-size: var(--orbit-text-sm);
}

.orbit-card--row .orbit-meta,
.orbit-comment--row .orbit-meta {
  flex-shrink: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-xs);
}

.orbit-card--row .orbit-card__body {
  margin-bottom: 0;
}
`;

// ── Comments ─────────────────────────────────────────────────────────────────

const COMMENTS = `
.orbit-thread {
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-4);
}

/* A comment in a thread: avatar in its own column, everything else to the right. */
.orbit-comment {
  position: relative;
  display: grid;
  grid-template-columns: 26px 1fr;
  gap: var(--orbit-space-2-5);
  text-align: start;
}

/* In the panel's list a comment is an entry, not the comment itself: a row without a frame of its
   own, which opens the thread. */
.orbit-comment--row {
  grid-template-columns: 16px 1fr;
  padding: var(--orbit-space-2);
  border-radius: var(--orbit-radius-lg);
  transition: background-color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-comment--short:hover,
.orbit-comment--active {
  background: var(--orbit-glass-film);
}

.orbit-comment--row .orbit-comment__head {
  flex-wrap: wrap;
  align-items: baseline;
  row-gap: 0;
  min-height: 0;
  margin-bottom: 0;
}

/* What it is on, as the row's title: the component, then the element. */
.orbit-comment__on {
  display: flex;
  /* Without room for both, who and when go under it, as on an annotation. */
  flex: 1 1 140px;
  align-items: center;
  gap: var(--orbit-space-1-5);
  min-width: 0;
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-sm);
  font-weight: 600;
}

.orbit-comment__foot {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-2);
  color: var(--orbit-text-quaternary);
  font-size: var(--orbit-text-xs);
}

/* The row's one action, as large as the row. */
.orbit-comment__target {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  cursor: pointer;
}

.orbit-comment__target:focus-visible {
  outline-offset: -3px;
}

/* One line: the element gives way first, then the pill. */
.orbit-place {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1-5);
  min-width: 0;
}

.orbit-place__chip {
  display: inline-flex;
  min-width: 0;
}

.orbit-place__text {
  flex-shrink: 100;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* The element gives way first: the pages are shorter and say more. */
.orbit-place__text--pages {
  flex-shrink: 0;
  max-width: 50%;
}

.orbit-instance-comments {
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-1);
  /* The rows' padding, so their text lines up with the rest of the thread. */
  margin: 0 calc(-1 * var(--orbit-space-2));
}

.orbit-instance-comment {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: var(--orbit-space-1-5) var(--orbit-space-2);
  border-radius: var(--orbit-radius-md);
  text-align: start;
  cursor: pointer;
  transition: background-color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-instance-comment:hover {
  background: var(--orbit-glass-film);
}

.orbit-instance-comment:focus-visible {
  outline: 2px solid var(--orbit-outline-focus-ring);
  outline-offset: -2px;
}

.orbit-instance-comment__text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: var(--orbit-text-sm);
  line-height: var(--orbit-leading-normal);
  color: var(--orbit-text-secondary);
}

.orbit-instance-comment__author {
  margin-right: var(--orbit-space-1-5);
  font-weight: 600;
  color: var(--orbit-text-primary);
}

.orbit-comment__place {
  margin-top: var(--orbit-space-1);
  font-family: var(--orbit-font-mono);
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-quaternary);
}

.orbit-comment__body {
  min-width: 0;
}

/* As tall as the avatar and centred on it; the text starts under both. */
.orbit-comment__head {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-2);
  min-height: 26px;
}

.orbit-comment__by {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-width: 0;
  column-gap: var(--orbit-space-2);
}

.orbit-comment__author {
  font-size: var(--orbit-text-sm);
  font-weight: 600;
  color: var(--orbit-text-primary);
}

.orbit-comment__time-rel {
  flex-shrink: 0;
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-quaternary);
  font-variant-numeric: tabular-nums;
}

/* Status sits at the right end of the header row. */
.orbit-comment__head .orbit-status {
  margin-left: auto;
}

.orbit-comment__text {
  font-size: var(--orbit-text-sm);
  line-height: var(--orbit-leading-normal);
  color: var(--orbit-text-secondary);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  text-wrap: pretty;
}

.orbit-comment__variants {
  display: flex;
  width: fit-content;
  margin-top: var(--orbit-space-1);
}

.orbit-comment__variants-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--orbit-space-1);
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-quaternary);
  cursor: default;
}

.orbit-comment__variants-chip:focus-visible {
  outline: 2px solid var(--orbit-outline-focus-ring);
  outline-offset: 2px;
  border-radius: var(--orbit-radius-sm);
}

/* In document.body, placed by measuring: over the panel, the list's edge and the rail alike. */
.orbit-variants-tip {
  position: fixed;
  top: 0;
  left: 0;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-inspector-popover));
  display: grid;
  /* The value on the left edge, its label on the right. Past 13em a label takes a second line, as
     a value does. */
  grid-template-columns: minmax(0, 1fr) fit-content(13em);
  gap: var(--orbit-space-1-5) var(--orbit-space-4);
  width: max-content;
  min-width: 280px;
  max-width: min(420px, calc(100vw - var(--orbit-space-4)));
  padding: var(--orbit-space-2-5) var(--orbit-space-3);
  border-radius: var(--orbit-radius-lg);
  background: var(--orbit-spotlight-tag);
  box-shadow: var(--orbit-shadow-pane);
  font-family: var(--orbit-font-mono);
  font-size: var(--orbit-text-xs);
  line-height: var(--orbit-leading-snug);
  pointer-events: none;
  visibility: hidden;
}

.orbit-variants-tip__title {
  color: color-mix(in oklab, var(--orbit-spotlight-tag-text) 60%, transparent);
  text-align: end;
}

.orbit-variants-tip__value {
  color: var(--orbit-spotlight-tag-text);
}

.orbit-variants-tip--placed {
  visibility: visible;
  animation: orbit-variants-tip-in var(--orbit-duration-fast) var(--orbit-ease) 300ms both;
}

.orbit-variants-tip--now {
  animation-delay: 0s;
}

@keyframes orbit-variants-tip-in {
  from {
    opacity: 0;
    transform: translateY(-2px);
  }
}

/* A comment in the panel list stays clamped: it is the entry, not the thread. */
.orbit-comment--short .orbit-comment__text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.orbit-comment__time {
  margin-top: var(--orbit-space-1);
  font-size: var(--orbit-text-2xs);
  color: var(--orbit-text-quaternary);
  font-variant-numeric: tabular-nums;
}

/* The smiley, and the bin on the viewer's own comment: there when the comment is pointed at or holds the focus,
   always on a touch screen, which has no pointing. */
.orbit-comment__action {
  align-self: center;
  width: 24px;
  height: 24px;
  margin: -4px -4px -4px 0;
  opacity: 0;
  transition:
    opacity var(--orbit-duration-fast) var(--orbit-ease),
    background-color var(--orbit-duration-fast) var(--orbit-ease),
    color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-comment__action::before {
  inset: -8px;
}

/* Side by side, neither reaches over the other. */
.orbit-comment__emoji-add::before,
.orbit-comment__emoji-add ~ .orbit-comment__delete::before {
  inset: -8px -2px;
}

.orbit-comment:hover .orbit-comment__action,
.orbit-comment:focus-within .orbit-comment__action,
.orbit-comment__action--open {
  opacity: 1;
}

@media (hover: none) {
  .orbit-comment__action {
    opacity: 1;
  }
}

.orbit-comment__delete:hover {
  color: var(--orbit-text-error-primary);
}

.orbit-comment__button {
  min-height: 28px;
  padding: 0 var(--orbit-space-3);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-glass-chip);
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  transition: background-color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-comment__button:hover:not(:disabled) {
  background: var(--orbit-bg-secondary_hover);
}

/* The question before deleting: the browser's modal dialog, over everything. */
.orbit-dialog {
  position: fixed;
  inset: 0;
  width: 400px;
  max-width: calc(100vw - var(--orbit-space-8));
  height: fit-content;
  max-height: calc(100vh - var(--orbit-space-8));
  margin: auto;
  overflow: auto;
  border-radius: var(--orbit-radius-2xl);
}

.orbit-dialog:focus {
  outline: none;
}

.orbit-dialog::backdrop {
  background: var(--orbit-scrim);
}

.orbit-dialog[open] {
  animation: orbit-enter var(--orbit-duration) var(--orbit-ease);
}

.orbit-dialog__content {
  padding: var(--orbit-space-4);
}

.orbit-dialog__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--orbit-space-2);
}

.orbit-dialog__title {
  font-size: var(--orbit-text-md);
  font-weight: 600;
  color: var(--orbit-text-primary);
  text-wrap: balance;
}

.orbit-dialog__body {
  margin-top: var(--orbit-space-1);
  font-size: var(--orbit-text-sm);
  color: var(--orbit-text-secondary);
  text-wrap: pretty;
}

.orbit-dialog__error {
  margin-top: var(--orbit-space-3);
}

.orbit-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--orbit-space-2);
  margin-top: var(--orbit-space-4);
}

.orbit-dialog__button {
  min-height: 32px;
  padding: 0 var(--orbit-space-4);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-glass-chip);
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-sm);
  font-weight: 600;
  transition: background-color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-dialog__button:hover {
  background: var(--orbit-bg-secondary_hover);
}

.orbit-dialog__button--danger {
  background: var(--orbit-bg-error-solid);
  color: var(--orbit-text-on-error-solid);
}

.orbit-dialog__button--danger:hover {
  background: var(--orbit-bg-error-solid_hover);
}

.orbit-dialog__button[aria-disabled="true"] {
  opacity: 0.6;
  cursor: not-allowed;
}

.orbit-comment__button:disabled {
  color: var(--orbit-text-disabled);
}

/* With replies on, one list: nothing moves in, and nothing is smaller. */
.orbit-thread__list {
  display: flex;
  flex-direction: column;
  gap: var(--orbit-space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

/* What the thread is about: where it is, then the comment itself. */
.orbit-popover__about > .orbit-comment {
  margin-top: var(--orbit-space-3);
}

.orbit-popover__about:focus {
  outline: none;
}

/* A reply has no status to push its bin to the end of the row. */
.orbit-comment--reply .orbit-comment__delete,
.orbit-comment__head .orbit-comment__emoji-add {
  margin-left: auto;
}

.orbit-comment__head .orbit-comment__emoji-add ~ .orbit-status,
.orbit-comment__head .orbit-comment__emoji-add ~ .orbit-comment__delete {
  margin-left: 0;
}

/* Over the head of its own comment, so no edge of the thread can cut it off. */
.orbit-emoji-picker {
  position: absolute;
  top: -8px;
  right: -4px;
  z-index: 2;
  display: flex;
  gap: 2px;
  padding: var(--orbit-space-1);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-spotlight-tag);
  box-shadow: var(--orbit-shadow-pane);
  animation: orbit-enter var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-emoji-picker:focus {
  outline: none;
}

.orbit-emoji-picker__option {
  width: 32px;
  height: 32px;
  border-radius: var(--orbit-radius-full);
  font-size: 18px;
  line-height: 32px;
  text-align: center;
  transition: background-color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-emoji-picker__option:hover,
.orbit-emoji-picker__option[aria-pressed="true"] {
  background: color-mix(in oklab, var(--orbit-spotlight-tag-text) 16%, transparent);
}

.orbit-comment__emoji {
  display: flex;
  flex-wrap: wrap;
  gap: var(--orbit-space-1);
  margin-top: var(--orbit-space-2);
}

.orbit-emoji-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--orbit-space-1);
  height: 26px;
  padding: 0 var(--orbit-space-2);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-glass-chip);
  color: var(--orbit-text-secondary);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  transition: background-color var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-emoji-chip:hover {
  background: var(--orbit-bg-secondary_hover);
}

/* The viewer's own: a ring, so it doesn't lean on a shade. */
.orbit-emoji-chip[aria-pressed="true"] {
  box-shadow: inset 0 0 0 1.5px var(--orbit-text-quaternary);
  color: var(--orbit-text-primary);
}

.orbit-emoji-chip__sign {
  font-size: 14px;
}

.orbit-emoji-tip {
  display: block;
  min-width: 0;
  max-width: 260px;
  color: var(--orbit-spotlight-tag-text);
  font-family: var(--orbit-font-body);
}

.orbit-comment__replies {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--orbit-space-1);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--orbit-text-tertiary);
}

.orbit-comment__replies--unseen {
  color: var(--orbit-text-primary);
}

.orbit-comment__replies--unseen::before {
  content: "";
  width: 6px;
  height: 6px;
  margin-right: 2px;
  border-radius: var(--orbit-radius-full);
  background: currentColor;
}

/* The admin reply under the comment it answers, without a frame in the thread's own. */
.orbit-comment__reply {
  margin-top: var(--orbit-space-2-5);
  font-size: var(--orbit-text-sm);
  line-height: var(--orbit-leading-normal);
  color: var(--orbit-text-secondary);
  white-space: pre-wrap;
}

.orbit-comment__reply-label {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1-5);
  margin-bottom: var(--orbit-space-1);
  font-size: var(--orbit-text-xs);
  font-weight: 600;
  color: var(--orbit-text-tertiary);
}

.orbit-comment__reply-label::before {
  content: "";
  width: 12px;
  height: 1px;
  background: var(--orbit-border-primary);
}
`;

// ── Form / composer ────────────────────────────────────────────────────────────

const FORM = `
/* Figma's composer: one line with the send button beside it. With text it opens up, the
   button drops to its own row, and the field grows to the stylesheet's cap. A field like the
   search: no focus ring, the caret says where the typing goes. */
.orbit-composer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  grid-template-areas:
    "field tools send"
    "error error error";
  align-items: end;
  column-gap: var(--orbit-space-2);
  padding: var(--orbit-space-1) var(--orbit-space-1) var(--orbit-space-1) var(--orbit-space-3);
  border-radius: var(--orbit-radius-2xl);
  background: var(--orbit-glass-film-faint);
  box-shadow: var(--orbit-glass-field-edge);
}

/* In a thread, its own section under a divider: no field of its own, the section is the field.
   The section's padding plus the composer's lines the text up with the content above. */
.orbit-popover__section.orbit-popover__compose {
  padding: var(--orbit-space-2) var(--orbit-space-3) var(--orbit-space-2) var(--orbit-space-1);
}

.orbit-popover__compose .orbit-composer {
  padding: var(--orbit-space-1) var(--orbit-space-1) var(--orbit-space-1) var(--orbit-space-3);
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.orbit-composer__field {
  grid-area: field;
  display: block;
  width: 100%;
  min-height: 32px;
  /* A full comment (MAX_COMMENT_LENGTH) without scrolling, or what the bubble has room for. */
  max-height: min(270px, var(--orbit-composer-max, 270px));
  padding: 6px 0;
  border: 0;
  background: transparent;
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-md);
  line-height: var(--orbit-leading-normal);
  resize: none;
  overflow-y: auto;
}

.orbit-composer__field::placeholder {
  color: var(--orbit-text-quaternary);
}

.orbit-root .orbit-composer__field:focus-visible {
  outline: none;
}

/* Room for three lines once there is text: the field says there is more to write. */
.orbit-composer--expanded {
  grid-template-columns: minmax(0, 1fr) auto auto;
  grid-template-areas:
    "field field field"
    "error error error"
    "tools count send";
  padding: var(--orbit-space-2) var(--orbit-space-2) var(--orbit-space-2) var(--orbit-space-3);
}

.orbit-composer--expanded .orbit-composer__field {
  min-height: 72px;
  padding-right: var(--orbit-space-1);
}

.orbit-composer__count {
  grid-area: count;
  align-self: center;
  color: var(--orbit-text-tertiary);
  font-size: var(--orbit-text-xs);
  font-variant-numeric: tabular-nums;
}

.orbit-composer__count--over {
  color: var(--orbit-text-error-primary);
  font-weight: 600;
}

.orbit-composer__error {
  grid-area: error;
  padding: var(--orbit-space-1) 0;
}

.orbit-composer__send {
  grid-area: send;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
  color: var(--orbit-text-primary_on-brand);
  transition:
    background-color var(--orbit-duration) var(--orbit-ease),
    transform var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-composer__tools {
  grid-area: tools;
  display: flex;
  align-items: center;
  align-self: center;
}

.orbit-composer--expanded .orbit-composer__tools {
  justify-self: start;
}

.orbit-composer--expanded .orbit-composer__send,
.orbit-composer--expanded .orbit-composer__tools {
  margin-top: var(--orbit-space-1);
}

.orbit-composer__send:hover:not(:disabled) {
  background: var(--orbit-bg-brand-solid_hover);
}

.orbit-composer__send:active:not(:disabled) {
  transform: scale(0.94);
}

.orbit-composer__send:disabled {
  background: var(--orbit-bg-disabled);
  color: var(--orbit-text-disabled);
}

.orbit-composer[aria-busy="true"] .orbit-composer__send {
  cursor: progress;
}

/* The inspector's comment: a message bubble under the element it is about, its corner on
   the element's. Above the element, the corner flips to the bottom. */
/* A comment that didn't make it: Untitled UI's floating alert in Orbit's glass, inside Sonner's
   stack. Sonner places, stacks and times it; everything visible is here. */
.orbit-alert {
  position: relative;
  display: flex;
  gap: var(--orbit-space-4);
  width: var(--width);
  padding: var(--orbit-space-4);
  border-radius: var(--orbit-radius-xl);
}

/* Solid, not glass: in the collapsed stack the toasts behind would show through. */
.orbit-root.orbit-alert {
  background: var(--orbit-bg-primary);
}

.orbit-alert__icon {
  position: relative;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  color: var(--orbit-text-error-primary);
}

.orbit-alert__icon::before,
.orbit-alert__icon::after {
  content: "";
  position: absolute;
  border: 1.5px solid currentColor;
  border-radius: var(--orbit-radius-full);
}

.orbit-alert__icon::before {
  inset: 4px;
  opacity: 0.3;
}

.orbit-alert__icon::after {
  inset: -2px;
  opacity: 0.1;
}

.orbit-alert__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--orbit-space-3);
  min-width: 0;
}

.orbit-alert__title {
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-sm);
  font-weight: 600;
}

.orbit-alert__description {
  margin-top: var(--orbit-space-1);
  color: var(--orbit-text-tertiary);
  font-size: var(--orbit-text-sm);
}

.orbit-failure-link {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.orbit-alert__action {
  align-self: flex-start;
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-sm);
  font-weight: 600;
  text-underline-offset: 2px;
  cursor: pointer;
}

.orbit-alert__action:hover {
  text-decoration: underline;
}

.orbit-comment__failure {
  margin-top: var(--orbit-space-1);
  color: var(--orbit-text-tertiary);
  font-size: var(--orbit-text-xs);
}

.orbit-comment__retry {
  margin-top: var(--orbit-space-2);
}

.orbit-bubble {
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-inspector-popover));
  border-radius: var(--orbit-radius-2xl);
  border-top-left-radius: 0;
}

.orbit-bubble--above {
  border-top-left-radius: var(--orbit-radius-2xl);
  border-bottom-left-radius: 0;
  transform-origin: bottom left;
}

/* Component ❖ or instance ◇: Radial's pill, a size for two icons. */
.orbit-scope {
  position: relative;
  flex: none;
  gap: 2px;
  padding: 2px;
}

.orbit-scope .orbit-segment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 24px;
  padding: 0;
}

/* What an option means, on hover or keyboard focus. Under the bubble, away from the element;
   anchored to the side of the pill that has room: its right on one line, where the pill is at
   the bubble's right, its left once the composer opens and the pill drops to the left. */
.orbit-scope__tip {
  position: absolute;
  top: calc(100% + var(--orbit-space-3));
  right: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: max-content;
  max-width: 240px;
  padding: var(--orbit-space-2) var(--orbit-space-2-5);
  border-radius: var(--orbit-radius-lg);
  background: var(--orbit-spotlight-tag);
  box-shadow: var(--orbit-shadow-pane);
  color: color-mix(in oklab, var(--orbit-spotlight-tag-text) 72%, transparent);
  font-size: var(--orbit-text-xs);
  font-weight: 400;
  line-height: var(--orbit-leading-snug);
  text-align: start;
  white-space: normal;
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  transform: translateY(-2px);
  transition:
    opacity var(--orbit-duration-fast) var(--orbit-ease),
    transform var(--orbit-duration-fast) var(--orbit-ease),
    visibility 0s linear var(--orbit-duration-fast);
}

.orbit-scope__tip-title {
  color: var(--orbit-spotlight-tag-text);
  font-weight: 600;
}

.orbit-composer--expanded .orbit-scope__tip {
  right: auto;
  left: 0;
}

/* Above the element, the bubble's foot is nearest the element: the tip goes over the bubble. */
.orbit-bubble--above .orbit-scope__tip {
  top: auto;
  bottom: calc(100% + var(--orbit-space-3));
  transform: translateY(2px);
}

/* A short wait on hover, so moving across the pill does not flash them; at once for the keyboard. */
.orbit-segment:hover .orbit-scope__tip,
.orbit-segment:focus-visible .orbit-scope__tip {
  visibility: visible;
  opacity: 1;
  transform: none;
  transition:
    opacity var(--orbit-duration-fast) var(--orbit-ease) 300ms,
    transform var(--orbit-duration-fast) var(--orbit-ease) 300ms,
    visibility 0s linear 300ms;
}

.orbit-segment:focus-visible .orbit-scope__tip {
  transition-delay: 0s;
}

.orbit-bubble .orbit-composer {
  border-radius: inherit;
  background: transparent;
  box-shadow: none;
}

/* A 1px inset ring rather than a border, so focus can thicken it without shifting
   layout. Matches the Untitled UI field shell, restyled to Geist proportions. */
.orbit-input {
  width: 100%;
  min-height: 38px;
  padding: var(--orbit-space-2) var(--orbit-space-3);
  border: 0;
  /* Radial's glass field: a faint film with a lit edge. */
  border-radius: var(--orbit-radius-xl);
  background: var(--orbit-glass-film-faint);
  color: var(--orbit-text-primary);
  font-size: var(--orbit-text-md);
  box-shadow: var(--orbit-glass-field-edge);
  transition: box-shadow var(--orbit-duration-fast) linear;
}

.orbit-input::placeholder {
  color: var(--orbit-text-quaternary);
}

/* A crisp 1px ring in the interaction blue — Vercel's focus state. */
.orbit-root .orbit-input:focus {
  outline: 2px solid var(--orbit-outline-focus-ring);
  outline-offset: 0;
}

.orbit-input[aria-invalid="true"] {
  box-shadow: inset 0 0 0 1px var(--orbit-text-error-primary);
}

.orbit-input[aria-invalid="true"]:focus {
  box-shadow:
    inset 0 0 0 1px var(--orbit-text-error-primary),
    0 0 0 3px color-mix(in oklab, var(--orbit-text-error-primary) 20%, transparent);
}

.orbit-textarea {
  resize: vertical;
  min-height: 76px;
  line-height: var(--orbit-leading-normal);
}

.orbit-error {
  display: flex;
  align-items: center;
  gap: var(--orbit-space-1-5);
  font-size: var(--orbit-text-xs);
  color: var(--orbit-text-error-primary);
}

/* The primary button: Vercel's inverted monochrome, filled, no shadow. */
.orbit-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-end;
  min-height: 36px;
  padding: 0 var(--orbit-space-4);
  /* Radial's primary: a near-white pill. */
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-bg-brand-solid);
  color: var(--orbit-text-primary_on-brand);
  font-size: var(--orbit-text-sm);
  font-weight: 600;
  transition:
    background-color var(--orbit-duration) var(--orbit-ease),
    transform var(--orbit-duration-fast) var(--orbit-ease);
}

.orbit-button:hover:not(:disabled) {
  background: var(--orbit-bg-brand-solid_hover);
}

.orbit-button:active:not(:disabled) {
  transform: scale(0.97);
}

.orbit-button:disabled {
  background: var(--orbit-bg-disabled);
  color: var(--orbit-text-disabled);
}
`;

// ── Overlays drawn over host elements ────────────────────────────────────────

const OVERLAYS = `
/* While the screenshot for a comment is taken: the page without Orbit on it. */
[data-orbit-capturing] .orbit-root,
[data-orbit-capturing] .orbit-toaster {
  visibility: hidden;
}

/* The pins the tour is about, above the spotlight's scrim. */
[data-orbit-tour="pins"] .orbit-marker--fixed {
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-highlight) + 1);
}

/* The inspector's spotlight. The box is the picking area (the frame, or the window) and
   clips; the cutout's shadow is the scrim, so the element under it stays untouched and
   everything outside the area, the rail first, stays lit. */
.orbit-spotlight {
  position: fixed;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-overlay));
  overflow: hidden;
  pointer-events: none;
  opacity: 1;
  transition: opacity var(--orbit-duration) var(--orbit-ease);
}

.orbit-spotlight--framed {
  border-radius: 0 0 24px 24px;
}

.orbit-spotlight--idle {
  opacity: 0;
}


.orbit-spotlight__cutout,
.orbit-spotlight__tag,
.orbit-spotlight-ring {
  position: absolute;
  transition:
    top var(--orbit-duration-fast) var(--orbit-ease),
    left var(--orbit-duration-fast) var(--orbit-ease),
    width var(--orbit-duration-fast) var(--orbit-ease),
    height var(--orbit-duration-fast) var(--orbit-ease),
    border-radius var(--orbit-duration-fast) var(--orbit-ease),
    clip-path var(--orbit-duration-fast) var(--orbit-ease);
}

/* A spread shadow rounds its outer corners by as much as it spreads, so the scrim is a circle
   around each corner of the hole. 100vmax left the far corner of the area bare; 200vmax clears
   the diagonal of any window, from a hole anywhere in it. */
.orbit-spotlight__cutout {
  border-radius: var(--orbit-spotlight-radius, var(--orbit-radius-xs));
  box-shadow: var(--orbit-spotlight-edge), 0 0 0 200vmax var(--orbit-scrim);
}

/* A hairline of light rather than a line of paint: plus-lighter adds it to the page under
   it, so it glows over the scrim and never greys out a white element. */
.orbit-spotlight-ring {
  position: fixed;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-overlay));
  border-radius: var(--orbit-spotlight-radius, var(--orbit-radius-xs));
  outline: 1px solid var(--orbit-spotlight-ring);
  box-shadow: 0 0 8px 0 var(--orbit-spotlight-glow);
  mix-blend-mode: plus-lighter;
  pointer-events: none;
  opacity: 1;
}

/* The frame's shape, so an element that fills the frame doesn't draw its ring over the rail. Moves
   with the ring: same duration and curve, so the edge stays put while the ring glides. */
.orbit-spotlight-ring--framed {
  clip-path: inset(
    var(--orbit-ring-clip-top, 0) var(--orbit-ring-clip-right, 0) var(--orbit-ring-clip-bottom, 0)
      var(--orbit-ring-clip-left, 0) round 0 0 24px 24px
  );
}

.orbit-spotlight-ring--idle {
  opacity: 0;
}

.orbit-spotlight--selected .orbit-spotlight__cutout,
.orbit-spotlight-ring--selected {
  transition: none;
}

/* What is lit, above the ring: its tag and text, and the ↑↓ to the levels around it. A
   dark pill, apart from the white ring. */
.orbit-spotlight__tag {
  display: flex;
  gap: var(--orbit-space-2);
  align-items: center;
  padding: 3px var(--orbit-space-2-5);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-spotlight-tag);
  color: var(--orbit-spotlight-tag-text);
  font-size: var(--orbit-text-xs);
  line-height: var(--orbit-leading-normal);
  white-space: nowrap;
  transform: translateY(calc(-100% - 6px));
}

/* With a component's pill in front: as much room left of it as above and below. */
.orbit-spotlight__tag--component {
  padding-left: 3px;
}

.orbit-spotlight__tag--below {
  transform: translateY(6px);
}

.orbit-spotlight__label {
  overflow: hidden;
  font-family: var(--orbit-font-mono);
  text-overflow: ellipsis;
}

.orbit-spotlight__keys {
  flex: none;
  opacity: 0.6;
}

/* A component of the project's: dark purple glass, light text. A pill at the head of the
   spotlight's tag, of a popover, and on a comment card. */
.orbit-component-chip {
  display: inline-flex;
  flex: none;
  gap: var(--orbit-space-1);
  align-items: center;
  max-width: 100%;
  padding: 0 var(--orbit-space-1-5);
  border-radius: var(--orbit-radius-full);
  background: var(--orbit-component-glass);
  box-shadow: var(--orbit-component-glass-edge);
  color: var(--orbit-text-component_on-glass);
  /* A name from the code, like the element beside it. Geist Mono is bundled at 400 only. */
  font-family: var(--orbit-font-mono);
  font-size: var(--orbit-text-xs);
  font-weight: 400;
  line-height: 18px;
  white-space: nowrap;
}

.orbit-component-chip svg {
  flex: none;
  opacity: 0.8;
}

.orbit-component-chip__name {
  overflow: hidden;
  text-overflow: ellipsis;
}

.orbit-highlight {
  position: fixed;
  z-index: calc(var(--orbit-z-base) + var(--orbit-z-highlight));
  border: 2px solid var(--orbit-bg-feedback-solid);
  border-radius: var(--orbit-radius-md);
  background: var(--orbit-overlay-fill-strong);
  box-shadow: 0 0 0 4px var(--orbit-overlay-ring);
  opacity: 1;
  pointer-events: none;
  transition: opacity var(--orbit-duration-slow) var(--orbit-ease);
}

.orbit-highlight--leaving {
  opacity: 0;
}
`;

export const RULES_CSS = [
  BASE,
  TYPE_BRIDGE,
  STATUS_BRIDGE,
  AVATARS,
  CHROME,
  MARKER,
  POPOVER,
  BADGES,
  PANEL,
  CARD,
  COMMENTS,
  FORM,
  OVERLAYS,
].join("\n");

/**
 * The shell's layout alone, rendered with `OrbitShell` itself, so a server-rendered page lays the
 * app out in the frame from its first paint. The full sheet is only injected once React runs;
 * without this the page would scroll the window until then, and jump when the frame took over.
 */
export const SHELL_LAYOUT_CSS = `
.orbit-shell { display: flex; flex-direction: column; height: 100vh; height: 100dvh; overflow: hidden; }
.orbit-frame { position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden; transform: translateZ(0); }
.orbit-frame__scroll { height: 100%; overflow-y: auto; }
.orbit-shell::after { content: ""; flex: none; height: 48px; }
.orbit-shell:has(.orbit-rail)::after { display: none; }
`;
