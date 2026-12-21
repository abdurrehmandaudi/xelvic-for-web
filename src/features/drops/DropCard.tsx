import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bookmark,
  EllipsisVertical,
  Heart,
  ImageOff,
  MapPin,
  Music2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Tag,
  UsersRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import { FaRegCommentDots } from "react-icons/fa6";
import { FiShare2 } from "react-icons/fi";
import { Avatar } from "@/components/ui/Avatar";
import { AuthedImage, AuthedVideo } from "@/components/media/Media";
import { Modal } from "@/components/overlays/Modal";
import { VerifiedTick } from "@/components/icons/Tick";
import { cn } from "@/utils/cn";
import { count, duration, timeAgoShort } from "@/utils/format";
import { errorMessage } from "@/utils/errors";
import { useMediaUrl } from "@/hooks/useMediaUrl";
import { useSoundSwitch } from "@/hooks/useSoundSwitch";
import { claimEar, holdsEar, releaseEar, subscribeEar } from "@/utils/playback";
import { useToast } from "@/hooks/useToast";
import { useLiveRings } from "@/hooks/useLiveRings";
import { dropsService } from "@/services/drops.service";
import { CommentsModal } from "./CommentsModal";
import { DropMenu } from "./DropMenu";
import { frameBox } from "./frame";
import { KeepButton } from "./KeepButton";
import { PollBlock } from "./PollBlock";
import { RepostComposer } from "./RepostComposer";
import { SensitiveVeil } from "./SensitiveVeil";
import { ShareSheet } from "./ShareSheet";
import { StatsSheet } from "./StatsSheet";
import {
  canRepost,
  dropBase,
  dropIsClip,
  dropIsGallery,
  dropIsPoll,
  dropIsSound,
  dropPictures,
  dropStill,
  reportDropLook,
  repostTrouble,
} from "./model";
import { useSaved } from "@/hooks/useSaved";
import { useQueryClient } from "@tanstack/react-query";
import { patchCachedDrop, patchDropLikes } from "@/store/likes";
import { savedKindOf } from "@/store/saved";
import type { Asset, Drop, Poll, UserCard } from "@/types/api";
import { tr } from "@/i18n/live";

export function DropCard({
  drop: incoming,
  onRemoved,
  onSavedChange,
  onChanged,
  read = true,
  onOpen,
}: {
  drop: Drop;

  onOpen?: () => void;
  /** It is gone from this reader's feed — hidden, or taken down by its author. */
  onRemoved?: (id: string) => void;
  onSavedChange?: (id: string, saved: boolean) => void;
  /** Something about this row changed and the list should ask again. */
  onChanged?: () => void;
  /** A drop's own page: every word of it, none of it folded. */
  detailed?: boolean;

  asPost?: boolean;

  flat?: boolean;

  read?: boolean;

  /** Drawn inside a repost wrapper that already owns the outer card. */
  embedded?: boolean;
}) {
  const [drop, setDrop] = useState(incoming);
  const [liked, setLiked] = useState(Boolean(incoming.liked));
  const [likes, setLikes] = useState(incoming.likes ?? 0);
  const [comments, setComments] = useState(incoming.comments ?? 0);
  const [shares, setShares] = useState(incoming.shares ?? 0);
  const [reposts, setReposts] = useState(incoming.reposts ?? 0);
  const [reposted, setReposted] = useState(Boolean(incoming.reposted));
  const [repostBusy, setRepostBusy] = useState(false);
  const [repostOpen, setRepostOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [whoOpen, setWhoOpen] = useState(false);
  const [boom, setBoom] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();

  const { has, toggle: toggleSaved } = useSaved();
  const queryClient = useQueryClient();
  const saved = has(savedKindOf(drop), drop.id);
  // The ring on the author's face — their day is still unwatched. `drops.dart`
  // rings it on the feed the same way the person page and the convo row do.
  const live = useLiveRings();

  // A card in a list is reused when the list changes under it, so everything
  // this card keeps of its own is re-seeded from the row it was handed — the
  // app does the same in `didUpdateWidget`.
  useEffect(() => {
    setDrop(incoming);
    setLiked(Boolean(incoming.liked));
    setLikes(incoming.likes ?? 0);
    setComments(incoming.comments ?? 0);
    setShares(incoming.shares ?? 0);
    setReposts(incoming.reposts ?? 0);
    setReposted(Boolean(incoming.reposted));
  }, [incoming]);

  const pictures = dropPictures(drop);
  const gallery = dropIsGallery(drop);
  const soundtrack = drop.soundtrack;

  const seen = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!read) return;
    const node = seen.current;
    if (!node) return;
    let done = false;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (done) return;
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        if (entry.intersectionRatio < 0.6) return;
        done = true;
        void reportDropLook(drop);
        watcher.disconnect();
      },
      { threshold: [0.6] },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [drop, read]);

  async function like(next?: boolean) {
    const want = next ?? !liked;
    if (want === liked) return;
    setLiked(want);
    setLikes((value) => Math.max(0, value + (want ? 1 : -1)));
    try {
      const answer = await dropsService.like(dropBase(drop), drop.id, want);
      setLiked(answer.liked);
      setLikes(answer.likes);
      patchDropLikes(queryClient, drop.id, answer.likes, answer.liked);
    } catch (error) {
      setLiked(!want);
      setLikes((value) => Math.max(0, value + (want ? -1 : 1)));
      toast({
        title: tr("That like did not stick"),
        description: errorMessage(error),
        tone: "error",
      });
    }
  }

  /** The double tap: the same call as the button, with a heart to say so. */
  function doubleTap() {
    setBoom(true);
    window.setTimeout(() => setBoom(false), 620);
    if (!liked) void like(true);
  }

  async function toggleSave() {
    const now = await toggleSaved(savedKindOf(drop), drop.id, !saved);
    onSavedChange?.(drop.id, now);
  }

  async function toggleRepost() {
    if (repostBusy) return;
    if (!canRepost(drop) && !reposted) return;
    setRepostBusy(true);
    const was = reposted;
    const had = reposts;
    setReposted(!was);
    setReposts(Math.max(0, had + (was ? -1 : 1)));
    try {
      const state = was
        ? await dropsService.undoRepost(dropBase(drop), drop.id)
        : await dropsService.repost(dropBase(drop), drop.id);
      setReposted(state.reposted);
      setReposts(state.reposts);
      patchCachedDrop(queryClient, drop.id, {
        reposted: state.reposted,
        reposts: state.reposts,
      });
      if (!state.reposted) toast({ title: tr("Repost removed"), tone: "info" });
      onChanged?.();
    } catch (error) {
      setReposted(was);
      setReposts(had);
      toast({ title: repostTrouble(error), tone: "error" });
    } finally {
      setRepostBusy(false);
    }
  }

  const name = drop.author.name || drop.author.username;
  const poll: Poll | null = drop.poll ?? null;
  const tune = Boolean(soundtrack?.content_url) && !dropIsSound(drop);
  const stamp = timeAgoShort(drop.created_at);
  const collabPeople = drop.collab?.people ?? [];
  const showsCollab =
    Boolean(drop.collab) && (drop.collab?.count ?? collabPeople.length + 1) > 1;
  const collabFirst = collabPeople.map(firstNameOf);
  const collabLabel = !collabFirst.length
    ? "Collab"
    : collabFirst.length === 1
      ? `with ${collabFirst[0]}`
      : collabFirst.length === 2
        ? `with ${collabFirst[0]} and ${collabFirst[1]}`
        : `with ${collabFirst[0]} and ${collabFirst.length - 1} others`;
  const beside = tune || showsCollab || Boolean(drop.place);
  const tuneLabel =
    [soundtrack?.title?.trim(), name].filter(Boolean).join(" · ") ||
    "Original audio";

  const tuneBox = useRef<HTMLSpanElement | null>(null);
  const tuneText = useRef<HTMLSpanElement | null>(null);
  const [tuneRoll, setTuneRoll] = useState({ copies: 2, seconds: 10 });
  useLayoutEffect(() => {
    const box = tuneBox.current;
    const text = tuneText.current;
    if (!box || !text) return;
    const measure = () => {
      const width = text.getBoundingClientRect().width;
      const space = box.clientWidth;
      if (!width || !space) return;
      const stride = width + 24;
      const copies = Math.min(6, Math.max(2, Math.ceil(space / stride) * 2));
      setTuneRoll({
        copies,
        seconds: Math.max(6, ((copies / 2) * stride) / 45),
      });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, [tuneLabel]);

  const acts = (
    <div className="flex items-center px-1.5 pb-0.5 pt-1.5">
      <Act
        label="Felt"
        count={drop.likes_off ? null : likes}
        on={liked}
        onClick={() => void like()}
        glyph={<Heart className={cn("size-[19px]", liked && "fill-current")} />}
      />
      <Act
        label="Comments"
        count={comments}
        onClick={() => setCommentsOpen(true)}
        glyph={<FaRegCommentDots className="size-[19px]" />}
      />
      <Act
        label="Share"
        count={shares}
        onClick={() => setShareOpen(true)}
        glyph={<FiShare2 className="size-[19px]" />}
      />
      {canRepost(drop) || reposted ? (
        <Act
          label={reposted ? "Undo repost" : "Repost"}
          count={reposts}
          on={reposted}
          onClick={() => void toggleRepost()}
          onLongPress={() => setRepostOpen(true)}
          glyph={<RefreshCw className="size-[19px]" />}
        />
      ) : null}
      <Act
        label={saved ? "Saved" : "Save"}
        on={saved}
        onClick={() => void toggleSave()}
        glyph={
          <Bookmark className={cn("size-[19px]", saved && "fill-current")} />
        }
        className="ml-auto"
      />
    </div>
  );

  return (
    <article ref={seen} className={cn("transition duration-200")}>
      <header className="flex items-center gap-[11px] pb-2.5 pl-4 pr-2 pt-3">
        <Link
          to={`/profile/${drop.author.username}`}
          className="shrink-0"
          aria-label={name}
          title={name}
        >
          <Avatar
            user={drop.author}
            size={40}
            ring={live.has(String(drop.author.id))}
          />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1">
            <Link
              to={`/profile/${drop.author.username}`}
              className="truncate text-[14px] font-bold tracking-[-0.1px] hover:underline"
            >
              {name}
            </Link>
            {drop.author.verified ? (
              <VerifiedTick size={13} className="self-center" />
            ) : null}
            {beside ? (
              <span className="ms-2 shrink-0 text-[12.5px] font-semibold text-dim">
                {stamp}
              </span>
            ) : null}
          </div>
          {beside ? null : (
            <p className="mt-px truncate text-[11px] text-dim">{stamp}</p>
          )}
          {showsCollab ? (
            <p className="-mt-px flex items-center gap-[5px] text-[11.5px] font-semibold text-accent">
              <UsersRound className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{collabLabel}</span>
            </p>
          ) : null}
          {drop.place ? (
            <p className="mt-px flex items-center gap-1 truncate text-[11.5px] text-dim">
              <MapPin className="size-3 shrink-0" aria-hidden />
              {drop.place}
            </p>
          ) : null}
          {tune ? (
            <p className="mt-px flex items-center gap-1 text-[11px] font-semibold text-dim">
              <Music2 className="size-3 shrink-0" aria-hidden />
              <span ref={tuneBox} className="min-w-0 overflow-hidden">
                <span
                  className="flex w-max gap-6 xelvic-sound-roll"
                  style={{ animationDuration: `${tuneRoll.seconds}s` }}
                >
                  {Array.from({ length: tuneRoll.copies }, (_, index) => (
                    <span
                      key={index}
                      ref={index === 0 ? tuneText : undefined}
                      aria-hidden={index > 0 ? true : undefined}
                      className="whitespace-nowrap"
                    >
                      {tuneLabel}
                    </span>
                  ))}
                </span>
              </span>
            </p>
          ) : null}
        </div>
        {!drop.mine && drop.author_kept === false ? (
          <KeepButton author={drop.author} known />
        ) : null}
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="inline-flex flex-none items-center justify-center rounded-full border border-transparent text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94] -mr-1.5 size-9"
          aria-label={tr("Post options")}
          title={tr("Post options")}
        >
          <EllipsisVertical className="size-4" />
        </button>
      </header>

      {drop.body?.trim() ? (
        <div className="px-4 pb-0.5 -mt-2">
          <Words body={drop.body} poll={dropIsPoll(drop)} />
        </div>
      ) : null}

      {drop.mentions?.length ? (
        <div className="flex flex-wrap gap-x-2 px-4 pb-1">
          {drop.mentions.map((person) => (
            <Link
              key={person.id}
              to={`/profile/${person.username}`}
              className="max-w-full truncate text-[13px] font-semibold text-accent hover:underline"
            >
              @{person.username}
            </Link>
          ))}
        </div>
      ) : null}

      {poll ? (
        <PollBlock
          drop={drop}
          poll={poll}
          onPoll={(next) => {
            setDrop((current) => ({ ...current, poll: next }));
            onChanged?.();
          }}
        />
      ) : null}

      {drop.asset && pictures.length && !dropIsSound(drop) ? (
        <div className="overflow-hidden rounded-lg">
          <DropMedia
            drop={drop}
            pictures={pictures}
            gallery={gallery}
            boom={boom}
            onDoubleTap={doubleTap}
            onOpen={onOpen}
            onWho={() => setWhoOpen(true)}
          />
        </div>
      ) : null}

      {dropIsSound(drop) ? (
        <div className="overflow-hidden rounded-lg">
          <SoundCard drop={drop} />
        </div>
      ) : null}

      {dropIsSound(drop) && drop.shelves?.length ? (
        <div className="flex flex-wrap gap-2 px-4 pb-2">
          {drop.shelves.map((shelf) => (
            <Link
              key={shelf.id}
              to={`/audio/${shelf.id}`}
              className="flex max-w-[190px] items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-2.5 py-1.5 text-[12px] font-semibold text-accent"
            >
              <Volume2 className="size-[15px] shrink-0" aria-hidden />
              <span className="truncate">{shelf.name}</span>
            </Link>
          ))}
        </div>
      ) : null}

      {acts}

      {drop.peek ? (
        <button
          type="button"
          onClick={() => setCommentsOpen(true)}
          className="flex w-full items-center gap-[9px] px-4 pb-2 pt-1 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_3%,transparent)]"
        >
          <Avatar user={drop.peek.author} size={28} />
          <span className="min-w-0 flex-1 text-[12.5px] leading-[1.35] text-dim">
            <span className="font-bold text-ink">
              {nameOf(drop.peek.author)}
            </span>
            {drop.peek.author.verified ? (
              <VerifiedTick
                size={12}
                className="mx-1 inline-block align-[-2px]"
              />
            ) : null}{" "}
            <span className="line-clamp-2">{drop.peek.body}</span>
          </span>
          <span className="num shrink-0 text-[11px] text-dim">
            {commentWord(comments)}
          </span>
        </button>
      ) : null}

      <DropMenu
        drop={drop}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onRemoved={() => onRemoved?.(drop.id)}
        onEdit={() => navigate(`/drops?edit=${drop.id}`)}
        onStats={() => setStatsOpen(true)}
        onUpdated={(next) => {
          setDrop((current) => ({ ...current, ...next }));
        }}
        onChanged={() => {
          onChanged?.();
        }}
      />

      <ShareSheet
        drop={drop}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        onShared={(sent) => {
          setShares((value) => {
            patchCachedDrop(queryClient, drop.id, { shares: value + sent });
            return value + sent;
          });
          onChanged?.();
        }}
      />

      <StatsSheet
        drop={drop}
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
      />

      <WhoIsIn
        open={whoOpen}
        people={drop.mentions ?? []}
        onClose={() => setWhoOpen(false)}
      />

      <RepostComposer
        drop={drop}
        open={repostOpen}
        onClose={() => setRepostOpen(false)}
        onSaved={(state) => {
          setReposted(state.reposted);
          setReposts(state.reposts);
          onChanged?.();
        }}
      />

      <CommentsModal
        drop={drop}
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onCommented={() => {
          setComments((value) => {
            patchCachedDrop(queryClient, drop.id, { comments: value + 1 });
            return value + 1;
          });
          onChanged?.();
        }}
      />
    </article>
  );
}

function nameOf(user: UserCard) {
  return user.name || user.username;
}

function firstNameOf(user: UserCard) {
  const trimmed = (user.name || "").trim();
  return trimmed ? trimmed.split(/\s+/)[0] : user.username;
}

/** "1 comment" / "4 comments" — `dropsComments*` in the app's own words. */
function commentWord(value: number) {
  return value === 1 ? "1 comment" : `${count(value)} comments`;
}

function linked(value: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(^|\s)([#@][\p{L}\p{N}_.]{1,60})/gu;
  let at = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value))) {
    const start = match.index + match[1].length;
    if (start > at) out.push(value.slice(at, start));
    const word = match[2];
    const handle = word.slice(1);
    out.push(
      <Link
        key={`${start}:${word}`}
        to={
          word.startsWith("#")
            ? `/tags/${encodeURIComponent(handle)}`
            : `/profile/${handle}`
        }
        className="font-bold text-accent hover:underline"
      >
        {word}
      </Link>,
    );
    at = start + word.length;
  }
  if (at < value.length) out.push(value.slice(at));
  return out;
}

function endRect(root: HTMLElement, index: number): DOMRect | null {
  if (index <= 0) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let current = walker.nextNode();
  while (current) {
    const data = (current as Text).data;
    if (index <= seen + data.length) {
      const offset = index - seen;
      const range = document.createRange();
      range.setStart(current, Math.max(0, offset - 1));
      range.setEnd(current, offset);
      const box = range.getBoundingClientRect();
      if (box.width > 0 || box.height > 0) return box;
    }
    seen += data.length;
    current = walker.nextNode();
  }
  return null;
}

function Words({ body, poll }: { body: string; poll: boolean }) {
  const [open, setOpen] = useState(false);
  const [folds, setFolds] = useState(false);
  const [whole, setWhole] = useState(0);
  const [folded, setFolded] = useState(0);
  const [anchor, setAnchor] = useState<{
    left: number;
    top: number;
    height: number;
  } | null>(null);
  const wrap = useRef<HTMLDivElement | null>(null);
  const text = useRef<HTMLParagraphElement | null>(null);
  const ruler = useRef<HTMLDivElement | null>(null);
  const width = useRef(0);

  const nodes = useMemo(() => linked(body), [body]);

  const textClass = cn(
    "whitespace-pre-wrap break-words text-pretty",
    poll ? "text-[15.5px] font-bold" : "text-[14px]",
    "leading-[1.5] text-ink",
  );

  useLayoutEffect(() => {
    const node = text.current;
    const box = ruler.current;
    const host = wrap.current;
    if (!node || !box || !host) return;

    const run = () => {
      const line = parseFloat(getComputedStyle(node).lineHeight);
      const limit = (Number.isFinite(line) ? line : 21) * 3;
      const full = node.scrollHeight;
      const over = full > Math.ceil(limit) + 1;
      setWhole(full);
      setFolded(limit);
      setFolds(over);
      if (!over) {
        setAnchor(null);
        return;
      }
      const maxHeight = Math.ceil(limit) + 1;
      let lo = 0;
      let hi = body.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        box.textContent = `${body.slice(0, mid)}… more`;
        if (box.scrollHeight <= maxHeight) lo = mid;
        else hi = mid - 1;
      }
      let end = lo;
      while (end > 0 && /\s/.test(body[end - 1])) end--;
      if (
        end > 0 &&
        end < body.length &&
        /\S/.test(body[end]) &&
        /\S/.test(body[end - 1])
      ) {
        while (end > 0 && /\S/.test(body[end - 1])) end--;
      }
      if (end === 0) end = lo;
      const rect = endRect(node, end);
      if (!rect) {
        setAnchor(null);
        return;
      }
      const hostRect = host.getBoundingClientRect();
      setAnchor({
        left: rect.right - hostRect.left,
        top: rect.top - hostRect.top,
        height: line,
      });
    };

    width.current = node.clientWidth;
    run();

    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(() => {
      if (node.clientWidth === width.current) return;
      width.current = node.clientWidth;
      run();
    });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [body, poll]);

  return (
    <div ref={wrap} className="relative">
      <div
        ref={ruler}
        aria-hidden="true"
        className={cn(
          textClass,
          "invisible pointer-events-none absolute inset-x-0 top-0 select-none",
        )}
      />
      <p
        ref={text}
        className={cn(
          textClass,
          "overflow-hidden transition-[max-height] duration-300 ease-out",
        )}
        style={folds ? { maxHeight: open ? whole : folded } : undefined}
      >
        {nodes}
      </p>
      {folds && anchor ? (
        <span
          className={cn(
            "absolute right-0 flex items-center whitespace-nowrap bg-[var(--page)] transition-opacity duration-200",
            open ? "pointer-events-none opacity-0" : "opacity-100",
          )}
          style={{ left: anchor.left, top: anchor.top, height: anchor.height }}
        >
          <span className="text-ink">… </span>
          <button
            type="button"
            onClick={() => setOpen(true)}
            tabIndex={open ? -1 : 0}
            className="text-[13px] font-bold text-accent transition-colors duration-150 hover:underline"
          >
            {tr("more")}
          </button>
        </span>
      ) : null}
      {folds ? (
        <div
          className={cn(
            "grid transition-[grid-template-rows] duration-300 ease-out",
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div className="overflow-hidden">
            <button
              type="button"
              onClick={() => setOpen(false)}
              tabIndex={open ? 0 : -1}
              className={cn(
                "-mt-0.5 block text-[13px] font-bold text-accent transition-opacity duration-200 hover:underline",
                open ? "opacity-100" : "opacity-0",
              )}
            >
              {tr("Show less")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** One button in the row under a post: a mark, a count, and a word when it is on. */
function Act({
  label,
  count: value,
  on,
  onClick,
  onLongPress,
  glyph,
  className,
}: {
  label: string;
  count?: number | null;
  on?: boolean;
  onClick: () => void;
  onLongPress?: () => void;
  glyph: ReactNode;
  className?: string;
}) {
  const timer = useRef<number | null>(null);
  const held = useRef(false);

  function stop() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }

  return (
    <button
      type="button"
      onPointerDown={() => {
        if (!onLongPress) return;
        held.current = false;
        stop();
        timer.current = window.setTimeout(() => {
          timer.current = null;
          held.current = true;
          onLongPress();
        }, 450);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => {
        stop();
        if (held.current) {
          held.current = false;
          return;
        }
        onClick();
      }}
      onContextMenu={(event) => {
        if (!onLongPress) return;
        event.preventDefault();
        stop();
        onLongPress();
      }}
      aria-label={
        value === null || value === undefined ? label : `${label}, ${value}`
      }
      title={
        value === null || value === undefined ? label : `${label}, ${value}`
      }
      className={cn(
        "inline-flex select-none items-center gap-1.5 rounded-[20px] px-2.5 py-[7px] text-[12.5px] font-bold transition-colors duration-150",
        on ? "text-accent" : "text-dim hover:text-ink",
        className,
      )}
    >
      {glyph}
      {value === null || value === undefined ? (
        on ? (
          <span className="text-accent">{label}</span>
        ) : null
      ) : (
        <span className="num">{count(value)}</span>
      )}
    </button>
  );
}

function DropMedia({
  drop,
  pictures,
  gallery,
  boom,
  onDoubleTap,
  onOpen,
  onWho,
}: {
  drop: Drop;
  pictures: Asset[];
  gallery: boolean;
  boom: boolean;
  onDoubleTap: () => void;
  onOpen?: () => void;
  onWho: () => void;
}) {
  const [page, setPage] = useState(0);
  const strip = useRef<HTMLDivElement | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  const player = useRef<HTMLVideoElement | null>(null);
  const sound = useRef<HTMLAudioElement | null>(null);

  const press = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (press.current) window.clearTimeout(press.current);
    },
    [],
  );
  function singlePress() {
    if (!onOpen) return;
    if (press.current) window.clearTimeout(press.current);
    press.current = window.setTimeout(() => {
      press.current = null;
      onOpen();
    }, 220);
  }
  function doublePress() {
    if (press.current) {
      window.clearTimeout(press.current);
      press.current = null;
    }
    onDoubleTap();
  }
  const { muted, gate, setMuted } = useSoundSwitch();
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState(false);

  const taps = drop.mentions?.length ? drop.mentions.length : 0;
  // The same test the page asks before it hands this card somewhere to open:
  // see `dropIsClip`.
  const clip = dropIsClip(drop);
  const tune = Boolean(drop.soundtrack?.content_url) && !dropIsSound(drop);
  const tuneMedia = useMediaUrl(drop.soundtrack?.content_url, near);

  /**
   * The clip is fetched when the card comes near the screen and played only
   * while most of it is on it — the app's `_inFront` and `_appAwake`.
   *
   * This is the difference between a feed and a download queue. Every video
   * card used to mount its own player and start it, so opening Drops fetched
   * every clip in the page at once and played all of them at once. Nothing a
   * reader cannot see is asked for, and nothing they have left behind keeps
   * talking.
   */
  useEffect(() => {
    if (!clip && !tune) return;
    const node = frame.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setNear(true);
      setInView(true);
      return;
    }
    const watcher = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) setNear(true);
        setInView(entry.intersectionRatio >= 0.6);
      },
      { threshold: [0, 0.6, 1] },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [clip, tune]);

  useEffect(() => {
    const element = player.current;
    if (!element) return;
    if (!inView) {
      element.pause();
      return;
    }
    // `play()` is only ever a request: a browser that refuses an unmuted
    // autoplay leaves the clip on its still, which is what it looks like.
    void element.play().catch(() => undefined);
  }, [inView, near, gate]);

  useEffect(() => {
    const element = sound.current;
    if (!element) return;
    if (!inView || !tuneMedia.src || muted) {
      element.pause();
      releaseEar(element);
      return;
    }
    claimEar(element);
    void element.play().catch(() => undefined);
  }, [inView, tuneMedia.src, muted, gate]);

  useEffect(() => {
    const element = sound.current;
    return () => {
      if (element) releaseEar(element);
    };
  }, []);

  function go(next: number) {
    const node = strip.current;
    if (!node) return;
    node.scrollTo({ left: node.clientWidth * next, behavior: "smooth" });
  }

  const veilNote = drop.mine ? "Yours. Everybody else sees it covered." : null;

  return (
    <SensitiveVeil
      sensitive={drop.sensitive}
      openable={drop.openable}
      cover={dropStill(drop)}
      note={veilNote}
      hideable
      aspect={drop.ratio ?? undefined}
      // The cover has to be the box the picture is drawn in, or the card
      // changes height the moment somebody lifts it — so it is the same box,
      // worked out by the same function: see `frameBox`.
      frame={frameBox(drop.ratio)}
    >
      <div className="relative">
        <div
          ref={frame}
          className="relative overflow-hidden bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
          style={frameBox(drop.ratio)}
          onClick={onOpen ? singlePress : undefined}
          onDoubleClick={(event) => {
            event.preventDefault();
            doublePress();
          }}
        >
          {clip ? (
            // A clip the poster dropped as a single upload plays where the card
            // would otherwise freeze on its poster frame — but only while it is
            // the card in front of the reader, and silent unless the speaker
            // was turned on. The still underneath is what the card shows before
            // the bytes arrive, which is the app's `dropPictureTile` order.
            <div className="relative size-full">
              {drop.asset?.thumbnail_url ? (
                <AuthedImage
                  src={drop.asset.thumbnail_url}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                  quiet
                />
              ) : null}
              {near ? (
                <AuthedVideo
                  src={drop.asset?.content_url ?? null}
                  className="relative size-full object-cover"
                  controls={false}
                  autoPlay={inView}
                  loop
                  muted={muted}
                  quiet
                  videoRef={player}
                />
              ) : null}
            </div>
          ) : gallery ? (
            <>
              <div
                ref={strip}
                onScroll={(event) => {
                  const node = event.currentTarget;
                  if (!node.clientWidth) return;
                  setPage(Math.round(node.scrollLeft / node.clientWidth));
                }}
                className="no-scrollbar flex size-full snap-x snap-mandatory overflow-x-auto"
              >
                {pictures.map((picture, index) => (
                  <div
                    key={`${picture.content_url}:${index}`}
                    className="size-full shrink-0 snap-center"
                  >
                    <div className="relative size-full">
                      {/* The small copy first and the full one over it, which is
                          the app's `dropPictureTile`: a picture on the screen
                          before a large one has crossed the network. The full
                          copy is only asked for on the page being looked at. */}
                      <AuthedImage
                        src={picture.thumbnail_url || picture.content_url}
                        alt={
                          drop.body
                            ? `Photo from ${nameOf(drop.author)}`
                            : "Photo"
                        }
                        className="size-full object-cover"
                      />
                      {index === page &&
                      picture.thumbnail_url &&
                      picture.content_url ? (
                        <AuthedImage
                          src={picture.content_url}
                          alt=""
                          className="absolute inset-0 size-full object-cover"
                          lead="240px 0px"
                          quiet
                        />
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
              {pictures.length > 1 ? (
                <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center">
                  <div className="flex items-center gap-1.5 rounded-full bg-[rgb(8_8_12_/_0.38)] px-2 py-1.5 backdrop-blur-sm">
                    {pictures.map((_, index) => (
                      <span
                        key={`dot:${index}`}
                        className={cn(
                          "size-1.5 rounded-full bg-white transition",
                          page === index ? "opacity-100" : "opacity-45",
                        )}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
              {pictures.length > 1 ? (
                <span className="pointer-events-none absolute end-2.5 top-2.5 rounded-full bg-[rgb(8_8_12_/_0.55)] px-2 py-0.5 text-[10.5px] font-bold text-white backdrop-blur-sm">
                  {page + 1}/{pictures.length}
                </span>
              ) : null}
              {page > 0 ? (
                <button
                  type="button"
                  onClick={() => go(page - 1)}
                  aria-label={tr("Previous picture")}
                  title={tr("Previous picture")}
                  className="absolute inset-y-0 left-0 w-10"
                />
              ) : null}
              {page < pictures.length - 1 ? (
                <button
                  type="button"
                  onClick={() => go(page + 1)}
                  aria-label={tr("Next picture")}
                  title={tr("Next picture")}
                  className="absolute inset-y-0 right-0 w-10"
                />
              ) : null}
            </>
          ) : drop.asset?.content_url ? (
            <div className="relative size-full">
              <AuthedImage
                src={drop.asset.thumbnail_url || drop.asset.content_url}
                alt={drop.body ? `Photo from ${nameOf(drop.author)}` : "Photo"}
                className="size-full object-cover"
              />
              {drop.asset.thumbnail_url ? (
                <AuthedImage
                  src={drop.asset.content_url}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                  lead="240px 0px"
                  quiet
                />
              ) : null}
            </div>
          ) : (
            <div className="flex size-full items-center justify-center text-dim">
              <ImageOff className="size-7" aria-hidden />
            </div>
          )}

          {/* A single tap on a picture that names somebody asks who is in it.
              Only where the mention line is not already on the card — see the
              app's `dropTagsOn`: two doors onto the same list is one too many. */}
          {taps > 1 ? (
            <button
              type="button"
              onClick={onWho}
              aria-label={tr("Who is in it")}
              title={tr("Who is in it")}
              className="absolute inset-0"
            />
          ) : null}

          {clip || tune ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                const next = !muted;
                setMuted(next);
                const element = sound.current;
                if (!element) return;
                if (next) {
                  releaseEar(element);
                  return;
                }
                claimEar(element);
                element.muted = false;
                void element.play().catch(() => undefined);
              }}
              aria-label={muted ? "Unmute" : "Mute"}
              title={muted ? "Unmute" : "Mute"}
              aria-pressed={!muted}
              className="absolute end-2.5 top-2.5 flex size-9 items-center justify-center rounded-full bg-[rgb(8_8_12_/_0.52)] text-white backdrop-blur-sm transition hover:bg-[rgb(8_8_12_/_0.68)]"
            >
              {muted ? (
                <VolumeX className="size-4" aria-hidden />
              ) : (
                <Volume2 className="size-4" aria-hidden />
              )}
            </button>
          ) : null}

          {tune ? (
            <audio
              ref={sound}
              src={tuneMedia.src ?? undefined}
              preload="metadata"
              muted={muted}
            />
          ) : null}

          {drop.tag ? (
            <span className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-[rgb(8_8_12_/_0.62)] px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
              <Tag className="size-3" aria-hidden />
              {drop.tag}
            </span>
          ) : null}

          {boom ? (
            <span
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              aria-hidden
            >
              <Heart className="size-[118px] fill-white text-white drop-shadow-[0_6px_20px_rgb(0_0_0_/_0.45)] animate-fade-up" />
            </span>
          ) : null}
        </div>
      </div>
    </SensitiveVeil>
  );
}

/**
 * A drop that is nothing but sound.
 *
 * The one card in the feed whose subject is heard rather than looked at, and
 * the one card drawn as a record sleeve rather than as a post: the artwork
 * fills the width, its own picture blurred behind it as the room it sits in,
 * and the player lies underneath on that same dark ground. Everything above the
 * acts row is the sound.
 *
 * It is the whole card's colour, which is why the scrim is over a *picture* and
 * not over the page: a sound with no cover has no picture to tint the room, so
 * the room is built from the theme's own dark instead of being left white.
 */
function SoundCard({ drop }: { drop: Drop }) {
  const { toast } = useToast();
  const element = useRef<HTMLAudioElement | null>(null);
  const frame = useRef<HTMLDivElement | null>(null);
  const media = useMediaUrl(drop.asset?.content_url);
  const still = dropStill(drop);
  const seconds = drop.asset?.duration_ms ? drop.asset.duration_ms / 1000 : 0;
  const title = drop.title?.trim() || "Wave";
  const [playing, setPlaying] = useState(false);
  const { muted, gate, setMuted } = useSoundSwitch();
  const [at, setAt] = useState(0);
  const [read, setRead] = useState(0);
  const total = read > 0 ? read : seconds;
  const position = total > 0 ? Math.min(at, total) : at;
  const progress = total > 0 ? Math.min(1, Math.max(0, position / total)) : 0;
  // The card's own sound is heard on its own element rather than on the music
  // bar's, which is what keeps the bar out of a drop: the bar is the *Audio*
  // section's player, and a post's sound is not a track somebody put on. The
  // one-ear rule still holds — this element takes the ear off whatever had it —
  // so a drop's sound and a convo's voice note still cannot talk over each other.
  const held = useSyncExternalStore(
    subscribeEar,
    () => (element.current ? holdsEar(element.current) : false),
    () => false,
  );
  const playable =
    Boolean(media.src) &&
    drop.asset?.available !== false &&
    drop.asset?.purged_at == null;

  useEffect(() => {
    const node = element.current;
    return () => {
      if (node) releaseEar(node);
    };
  }, []);

  useEffect(() => {
    const node = element.current;
    if (node) node.muted = muted;
  }, [muted]);

  /**
   * The sound follows the card, the way the app's does: it starts when this is
   * the card in front of the reader and pauses when they scroll past it, so a
   * sound never comes from a post nobody can see. A pause the reader asked for
   * by hand is theirs, and is only forgotten once the card has left the screen
   * and come back — the stop-and-return the app keeps.
   */
  const [active, setActive] = useState(false);
  const pausedByHand = useRef(false);
  useEffect(() => {
    const node = frame.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setActive(true);
      return;
    }
    const watcher = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setActive(entry.intersectionRatio >= 0.6);
      },
      { threshold: [0, 0.6, 1] },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (active) return;
    pausedByHand.current = false;
  }, [active]);

  useEffect(() => {
    const node = element.current;
    if (!node) return;
    if (!active || !playable || pausedByHand.current) {
      node.pause();
      return;
    }
    node.muted = muted;
    claimEar(node);
    void node.play().catch(() => {
      if (muted) return;
      node.muted = true;
      void node.play().catch(() => undefined);
    });
  }, [active, muted, playable, gate]);

  // The bar follows the finger while it is held and the sound only when it is
  // let go. A `seek` on every move of a drag would write `currentTime` a hundred
  // times a second against a buffer the browser is still filling, which is how
  // a scrub turns into a stutter.
  const bar = useRef<HTMLDivElement | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const shown = scrub ?? progress;

  function toggle() {
    const node = element.current;
    if (!node || !playable) {
      toast({ title: tr("The Wave is not here any more."), tone: "error" });
      return;
    }
    if (!node.paused) {
      pausedByHand.current = true;
      node.pause();
      return;
    }
    pausedByHand.current = false;
    if (
      node.ended ||
      (Number.isFinite(node.duration) && node.currentTime >= node.duration)
    ) {
      node.currentTime = 0;
      setAt(0);
    }
    if (muted) {
      setMuted(false);
      node.muted = false;
    }
    claimEar(node);
    void node.play().catch(() => undefined);
  }

  /** The ten-second hops. Before the first press they are the first press. */
  function nudge(delta: number) {
    const node = element.current;
    if (!node || node.paused || total <= 0) {
      toggle();
      return;
    }
    node.currentTime = Math.min(total, Math.max(0, node.currentTime + delta));
    setAt(node.currentTime);
  }

  function ratioAt(clientX: number) {
    const box = bar.current?.getBoundingClientRect();
    if (!box?.width) return null;
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  }

  function grab(event: PointerEvent<HTMLDivElement>) {
    if (total <= 0) return;
    const ratio = ratioAt(event.clientX);
    if (ratio === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setScrub(ratio);
  }

  function glide(event: PointerEvent<HTMLDivElement>) {
    if (scrub === null) return;
    const ratio = ratioAt(event.clientX);
    if (ratio !== null) setScrub(ratio);
  }

  function letGo(event: PointerEvent<HTMLDivElement>) {
    if (scrub === null) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const node = element.current;
    if (node && total > 0) {
      node.currentTime = total * scrub;
      setAt(node.currentTime);
    }
    setScrub(null);
  }

  return (
    <div ref={frame} className="relative overflow-hidden pb-4 pt-7 text-white">
      <SoundRoom drop={drop} />

      <div className="relative px-6">
        <div className="mx-auto w-[70%] max-w-[272px]">
          <div className="relative aspect-square overflow-hidden rounded-[18px] shadow-[0_20px_48px_rgb(0_0_0_/_0.42)]">
            {still?.content_url ? (
              <AuthedImage
                src={still.content_url}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <span className="flex size-full items-center justify-center bg-[color-mix(in_srgb,var(--accent)_26%,transparent)]">
                <Music2 className="size-16 opacity-90" aria-hidden />
              </span>
            )}
          </div>
        </div>

        <span className="mx-auto mt-5 flex w-fit items-center gap-1.5 rounded-full bg-[rgb(8_8_12_/_0.5)] px-3 py-1.5 text-[12px] font-semibold backdrop-blur-sm">
          <Music2 className="size-3.5" aria-hidden />
          {soundKind(drop.sound_kind ?? "")}
        </span>

        <p className="mt-3 line-clamp-2 text-center text-[22px] font-semibold leading-[1.2] tracking-[-0.02em]">
          {title}
        </p>

        <div className="mt-6 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => nudge(-10)}
            aria-label={tr("Back 10 seconds")}
            title={tr("Back 10 seconds")}
            className="relative flex size-11 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <RotateCcw className="size-[22px]" strokeWidth={1.75} aria-hidden />
            <span className="absolute text-[8.5px] font-bold leading-none">
              10
            </span>
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-label={playing ? "Pause" : "Play"}
            title={playing ? "Pause" : "Play"}
            className={cn(
              "flex size-16 items-center justify-center rounded-full bg-white text-[var(--solid)] transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
              playable ? "hover:scale-[1.05] active:scale-95" : "opacity-60",
            )}
          >
            {playing ? (
              <Pause className="size-7 fill-current" aria-hidden />
            ) : (
              <Play
                className="size-7 translate-x-[2px] fill-current"
                aria-hidden
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => nudge(10)}
            aria-label={tr("Forward 10 seconds")}
            title={tr("Forward 10 seconds")}
            className="relative flex size-11 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <RotateCw className="size-[22px]" strokeWidth={1.75} aria-hidden />
            <span className="absolute text-[8.5px] font-bold leading-none">
              10
            </span>
          </button>
        </div>

        <div className="mt-6">
          <div
            ref={bar}
            role="slider"
            aria-label={tr("Seek")}
            aria-valuemin={0}
            aria-valuemax={Math.round(total)}
            aria-valuenow={Math.round(shown * total)}
            onPointerDown={grab}
            onPointerMove={glide}
            onPointerUp={letGo}
            onPointerCancel={letGo}
            tabIndex={total > 0 ? 0 : -1}
            onKeyDown={(event) => {
              const node = element.current;
              if (!node || total <= 0) return;
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                return;
              event.preventDefault();
              const step = event.key === "ArrowLeft" ? -5 : 5;
              node.currentTime = Math.min(total, Math.max(0, position + step));
              setAt(node.currentTime);
            }}
            // A three-point rule is not a target. The rule is the whole of what
            // is drawn and the padding is the whole of what is pressed, so the
            // bar can stay this thin and still be caught by a thumb — and the
            // ring goes on the rule, because a ring around the padding would be
            // a box drawn around nothing.
            className={cn(
              "relative -my-2 py-2 focus-visible:outline-none [&:focus-visible>div]:ring-2 [&:focus-visible>div]:ring-white/80",
              total > 0 ? "cursor-pointer" : "cursor-default",
            )}
          >
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-white"
                style={{ width: `${shown * 100}%` }}
              />
            </div>
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_1px_5px_rgb(0_0_0_/_0.45)]"
              style={{ left: `${shown * 100}%` }}
            />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <span className="text-[12.5px] tabular-nums text-white/75">
            <span className={cn(held && "font-semibold text-white")}>
              {duration(position)}
            </span>
            <span className="text-white/45"> / {duration(total)}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              const node = element.current;
              const next = !muted;
              setMuted(next);
              if (node) node.muted = next;
            }}
            aria-label={muted ? "Unmute" : "Mute"}
            title={muted ? "Unmute" : "Mute"}
            aria-pressed={muted}
            className="flex size-9 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {muted ? (
              <VolumeX className="size-4" aria-hidden />
            ) : (
              <Volume2 className="size-4" aria-hidden />
            )}
          </button>
        </div>
      </div>

      <audio
        ref={element}
        src={media.src ?? undefined}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
        }}
        onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          setRead(Number.isFinite(value) ? value : 0);
        }}
      />
    </div>
  );
}

/**
 * The room a sound's sleeve sits in.
 *
 * The sound's own cover, blown up past reading and blurred, with a flat scrim
 * over it: inside the player the card's one colour is then the sound's own, and
 * everything drawn on that block stands on a picture rather than on the page.
 * The card's own head and foot stay where they were, on the surface every other
 * card is drawn on — the room is the player's, not the post's.
 *
 * A sound with no cover has no picture to tint the room, so the room is built
 * from the theme's own dark with the accent in it: the same sleeve, in the one
 * colour the account already owns.
 */
function SoundRoom({ drop }: { drop: Drop }) {
  const still = dropStill(drop);
  if (!still?.content_url) {
    return (
      <span
        className="absolute inset-0 bg-[color-mix(in_srgb,var(--solid)_88%,var(--accent))]"
        aria-hidden
      />
    );
  }
  return (
    <>
      <AuthedImage
        src={still.thumbnail_url || still.content_url}
        alt=""
        className="absolute inset-0 size-full scale-110 object-cover blur-2xl"
        quiet
      />
      <span className="absolute inset-0 bg-[rgb(8_8_12_/_0.6)]" aria-hidden />
    </>
  );
}

function soundKind(kind: string) {
  const words: Record<string, string> = {
    song: "Music",
    voice: "Voice",
    podcast: "Podcast",
    audiobook: "Audiobook",
    live: "Live",
  };
  return words[kind] ?? "Wave";
}

/** The sheet a tap on a picture opens: who the post names. `openDropTags`. */
function WhoIsIn({
  open,
  people,
  onClose,
}: {
  open: boolean;
  people: UserCard[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  return (
    <Modal open={open} onClose={onClose} title={tr("Who is in it")} size="sm">
      <div className="pb-2">
        {people.map((person) => (
          <button
            key={person.id}
            type="button"
            onClick={() => {
              onClose();
              navigate(`/profile/${person.username}`);
            }}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
          >
            <Avatar user={person} size={36} />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold">
                {nameOf(person)}
              </span>
              <span className="block truncate text-[12px] text-dim">
                @{person.username}
              </span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
