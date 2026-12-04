import { createContext, useContext, useEffect, useState } from "react";

/** "/" → "#"、"/clients/new" → "#new"、"/clients/5" → "#client-5"、"/clients/5/edit" → "#edit-5" */
export function toHash(path: string) {
  if (path === "/new" || path === "/clients/new") return "#new";
  if (path === "/rules") return "#rules";
  const report = /^\/clients\/([\w-]+)\/report$/.exec(path);
  if (report) return `#report-${report[1]}`;
  const edit = /^\/clients\/([\w-]+)\/edit$/.exec(path);
  if (edit) return `#edit-${edit[1]}`;
  const view = /^\/clients\/([\w-]+)$/.exec(path);
  if (view) return `#client-${view[1]}`;
  return "#";
}

export type Route = { name: "list" | "new" | "client" | "edit" | "report" | "rules"; id?: string };

export function parseHash(hash: string): Route {
  const h = hash.replace(/^#/, "");
  if (h === "new") return { name: "new" };
  if (h === "rules") return { name: "rules" };
  let m = /^client-([\w-]+)$/.exec(h);
  if (m) return { name: "client", id: m[1] };
  m = /^report-([\w-]+)$/.exec(h);
  if (m) return { name: "report", id: m[1] };
  m = /^edit-([\w-]+)$/.exec(h);
  if (m) return { name: "edit", id: m[1] };
  return { name: "list" };
}

export const RouteContext = createContext<Route>({ name: "list" });

export function useHashRoute() {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function navigate(path: string) {
  const h = toHash(path);
  if (h === "#") {
    history.pushState(null, "", location.pathname + location.search);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else location.hash = h;
}

export function useRoute() {
  return useContext(RouteContext);
}
