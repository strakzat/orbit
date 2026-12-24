/** Who a reply is from when nobody on the list merged it: the studio, as an old `Antwoord` is. */
export const STUDIO = "Strakzat";

/**
 * The name in Orbit of a GitHub account, from `ORBIT_PEOPLE`: "account=Name, other=Other Name".
 * As they type it in Orbit, since the name is what gives their avatar its colour.
 */
export function nameOf(account: string, people = ""): string {
  const wanted = account.trim().replace(/^@/, "").toLowerCase();
  for (const entry of wanted ? people.split(/[,\n]/) : []) {
    const at = entry.indexOf("=");
    if (at > 0 && entry.slice(0, at).trim().replace(/^@/, "").toLowerCase() === wanted) {
      return entry.slice(at + 1).trim() || STUDIO;
    }
  }
  return STUDIO;
}
