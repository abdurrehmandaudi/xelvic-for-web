import type { QueryClient } from "@tanstack/react-query";
import { alertsService } from "@/services/alerts.service";
import { chatService } from "@/services/chat.service";
import { socialService } from "@/services/social.service";
import type { Alert, AlertFlags, AlertsPageData } from "@/types/api";
import type { SocketFrame } from "@/providers/SocketProvider";

/**
 * The alerts list, and every way a frame or a press changes it.
 *
 * The list itself is one react-query entry (`ALERTS_KEY`); everything in this
 * file is a write to that entry, kept together so the list, the count and the
 * row above the page cannot disagree. The hook that subscribes to the socket
 * and reads the entry is `hooks/useAlerts.ts`.
 */

export const ALERTS_KEY = ["alerts"] as const;

function frameData(frame: SocketFrame): Record<string, unknown> {
  return frame.data && typeof frame.data === "object" ? (frame.data as Record<string, unknown>) : {};
}

/**
 * One alert off the wire, in the shape the row is drawn from.
 *
 * Exported because the in-app banner and the background tab's system
 * notification read the same `alert.new` frame this list reads, and a frame
 * parsed two ways is two drawings of one row that can disagree.
 */
export function normaliseAlert(raw: unknown): Alert | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<Alert> & { id?: unknown; kind?: unknown };
  if (!row.id || !row.kind) return null;
  return {
    id: String(row.id),
    kind: String(row.kind),
    about: row.about ? String(row.about) : "you",
    body: row.body ? String(row.body) : "",
    at: row.at ? String(row.at) : null,
    read: row.read === true,
    rung: typeof row.rung === "number" ? row.rung : null,
    kept: typeof row.kept === "boolean" ? row.kept : null,
    actor: row.actor ?? null,
    target: row.target ?? null,
    preview: row.preview ?? null,
    // The shelf's own link, carried through untouched. A frame can name a route
    // the list row then opens; dropping it here is how a `studio` alert would
    // arrive live with nowhere to go.
    route: typeof row.route === "string" ? row.route : "",
    request_id: typeof row.request_id === "string" ? row.request_id : "",
    group: row.group ?? null,
  };
}

export function applyAlertFrame(queryClient: QueryClient, frame: SocketFrame) {
  const current = queryClient.getQueryData<AlertsPageData>(ALERTS_KEY);
  if (!current) return;
  const data = frameData(frame);

  if (frame.event === "alert.read") {
    const unread = typeof data.unread === "number" ? data.unread : null;
    if (unread == null) return;
    queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, {
      ...current,
      unread,
      results: current.results.map((row) => (row.read ? row : { ...row, read: true })),
    });
    return;
  }

  if (frame.event !== "alert.new") return;
  const fresh = normaliseAlert(data.alert);
  if (!fresh) return;
  if (current.results.some((row) => row.id === fresh.id)) return;
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, {
    ...current,
    results: [fresh, ...current.results],
    unread: current.unread + 1,
  });
}

export async function markAlertsRead(queryClient: QueryClient) {
  const current = queryClient.getQueryData<AlertsPageData>(ALERTS_KEY);
  if (!current || current.unread <= 0) return;
  const was = current;
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, {
    ...current,
    unread: 0,
    results: current.results.map((row) => (row.read ? row : { ...row, read: true })),
  });
  try {
    const answer = await alertsService.markRead();
    const unread = typeof answer?.unread === "number" ? answer.unread : 0;
    queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) =>
      data ? { ...data, unread } : data,
    );
  } catch {
    queryClient.setQueryData(ALERTS_KEY, was);
  }
}

export async function setAlertFlags(queryClient: QueryClient, flags: AlertFlags) {
  const answer = await alertsService.setFlags(flags);
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) =>
    data
      ? {
          ...data,
          pinned: answer.pinned === true,
          muted: answer.muted === true,
        }
      : data,
  );
  return answer;
}

export function alertKeptBack(queryClient: QueryClient, id: string) {
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) =>
    data
      ? {
          ...data,
          results: data.results.map((row) =>
            row.id === id ? { ...row, kept: true } : row,
          ),
        }
      : data,
  );
}

export function alertAnswered(queryClient: QueryClient, id: string) {
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data) return data;
    const found = data.results.find((row) => row.id === id);
    if (!found) return data;
    return {
      ...data,
      unread: !found.read && data.unread > 0 ? data.unread - 1 : data.unread,
      results: data.results.filter((row) => row.id !== id),
    };
  });
}

export async function answerAlertKeep(queryClient: QueryClient, alert: Alert, keep: boolean) {
  const who = alert.actor;
  if (!who) return null;
  await socialService.answerRequest(who.id, keep);
  alertAnswered(queryClient, alert.id);
  return {
    line: keep ? `Following ${who.name || who.username}.` : "Not now. They are not told.",
    bad: false,
  };
}

export async function answerAlertGroup(queryClient: QueryClient, alert: Alert, approve: boolean) {
  const requestId = alert.request_id ?? "";
  if (!requestId) return null;
  await chatService.answerGroupInvite(requestId, approve);
  alertAnswered(queryClient, alert.id);
  const title = alert.group?.title?.trim() || "a group";
  return {
    line: approve ? `You joined ${title}.` : "Declined the group invite.",
    bad: false,
  };
}

export function alertTakenOut(queryClient: QueryClient, id: string): number | null {
  let at: number | null = null;
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data) return data;
    const index = data.results.findIndex((row) => row.id === id);
    if (index < 0) return data;
    at = index;
    const row = data.results[index];
    return {
      ...data,
      unread: !row.read && data.unread > 0 ? data.unread - 1 : data.unread,
      results: data.results.filter((row) => row.id !== id),
    };
  });
  return at;
}

export function alertPutBack(queryClient: QueryClient, alert: Alert, at: number) {
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data || data.results.some((row) => row.id === alert.id)) return data;
    const results = [...data.results];
    results.splice(Math.max(0, Math.min(at, results.length)), 0, alert);
    return {
      ...data,
      unread: alert.read ? data.unread : data.unread + 1,
      results,
    };
  });
}

export function alertTakeMany(
  queryClient: QueryClient,
  ids: string[],
): { row: Alert; at: number }[] {
  const wanted = new Set(ids);
  let taken: { row: Alert; at: number }[] = [];
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data) return data;
    taken = data.results
      .map((row, at) => ({ row, at }))
      .filter((entry) => wanted.has(entry.row.id));
    if (!taken.length) return data;
    const unread = taken.filter((entry) => !entry.row.read).length;
    return {
      ...data,
      unread: Math.max(0, data.unread - unread),
      results: data.results.filter((row) => !wanted.has(row.id)),
    };
  });
  return taken;
}

export function alertPutManyBack(
  queryClient: QueryClient,
  taken: { row: Alert; at: number }[],
) {
  if (!taken.length) return;
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data) return data;
    const here = new Set(data.results.map((row) => row.id));
    const missing = [...taken]
      .filter((entry) => !here.has(entry.row.id))
      .sort((a, b) => a.at - b.at);
    if (!missing.length) return data;
    const results = [...data.results];
    for (const entry of missing) {
      results.splice(Math.max(0, Math.min(entry.at, results.length)), 0, entry.row);
    }
    return {
      ...data,
      unread: data.unread + missing.filter((entry) => !entry.row.read).length,
      results,
    };
  });
}

export function alertTookAll(queryClient: QueryClient): Alert[] {
  let before: Alert[] = [];
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data) return data;
    before = data.results;
    return { ...data, unread: 0, results: [] };
  });
  return before;
}

export function alertPutAllBack(queryClient: QueryClient, before: Alert[]) {
  if (!before.length) return;
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data) return data;
    const here = new Set(data.results.map((row) => row.id));
    const missing = before.filter((row) => !here.has(row.id));
    if (!missing.length) return data;
    return {
      ...data,
      unread: data.unread + missing.filter((row) => !row.read).length,
      results: [...data.results, ...missing],
    };
  });
}

export async function removeAlertOnServer(queryClient: QueryClient, id: string) {
  const answer = await alertsService.remove(id);
  const left = typeof answer.unread === "number" ? answer.unread : null;
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data) return data;
    if (data.results.some((row) => row.id === id)) return data;
    return left === null ? data : { ...data, unread: left };
  });
}

export async function clearAlertsOnServer(queryClient: QueryClient) {
  const answer = await alertsService.clear();
  const left = typeof answer.unread === "number" ? answer.unread : 0;
  queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (data) => {
    if (!data || data.results.length) return data;
    return { ...data, unread: left };
  });
}

