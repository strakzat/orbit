import { afterEach, expect, test, vi } from "vitest";
import { navigateTo } from "../route-matching";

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
