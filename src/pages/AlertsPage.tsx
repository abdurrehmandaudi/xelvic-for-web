import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  AtSign,
  BadgeCheck,
  Bell,
  Check,
  Circle,
  CloudOff,
  Compass,
  Forward,
  Gift,
  Handshake,
  Heart,
  ListChecks,
  Megaphone,
  MessageCircle,
  MonitorSmartphone,
  MoreVertical,
  PhoneMissed,
  PlayCircle,
  PlusCircle,
  Quote,
  Radio,
  RefreshCw,
  Sparkles,
  StickyNote,
  Store,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Blank } from "@/components/ui/Blank";
import { Spinner } from "@/components/ui/Button";
import { PageHeader } from "@/components/layout/Page";
import { ConfirmDialog } from "@/components/overlays/Modal";
import { cn } from "@/utils/cn";
import { AuthedImage } from "@/components/media/Media";
import { CommentsModal } from "@/features/drops/CommentsModal";
import { stamp } from "@/features/convo/model";
import {
  alertMarkLabel,
  alertOpenLabel,
  alertPath,
  alertQuote,
  alertSelfSpoken,
  alertTail,
  alertWho,
  dayMark,
} from "@/features/alerts/model";
import {
  ALERTS_KEY,
  alertKeptBack,
  alertPutAllBack,
  alertPutBack,
  alertPutManyBack,
  alertTakeMany,
  alertTakenOut,
  alertTookAll,
  answerAlertGroup,
  answerAlertKeep,
  clearAlertsOnServer,
  markAlertsRead,
  removeAlertOnServer,
} from "@/store/alerts";
import { useAlerts } from "@/hooks/useAlerts";
import { apiPathFrom } from "@/config/urls";
import { dropsService } from "@/services/drops.service";
import { errorMessage } from "@/utils/errors";
import { useToast } from "@/hooks/useToast";
import { alertsService } from "@/services/alerts.service";
import { socialService } from "@/services/social.service";
import type { Alert, AlertsPageData, Drop } from "@/types/api";
import { tr } from "@/i18n/live";

function KindGlyph({
  alert,
  className,
  strokeWidth = 2,
}: {
  alert: Alert;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon =
    alert.kind === "like"
      ? Heart
      : alert.kind === "respond"
        ? MessageCircle
        : alert.kind === "note"
          ? StickyNote
          : alert.kind === "share"
            ? Forward
            : alert.kind === "repost"
              ? RefreshCw
              : alert.kind === "quote"
                ? Quote
                : alert.kind === "face"
                  ? Sparkles
                  : alert.kind === "mention"
                    ? AtSign
                    : alert.kind === "keep"
                      ? alert.kept
                        ? Check
                        : UserPlus
                      : alert.kind === "keep_request"
                        ? UserPlus
                        : alert.kind === "group_add_request"
                          ? Users
                          : alert.kind === "call"
                            ? PhoneMissed
                            : alert.kind === "live"
                              ? Radio
                              : alert.kind === "post"
                                ? PlusCircle
                                : alert.kind === "verify"
                                  ? BadgeCheck
                                  : alert.kind === "login"
                                    ? MonitorSmartphone
                                    : alert.kind === "staff"
                                      ? Megaphone
                                      : alert.kind === "friend_moment"
                                        ? Circle
                                        : alert.kind === "studio"
                                          ? Store
                                          : alert.kind === "gift"
                                            ? Gift
                                            : alert.kind === "achievement"
                                              ? Trophy
                                              : alert.kind === "onboarding"
                                                ? Compass
                                                : alert.kind.startsWith("deal_")
                                                  ? Handshake
                                                  : Bell;
  return (
    <Icon
      className={cn("shrink-0", className)}
      strokeWidth={strokeWidth}
      aria-hidden
    />
  );
}

const HAIRLINE =
  "border-[color-mix(in_srgb,var(--line)_55%,transparent)]";

const RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

function TryAgain({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "mt-4 inline-flex min-h-11 select-none items-center justify-center rounded-control border border-line bg-card px-[1.1rem] font-bold tracking-[-0.01em] text-ink transition-[transform,background-color,border-color] duration-[160ms] ease-out-soft hover:border-accent-30 hover:bg-accent-5 active:scale-[0.98]",
        RING,
      )}
    >
      {tr("Try again")}
    </button>
  );
}

function SwipeCard({
  onDelete,
  onLongPress,
  disabled = false,
  children,
}: {
  onDelete: () => void;
  onLongPress: (anchor: HTMLElement | null) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [offset, setOffset] = useState(0);
  const shell = useRef<HTMLDivElement | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const hold = useRef(0);
  const quiet = useRef(0);

  useEffect(() => {
    return () => window.clearTimeout(hold.current);
  }, []);

  useEffect(() => {
    if (!disabled) return;
    window.clearTimeout(hold.current);
    start.current = null;
    setOffset(0);
  }, [disabled]);

  function begin(x: number, y: number) {
    start.current = { x, y };
    window.clearTimeout(hold.current);
    hold.current = window.setTimeout(() => {
      quiet.current = Date.now() + 450;
      onLongPress(shell.current);
    }, 520);
  }

  function move(x: number, y: number) {
    const origin = start.current;
    if (!origin) return;
    const dx = x - origin.x;
    const dy = y - origin.y;
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      window.clearTimeout(hold.current);
      start.current = null;
      setOffset(0);
      return;
    }
    if (Math.abs(dx) > 6) window.clearTimeout(hold.current);
    setOffset(Math.max(-120, Math.min(80, dx)));
  }

  function end() {
    window.clearTimeout(hold.current);
    start.current = null;
    if (offset <= -96) {
      setOffset(-120);
      window.setTimeout(() => {
        setOffset(0);
        onDelete();
      }, 150);
      return;
    }
    setOffset(0);
  }

  return (
    <div ref={shell} className="relative overflow-hidden">
      {!disabled ? (
        <div
          className="absolute inset-0 flex items-center justify-end pr-4 text-[var(--bad)]"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bad) 12%, transparent)",
            opacity: offset === 0 ? 0 : 1,
            transition: "opacity 140ms ease",
          }}
          aria-hidden
        >
          <Trash2 className="size-5" />
        </div>
      ) : null}
      <div
        className="relative touch-pan-y"
        style={{
          transform: `translateX(${offset}px)`,
          transition: offset === 0 ? "transform 160ms ease" : undefined,
        }}
        onPointerDown={
          disabled
            ? undefined
            : (event) => {
                if (event.button !== 0) return;
                begin(event.clientX, event.clientY);
              }
        }
        onPointerMove={
          disabled ? undefined : (event) => move(event.clientX, event.clientY)
        }
        onPointerUp={disabled ? undefined : end}
        onPointerCancel={disabled ? undefined : end}
        onPointerLeave={
          disabled
            ? undefined
            : () => {
                if (start.current) end();
              }
        }
        onClickCapture={(event) => {
          if (Date.now() < quiet.current) {
            event.stopPropagation();
            event.preventDefault();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function AlertsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const alerts = useAlerts();
  const marked = useRef(false);
  const fresh = useRef<Set<string>>(new Set());
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [commentsFor, setCommentsFor] = useState<Drop | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [freshCount, setFreshCount] = useState(0);
  const [more, setMore] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [menu, setMenu] = useState<{
    alert: Alert;
    left: number;
    top: number;
  } | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  useEffect(() => {
    const found = alerts.data?.results;
    if (!Array.isArray(found) || marked.current) return;
    marked.current = true;
    let count = 0;
    for (const row of found) {
      if (!row.read) {
        fresh.current.add(row.id);
        count += 1;
      }
    }
    setFreshCount(count);
    void markAlertsRead(queryClient);
  }, [alerts.data, queryClient]);

  function say(
    title: string,
    tone: "success" | "error" | "info" = "success",
    description?: string,
  ) {
    toast({ title, description, tone });
  }

  function openAlert(alert: Alert) {
    const href = alertPath(alert);
    if (href) navigate(href);
  }

  async function keepBack(alert: Alert) {
    const who = alert.actor;
    if (!who || busy) return;
    setBusy(alert.id);
    try {
      const answer = await socialService.follow<{
        relation?: { following?: boolean };
      }>(who.id);
      if (answer.relation?.following === true) {
        alertKeptBack(queryClient, alert.id);
        say(`Following ${who.name || who.username}.`);
      } else {
        say(`Asked to follow ${who.name || who.username}.`, "info");
      }
      void queryClient.invalidateQueries({
        queryKey: ["profile", who.username],
      });
    } catch (error) {
      say("Could not follow them", "error", errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function answerKeep(alert: Alert, keep: boolean) {
    if (busy) return;
    setBusy(alert.id);
    try {
      const said =
        alert.kind === "group_add_request"
          ? await answerAlertGroup(queryClient, alert, keep)
          : await answerAlertKeep(queryClient, alert, keep);
      if (said) say(said.line);
      void queryClient.invalidateQueries({ queryKey: ["threads"] });
      void queryClient.invalidateQueries({ queryKey: ["requests-count"] });
    } catch (error) {
      say("That did not answer", "error", errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function markDoor(alert: Alert) {
    if (alert.kind === "keep") {
      await keepBack(alert);
      return;
    }
    if (alert.kind !== "respond" && alert.kind !== "note") return;
    const target = alert.target;
    if (!target || (target.kind !== "drop" && target.kind !== "vibe")) return;
    setBusy(alert.id);
    try {
      const answer = await dropsService.detail<{ drop?: Drop; vibe?: Drop }>(
        target.kind === "vibe" ? "drops/vibes" : "drops",
        target.id,
      );
      const one = answer.drop ?? answer.vibe;
      if (!one) throw new Error("That is not there any more.");
      setCommentsFor(one);
      setNotesOpen(alert.kind === "note");
    } catch (error) {
      say("That is not there any more.", "error", errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function removeAlert(alert: Alert) {
    const at = alertTakenOut(queryClient, alert.id);
    if (at === null) return;
    toast({
      title: tr("Notification removed."),
      action: {
        label: "Undo",
        onAction: () => alertPutBack(queryClient, alert, at),
      },
    });
    try {
      await removeAlertOnServer(queryClient, alert.id);
    } catch {
      alertPutBack(queryClient, alert, at);
      toast({ title: tr("Nothing took. Try again."), tone: "error" });
    }
  }

  async function clearAll() {
    if (clearing) return;
    setClearing(true);
    const before = alertTookAll(queryClient);
    toast({
      title: tr("Notifications cleared."),
      action: {
        label: "Undo",
        onAction: () => alertPutAllBack(queryClient, before),
      },
    });
    try {
      await clearAlertsOnServer(queryClient);
    } catch {
      alertPutAllBack(queryClient, before);
      toast({ title: tr("Nothing took. Try again."), tone: "error" });
    } finally {
      setClearing(false);
      setClearOpen(false);
    }
  }

  function openMenu(alert: Alert, anchor: HTMLElement | null) {
    const box = anchor?.getBoundingClientRect();
    const width = 176;
    const height = 92;
    const left = box
      ? Math.min(Math.max(8, box.right - width), window.innerWidth - width - 8)
      : window.innerWidth / 2 - width / 2;
    const under = box ? box.bottom + 6 : 120;
    const top =
      under + height > window.innerHeight
        ? Math.max(8, (box?.top ?? 260) - height - 6)
        : under;
    setMenu({ alert, left, top });
  }

  function startSelect(alert?: Alert) {
    setSelecting(true);
    setPicked(new Set(alert ? [alert.id] : []));
    setMenu(null);
  }

  function leaveSelect() {
    setSelecting(false);
    setPicked(new Set());
  }

  function togglePick(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    const all = alerts.data?.results ?? [];
    setPicked((current) =>
      current.size === all.length
        ? new Set()
        : new Set(all.map((row) => row.id)),
    );
  }

  async function deletePicked() {
    if (bulkBusy) return;
    const ids = [...picked];
    if (!ids.length) return;
    setBulkBusy(true);
    const taken = alertTakeMany(queryClient, ids);
    toast({
      title: taken.length === 1 ? "Notification removed." : `${taken.length} removed.`,
      action: {
        label: "Undo",
        onAction: () => alertPutManyBack(queryClient, taken),
      },
    });
    let failed = 0;
    const lost: { row: Alert; at: number }[] = [];
    for (const entry of taken) {
      try {
        await removeAlertOnServer(queryClient, entry.row.id);
      } catch {
        failed += 1;
        lost.push(entry);
      }
    }
    if (lost.length) {
      alertPutManyBack(queryClient, lost);
      toast({
        title:
          failed === 1
            ? "One could not be removed"
            : `${failed} could not be removed`,
        tone: "error",
      });
    }
    setBulkBusy(false);
    if (!lost.length) leaveSelect();
    else setPicked(new Set(lost.map((entry) => entry.row.id)));
  }

  async function loadMore() {
    const next = apiPathFrom(alerts.data?.next);
    if (!next || more) return;
    setMore(true);
    try {
      const page = await alertsService.page(next);
      const older = Array.isArray(page.results) ? page.results : [];
      queryClient.setQueryData<AlertsPageData>(ALERTS_KEY, (current) =>
        current
          ? {
              ...current,
              next: page.next,
              unread: page.unread ?? current.unread,
              pinned: page.pinned ?? current.pinned,
              muted: page.muted ?? current.muted,
              results: [
                ...current.results,
                ...older.filter(
                  (row) => !current.results.some((old) => old.id === row.id),
                ),
              ],
            }
          : page,
      );
    } catch (error) {
      say("Could not load more", "error", errorMessage(error));
    } finally {
      setMore(false);
    }
  }

  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  const sentinel = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !alerts.data?.next) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting))
          void loadMoreRef.current();
      },
      { rootMargin: "1400px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [alerts.data?.next]);

  const rows = Array.isArray(alerts.data?.results) ? alerts.data.results : [];
  const days: { label: string; rows: Alert[] }[] = [];
  let above: string | null | undefined;
  for (const row of rows) {
    const label = dayMark(row.at, above);
    above = row.at;
    if (label) days.push({ label, rows: [] });
    if (!days.length) days.push({ label: "", rows: [] });
    days[days.length - 1].rows.push(row);
  }

  return (
    <div className="min-h-dvh pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-24">
      <PageHeader
        title={tr("Notifications")}
        back
        width="w-full"
        actions={
          selecting ? (
            <>
              <button
                type="button"
                onClick={leaveSelect}
                className="rounded-full px-3 py-2 text-[14px] font-medium text-dim transition-colors hover:text-ink"
              >
                {tr("Cancel")}
              </button>
              <button
                type="button"
                disabled={!picked.size || bulkBusy}
                onClick={() => void deletePicked()}
                className="rounded-full px-3 py-2 text-[14px] font-semibold text-[var(--bad)] transition-colors hover:bg-[color-mix(in_srgb,var(--bad)_8%,transparent)] disabled:opacity-45"
              >
                {bulkBusy ? (
                  <Spinner className="size-4" />
                ) : picked.size ? (
                  `Delete ${picked.size}`
                ) : (
                  "Delete"
                )}
              </button>
            </>
          ) : rows.length ? (
            <button
              type="button"
              onClick={() => setClearOpen(true)}
              className="rounded-full px-3 py-2 text-[14px] font-semibold text-accent transition-colors hover:bg-[var(--accent-soft)]"
            >
              {tr("Clear all")}
            </button>
          ) : freshCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-2.5 py-1 text-[11.5px] font-bold tabular-nums text-accent">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              {freshCount} {tr("new")}
            </span>
          ) : null
        }
      />
      <div className="mx-auto w-full max-w-[912px] px-4 pb-7 pt-1">
        {selecting && rows.length ? (
          <div className="flex items-center justify-between pb-1 pt-3">
            <span className="text-[12px] tabular-nums text-dim">
              {picked.size} {tr("selected")}
            </span>
            <button
              type="button"
              onClick={toggleAll}
              className="text-[12px] font-semibold text-accent transition-opacity hover:opacity-80"
            >
              {picked.size === rows.length ? "Clear selection" : "Select all"}
            </button>
          </div>
        ) : null}
        {alerts.isLoading ? (
          <div aria-hidden>
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className={cn("flex items-start gap-3 border-b py-3 pl-3", HAIRLINE)}
              >
                <div className="size-10 shrink-0 rounded-full bg-[color-mix(in_srgb,var(--ink)_7%,transparent)]" />
                <div className="min-w-0 flex-1 space-y-2 pt-1">
                  <div className="h-3 w-3/5 rounded-full bg-[color-mix(in_srgb,var(--ink)_7%,transparent)]" />
                  <div className="h-2.5 w-2/5 rounded-full bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]" />
                </div>
                <div className="h-14 w-11 shrink-0 rounded-[6px] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)]" />
                <div className="h-2.5 w-7 shrink-0 rounded-full bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]" />
              </div>
            ))}
          </div>
        ) : alerts.isError && !rows.length ? (
          <Blank
            top=""
            icon={<CloudOff className="size-[46px]" />}
            title={tr("Could not load")}
            line={errorMessage(alerts.error)}
            action={<TryAgain onClick={() => void alerts.refetch()} />}
          />
        ) : !rows.length ? (
          <Blank
            top=""
            icon={<Bell className="size-[46px]" />}
            title={tr("Nothing yet")}
            line="When somebody feels a drop, responds to one, names you or keeps you, it lands here."
          />
        ) : (
          <div>
            {days.map((day, index) => (
              <section
                key={`${day.label}-${index}`}
                className="lg:grid lg:grid-cols-[104px_minmax(0,1fr)] lg:gap-8"
              >
                {day.label ? (
                  <h2 className="flex items-center gap-2 pb-2 pt-5 text-[12px] text-dim lg:sticky lg:top-[68px] lg:z-10 lg:block lg:self-start lg:pt-6 lg:text-right">
                    <span className="lg:block lg:text-[12.5px] lg:font-semibold lg:text-ink">
                      {day.label}
                    </span>
                    <span className="h-px flex-1 bg-line lg:hidden" aria-hidden />
                  </h2>
                ) : null}
                <div>
                  {day.rows.map((row) => (
                    <SwipeCard
                      key={row.id}
                      disabled={selecting}
                      onDelete={() => void removeAlert(row)}
                      onLongPress={(anchor) => openMenu(row, anchor)}
                    >
                      <AlertBubble
                        alert={row}
                        unseen={!row.read || fresh.current.has(row.id)}
                        covered={
                          row.preview?.sensitive === true && !opened.has(row.id)
                        }
                        busy={busy === row.id}
                        selecting={selecting}
                        picked={picked.has(row.id)}
                        onPick={() => togglePick(row.id)}
                        onMore={(anchor) => openMenu(row, anchor)}
                        onOpen={() => openAlert(row)}
                        onMark={() => void markDoor(row)}
                        onAnswer={(keep) => void answerKeep(row, keep)}
                        onOpenPerson={(username) =>
                          navigate(`/profile/${encodeURIComponent(username)}`)
                        }
                        onOpenCover={() =>
                          setOpened((current) => new Set(current).add(row.id))
                        }
                      />
                    </SwipeCard>
                  ))}
                </div>
              </section>
            ))}
            {alerts.data?.next ? (
              <div ref={sentinel} className="flex justify-center py-4">
                {more ? <Spinner className="size-5 text-accent" /> : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
      {commentsFor ? (
        <CommentsModal
          drop={commentsFor}
          open
          notes={notesOpen}
          onClose={() => {
            setCommentsFor(null);
            setNotesOpen(false);
          }}
          onCommented={() =>
            void queryClient.invalidateQueries({
              queryKey: ["drop", commentsFor.id],
            })
          }
        />
      ) : null}
      <ConfirmDialog
        open={clearOpen}
        onClose={() => {
          if (!clearing) setClearOpen(false);
        }}
        onConfirm={() => void clearAll()}
        title={tr("Clear all notifications?")}
        body="This removes every notification from your list."
        confirmLabel="Clear all"
        destructive
        loading={clearing}
        icon={<Trash2 className="size-4" />}
      />
      {menu ? (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setMenu(null)}
          onContextMenu={(event) => {
            event.preventDefault();
            setMenu(null);
          }}
        >
          <div
            role="menu"
            aria-label={tr("Notification actions")}
            className="absolute overflow-hidden rounded-[12px] border border-line bg-card p-1 shadow-[0_10px_30px_rgba(17,17,26,0.16)]"
            style={{ left: menu.left, top: menu.top, width: 176 }}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13.5px] font-medium text-ink transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_6%,transparent)]"
              onClick={() => startSelect(menu.alert)}
            >
              <ListChecks className="size-4 text-dim" aria-hidden />
              {tr("Select")}
            </button>
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13.5px] font-medium text-[var(--bad)] transition-colors hover:bg-[color-mix(in_srgb,var(--bad)_8%,transparent)]"
              onClick={() => {
                const one = menu.alert;
                setMenu(null);
                void removeAlert(one);
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              {tr("Delete")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AlertBubble({
  alert,
  unseen,
  covered,
  busy,
  selecting,
  picked,
  onPick,
  onMore,
  onOpen,
  onMark,
  onAnswer,
  onOpenPerson,
  onOpenCover,
}: {
  alert: Alert;
  unseen: boolean;
  covered: boolean;
  busy: boolean;
  selecting: boolean;
  picked: boolean;
  onPick: () => void;
  onMore: (anchor: HTMLElement) => void;
  onOpen: () => void;
  onMark: () => void;
  onAnswer: (keep: boolean) => void;
  onOpenPerson: (username: string) => void;
  onOpenCover: () => void;
}) {
  const selfSpoken = alertSelfSpoken(alert);
  const quote = alertQuote(alert);
  const caption = covered ? "" : (alert.preview?.caption ?? "").trim();
  const preview = alert.preview?.thumb ? alert.preview : null;
  const subjectIsPost =
    alert.target?.kind === "drop" || alert.target?.kind === "vibe";
  const hasMark =
    alert.kind === "keep"
      ? alert.kept !== true
      : alert.kind === "respond" || alert.kind === "note"
        ? subjectIsPost
        : false;
  const isQuestion =
    alert.kind === "keep_request" || alert.kind === "group_add_request";

  const badge = (
    <span
      className="flex size-5 items-center justify-center rounded-full text-on-accent"
      style={{
        backgroundColor: "var(--accent)",
        border: "2px solid var(--page)",
      }}
    >
      {busy ? (
        <Spinner className="size-3" />
      ) : (
        <KindGlyph alert={alert} className="size-3" strokeWidth={2.4} />
      )}
    </span>
  );

  return (
    <article
      onClick={selecting ? onPick : onOpen}
      className={cn(
        "relative flex cursor-pointer select-none items-center gap-3 border-b bg-transparent py-3 pl-3 pr-1 transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_3%,transparent)]",
        picked && "bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] hover:bg-[color-mix(in_srgb,var(--accent)_9%,transparent)]",
        HAIRLINE,
      )}
    >
      {unseen && !selecting ? (
        <span
          className="absolute left-0 top-3 h-5 w-[2px] rounded-full bg-accent"
          aria-hidden
        />
      ) : null}
      {selecting ? (
        <span
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
            picked
              ? "border-accent bg-accent text-on-accent"
              : "border-line bg-card text-transparent",
          )}
          aria-hidden
        >
          <Check className="size-3" strokeWidth={3} />
        </span>
      ) : null}
      <div className="relative flex size-10 shrink-0 items-center justify-center">
        {selfSpoken ? (
          <span
            className="flex size-10 items-center justify-center rounded-full text-accent"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--accent) 14%, transparent)",
            }}
          >
            <KindGlyph alert={alert} className="size-5" />
          </span>
        ) : (
          <Avatar
            user={
              alert.actor
                ? {
                    name: alert.actor.name,
                    username: alert.actor.username,
                    avatar: alert.actor.avatar ?? null,
                  }
                : null
            }
            name={alertWho(alert)}
            size={40}
          />
        )}
        {!selfSpoken && alert.actor && !selecting ? (
          <button
            type="button"
            className={cn("absolute inset-0 rounded-full", RING)}
            onClick={(event) => {
              event.stopPropagation();
              onOpenPerson(alert.actor!.username);
            }}
            aria-label={alertWho(alert)}
            title={alertWho(alert)}
          />
        ) : null}
        {!selfSpoken ? (
          hasMark && !selecting ? (
            <button
              type="button"
              disabled={busy}
              onClick={(event) => {
                event.stopPropagation();
                onMark();
              }}
              className={cn(
                "absolute -bottom-[3px] -right-[3px] flex size-[26px] items-center justify-center rounded-full transition-transform duration-[160ms] ease-out-soft active:scale-[0.92] disabled:opacity-60",
                RING,
              )}
              aria-label={alertMarkLabel(alert)}
              title={alertMarkLabel(alert)}
            >
              {badge}
            </button>
          ) : (
            <span
              className="pointer-events-none absolute bottom-0 right-0 flex"
              aria-hidden
            >
              {badge}
            </span>
          )
        ) : null}
      </div>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          if (selecting) onPick();
          else onOpen();
        }}
        className={cn("min-w-0 flex-1 rounded-[6px] pt-0.5 text-left", RING)}
      >
        <p className="text-[14px] leading-[1.4] text-ink">
          {selfSpoken ? (
            <span>{alertTail(alert)}</span>
          ) : (
            <>
              {alert.actor ? (
                <span
                  className={cn(
                    "font-semibold",
                    !selecting && "cursor-pointer hover:underline",
                  )}
                  onClick={(event) => {
                    if (selecting) return;
                    event.stopPropagation();
                    onOpenPerson(alert.actor!.username);
                  }}
                >
                  {alertWho(alert)}
                </span>
              ) : (
                <span className="font-semibold">{alertWho(alert)}</span>
              )}
              {alert.actor?.verified ? (
                <BadgeCheck
                  className="ml-1 mr-1 inline size-[13px] -translate-y-px text-accent"
                  aria-label={tr("Verified")}
                />
              ) : (
                " "
              )}
              <span
                className={
                  unseen
                    ? "text-[color-mix(in_srgb,var(--ink)_72%,transparent)]"
                    : "text-dim"
                }
              >
                {alertTail(alert)}
              </span>
            </>
          )}
        </p>
        {quote ? (
          <p className="mt-1 line-clamp-3 text-[13px] leading-[1.45] text-ink">
            {quote}
          </p>
        ) : null}
        {caption ? (
          <p className="mt-0.5 line-clamp-2 text-[12px] leading-[1.45] text-dim">
            {caption}
          </p>
        ) : null}
        {isQuestion && !selecting ? (
          <div
            className="mt-1.5 flex items-center gap-4"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => onAnswer(true)}
              className={cn(
                "inline-flex min-h-8 items-center gap-1.5 text-[12.5px] font-semibold text-accent underline-offset-2 hover:underline disabled:opacity-60",
                RING,
              )}
            >
              {busy ? <Spinner className="size-3" /> : null}
              {alert.kind === "group_add_request" ? "Approve" : "Accept"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onAnswer(false)}
              className={cn(
                "inline-flex min-h-8 items-center text-[12.5px] font-medium text-dim transition-colors hover:text-ink disabled:opacity-60",
                RING,
              )}
            >
              {alert.kind === "group_add_request" ? "Reject" : "Not now"}
            </button>
          </div>
        ) : null}
      </button>

      {preview ? (
        <div className="shrink-0">
          {covered ? (
            <div className="relative h-14 w-11 overflow-hidden rounded-[6px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))] lg:h-[72px] lg:w-14">
              <AuthedImage
                src={preview.thumb}
                alt=""
                className="h-full w-full scale-105 object-cover blur-xl"
              />
              {selecting ? (
                <span className="absolute inset-0 rounded-[6px] bg-black/30" />
              ) : (
                <span
                  className={cn(
                    "absolute inset-0 flex items-center justify-center rounded-[6px] bg-black/30 text-[9px] font-semibold text-white",
                    RING,
                  )}
                  role="button"
                  tabIndex={0}
                  aria-label={tr("Show sensitive preview")}
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenCover();
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      onOpenCover();
                    }
                  }}
                >
                  {tr("Sensitive")}
                </span>
              )}
            </div>
          ) : selecting ? (
            <div className="relative h-14 w-11 overflow-hidden rounded-[6px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))] lg:h-[72px] lg:w-14">
              <AuthedImage
                src={preview.thumb}
                alt=""
                className="h-full w-full object-cover"
              />
              {preview.kind === "video" ? (
                <PlayCircle
                  className="absolute left-1/2 top-1/2 size-[18px] -translate-x-1/2 -translate-y-1/2 text-white drop-shadow lg:size-[22px]"
                  aria-hidden
                />
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpen();
              }}
              className={cn(
                "relative h-14 w-11 overflow-hidden rounded-[6px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))] lg:h-[72px] lg:w-14",
                RING,
              )}
              aria-label={alertOpenLabel(alert)}
              title={alertOpenLabel(alert)}
            >
              <AuthedImage
                src={preview.thumb}
                alt=""
                className="h-full w-full object-cover"
              />
              {preview.kind === "video" ? (
                <PlayCircle
                  className="absolute left-1/2 top-1/2 size-[18px] -translate-x-1/2 -translate-y-1/2 text-white drop-shadow lg:size-[22px]"
                  aria-hidden
                />
              ) : null}
            </button>
          )}
        </div>
      ) : null}

      <span className="w-8 shrink-0 text-right text-[11.5px] tabular-nums text-dim">
        {stamp(alert.at)}
      </span>

      {!selecting ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onMore(event.currentTarget);
          }}
          className={cn(
            "-mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-dim transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_7%,transparent)] hover:text-ink",
            RING,
          )}
          aria-label={tr("Notification actions")}
          title={tr("Notification actions")}
        >
          <MoreVertical className="size-4" aria-hidden />
        </button>
      ) : null}
    </article>
  );
}
