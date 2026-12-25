import { afterEach, expect, test, vi } from "vitest";
import { isOnPage, navigateTo } from "../route-matching";

afterEach(() => vi.unstubAllGlobals());

test("goes to a page, never to a pattern", () => {
  const pushState = vi.fn();
  vi.stubGlobal("window", { history: { pushState }, dispatchEvent: vi.fn() });
  vi.stubGlobal("PopStateEvent", class {});
  for (const pattern of ["/klanten/:id", ":id", "/klanten/:id/dossier", "/dossier?client=:id", "global"]) navigateTo(pattern);
  expect(pushState).not.toHaveBeenCalled();
  navigateTo("/klanten/1?at=10:30");
  expect(pushState).toHaveBeenCalledWith(null, "", "/klanten/1?at=10:30");
});

test("feedback on a pattern is on each of its pages", () => {
  const on = (pagina: string, route: string) => isOnPage({ pagina }, route, new Set());
  expect(on("/klanten/:id", "/klanten/1")).toBe(true);
  expect(on("/klanten/:id", "/")).toBe(false);
  expect(on("/klanten/1", "/klanten/2")).toBe(false);
});
