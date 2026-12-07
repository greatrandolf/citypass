/**
 * The route list's data (plan M4): every district, the selected district's routes, the active
 * assignments of those routes, and only the cleaners those live assignments name. Reloads when the
 * screen gains focus, every 60 s while it stays focused, and on pull-to-refresh. Plain hooks (this
 * app has no TanStack Query); the data is kept in memory only.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { sweeperService, type Assignment, type Cleaner, type District, type SweeperRoute } from '@/services';
import { isConnectionError } from '@/services/firebase/errors';
import { liveAssignments } from '@/utils/sweeper-schedule';

/** Refetch period while the route list is focused. */
export const BOARD_REFRESH_MS = 60_000;

/** The district chosen in this app session (plan Q2: "remembers the last choice for the session"). */
let sessionDistrictId: string | null = null;

/**
 * The last board loaded from the server in this app session (memory only). Reads never come from
 * the Firestore cache (AC-17), so the check-in screen falls back to this when the server cannot be
 * reached, and an offline capture can still be kept on the phone (AC-26).
 */
let lastBoard: BoardData | null = null;

/** The uid the district and board above were loaded for (null when signed out). */
let sessionUid: string | null = null;

/** Forgets the remembered district and the last loaded board (routes, assignments, cleaners' names). */
export function clearSweeperSession(): void {
  sessionDistrictId = null;
  lastBoard = null;
}

/**
 * Called by `AuthProvider` on every session change, before the new session is rendered: the
 * remembered district and board belong to one account, so they are forgotten on sign-out (`null`)
 * and whenever a different uid signs in.
 */
export function setSweeperSessionUser(uid: string | null): void {
  if (uid !== null && uid === sessionUid) return;
  sessionUid = uid;
  clearSweeperSession();
}

export type BoardData = {
  districts: District[];
  districtId: string | null;
  routes: SweeperRoute[];
  /** Active assignments of the loaded routes only. */
  assignments: Assignment[];
  cleaners: Record<string, Cleaner>;
};

export type SweeperBoard = BoardData & {
  /** `loading` until the first load ends; `error` when it failed and nothing is loaded. */
  status: 'loading' | 'ready' | 'error';
  /** A later refresh failed; the last loaded data is still shown. */
  refreshFailed: boolean;
  /** A pull-to-refresh is running. */
  refreshing: boolean;
  refresh(): Promise<void>;
  selectDistrict(id: string): void;
};

const EMPTY: BoardData = { districts: [], districtId: null, routes: [], assignments: [], cleaners: {} };

/** The cleaner IDs named by live assignments of `routes` (what `getCleaners` is asked for). */
export function cleanerIdsFor(routes: readonly SweeperRoute[], assignments: readonly Assignment[], now: Date): string[] {
  const ids = new Set<string>();
  for (const route of routes) for (const a of liveAssignments(route.id, assignments, now)) ids.add(a.cleanerId);
  return [...ids].sort();
}

async function loadBoard(wanted: string | null): Promise<BoardData> {
  const districts = await sweeperService.listDistricts();
  const districtId = districts.some((d) => d.id === wanted) ? wanted : (districts[0]?.id ?? null);
  if (!districtId) return { ...EMPTY, districts };
  const [routes, active] = await Promise.all([sweeperService.listRoutes(districtId), sweeperService.listActiveAssignments()]);
  const routeIds = new Set(routes.map((r) => r.id));
  const assignments = active.filter((a) => routeIds.has(a.routeId));
  const ids = cleanerIdsFor(routes, assignments, new Date());
  const list = ids.length > 0 ? await sweeperService.getCleaners(ids) : [];
  return { districts, districtId, routes, assignments, cleaners: Object.fromEntries(list.map((c) => [c.id, c])) };
}

export function useSweeperBoard(): SweeperBoard {
  const [data, setData] = useState<BoardData>(EMPTY);
  const [status, setStatus] = useState<SweeperBoard['status']>('loading');
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);
  const seq = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async (wanted: string | null) => {
    const run = ++seq.current;
    try {
      const next = await loadBoard(wanted);
      if (!alive.current || run !== seq.current) return;
      if (next.districtId) sessionDistrictId = next.districtId;
      lastBoard = next;
      loaded.current = true;
      setData(next);
      setStatus('ready');
      setRefreshFailed(false);
    } catch {
      if (!alive.current || run !== seq.current) return;
      if (loaded.current) setRefreshFailed(true);
      else setStatus('error');
    }
  }, []);

  // Focus: load now, then every 60 s until the screen loses focus.
  useFocusEffect(
    useCallback(() => {
      void load(sessionDistrictId);
      const id = setInterval(() => void load(sessionDistrictId), BOARD_REFRESH_MS);
      return () => clearInterval(id);
    }, [load]),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    if (!loaded.current) setStatus('loading');
    try {
      await load(sessionDistrictId);
    } finally {
      if (alive.current) setRefreshing(false);
    }
  }, [load]);

  const selectDistrict = useCallback(
    (id: string) => {
      sessionDistrictId = id;
      setData((d) => ({ ...d, districtId: id }));
      void load(id);
    },
    [load],
  );

  return { ...data, status, refreshFailed, refreshing, refresh, selectDistrict };
}

export type SweeperRouteData = {
  status: 'loading' | 'ready' | 'not-found' | 'error';
  route: SweeperRoute | null;
  /** The route's active assignments. */
  assignments: Assignment[];
  cleaners: Record<string, Cleaner>;
  retry(): void;
};

/** One route with its live assignments and their cleaners (the check-in screen). The session district is searched first. */
export function useSweeperRoute(routeId: string | undefined): SweeperRouteData {
  const [state, setState] = useState<Omit<SweeperRouteData, 'retry'>>({ status: 'loading', route: null, assignments: [], cleaners: {} });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!routeId) return null;
      const districts = await sweeperService.listDistricts();
      const order = [...districts].sort((a, b) => Number(b.id === sessionDistrictId) - Number(a.id === sessionDistrictId));
      for (const d of order) {
        const route = (await sweeperService.listRoutes(d.id)).find((r) => r.id === routeId);
        if (route) return route;
      }
      return null;
    })()
      .then(async (route) => {
        if (cancelled) return;
        if (!route) {
          setState({ status: 'not-found', route: null, assignments: [], cleaners: {} });
          return;
        }
        const assignments = (await sweeperService.listActiveAssignments()).filter((a) => a.routeId === route.id);
        const ids = cleanerIdsFor([route], assignments, new Date());
        const list = ids.length > 0 ? await sweeperService.getCleaners(ids) : [];
        if (!cancelled) {
          setState({ status: 'ready', route, assignments, cleaners: Object.fromEntries(list.map((c) => [c.id, c])) });
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // A refusal (permission-denied, unauthenticated) is the server's decision: never show cached data.
        if (!isConnectionError(error)) {
          setState({ status: 'error', route: null, assignments: [], cleaners: {} });
          return;
        }
        // Offline: use the route as the list last loaded it, if it did.
        const board = lastBoard;
        const cached = board?.routes.find((r) => r.id === routeId);
        setState((s) => {
          if (s.route) return { ...s, status: 'ready' };
          if (!board || !cached) return { ...s, status: 'error' };
          return { status: 'ready', route: cached, assignments: board.assignments.filter((a) => a.routeId === cached.id), cleaners: board.cleaners };
        });
      });
    return () => {
      cancelled = true;
    };
  }, [routeId, attempt]);

  const retry = useCallback(() => {
    setState((s) => ({ ...s, status: 'loading' }));
    setAttempt((n) => n + 1);
  }, []);
  return { ...state, retry };
}
