/** How long the bar and the page take to change places: `--orbit-duration-stage`. */
const STAGE_MS = 480;

/** The same for what waits for it, or nothing where there is no movement to wait for. */
export function stageMs(): number {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : STAGE_MS;
}
