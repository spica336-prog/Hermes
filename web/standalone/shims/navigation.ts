import { navigate, toHash, useRoute } from "./router";

export function useRouter() {
  return { push: navigate, replace: navigate, back: () => history.back(), refresh: () => {} };
}

export function useParams<T extends Record<string, string>>(): T {
  const r = useRoute();
  return { id: r.id ?? "" } as unknown as T;
}

export function usePathname() {
  return toHash(location.hash);
}
