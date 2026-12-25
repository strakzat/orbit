import { createContext, useContext } from "react";
import type { ScrollMemory } from "../hooks/use-remembered-scroll";
import type { OrbitRelease } from "../types";

/**
 * Where the changes were left, in the pane and enlarged, kept while they are closed: the open version, and how far the
 * list and that version were scrolled. Until a reload.
 */
export interface ChangesMemory {
  version: string | null;
  list: ScrollMemory;
  page: ScrollMemory;
}

export function createChangesMemory(): ChangesMemory {
  return { version: null, list: { top: 0 }, page: { top: 0 } };
}

/** A project's changelog, with what is new in it to the viewer. */
export interface Changes {
  /** The versions with something to read, the newest first. */
  releases: OrbitRelease[];
  unreadVersions: Set<string>;
  unreadCount: number;
  markRead: (version: string) => void;
  memory: ChangesMemory;
}

/** From the shell to the rail, with its pane, and the overview. Null without a changelog. */
export const ChangesContext = createContext<Changes | null>(null);

export const useChangelog = () => useContext(ChangesContext);
