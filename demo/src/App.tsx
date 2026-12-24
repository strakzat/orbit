import React, { useState, useEffect } from "react";
import {
  AnnotationProvider,
  AnnotationMarker,
  OrbitShell,
  useAnnotations,
  useOrbitLanguage,
  useVariant,
  type OrbitRelease,
  type OrbitVariant,
} from "@strakzat/orbit";
import { annotations } from "./annotations";

declare const __CHANGELOG__: OrbitRelease[];

// ?stage=production shows what a project's production does: no feedback, no variants, but Changes.
// With &release=1.0.0 the older version, to see what is new once it goes. &variants=1, &feedback=1, &frame=0.
const query = new URLSearchParams(window.location.search);
const isProduction = query.get("stage") === "production";
const withVariants = query.get("variants") === "1";
const frame = query.get("frame") !== "0";
const firstRelease = __CHANGELOG__.findIndex((r) => r.version === query.get("release"));
const releases = __CHANGELOG__.slice(Math.max(0, firstRelease));

// ── Simple client-side router ───────────────────────────────────────────────

function useRoute() {
  const [route, setRoute] = useState(window.location.pathname);

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (path: string) => {
    window.history.pushState(null, "", path);
    setRoute(path);
  };

  return { route, navigate };
}

// ── Shared components ───────────────────────────────────────────────────────

function DashboardCard({
  id,
  title,
  value,
  subtitle,
  color,
}: {
  id?: string;
  title: string;
  value: string;
  subtitle: string;
  color: string;
}) {
  return (
    <div
      id={id}
      style={{
        background: "#fff",
        borderRadius: 12,
        padding: "24px",
        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
        border: "1px solid #e5e7eb",
        flex: 1,
        minWidth: 200,
      }}
    >
      <p style={{ fontSize: 13, color: "#667085", marginBottom: 8 }}>{title}</p>
      <p style={{ fontSize: 28, fontWeight: 700, color, marginBottom: 4 }}>
        {value}
      </p>
      <p style={{ fontSize: 12, color: "#98a2b3" }}>{subtitle}</p>
    </div>
  );
}

const CLIENT_PATH = "/klanten/jan-de-vries/dossier/doelen";

// Full height, for what the inspector, the spotlight and a pin do with an element that fills the
// frame's height. A component, so feedback on it follows it to every page.
function Sidebar({ route, navigate }: { route: string; navigate: (p: string) => void }) {
  const links = [
    { path: "/", label: "Dashboard" },
    { path: "/klanten", label: "Klanten" },
    { path: CLIENT_PATH, label: "Dossier Jan" },
    { path: "/instellingen", label: "Instellingen" },
  ];

  return (
    <nav
      id="main-nav"
      data-orbit-component="Sidebar"
      style={{
        display: "flex",
        flexDirection: "column",
        flex: "none",
        gap: 4,
        width: 220,
        height: "100%",
        padding: "24px 12px",
        background: "#F9FAFB",
        borderRight: "1px solid #e5e7eb",
      }}
    >
      <p style={{ padding: "0 12px 16px", fontSize: 14, fontWeight: 700, color: "#101828" }}>Orbit demo</p>
      {links.map((l) => {
        const current = l.path === "/" ? route === "/" : route === l.path;
        return (
          <button
            key={l.path}
            onClick={() => navigate(l.path)}
            style={{
              padding: "8px 12px",
              borderRadius: 6,
              border: "none",
              background: current ? "#EFF8FF" : "transparent",
              color: current ? "#175CD3" : "#667085",
              fontWeight: current ? 600 : 400,
              fontSize: 14,
              textAlign: "left",
              cursor: "pointer",
            }}
          >
            {l.label}
          </button>
        );
      })}
    </nav>
  );
}

// ── Pages ───────────────────────────────────────────────────────────────────

function DashboardPage() {
  return (
    <>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>
        Dashboard
      </h1>
      <p style={{ color: "#667085", marginBottom: 32 }}>
        Demo van Orbit — @strakzat/orbit
      </p>

      <div
        style={{
          display: "flex",
          gap: 20,
          flexWrap: "wrap",
          marginBottom: 40,
        }}
      >
        <AnnotationMarker annotationId="2" position="top-right">
          <DashboardCard
            id="card-omzet"
            title="Omzet"
            value="€ 24.500"
            subtitle="+12% vs vorige maand"
            color="#067647"
          />
        </AnnotationMarker>

        <AnnotationMarker annotationId="3" position="top-right">
          <DashboardCard
            id="card-orders"
            title="Orders"
            value="142"
            subtitle="Target: 150"
            color="#175CD3"
          />
        </AnnotationMarker>

        <AnnotationMarker annotationId="4" position="top-right">
          <DashboardCard
            id="card-acties"
            title="Openstaande acties"
            value="7"
            subtitle="3 urgent"
            color="#B54708"
          />
        </AnnotationMarker>
      </div>

      <div
        id="activiteit"
        style={{
          background: "#fff",
          borderRadius: 12,
          padding: 24,
          boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
          border: "1px solid #e5e7eb",
        }}
      >
        <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
          Recente activiteit
        </h2>
        {["Order #1042 afgerond", "Nieuw bericht van klant", "Factuur verstuurd"].map(
          (item, i) => (
            <div
              key={i}
              data-orbit-component="ActivityItem"
              style={{
                padding: "12px 0",
                borderBottom: i < 2 ? "1px solid #f2f4f7" : "none",
                fontSize: 14,
                color: "#344054",
              }}
            >
              {item}
            </div>
          )
        )}
      </div>
    </>
  );
}

function KlantenPage({ navigate }: { navigate: (p: string) => void }) {
  return (
    <>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Klanten</h1>
      <p style={{ color: "#667085", marginBottom: 32 }}>Een pagina zonder feedback: hier parkeert niets.</p>
      <button id="klant-jan" onClick={() => navigate(CLIENT_PATH)} style={{ padding: "12px 16px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", fontSize: 14, cursor: "pointer" }}>
        Jan de Vries
      </button>
    </>
  );
}

// Deep, for the trail past two pages. "Uitgebreid" is a variant with an element of its own, so the
// comment on it has a parked pin until its thread opens.
function DossierPage() {
  const [dossier] = useVariant("dossier", "kort");
  return (
    <>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Dossier Jan de Vries</h1>
      <p style={{ color: "#667085", marginBottom: 32 }}>Doelen en voortgang</p>
      <div id="doelen">
        {["Beter slapen", "Weer aan het werk"].map((doel) => (
          <div key={doel} data-orbit-component="DoelKaart" style={{ padding: 16, marginBottom: 12, border: "1px solid #e5e7eb", borderRadius: 12, background: "#fff" }}>
            <h2 style={{ fontSize: 16, fontWeight: 600 }}>{doel}</h2>
          </div>
        ))}
      </div>
      {dossier === "uitgebreid" && (
        <div id="doel-toelichting" style={{ padding: 16, borderRadius: 12, background: "#EFF8FF", color: "#175CD3", fontSize: 14 }}>
          Toelichting, alleen in de variant Uitgebreid.
        </div>
      )}
    </>
  );
}

function InstellingenPage() {
  return (
    <>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>
        Instellingen
      </h1>
      <p style={{ color: "#667085", marginBottom: 32 }}>
        Beheer je account en voorkeuren
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <AnnotationMarker annotationId="8" position="top-right">
          <div
            id="profiel-sectie"
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: 24,
              boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
              border: "1px solid #e5e7eb",
            }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
              Profiel
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {[
                { label: "Naam", value: "Jasper den Ouden" },
                { label: "E-mail", value: "jasper@voorbeeld.nl" },
                { label: "Rol", value: "Beheerder" },
              ].map((field) => (
                <div key={field.label} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #f2f4f7" }}>
                  <span style={{ fontSize: 13, color: "#667085" }}>{field.label}</span>
                  <span style={{ fontSize: 13, color: "#344054", fontWeight: 500 }}>{field.value}</span>
                </div>
              ))}
            </div>
          </div>
        </AnnotationMarker>

        <AnnotationMarker annotationId="9" position="top-right">
          <div
            id="notificaties-sectie"
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: 24,
              boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
              border: "1px solid #e5e7eb",
            }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
              Notificaties
            </h2>
            {[
              { label: "E-mail notificaties", enabled: true },
              { label: "Push notificaties", enabled: false },
              { label: "Wekelijkse samenvatting", enabled: true },
            ].map((setting) => (
              <div key={setting.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #f2f4f7" }}>
                <span style={{ fontSize: 13, color: "#344054" }}>{setting.label}</span>
                <span style={{
                  fontSize: 11,
                  fontWeight: 500,
                  padding: "2px 8px",
                  borderRadius: 10,
                  background: setting.enabled ? "#ECFDF3" : "#F2F4F7",
                  color: setting.enabled ? "#067647" : "#667085",
                }}>
                  {setting.enabled ? "Aan" : "Uit"}
                </span>
              </div>
            ))}
          </div>
        </AnnotationMarker>
      </div>
    </>
  );
}

// ── App ─────────────────────────────────────────────────────────────────────

export function App() {
  const { route, navigate } = useRoute();

  return (
    <AnnotationProvider
      annotations={annotations}
      currentRoute={route}
      comments={{
        enabled: !isProduction || query.get("feedback") === "1",
        apiBase: "",
        project: "demo-dashboard",
        // Off with ?replies=off, to see what a project without them gets.
        replies: !window.location.search.includes("replies=off"),
        emoji: !window.location.search.includes("emoji=off"),
      }}
    >
      <Shell>
        <div style={{ display: "flex", height: "100%", background: "#fff" }}>
          <Sidebar route={route} navigate={navigate} />
          <main style={{ flex: 1, minWidth: 0, height: "100%", overflow: "auto" }}>
            <div style={{ maxWidth: 960, margin: "0 auto", padding: "40px 24px" }}>
              {route === "/instellingen" ? (
                <InstellingenPage />
              ) : route === "/klanten" ? (
                <KlantenPage navigate={navigate} />
              ) : route === CLIENT_PATH ? (
                <DossierPage />
              ) : (
                <DashboardPage />
              )}
            </div>
          </main>
        </div>
      </Shell>
    </AnnotationProvider>
  );
}

/**
 * The demo's own variants: one of each kind, so every control shows. The first ones are kept by
 * Orbit (`useVariant`), so "Link kopiëren" carries them; the others are plain state. Dichtheid
 * follows the language picked in the rail's profile (`useOrbitLanguage`); the rest is in Dutch.
 */
function Shell({ children }: { children: React.ReactNode }) {
  const [chart, setChart] = useVariant("chart", "lijn");
  const [density, setDensity] = useVariant("density", "ruim");
  const [role, setRole] = useVariant("rol", "regie");
  const [period, setPeriod] = useVariant("periode", "maand");
  const [modules, setModules] = useVariant("modules", ["omzet", "orders"]);
  const [rows, setRows] = useVariant("rijen", 12);
  const [dossier, setDossier] = useVariant("dossier", "kort");
  const [empty, setEmpty] = useState(false);
  const [failSend, setFailSend] = useState("uit");
  // Tells the mock API, also after a reload: there this choice is off again.
  useEffect(() => {
    void fetch("/api/comments", { method: "PUT", body: JSON.stringify({ failPosts: failSend }) });
  }, [failSend]);
  const { annotationMode, setAnnotationMode } = useAnnotations();
  const en = useOrbitLanguage() === "en";

  const variants: OrbitVariant[] = [
    {
      type: "choice",
      id: "chart",
      title: "Grafiek",
      options: [
        { id: "lijn", label: "Lijn" },
        { id: "staaf", label: "Staaf" },
        { id: "taart", label: "Taart", disabled: true },
      ],
      value: chart,
      defaultValue: "lijn",
      onChange: setChart,
      pages: (route) => route === "/",
    },
    {
      type: "range",
      id: "rijen",
      title: "Activiteiten",
      hint: "Hoeveel regels de lijst toont: leeg, normaal of overvol.",
      min: 0,
      max: 200,
      value: rows,
      defaultValue: 12,
      onChange: setRows,
      format: (n) => `${n} regels`,
      pages: (route) => route === "/",
    },
    {
      type: "choice",
      id: "density",
      title: en ? "Density" : "Dichtheid",
      options: [
        { id: "ruim", label: en ? "Comfortable" : "Ruim" },
        { id: "compact", label: "Compact" },
      ],
      value: density,
      defaultValue: "ruim",
      onChange: setDensity,
    },
    {
      // Three options, but long ones: they do not fit the pill, so they become a list.
      type: "choice",
      id: "rol",
      title: "Rol",
      options: [
        { id: "regie", label: "Regiebehandelaar" },
        { id: "mede", label: "Medebehandelaar" },
        { id: "admin", label: "Administratie" },
      ],
      value: role,
      defaultValue: "regie",
      onChange: setRole,
    },
    {
      type: "choice",
      id: "periode",
      title: "Periode",
      options: [
        { id: "dag", label: "Vandaag" },
        { id: "week", label: "Deze week" },
        { id: "maand", label: "Deze maand" },
        { id: "kwartaal", label: "Dit kwartaal" },
        { id: "jaar", label: "Dit jaar" },
        { id: "vorig", label: "Vorig jaar" },
        { id: "alles", label: "Alles" },
      ],
      value: period,
      defaultValue: "maand",
      onChange: setPeriod,
    },
    {
      type: "multi",
      id: "modules",
      title: "Modules",
      options: [
        { id: "omzet", label: "Omzet" },
        { id: "orders", label: "Orders" },
        { id: "klanten", label: "Klanten" },
        { id: "voorraad", label: "Voorraad", disabled: true },
      ],
      value: modules,
      defaultValue: ["omzet", "orders"],
      onChange: setModules,
    },
    { type: "switch", id: "leeg", title: "Lege staat", hint: "Alsof het account net is aangemaakt.", value: empty, defaultValue: false, onChange: setEmpty },
    { type: "switch", id: "pins", title: "Feedback-pins tonen", value: annotationMode, onChange: setAnnotationMode },
    {
      type: "choice",
      id: "mislukken",
      title: "Versturen laten mislukken",
      hint: "Hoe een nieuwe comment mislukt. Offline test je met de DevTools.",
      options: [
        { id: "uit", label: "Niet" },
        { id: "server", label: "Fout op de server" },
        { id: "druk", label: "Te druk" },
        { id: "instelling", label: "Niet ingesteld" },
        { id: "lang", label: "Te lang" },
        { id: "traag", label: "Geen antwoord (30 s)" },
      ],
      value: failSend,
      defaultValue: "uit",
      onChange: setFailSend,
    },
    { type: "action", id: "toast", title: "Toon een melding", onRun: () => window.alert("Opgeslagen") },
  ];

  variants.push({
    type: "choice",
    id: "dossier",
    title: "Dossier",
    options: [
      { id: "kort", label: "Kort" },
      { id: "uitgebreid", label: "Uitgebreid" },
    ],
    value: dossier,
    defaultValue: "kort",
    onChange: setDossier,
    pages: (r) => r === CLIENT_PATH,
  });

  const variantsHere = !isProduction || withVariants ? variants : undefined;
  return (
    <OrbitShell variants={variantsHere} changelog={isProduction ? releases : undefined} frame={frame}>
      {children}
    </OrbitShell>
  );
}
