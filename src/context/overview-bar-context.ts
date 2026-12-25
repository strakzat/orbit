import { createContext, useContext } from "react";

/** The places in the bar for what is the overview's own: the way back, the search and the views. */
export interface OverviewBar {
  back: HTMLElement;
  search: HTMLElement;
  tools: HTMLElement;
}

/** `undefined` without a shell, where there is no bar and so no overview; `null` while it's at the foot. */
export const OverviewBarContext = createContext<OverviewBar | null | undefined>(undefined);

export const useOverviewBar = () => useContext(OverviewBarContext);
