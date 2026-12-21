import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Link2,
  Search,
  X,
} from "lucide-react";
import { FaFacebookF, FaTelegram, FaWhatsapp } from "react-icons/fa6";
import { FiShare2 } from "react-icons/fi";
import { cn } from "@/utils/cn";
import { Avatar } from "@/components/ui/Avatar";
import { Spinner } from "@/components/ui/Button";
import { Modal } from "@/components/overlays/Modal";
import { chatService } from "@/services/chat.service";
import { dropsService } from "@/services/drops.service";
import { errorMessage } from "@/utils/errors";
import { DELETED_ACCOUNT } from "@/utils/format";
import { useToast } from "@/hooks/useToast";
import type { Drop, ThreadCard } from "@/types/api";
import { threadGone } from "@/features/convo/model";
import {
  copyText,
  nativeShareSupported,
  shareChannels,
  shareKindOf,
  shareLinkFrom,
  type ShareChannelKey,
} from "@/config/share";
import { dropBase } from "./model";
import { ShareImage } from "./ShareImage";
import { tr } from "@/i18n/live";

/**
 * The share sheet, ported from `showShare` in `screens/drop_sheets.dart` and
 * the `ShareCard` it builds (`screens/sheets.dart`), now with the web's own
 * smart-sharing rows.
 *
 * The shape of the convo half is the app's, card for card: a search box, a
 * pinned send button that only exists while somebody is ticked, and a strip of
 * faces that tick in and out. What a share *is* decides what is written down,
 * and the backend is explicit about it — `DropShare.Where` and
 * `services.share`:
 *
 * - A convo is the only road that reaches somebody, and it is one request per
 *   convo: `{thread}` sends the card *and* records the hand-off together, so a
 *   drop cannot be written down as shared and then fail to arrive for a reason
 *   this sheet invented in between. N convos is N sends — there is no call that
 *   carries one drop to many — so one refusal must not sink the rest: the tally
 *   counts what landed and the sheet is closed only when something did.
 * - Handing it to another app is `where: "sheet"`, and it is only sent once the
 *   hand-off actually happened: `navigator.share` resolves, or a destination's
 *   share composer is opened. A dismissed native sheet writes nothing.
 * - Copying a link, downloading the preview PNG, or changing the preview theme
 *   writes **nothing**. `where: "link"` is the legacy value and is deliberately
 *   not in `SENT`, because a copy is not a share: nobody was sent anything.
 *
 * "Put it on your Moments" is on the app's list and is not drawn here. The phone
 * opens its moments editor on the drop's own file; the web's composer takes
 * files off the roll and has no road from a post that is already up, so the row
 * would open an empty composer. It is listed as missing in the README instead of
 * being drawn as a button that does nothing.
 *
 * Every link this sheet copies or opens is the canonical public address —
 * `https://xelvic.com/d/<id>` or `/v/<id>` — never the API path the request
 * itself travelled over.
 */
/** What a convo is called: its own title, or the person on the other side. */
function titleOf(thread: ThreadCard) {
  const person = thread.member ?? thread.members?.[0]?.user;
  if (threadGone(thread)) return DELETED_ACCOUNT;
  return thread.title || person?.name || person?.username || "Convo";
}

/**
 * The name and the handle a search matches against — `_hay` in `ShareCard`.
 *
 * A group has a title and a direct convo also carries the other person's handle,
 * so both are folded in: typing a handle narrows to that convo and typing the
 * name a group was given narrows to the group.
 */
function hay(thread: ThreadCard) {
  const other = thread.other ?? thread.member ?? thread.members?.[0]?.user;
  return [titleOf(thread), other?.name, other?.username].filter(Boolean).join(" ").toLowerCase();
}

function openExternal(href: string): boolean {
  if (typeof document === "undefined") return false;
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  return true;
}

const CHANNELS: Record<ShareChannelKey, { label: string; icon: ReactNode }> = {
  whatsapp: { label: "WhatsApp", icon: <FaWhatsapp className="size-[20px]" /> },
  telegram: { label: "Telegram", icon: <FaTelegram className="size-[20px]" /> },
  facebook: { label: "Facebook", icon: <FaFacebookF className="size-[18px]" /> },
};

export function ShareSheet({
  drop,
  open,
  onClose,
  onShared,
}: {
  drop: Drop;
  open: boolean;
  onClose: () => void;
  /**
   * How many shares were actually written, so the caller's count moves by what
   * happened rather than by one. A share into three convos is three rows on the
   * server, and the card under the sheet counts the same thing the poster's
   * number does. Never called for a copy or a download: nothing was written.
   */
  onShared?: (sent: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  // A Vibe and a drop share through two routes — `/drops/{id}/share/` and
  // `/drops/vibes/{id}/share/` — and the request is otherwise identical.
  const base = dropBase(drop);
  const kind = shareKindOf(drop);

  // Asked for when the sheet opens and not when the page mounts: `_Share._load`
  // is the app's same decision. The ticks are cleared with it, so a share that
  // was sent once does not come back with the same people still ticked.
  const threads = useQuery({
    queryKey: ["threads-aside"],
    queryFn: () => chatService.threads(),
    enabled: open,
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setChosen(new Set());
    setSending(false);
    setBusy(null);
  }, [open]);

  const people = useMemo(() => threads.data?.threads ?? [], [threads.data]);

  // Everything the card knows, narrowed by the box, then capped at ten faces —
  // the app's `_shown`, cap and all. A person with a handful of convos sees just
  // those and the strip is never padded.
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const all = needle ? people.filter((thread) => hay(thread).includes(needle)) : people;
    return all.slice(0, 10);
  }, [people, query]);

  const chosenThreads = useMemo(
    () => people.filter((thread) => chosen.has(thread.id)),
    [people, chosen],
  );

  function toggle(thread: ThreadCard) {
    if (sending) return;
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(thread.id)) next.delete(thread.id);
      else next.add(thread.id);
      return next;
    });
  }

  /**
   * The link, which every row needs and none of them owns.
   *
   * Asked for with no `where` at all so the server writes nothing: this is the
   * read that gets the address, and it is deliberately not a share. The answer
   * is run through `shareLinkFrom` so an API path or a legacy spelling can
   * never leave the sheet as the shared address.
   */
  async function link(): Promise<string> {
    const answer = await dropsService.share(base, drop.id);
    return shareLinkFrom(
      answer.link ?? drop.share_url ?? drop.link,
      kind,
      String(drop.id),
    );
  }

  /** One real out-of-app hand-off: record it and move the reader's count. */
  async function recordShare() {
    await dropsService.share(base, drop.id, { where: "sheet" });
    onShared?.(1);
  }

  async function copyUrl(url: string) {
    const copied = await copyText(url);
    if (copied) {
      toast({
        title: "Link copied.",
        description: "The canonical public link is on your clipboard.",
        tone: "success",
      });
    } else {
      // A browser that refuses the clipboard is not a failure of the link:
      // the address is real and there is nowhere else to put it, so it is
      // shown rather than swallowed.
      toast({ title: "The link is ready", description: url, tone: "info" });
    }
  }

  async function copyLink() {
    if (busy) return;
    setBusy("link");
    try {
      const url = await link();
      await copyUrl(url);
      onClose();
    } catch (error) {
      toast({ title: "Could not share that", description: errorMessage(error), tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  /**
   * Send the canonical link through the browser's own share sheet, and say so
   * only once it has actually gone. A dismissed sheet (`AbortError`) writes
   * nothing; a browser that refuses the call falls back to copying the link,
   * which also writes nothing.
   */
  async function shareNative() {
    if (busy) return;
    if (!nativeShareSupported()) {
      await copyLink();
      return;
    }
    setBusy("share-link");
    try {
      const url = await link();
      try {
        await navigator.share({
          url,
          title: drop.author.name || drop.author.username || "Xelvic",
        });
      } catch (error) {
        if ((error as DOMException)?.name === "AbortError") return;
        // A browser that offers the member but refuses the call falls back to
        // copying the canonical link, which records nothing.
        await copyUrl(url);
        onClose();
        return;
      }
      try {
        await recordShare();
      } catch {
        // The sheet already handed the link on; a missed count is not a failed
        // share.
      }
      toast({ title: "Sent.", tone: "success" });
      onClose();
    } catch (error) {
      toast({
        title: "Could not share that",
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setBusy(null);
    }
  }

  /**
   * Open one destination's own share composer. The hand-off is recorded only
   * after the composer opened; a refused/blocked open records nothing.
   */
  async function shareTo(channel: ShareChannelKey) {
    if (busy) return;
    setBusy(channel);
    try {
      const url = await link();
      const authorName = drop.author.name || drop.author.username;
      const destination = shareChannels({
        url,
        title: authorName ? `${authorName} on Xelvic` : "Xelvic",
      }).find((row) => row.key === channel);
      if (!destination) throw new Error("That destination is not available.");
      if (!openExternal(destination.href)) {
        throw new Error("The browser could not open that app.");
      }
      try {
        await recordShare();
      } catch {
        // The destination opened, so the share really left; a missed count is
        // not worth telling somebody their share failed.
      }
      onClose();
    } catch (error) {
      toast({ title: "Could not share that", description: errorMessage(error), tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  /**
   * Send it to every ticked convo, one card per convo, then say how it went.
   *
   * The app's `sendToMany`, tally and all. One send that fails must not sink the
   * rest, so each is tried on its own and the count is what actually landed. A
   * run where nothing landed leaves the sheet open on the trouble rather than
   * closing on a success that did not happen — and it is the one case where
   * nothing is claimed about the drop.
   */
  async function send() {
    if (sending || !chosenThreads.length) return;
    setSending(true);
    let sent = 0;
    let trouble: string | null = null;
    for (const thread of chosenThreads) {
      try {
        await dropsService.share(base, drop.id, { thread: thread.id, where: "chat" });
        sent += 1;
      } catch (error) {
        trouble = errorMessage(error);
      }
    }
    setSending(false);
    if (!sent) {
      toast({ title: trouble ?? "Could not send that.", tone: "error" });
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ["threads"] });
    onShared?.(sent);
    // `Str.sheetSentToOne` and its plurals: "Sent to 1 person." / "Sent to 3
    // people." — and the sentence itself says when some were refused, rather
    // than a clean run being claimed over a partial one.
    const people = sent === 1 ? "1 person" : `${sent} people`;
    toast({
      title: trouble
        ? `Sent to ${people}. Some could not be reached.`
        : `Sent to ${people}.`,
      tone: trouble ? "info" : "success",
    });
    onClose();
  }

  const sendLabel = chosen.size === 1 ? "Send to 1 person" : `Send to ${chosen.size} people`;
  const canShareNatively = nativeShareSupported();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share"
      description="Where it goes decides whether anybody is told."
      size="md"
    >
      <div className="pb-3">
        {/* Keep the convo strip first — sending to people you know is the
            primary act, and the outside-app options sit below it. */}
        <div className="px-4 pb-2.5 pt-1">
          <div className="flex items-center gap-2 rounded-full border border-line bg-[color-mix(in_srgb,var(--ink)_3%,var(--card))] px-3.5 transition focus-within:border-[color-mix(in_srgb,var(--accent)_38%,var(--line))] focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_9%,transparent)]">
            <Search className="size-[18px] shrink-0 text-dim" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search people"
              aria-label="Search people" title="Search people"
              className="h-10 w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-dim"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={tr("Clear the search")} title={tr("Clear the search")}
                className="inline-flex size-7 flex-none items-center justify-center rounded-full border border-transparent text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94]"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-h-[104px]">
          {threads.isLoading ? (
            <div className="flex h-[104px] items-center justify-center" aria-hidden>
              <Spinner className="size-5 text-accent" />
            </div>
          ) : threads.isError ? (
            // A list that failed to load is not an empty list, and saying "no
            // conversations yet" to somebody who has plenty is the kind of wrong
            // answer that makes them believe the app lost them.
            <p className="flex h-[104px] items-center justify-center px-4 text-center text-[13px] text-dim">
              Could not load your convos.
            </p>
          ) : shown.length ? (
            <div className="[scrollbar-width:thin] [scrollbar-color:color-mix(in_srgb,var(--dim)_30%,transparent)_transparent] [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-dim-26 flex gap-3.5 overflow-x-auto px-3.5 pb-1 pt-1.5">
              {shown.map((thread) => {
                const title = titleOf(thread);
                const person = thread.member ?? thread.members?.[0]?.user;
                const ticked = chosen.has(thread.id);
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => toggle(thread)}
                    aria-pressed={ticked}
                    aria-label={`Send to ${title}`} title={`Send to ${title}`}
                    className="group flex w-[72px] shrink-0 flex-col items-center pt-1.5 transition hover:-translate-y-0.5"
                  >
                    {/* A ring and a tick, not a colour laid over the picture:
                        somebody's face is not a swatch to tint. */}
                    <span
                      className={cn(
                        "flex rounded-full p-[3px] transition",
                        ticked
                          ? "bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] ring-2 ring-accent"
                          : "ring-1 ring-[color-mix(in_srgb,var(--ink)_10%,transparent)] group-hover:ring-[color-mix(in_srgb,var(--accent)_45%,transparent)]",
                      )}
                    >
                      <Avatar
                        user={person}
                        src={thread.avatar}
                        name={title}
                        size={54}
                        badge={
                          ticked ? (
                            <span className="flex size-[18px] items-center justify-center rounded-full border-2 border-[var(--card)] bg-accent text-on-accent">
                              <Check className="size-2.5" strokeWidth={3.5} />
                            </span>
                          ) : undefined
                        }
                      />
                    </span>
                    <span
                      className={cn(
                        "mt-1.5 w-full truncate text-center text-[11px]",
                        ticked ? "font-bold text-ink" : "text-dim",
                      )}
                    >
                      {title}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="flex h-[104px] items-center justify-center px-4 text-center text-[13px] text-dim">
              {query.trim() ? "No one by that name." : "No convos yet."}
            </p>
          )}
        </div>

        {chosen.size > 0 ? (
          <div className="px-4 pt-2.5">
            <button
              type="button"
              onClick={() => void send()}
              disabled={sending}
              className="flex w-full items-center justify-center gap-2.5 rounded-full bg-accent px-4 py-2.5 text-[14px] font-extrabold tracking-[-0.01em] text-on-accent shadow-[0_6px_18px_color-mix(in_srgb,var(--accent)_26%,transparent)] transition-[transform,filter,opacity] duration-[160ms] ease-out-soft hover:brightness-[1.05] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-[rgb(255_255_255_/_0.22)]">
                {sending ? (
                  <Spinner className="size-4 text-on-accent" />
                ) : (
                  <ArrowUp className="size-[15px]" strokeWidth={3} aria-hidden />
                )}
              </span>
              <span className="truncate">{sending ? "Sending..." : sendLabel}</span>
            </button>
          </div>
        ) : null}

        <div className="pt-3">
          <ShareImage drop={drop} recordShare={recordShare} onDone={onClose} />
        </div>

        <p className="px-4 pb-1.5 pt-1 text-[12px] font-bold tracking-[0.4px] text-dim">
          {tr("Outside app")}
        </p>

        <Row
          icon={<Link2 className="size-[18px]" />}
          label="Share link"
          line={
            canShareNatively
              ? "Open this device's share sheet"
              : "Copy the public link"
          }
          onClick={() => void shareNative()}
          busy={busy === "share-link" || (!canShareNatively && busy === "link")}
        />
        <Row
          icon={<Copy className="size-[18px]" />}
          label="Copy link"
          line="Nobody is told, and it is not counted"
          onClick={() => void copyLink()}
          busy={busy === "link"}
        />

        <div className="grid grid-cols-3 gap-2 px-4 pb-2 pt-1">
          {(Object.keys(CHANNELS) as ShareChannelKey[]).map((key) => {
            const channel = CHANNELS[key];
            const channelBusy = busy === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => void shareTo(key)}
                disabled={busy !== null}
                aria-label={`Share to ${channel.label}`}
                className="group flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-[14px] border border-line bg-card px-2 py-2.5 text-center transition hover:border-[color-mix(in_srgb,var(--accent)_32%,var(--line))] hover:bg-[color-mix(in_srgb,var(--accent)_5%,transparent)] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-accent transition group-hover:border-[color-mix(in_srgb,var(--accent)_38%,var(--line))]">
                  {channelBusy ? <Spinner className="size-4" /> : channel.icon}
                </span>
                <span className="text-[12px] font-extrabold">{channel.label}</span>
              </button>
            );
          })}
        </div>

        {/* Only drawn where the browser has a sheet to open: a row that could not
            hand anything anywhere would be a row that does nothing. */}
        {canShareNatively ? (
          <Row
            icon={<FiShare2 className="size-[18px]" />}
            label="More apps"
            line="Through this browser's own share sheet"
            onClick={() => void shareNative()}
            busy={busy === "share-link"}
          />
        ) : null}

        <p className="px-4 pt-2 text-[10.5px] leading-4 text-dim">
          Links open on xelvic.com. Sending to a convo or another app counts as a share;
          copying a link or saving the image does not.
        </p>
      </div>
    </Modal>
  );
}

/** One way out of the app: a mark, a word, and a line saying what it costs. */
function Row({
  icon,
  label,
  line,
  onClick,
  busy,
}: {
  icon: ReactNode;
  label: string;
  line: string;
  onClick: () => void;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="group flex w-full items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-left transition hover:bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] disabled:opacity-50"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] border border-[color-mix(in_srgb,var(--accent)_18%,var(--line))] bg-[var(--accent-soft)] text-accent transition group-hover:border-[color-mix(in_srgb,var(--accent)_38%,var(--line))]">
        {busy ? <Spinner className="size-4" /> : icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-extrabold">{label}</span>
        <span className="block text-[11px] text-dim">{line}</span>
      </span>
      <ChevronRight
        className="size-4 shrink-0 text-dim transition group-hover:translate-x-0.5 group-hover:text-accent"
        aria-hidden
      />
    </button>
  );
}
