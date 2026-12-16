import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  AtSign,
  BadgeCheck,
  Bell,
  Bookmark,
  Check,
  Circle,
  CloudOff,
  Film,
  Forward,
  Grid3X3,
  Heart,
  Megaphone,
  MessageCircle,
  MonitorSmartphone,
  PhoneMissed,
  PlayCircle,
  PlusCircle,
  Radio,
  Sparkles,
  StickyNote,
  Store,
  Trophy,
  UserPlus,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Blank } from "@/components/ui/Blank";
import { Spinner } from "@/components/ui/Button";
import { PageHeader } from "@/components/layout/Page";
import { cn } from "@/utils/cn";
import { AuthedImage } from "@/components/media/Media";
import { CommentsModal } from "@/features/drops/CommentsModal";
import { inkOn } from "@/features/convo/skin";
import { stamp } from "@/features/convo/model";
import {
  alertMarkLabel,
  alertOpenLabel,
  alertPath,
  alertQuote,
  alertSelfSpoken,
  alertSubject,
  alertTail,
  alertTone,
  alertWho,
  dayMark,
} from "@/features/alerts/model";
import {
  ALERTS_KEY,
  alertKeptBack,
  answerAlertKeep,
  markAlertsRead,
} from "@/store/alerts";
import { useAlerts } from "@/hooks/useAlerts";
import { apiPathFrom } from "@/config/urls";
import { dropsService } from "@/services/drops.service";
import { errorMessage } from "@/utils/errors";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import { alertsService } from "@/services/alerts.service";
import { socialService } from "@/services/social.service";
import type { Alert, AlertsPageData, Drop } from "@/types/api";

function KindGlyph({ alert, className }: { alert: Alert; className?: string }) {
  const Icon =
    alert.kind === "like"
      ? Heart
      : alert.kind === "respond"
        ? MessageCircle
        : alert.kind === "note"
          ? StickyNote
          : alert.kind === "share"
            ? Forward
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
                                    : alert.kind === "achievement"
                                      ? Trophy
                                      : Bell;
  return <Icon className={className} aria-hidden />;
}

function SubjectGlyph({ about }: { about: string }) {
  if (about === "moment")
    return <Sparkles className="size-[9px]" aria-hidden />;
  if (about === "vibe") return <Film className="size-[9px]" aria-hidden />;
  if (about === "memory")
    return <Bookmark className="size-[9px]" aria-hidden />;
  if (about === "drop") return <Grid3X3 className="size-[9px]" aria-hidden />;
  return null;
}

const TILE_W = 58;
const TILE_H = 76;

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
      Try again
    </button>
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

  /**
   * Go where a row points.
   *
   * The table itself lives in `alertPath`, beside the model, because the strip
   * over the page and a background tab's system row ask it the same question —
   * and a second copy here would be a second chance to send one row to two
   * places. A row with no answer there has nowhere to go, and a tap on it does
   * nothing rather than pretending.
   */
  async function openAlert(alert: Alert) {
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
        say(`Keeping ${who.name || who.username}.`);
      } else {
        say(`Asked to keep ${who.name || who.username}.`, "info");
      }
      void queryClient.invalidateQueries({
        queryKey: ["profile", who.username],
      });
    } catch (error) {
      say("Could not keep them", "error", errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function answerKeep(alert: Alert, keep: boolean) {
    if (busy) return;
    setBusy(alert.id);
    try {
      const said = await answerAlertKeep(queryClient, alert, keep);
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

  // The app scrolls for more rather than offering a button — see `_maybeMore`
  // and its four-hundred-point threshold — so the foot of the list is watched
  // and the next page is asked for when it comes close to the eye. A ref to the
  // loader rather than the loader itself, because the observer is rebuilt when
  // the page's `next` changes and not on every render.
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
      // A longer lead than the old 400px: the next page's first byte is the
      // slowest part, and a notifications list that stops at a spinner is a
      // list somebody stops reading.
      { rootMargin: "1400px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [alerts.data?.next]);

  const rows = Array.isArray(alerts.data?.results) ? alerts.data.results : [];
  let above: string | null | undefined;
  const items: (string | Alert)[] = [];
  for (const row of rows) {
    const day = dayMark(row.at, above);
    if (day) items.push(day);
    above = row.at;
    items.push(row);
  }

  return (
    <div className="min-h-dvh pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-24">
      <PageHeader
        title="Notifications"
        back
        width="max-w-full"
        actions={
          freshCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-2.5 py-1 text-[11.5px] font-bold tabular-nums text-accent">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              {freshCount} new
            </span>
          ) : null
        }
      />
      <div className="mx-auto w-full max-w-[760px] px-3 pb-8 pt-1 sm:px-4 md:px-7">
        {alerts.isLoading ? (
          <div aria-hidden>
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex items-center gap-3 border-b border-line px-2 py-3"
              >
                <div className="relative overflow-hidden bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-[''] size-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="relative overflow-hidden bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-[''] h-3 w-3/5 rounded-full" />
                  <div className="relative overflow-hidden bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-[''] h-2.5 w-4/5 rounded-full" />
                </div>
                <div className="relative overflow-hidden bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-[''] h-[76px] w-[58px] rounded-[10px]" />
              </div>
            ))}
          </div>
        ) : alerts.isError ? (
          <Blank
            top=""
            icon={<CloudOff className="size-[46px]" />}
            title="Could not load"
            line={errorMessage(alerts.error)}
            action={<TryAgain onClick={() => void alerts.refetch()} />}
          />
        ) : !rows.length ? (
          <Blank
            top=""
            icon={<Bell className="size-[46px]" />}
            title="Nothing yet"
            line="When somebody feels a drop, responds to one, names you or keeps you, it lands here."
          />
        ) : (
          <div>
            {items.map((item, index) =>
              typeof item === "string" ? (
                <h2
                  key={`day-${index}-${item}`}
                  className="flex items-center gap-2.5 pb-2 pt-4 first:pt-1"
                >
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-dim">
                    {item}
                  </span>
                  <span
                    className="h-px flex-1 bg-[color-mix(in_srgb,var(--line)_70%,transparent)]"
                    aria-hidden
                  />
                </h2>
              ) : (
                <AlertBubble
                  key={item.id}
                  alert={item}
                  unseen={!item.read || fresh.current.has(item.id)}
                  covered={
                    item.preview?.sensitive === true && !opened.has(item.id)
                  }
                  busy={busy === item.id}
                  onOpen={() => void openAlert(item)}
                  onMark={() => void markDoor(item)}
                  onAnswer={(keep) => void answerKeep(item, keep)}
                  onOpenPerson={(username) =>
                    navigate(`/profile/${encodeURIComponent(username)}`)
                  }
                  onOpenCover={() =>
                    setOpened((current) => new Set(current).add(item.id))
                  }
                />
              ),
            )}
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
    </div>
  );
}

function AlertBubble({
  alert,
  unseen,
  covered,
  busy,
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
  onOpen: () => void;
  onMark: () => void;
  onAnswer: (keep: boolean) => void;
  onOpenPerson: (username: string) => void;
  onOpenCover: () => void;
}) {
  const { accentAt } = useTheme();
  const selfSpoken = alertSelfSpoken(alert);
  const quote = alertQuote(alert);
  const caption = covered ? "" : (alert.preview?.caption ?? "").trim();
  const subject = alertSubject(alert.about);
  const preview = alert.preview?.thumb ? alert.preview : null;
  const subjectIsPost =
    alert.target?.kind === "drop" || alert.target?.kind === "vibe";
  const hasMark =
    alert.kind === "keep"
      ? alert.kept !== true
      : (alert.kind === "respond" || alert.kind === "note") && subjectIsPost;

  // An unseen row carries a whisper of the accent laid straight on the page,
  // so the new rows read as the deeper ones without turning each into a card.
  const ground = unseen
    ? "color-mix(in srgb, var(--accent) 6%, var(--page))"
    : "var(--page)";
  // The badge's colour, off the theme's ladder rather than the single accent:
  // this is a mark on a face saying *what* happened, and the phone's `Alert.tone`
  // is the same index. `inkOn` answers which ink is legible on it, the same
  // question `X.inkOn` answers on the phone.
  const tone = accentAt(alertTone(alert));
  const onTone = inkOn(tone);

  return (
    <article
      onClick={onOpen}
      className={cn(
        "group relative flex cursor-pointer items-center border-b border-line px-2 py-3 transition-colors duration-150 last:border-b-0",
        unseen
          ? "bg-[color-mix(in_srgb,var(--accent)_6%,transparent)] hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]"
          : "hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]",
      )}
    >
      {unseen ? (
        <span
          className="pointer-events-none absolute inset-y-2 start-0 w-[3px] rounded-r-full bg-accent"
          aria-hidden
        />
      ) : null}
      <div className="relative flex size-12 shrink-0 items-center justify-center">
        {selfSpoken ? (
          // The app talking about the reader's own account arrives with no actor
          // in front of it: its own glyph stands where a face would. See
          // `Alert.selfSpoken`.
          <span
            className="flex size-11 items-center justify-center rounded-full text-accent"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--accent) 14%, transparent)",
            }}
          >
            <KindGlyph alert={alert} className="size-[22px]" />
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
            size={44}
          />
        )}
        {/* The person's own door, under everything drawn over it, so whatever is
            on top wins the tap. A row the app speaks about the reader's own
            account has nobody in front of it and no profile to open. */}
        {!selfSpoken && alert.actor ? (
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
        {/* The badge is a mark, not a door: twenty points, in its own colour of
            the theme's ladder, ringed in the card's own ground so it reads as
            sitting on the face rather than as a second face beside it. The door
            that shares its corner is the twenty-eight point circle below, and
            the two are separate shapes — see `alertMarkTapSide`. */}
        {!selfSpoken ? (
          <span
            className="pointer-events-none absolute bottom-0 right-0 flex size-5 items-center justify-center rounded-full"
            style={{
              backgroundColor: tone,
              color: onTone,
              border: `2px solid ${ground}`,
            }}
            aria-hidden
          >
            <KindGlyph alert={alert} className="size-[11px]" />
          </span>
        ) : null}
        {!selfSpoken && hasMark ? (
          <button
            type="button"
            disabled={busy}
            onClick={(event) => {
              event.stopPropagation();
              onMark();
            }}
            className={cn(
              "absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] disabled:opacity-60",
              RING,
            )}
            aria-label={alertMarkLabel(alert)}
            title={alertMarkLabel(alert)}
          >
            {busy ? <Spinner className="size-3.5" /> : null}
          </button>
        ) : null}
      </div>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpen();
        }}
        className={cn(
          "ml-3 min-w-0 flex-1 rounded-[12px] px-3 py-2 text-left",
          RING,
        )}
      >
        <p className="text-[14px] leading-[1.35] text-ink">
          {selfSpoken ? (
            <span>{alertTail(alert)}</span>
          ) : (
            <>
              {alert.actor ? (
                <span
                  className="cursor-pointer font-bold hover:underline"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenPerson(alert.actor!.username);
                  }}
                >
                  {alertWho(alert)}
                </span>
              ) : (
                <span className="font-bold">{alertWho(alert)}</span>
              )}
              {alert.actor?.verified ? (
                <BadgeCheck
                  className="mr-1 inline size-[13px] -translate-y-px text-accent"
                  aria-label="Verified"
                />
              ) : (
                " "
              )}
              <span className="text-dim">{alertTail(alert)}</span>
            </>
          )}
          <span className="text-[12.5px] tabular-nums text-dim md:hidden">
            {"  "}
            {stamp(alert.at)}
          </span>
        </p>
        {quote ? (
          <p className="mt-1.5 line-clamp-3 text-[13.5px] leading-[1.35] text-ink">
            {quote}
          </p>
        ) : null}
        {caption ? (
          <p className="mt-1 line-clamp-2 text-[12.5px] leading-[1.3] text-dim">
            {caption}
          </p>
        ) : null}
      </button>

      {/* The right edge: the thing the row is *about*. One fixed portrait frame
          cropped to it, because this is a column of thumbnails and a column
          whose members changed shape per row would not be a column. A marked
          still wears its cover here and is the one picture with no door of its
          own — the veil's button is the reader's step across. */}
      {preview ? (
        <div className="ml-2.5 flex w-[58px] shrink-0 flex-col items-center">
          {covered ? (
            <div
              className="relative overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))]"
              style={{ width: TILE_W, height: TILE_H }}
            >
              <AuthedImage
                src={preview.thumb}
                alt=""
                className="h-full w-full scale-105 object-cover blur-xl"
              />
              <span
                className={cn(
                  "absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-[10px] bg-black/25 text-[9px] font-bold text-white",
                  RING,
                )}
                role="button"
                tabIndex={0}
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
                <span>Sensitive</span>
                <span className="rounded-full bg-[color-mix(in_srgb,var(--card)_95%,transparent)] px-1.5 py-0.5 text-[8.5px] font-extrabold text-ink">
                  Open
                </span>
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpen();
              }}
              className={cn(
                "relative overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))]",
                RING,
              )}
              style={{ width: TILE_W, height: TILE_H }}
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
                  className="absolute left-1/2 top-1/2 size-[26px] -translate-x-1/2 -translate-y-1/2 text-white drop-shadow"
                  aria-hidden
                />
              ) : null}
            </button>
          )}
          {/* The word goes *under* the picture rather than over it: a tag laid
              over the corner is capped by the tile's own width, and "Memory" in
              a fifty-eight point tile is a tag with its last letter cut off. */}
          {subject.label ? (
            <span className="mt-[3px] flex w-[58px] items-center justify-center gap-[3px]">
              <SubjectGlyph about={alert.about} />
              <span className="truncate text-[9.5px] font-semibold leading-[1.1] text-dim">
                {subject.label}
              </span>
            </span>
          ) : null}
        </div>
      ) : null}

      {/* A question is answered where it is read, at the row's far end and side by
          side rather than stacked: two answers read level with the face they are
          about, and a stacked pair would stand taller than the face and pull one
          row of the list out of the line the others are read down. */}
      {alert.kind === "keep_request" ? (
        <div
          className="ml-2 flex shrink-0 items-start gap-1.5"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            disabled={busy}
            onClick={() => onAnswer(true)}
            className={cn(
              "flex size-11 items-center justify-center rounded-full disabled:opacity-60",
              RING,
            )}
            aria-label="Keep them back"
            title="Keep back"
          >
            <span
              className="flex size-[34px] items-center justify-center rounded-full"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--accent) 16%, transparent)",
                color: "var(--accent)",
              }}
            >
              {busy ? (
                <Spinner className="size-4" />
              ) : (
                <Check className="size-[18px]" />
              )}
            </span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onAnswer(false)}
            className={cn(
              "flex size-11 items-center justify-center rounded-full disabled:opacity-60",
              RING,
            )}
            aria-label="Not now"
            title="Not now"
          >
            <span
              className="flex size-[34px] items-center justify-center rounded-full"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--bad) 14%, transparent)",
                color: "var(--bad)",
              }}
            >
              <X className="size-[18px]" />
            </span>
          </button>
        </div>
      ) : null}

      <span className="ml-3 hidden w-[56px] shrink-0 text-right text-[12.5px] tabular-nums text-dim md:block">
        {stamp(alert.at)}
      </span>

      {/* Whether it was new when this screen was opened: a dot at the far end,
          level with the face, so a column of rows has its dots in a line. */}
      {unseen ? (
        <span className="ml-2 flex h-12 w-[9px] shrink-0 items-center justify-center">
          <span
            className="size-[9px] rounded-full bg-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)]"
            aria-hidden
          />
          <span className="sr-only">New</span>
        </span>
      ) : null}
    </article>
  );
}
