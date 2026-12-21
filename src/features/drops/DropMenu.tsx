import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellOff,
  Bookmark,
  ChartColumn,
  Eye,
  EyeOff,
  Flag,
  Clock,
  ImageDown,
  ListPlus,
  Pencil,
  Pin,
  ThumbsDown,
  Trash,
  UserRound,
  X,
} from "lucide-react";
import { FaRegCommentDots } from "react-icons/fa6";
import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/utils/cn";
import { Modal, ConfirmDialog } from "@/components/overlays/Modal";
import { ReportSheet } from "@/features/report/ReportSheet";
import { ApiError, errorMessage } from "@/utils/errors";
import { mediaBlob } from "@/utils/mediaCache";
import { lockScroll } from "@/utils/scrollLock";
import { useSaved } from "@/hooks/useSaved";
import { useLater } from "@/hooks/useLater";
import { savedKindOf } from "@/store/saved";
import { useToast } from "@/hooks/useToast";
import { dropsService, type DropReaderFlags } from "@/services/drops.service";
import type { Drop } from "@/types/api";
import { dropBase, dropIsSound, dropIsVibe } from "./model";
import { tr } from "@/i18n/live";

/**
 * The ⋮ on a card, ported from `showDropMenu` in `screens/drop_sheets.dart`.
 *
 * The app's menu is two lists sharing one head: a reader's rows, and — on my
 * own post — the back of the card instead. Both are here in the app's own order
 * with the app's own words, and every row is a real call.
 *
 * The two rows that cannot mean on a web page exactly what they mean on a phone
 * say what they do instead, and are drawn only where they can do it:
 *
 * - *Save to gallery* writes to the photo roll, which no web page may touch. The
 *   row is here on a single picture and brings the bytes down through this
 *   account's own credentials into the browser's downloads. Its second line says
 *   that, so nobody presses it expecting their phone's album.
 * - *Add to a playlist* opens the app's folder picker for a sound. The web's
 *   shelf lives at the sound's own page, so the row hands the drop to whoever
 *   draws the page and that page opens the shelf list — see `onPlaylist`.
 */
export function DropMenu({
  drop,
  open,
  onClose,
  onRemoved,
  onEdit,
  onStats,
  onPlaylist,
  onChanged,
  onUpdated,
  anchor,
  placement = "sheet",
}: {
  drop: Drop;
  open: boolean;
  onClose: () => void;
  /** The ⋮ that opened it: given, the menu opens under it as a dropdown. */
  anchor?: RefObject<HTMLElement | null>;
  placement?: "sheet" | "right";
  /** It is gone from this reader's feed — hidden, or taken down by its author. */
  onRemoved?: () => void;
  /** Open this post in the composer. Drawn only where the caller can do it. */
  onEdit?: () => void;
  /** Open the statistics sheet. Own posts only, as the app draws it. */
  onStats?: () => void;
  /** Open the shelf picker for this sound. Drawn only where a caller has one. */
  onPlaylist?: () => void;
  /** Something about this row changed — the card should ask again. */
  onChanged?: () => void;
  /** The server's own row after a write, so the card draws it at once. */
  onUpdated?: (drop: Drop) => void;
}) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { has, toggle: toggleSaved } = useSaved();
  const later = useLater();
  const [report, setReport] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [mutedChoice, setMutedChoice] = useState<boolean | null>(null);
  const [hiddenChoice, setHiddenChoice] = useState<boolean | null>(null);

  const flags = drop as Drop & DropReaderFlags;
  const muted = mutedChoice ?? flags.muted === true;
  const hidden = hiddenChoice ?? flags.hidden === true;
  const saved = has(savedKindOf(drop), drop.id);
  const base = dropBase(drop);
  const name = drop.author.name || drop.author.username;
  const pinned = (drop as Drop & { pinned?: boolean }).pinned === true;

  /** Shut the sheet, say what happened, and let the card ask again. */
  function done(message: string) {
    onClose();
    toast({ title: message, tone: "success" });
    onChanged?.();
  }

  function failed(error: unknown) {
    toast({
      title: tr("That did not work"),
      description: errorMessage(error),
      tone: "error",
    });
  }

  const hide = useMutation({
    mutationFn: (on: boolean) => dropsService.hide(base, drop.id, on),
    onSuccess: (_data, on) => {
      onClose();
      setHiddenChoice(on);
      onChanged?.();
      if (on) {
        onRemoved?.();
        toast({
          title: tr("You will not be shown that again."),
          tone: "success",
          action: { label: "Undo", onAction: () => void undoHide() },
        });
      } else {
        toast({ title: tr("You will be shown that again."), tone: "success" });
      }
    },
    onError: failed,
  });

  const mute = useMutation({
    mutationFn: () => dropsService.muteAuthor(drop.author.id),
    onSuccess: () => {
      onClose();
      setMutedChoice(true);
      void queryClient.invalidateQueries({ queryKey: ["drops"] });
      onChanged?.();
      toast({
        title: `Nothing more from ${name}.`,
        tone: "success",
        action: { label: "Undo", onAction: () => void unmute() },
      });
    },
    onError: failed,
  });

  async function undoHide() {
    try {
      await dropsService.hide(base, drop.id, false);
      setHiddenChoice(false);
      onChanged?.();
      toast({ title: tr("You will be shown that again."), tone: "success" });
    } catch (error) {
      failed(error);
    }
  }

  async function unmute() {
    try {
      await dropsService.muteAuthor(drop.author.id, false);
      setMutedChoice(false);
      onChanged?.();
      toast({ title: `You will see ${name} again.`, tone: "success" });
    } catch (error) {
      failed(error);
    }
  }

  const less = useMutation({
    mutationFn: () => dropsService.muteFormat(drop.format ?? ""),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["drops"] });
      done(`Fewer ${drop.format_label} from now on.`);
    },
    onError: failed,
  });

  const trash = useMutation({
    mutationFn: () => dropsService.remove(base, drop.id),
    onSuccess: () => {
      onRemoved?.();
      done("Taken down.");
    },
    onError: failed,
  });

  /**
   * My own post's two doors, turned and reported.
   *
   * One `PATCH` for both, because that is the shape the edit route takes — and
   * because a post has other fields that a door press has no business touching.
   * The answer is the whole fresh row, so the invalidated read draws the card
   * from the server's own copy rather than from a guess about what the server
   * did with it.
   */
  async function toggleDoor(field: "comments_off" | "likes_off") {
    if (busy) return;
    const next = !drop[field];
    setBusy(field);
    try {
      const answer = await dropsService.edit(base, drop.id, { [field]: next });
      const fresh = answer.drop ?? answer.vibe;
      if (fresh) onUpdated?.(fresh);
      void queryClient.invalidateQueries({ queryKey: ["drop", drop.id] });
      onChanged?.();
      onClose();
      toast({
        title:
          field === "comments_off"
            ? next
              ? "Comments are off."
              : "Comments are on."
            : next
              ? "Felt count hidden."
              : "Felt count shown.",
        tone: "success",
      });
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  }

  async function togglePin() {
    if (busy) return;
    const next = !pinned;
    setBusy("pin");
    try {
      const answer = await dropsService.pin(base, drop.id, next);
      const fresh = answer.drop ?? answer.vibe;
      if (fresh) onUpdated?.(fresh);
      void queryClient.invalidateQueries({ queryKey: ["drop", drop.id] });
      void queryClient.invalidateQueries({
        queryKey: ["pinned", drop.author.username],
      });
      onChanged?.();
      onClose();
      toast({
        title: next ? "Pinned to your profile." : "Removed from your profile.",
        tone: "success",
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === "too_many_pins") {
        const cap = Number(error.fields?.max ?? 3) || 3;
        toast({
          title: `You can pin ${cap} per shelf. Unpin one first.`,
          tone: "error",
        });
      } else {
        failed(error);
      }
    } finally {
      setBusy(null);
    }
  }

  /**
   * Bring a picture down to this computer.
   *
   * The web's answer to the app's *Save to gallery*, and the same two steps in
   * the same order: the bytes come down through this account's own credentials,
   * and then the browser's own download puts them where this machine keeps its
   * files. The picture's own name is used when the server kept one.
   */
  async function keepPicture() {
    if (busy) return;
    const url = drop.asset?.content_url;
    if (!url) {
      toast({ title: tr("There is no picture to save."), tone: "error" });
      return;
    }
    setBusy("keep");
    try {
      const blob = await mediaBlob(url);
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = drop.asset?.original_name || `xelvic-${drop.id}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(href);
      onClose();
      toast({
        title: tr("Saved."),
        description: tr("It is in this computer's downloads."),
        tone: "success",
      });
    } catch (error) {
      toast({
        title: tr("Could not bring the picture down."),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setBusy(null);
    }
  }

  const dense = Boolean(anchor) || placement === "right";

  const Row = (props: {
    icon: ReactNode;
    label: string;
    line?: string;
    onClick: () => void;
    danger?: boolean;
    accent?: boolean;
    trailing?: ReactNode;
  }) => <MenuRow {...props} dense={dense} />;

  const rows = (
    <>
      <Row
        accent={saved}
        icon={
          <Bookmark
            className={saved ? "size-[18px] fill-current" : "size-[18px]"}
          />
        }
        label={saved ? "Saved" : "Save"}
        onClick={() => {
          void toggleSaved(savedKindOf(drop), drop.id, !saved);
          onChanged?.();
        }}
      />

      {drop.kind === "video" && !dropIsVibe(drop) ? (
        <Row
          accent={later.has(drop.id)}
          icon={
            <Clock
              className={
                later.has(drop.id) ? "size-[18px] fill-current" : "size-[18px]"
              }
            />
          }
          label={later.has(drop.id) ? "In Watch later" : "Watch later"}
          onClick={() => {
            void later.toggle(drop.id, !later.has(drop.id));
            onChanged?.();
          }}
        />
      ) : null}

      {dropIsSound(drop) && onPlaylist ? (
        <Row
          icon={<ListPlus className="size-[18px]" />}
          label="Add to a playlist"
          onClick={() => {
            onClose();
            onPlaylist();
          }}
        />
      ) : null}

      {/* Only a single picture: a gallery is several files and one "save"
              row over it would not say which, and a clip is a different kind of
              file with its own answer on a page. */}
      {drop.kind === "image" && drop.asset?.content_url ? (
        <Row
          icon={<ImageDown className="size-[18px]" />}
          label="Save to gallery"
          line="Keeps a copy in this computer's downloads."
          onClick={() => void keepPicture()}
        />
      ) : null}

      {drop.mine ? (
        <>
          {onStats ? (
            <Row
              icon={<ChartColumn className="size-[18px]" />}
              label="See statistics"
              onClick={() => {
                onClose();
                onStats();
              }}
            />
          ) : null}
          <Row
            icon={<FaRegCommentDots className="size-[18px]" />}
            label={drop.comments_off ? "Turn on comments" : "Turn off comments"}
            trailing={<StatePill on={!drop.comments_off} />}
            onClick={() => void toggleDoor("comments_off")}
          />
          <Row
            icon={
              drop.likes_off ? (
                <Bell className="size-[18px]" />
              ) : (
                <BellOff className="size-[18px]" />
              )
            }
            label={drop.likes_off ? "Show felt count" : "Hide felt count"}
            line={drop.likes_off ? undefined : "Only you will see it."}
            trailing={<StatePill on={!drop.likes_off} />}
            onClick={() => void toggleDoor("likes_off")}
          />
          <Row
            accent={pinned}
            icon={
              <Pin
                className={pinned ? "size-[18px] fill-current" : "size-[18px]"}
              />
            }
            label={pinned ? "Unpin from profile" : "Pin to profile"}
            onClick={() => void togglePin()}
          />
          {onEdit ? (
            <Row
              icon={<Pencil className="size-[18px]" />}
              label="Update"
              onClick={() => {
                onClose();
                onEdit();
              }}
            />
          ) : null}
          <div className="mx-3 my-2 h-px bg-line" />
          <Row
            danger
            icon={<Trash className="size-[18px]" />}
            label="Take it down"
            onClick={() => {
              onClose();
              setConfirmTrash(true);
            }}
          />
        </>
      ) : (
        <>
          <Row
            icon={<UserRound className="size-[18px]" />}
            label="About this account"
            onClick={() => {
              onClose();
              navigate(`/profile/${drop.author.username}`);
            }}
          />
          <Row
            icon={
              hidden ? (
                <Eye className="size-[18px]" />
              ) : (
                <EyeOff className="size-[18px]" />
              )
            }
            label={hidden ? "Interested" : "Not interested"}
            line={hidden ? undefined : "You will not be shown that again."}
            onClick={() => hide.mutate(!hidden)}
          />
          {/* Only on a post the content read filed under a kind, because
                  there is nothing to say no to on an unfiled one — and the row
                  names the kind with the server's own word for it, so the menu
                  never offers to mute a string nobody can see. */}
          {drop.format && drop.format_label ? (
            <Row
              icon={<ThumbsDown className="size-[18px]" />}
              label={`Less ${drop.format_label}`}
              line="You will see fewer of these. Nothing else changes."
              onClick={() => less.mutate()}
            />
          ) : null}
          <Row
            icon={
              muted ? (
                <Bell className="size-[18px]" />
              ) : (
                <BellOff className="size-[18px]" />
              )
            }
            label={muted ? "Unmute" : "Mute"}
            onClick={() => (muted ? void unmute() : mute.mutate())}
          />
          <div className="mx-3 my-2 h-px bg-line" />
          <Row
            icon={<Flag className="size-[18px]" />}
            label="Report"
            line={`A moderator looks at it. ${name} is not told.`}
            onClick={() => {
              onClose();
              setReport(true);
            }}
          />
        </>
      )}
    </>
  );

  return (
    <>
      {anchor ? (
        open ? (
          <AnchoredMenu
            anchor={anchor}
            label={`${name} menu`}
            onClose={onClose}
          >
            {rows}
          </AnchoredMenu>
        ) : null
      ) : placement === "right" ? (
        open ? (
          <PopupMenu
            name={name}
            handle={drop.author.username}
            avatar={drop.author.avatar ?? null}
            label={`${name} menu`}
            onClose={onClose}
          >
            {rows}
          </PopupMenu>
        ) : null
      ) : (
        <Modal
          open={open}
          onClose={onClose}
          title={name}
          description={`@${drop.author.username}`}
          size="sm"
          lead={<Avatar user={drop.author} size={36} />}
        >
          <div className="px-2 py-2">{rows}</div>
        </Modal>
      )}

      <ReportSheet
        open={report}
        onClose={() => setReport(false)}
        kind={dropIsVibe(drop) ? "vibe" : "drop"}
        id={drop.id}
        who={name}
        handle={drop.author.username}
        avatar={drop.author.avatar}
        preview={drop.body}
      />

      <ConfirmDialog
        open={confirmTrash}
        onClose={() => setConfirmTrash(false)}
        onConfirm={() => trash.mutate()}
        title={tr("Take it down?")}
        body="It comes off everybody's feed, and off your profile."
        note="This cannot be undone."
        confirmLabel="Take it down"
        destructive
        loading={trash.isPending}
        icon={<Trash className="size-4" />}
      />
    </>
  );
}

function MenuRow({
  icon,
  label,
  line,
  onClick,
  danger,
  accent,
  trailing,
  dense,
}: {
  icon: ReactNode;
  label: string;
  line?: string;
  onClick: () => void;
  danger?: boolean;
  accent?: boolean;
  trailing?: ReactNode;
  dense?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full items-center rounded-lg text-left transition-colors duration-150 hover:bg-ink-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        dense ? "min-h-8 gap-2.5 px-2 py-1" : "min-h-9 gap-3 px-3 py-2",
      )}
    >
      <span
        className={cn(
          "grid size-[18px] shrink-0 place-items-center",
          danger
            ? "text-bad"
            : accent
              ? "text-accent"
              : "text-dim group-hover:text-ink",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block font-medium",
            dense ? "text-[13px]" : "text-[14px]",
            danger ? "text-bad" : "text-ink",
          )}
        >
          {label}
        </span>
        {line ? (
          <span
            className={cn(
              "block text-dim",
              dense ? "mt-px text-[11px] leading-[1.35]" : "mt-0.5 text-[12px] leading-[1.4]",
            )}
          >
            {line}
          </span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
    </button>
  );
}

function StatePill({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        "text-[11px] font-semibold transition-colors duration-150",
        on ? "text-accent" : "text-dim",
      )}
    >
      {on ? "On" : "Off"}
    </span>
  );
}

function PopupMenu({
  name,
  handle,
  avatar,
  label,
  onClose,
  children,
}: {
  name: string;
  handle: string;
  avatar: string | null;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const release = lockScroll();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    window.setTimeout(
      () => panel.current?.querySelector<HTMLElement>("button")?.focus(),
      20,
    );
    return () => {
      window.removeEventListener("keydown", onKey);
      release();
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[80]" role="presentation">
      <button
        type="button"
        tabIndex={-1}
        onClick={onClose}
        aria-label={tr("Close")}
        title={tr("Close")}
        className="absolute inset-0 bg-[rgb(8_8_12_/_0.45)]"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="absolute end-4 top-[88px] flex max-h-[min(74dvh,540px)] w-[min(320px,calc(100vw-32px))] flex-col overflow-hidden rounded-[16px] border border-line bg-card shadow-[0_18px_40px_rgb(0_0_0/0.5)] motion-safe:animate-pop-in"
      >
        <header className="flex items-center gap-2.5 border-b border-line px-3.5 py-3">
          <Avatar user={{ name, username: handle, avatar }} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium">{name}</p>
            <p className="truncate text-[11.5px] text-dim">@{handle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr("Close")}
            title={tr("Close")}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition-colors hover:bg-ink-6 hover:text-ink"
          >
            <X className="size-[16px]" />
          </button>
        </header>
        <div className="[scrollbar-width:thin] [scrollbar-color:color-mix(in_srgb,var(--dim)_30%,transparent)_transparent] min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function AnchoredMenu({
  anchor,
  label,
  onClose,
  children,
}: {
  anchor: RefObject<HTMLElement | null>;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ top: number; right: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const node = anchor.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        onClose();
        return;
      }
      const width = 272;
      const left = Math.min(
        Math.max(8, rect.right - width),
        Math.max(8, window.innerWidth - width - 8),
      );
      setBox({
        top: Math.round(rect.bottom + 6),
        right: Math.max(8, Math.round(window.innerWidth - left - width)),
      });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor, onClose]);

  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panel.current?.contains(target)) return;
      if (anchor.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [anchor, onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!box) return;
    panel.current?.querySelector<HTMLElement>("button")?.focus();
  }, [box]);

  if (!box) return null;

  return createPortal(
    <>
      <div
        ref={panel}
        role="menu"
        aria-label={label}
        style={{
          top: box.top,
          right: box.right,
          maxHeight: `calc(100dvh - ${box.top + 12}px)`,
        }}
        className="fixed z-[80] w-[272px] animate-fade-up overflow-x-hidden overflow-y-auto overscroll-contain rounded-[14px] border border-line bg-card p-1.5 shadow-[0_10px_28px_rgb(0_0_0/0.14)]"
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
