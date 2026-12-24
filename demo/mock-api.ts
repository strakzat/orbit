import type { Plugin } from "vite";

interface MockComment {
  id: string;
  annotationId: string;
  auteur: string;
  comment: string;
  status: "Open" | "In behandeling" | "In review" | "Opgelost" | "Afgewezen";
  parentId?: string;
  deleted?: boolean;
  antwoord: string | null;
  aangemaakt: string;
  pagina: string;
  label: string;
  varianten?: string;
  component?: string;
  screenshot?: string;
}

const comments: MockComment[] = [
  // Feedback on the same id the annotation uses ("2" = the Omzet card), so the
  // annotation and its feedback live in one thread on one component.
  {
    id: "1",
    annotationId: "2",
    auteur: "Klant A",
    comment: "Deze KPI moet nog gekoppeld worden aan de echte data bron.",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 86400000).toISOString(),
    pagina: "/",
    label: "Omzet card",
  },
  {
    id: "2",
    annotationId: "3",
    auteur: "Klant B",
    comment: "Kleur past niet bij het design systeem, graag aanpassen.",
    status: "In behandeling",
    antwoord: "Wordt meegenomen in de volgende sprint.",
    aangemaakt: new Date(Date.now() - 172800000).toISOString(),
    pagina: "/",
    label: "Orders card",
  },
  // Feedback on an element without an annotation, placed through the inspector —
  // shows up as its own standalone feedback pin.
  {
    id: "3",
    annotationId: "activiteit",
    auteur: "Klant C",
    comment: "De volgorde van de activiteiten is onduidelijk — nieuwste eerst?",
    status: "Opgelost",
    antwoord: "Is opgelost in v1.2.",
    aangemaakt: new Date(Date.now() - 259200000).toISOString(),
    pagina: "/",
    label: "Recente activiteit",
  },
  // On a whole component: it follows the sidebar to every page, and shares one pin and one thread.
  {
    id: "4",
    annotationId: '[data-orbit-component="Sidebar"]',
    auteur: "Klant A",
    comment: "De navigatie mag breder.",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 200000000).toISOString(),
    pagina: "/",
    label: "<nav> Orbit demo Dashboard",
    component: "Sidebar",
  },
  // On one instance of a component: it names the component, and stays on its page.
  {
    id: "5",
    annotationId: "#activiteit > div:nth-of-type(2)",
    auteur: "Klant B",
    comment: "Dit bericht mag bovenaan.",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 100000000).toISOString(),
    pagina: "/",
    label: "<div> Nieuw bericht van klant",
    component: "ActivityItem",
  },
  // On another page, deep: no pin on the dashboard, and the panel's Alles tab goes there.
  {
    id: "6",
    annotationId: "#doelen > div:nth-of-type(1) > h2",
    auteur: "Klant B",
    comment: "Kan dit doel een einddatum krijgen?",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 90000000).toISOString(),
    pagina: "/klanten/jan-de-vries/dossier/doelen",
    label: "<h2> Beter slapen",
    component: "DoelKaart",
  },
  // On an element only the variant has: parked until its thread opens and applies the variant.
  {
    id: "7",
    annotationId: "doel-toelichting",
    auteur: "Klant C",
    comment: "Deze toelichting is te lang.",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 80000000).toISOString(),
    pagina: "/klanten/jan-de-vries/dossier/doelen",
    label: "<div> Toelichting, alleen in de variant Uitgebreid.",
    varianten: "Dossier: Uitgebreid (orbit.dossier=uitgebreid, changed)",
  },
  // On the element itself, by its own id, while its annotation has another: a second thread, so a
  // second pin beside the annotation's.
  {
    id: "8",
    annotationId: "card-omzet",
    auteur: "Klant D",
    comment: "Klopt dit bedrag wel?",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 70000000).toISOString(),
    pagina: "/",
    label: "<div> Omzet € 24.500",
  },
  // On the whole component, with feedback on its instances (6): listed in this thread, on their own.
  {
    id: "9",
    annotationId: '[data-orbit-component="DoelKaart"]',
    auteur: "Klant A",
    comment: "Elke doelkaart mag een voortgangsbalk krijgen.",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 60000000).toISOString(),
    pagina: "/klanten/jan-de-vries/dossier/doelen",
    label: "<div> Beter slapen",
    component: "DoelKaart",
  },
  // On one link of the sidebar, on another page than the thread of the sidebar is read on.
  {
    id: "10",
    annotationId: "#main-nav > button:nth-of-type(2)",
    auteur: "Klant B",
    comment: "Deze knop wil ik bovenaan.",
    status: "Open",
    antwoord: null,
    aangemaakt: new Date(Date.now() - 50000000).toISOString(),
    pagina: "/klanten",
    label: "<button> Klanten",
    component: "Sidebar",
  },
  // A conversation under comment 1, deeper than the panel can indent.
  ...[
    { id: "11", parentId: "1", auteur: "Jasper", comment: "Klopt, die koppeling komt in de volgende versie.", hours: 20 },
    { id: "12", parentId: "11", auteur: "Klant A", comment: "Fijn. Zien we dan ook het verschil met vorige maand?", hours: 18 },
    { id: "13", parentId: "12", auteur: "Jasper", comment: "Ja, als percentage naast het bedrag.", hours: 16 },
    { id: "14", parentId: "13", auteur: "Klant B", comment: "Graag ook in euro's.", hours: 3 },
    { id: "15", parentId: "1", auteur: "Klant B", comment: "Bij ons staat hier nog het bedrag van vorig jaar.", hours: 2 },
  ].map(({ hours, ...reply }) => ({
    ...reply,
    annotationId: "2",
    status: "Open" as const,
    antwoord: null,
    aangemaakt: new Date(Date.now() - hours * 3600000).toISOString(),
    pagina: "/",
    label: "Omzet card",
  })),
];

let nextId = 16;
// A Notion upload takes this long: placing feedback must not wait for it.
const POST_DELAY_MS = 1200;
// The Varianten choice "Versturen laten mislukken": how every POST fails until it is off again.
// "traag" never answers, for Orbit's timeout (30 seconds).
let failPosts = "uit";
const FAILURES: Record<string, { status: number; code?: string; error: string }> = {
  server: { status: 500, error: "Mislukt: Varianten" },
  druk: { status: 502, code: "rate_limited", error: "Mislukt: Varianten" },
  instelling: { status: 502, code: "unauthorized", error: "Mislukt: Varianten" },
  lang: { status: 413, error: "Mislukt: Varianten" },
};

export function mockCommentsApi(): Plugin {
  return {
    name: "mock-comments-api",
    configureServer(server) {
      server.middlewares.use("/api/comments", (req, res) => {
        res.setHeader("Content-Type", "application/json");

        if (req.method === "GET") {
          const url = new URL(req.url ?? "/", "http://localhost");
          const annotationId = url.searchParams.get("annotationId");
          const filtered = annotationId
            ? comments.filter((c) => c.annotationId === annotationId)
            : [...comments];
          res.end(JSON.stringify(filtered));
          return;
        }

        if (req.method === "PUT") {
          let body = "";
          req.on("data", (chunk: Buffer) => (body += chunk.toString()));
          req.on("end", () => {
            failPosts = JSON.parse(body || "{}").failPosts ?? "uit";
            res.end(JSON.stringify({ failPosts }));
          });
          return;
        }

        if (req.method === "POST") {
          let body = "";
          req.on("data", (chunk: Buffer) => (body += chunk.toString()));
          req.on("end", async () => {
            await new Promise((resolve) => setTimeout(resolve, POST_DELAY_MS));
            if (failPosts === "traag") return;
            const failure = FAILURES[failPosts];
            if (failure) {
              res.statusCode = failure.status;
              res.end(JSON.stringify({ error: failure.error, code: failure.code }));
              return;
            }
            const data = JSON.parse(body);
            const newComment: MockComment = {
              id: String(nextId++),
              annotationId: data.annotationId,
              auteur: data.auteur,
              comment: data.comment,
              status: "Open",
              antwoord: null,
              aangemaakt: new Date().toISOString(),
              pagina: data.pagina ?? "/",
              label: data.label ?? "",
              varianten: data.varianten,
              component: data.component,
              parentId: data.parentId,
              screenshot: data.screenshot,
            };
            if (data.screenshot) {
              console.log(`[mock-api] screenshot bij comment ${newComment.id}: ${Math.round(data.screenshot.length / 1024)} KB`);
            }
            comments.push(newComment);
            res.statusCode = 201;
            // A token as the real API gives one: the demo's is the id, reversed.
            res.end(JSON.stringify({ ...newComment, deleteToken: newComment.id.split("").reverse().join("") + "-del" }));
          });
          return;
        }

        if (req.method === "DELETE") {
          let body = "";
          req.on("data", (chunk: Buffer) => (body += chunk.toString()));
          req.on("end", () => {
            const { id, token } = JSON.parse(body || "{}");
            const index = comments.findIndex((c) => c.id === id);
            if (index < 0 || token !== String(id).split("").reverse().join("") + "-del") {
              res.statusCode = 403;
              res.end(JSON.stringify({ error: "Only the writer of a comment can delete it" }));
              return;
            }
            // As the real API: with replies to it, it keeps its place without its text.
            if (comments.some((c) => c.parentId === id)) {
              Object.assign(comments[index], { deleted: true, auteur: "", comment: "", antwoord: null });
            } else {
              comments.splice(index, 1);
            }
            res.end(JSON.stringify({ id }));
          });
          return;
        }

        res.statusCode = 405;
        res.end(JSON.stringify({ error: "Method not allowed" }));
      });
    },
  };
}
