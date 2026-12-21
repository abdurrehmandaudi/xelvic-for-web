import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Delete,
  Flag,
  Heart,
  MoreVertical,
  Pencil,
  Reply,
  UserRound,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Modal, ConfirmDialog } from "@/components/overlays/Modal";
import { VerifiedTick } from "@/components/icons/Tick";
import { ReportSheet } from "@/features/report/ReportSheet";
import { RespondBody, RespondMedia, RespondSticker } from "@/features/drops/RespondParts";
import { dropBase, dropIsVibe } from "@/features/drops/model";
import { dropsService } from "@/services/drops.service";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { ago, count } from "@/utils/format";
import { cn } from "@/utils/cn";
import { errorMessage } from "@/utils/errors";
import type { Comment, Drop } from "@/types/api";
import { tr } from "@/i18n/live";

export function WatchComments({ drop }: { drop: Drop }) {
  const base = dropBase(drop);
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replySending, setReplySending] = useState(false);
  const [menuFor, setMenuFor] = useState<Comment | null>(null);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);
  const [reportFor, setReportFor] = useState<Comment | null>(null);
  const [editing, setEditing] = useState<Comment | null>(null);
  const [editText, setEditText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [removing, setRemoving] = useState<Comment | null>(null);
  const [removingBusy, setRemovingBusy] = useState(false);
  const field = useRef<HTMLInputElement | null>(null);
  const replyField = useRef<HTMLInputElement | null>(null);
  const key = ["drop-comments", drop.id] as const;

  const list = useQuery({
    queryKey: key,
    queryFn: () => dropsService.comments(base, drop.id),
    staleTime: 30_000,
    retry: false,
  });

  const rows = useMemo(() => list.data?.comments ?? [], [list.data]);
  const threads = useMemo(() => {
    const tops = rows.filter((row) => !row.parent);
    const known = new Set(tops.map((row) => String(row.id)));
    const byParent = new Map<string, Comment[]>();
    const orphans: Comment[] = [];
    for (const row of rows) {
      if (!row.parent) continue;
      const id = String(row.parent);
      if (!known.has(id)) {
        orphans.push(row);
        continue;
      }
      const run = byParent.get(id) ?? [];
      run.push(row);
      byParent.set(id, run);
    }
    return [
      ...tops.flatMap((top) => [top, ...(byParent.get(String(top.id)) ?? [])]),
      ...orphans,
    ];
  }, [rows]);

  function openMenuAt(comment: Comment, event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 208;
    setMenuFor(comment);
    setMenuPos({
      top: rect.bottom + 6,
      left: Math.min(
        Math.max(12, rect.left),
        Math.max(12, window.innerWidth - width - 12),
      ),
      maxHeight: Math.max(180, window.innerHeight - rect.bottom - 16),
    });
  }

  function closeMenu() {
    setMenuFor(null);
    setMenuPos(null);
  }

  useEffect(() => {
    if (!menuFor) return;
    const close = () => {
      setMenuFor(null);
      setMenuPos(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuFor]);

  function stopReplying() {
    setReplyTo(null);
    setReplyBody("");
  }

  function startReply(comment: Comment) {
    if (replyTo && String(replyTo.id) === String(comment.id)) {
      stopReplying();
      return;
    }
    setReplyTo(comment);
    setReplyBody(`@${comment.author.username} `);
    window.setTimeout(() => replyField.current?.focus(), 0);
  }

  async function postReply() {
    if (!replyTo || replySending) return;
    const text = replyBody.trim();
    if (!text) return;
    setReplySending(true);
    try {
      await dropsService.comment(base, drop.id, {
        body: text,
        parent: String(replyTo.parent ?? replyTo.id),
      });
      stopReplying();
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast({
        title: tr("That reply did not send"),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setReplySending(false);
    }
  }

  async function post() {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await dropsService.comment(base, drop.id, { body: text });
      setBody("");
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast({
        title: tr("That comment did not send"),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setSending(false);
    }
  }

  async function saveEdit() {
    if (!editing || savingEdit) return;
    const text = editText.trim();
    if (!text || text === editing.body) {
      setEditing(null);
      return;
    }
    setSavingEdit(true);
    try {
      await dropsService.editComment(base, editing.id, { body: text });
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast({
        title: tr("That did not save"),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function removeComment() {
    if (!removing || removingBusy) return;
    setRemovingBusy(true);
    try {
      await dropsService.removeComment(base, removing.id);
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast({
        title: tr("That did not come down"),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setRemovingBusy(false);
    }
  }

  const total = drop.comments ?? threads.length;

  return (
    <section aria-label={tr("Comments")} className="mt-6 border-t border-line pt-4">
      <h2 className="text-[16px] font-semibold tabular-nums">
        {count(total)} {total === 1 ? "comment" : "comments"}
      </h2>

      <div className="mt-3 flex items-start gap-3">
        {user ? <Avatar user={user} size={36} /> : null}
        <form
          className="min-w-0 flex-1 -mt-2"
          onSubmit={(event) => {
            event.preventDefault();
            void post();
          }}
        >
          <input
            ref={field}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={tr("Add a comment")}
            aria-label={tr("Add a comment")}
            title={tr("Add a comment")}
            className="h-10 w-full border-b border-line bg-transparent text-[14px] text-ink outline-none transition-colors placeholder:text-dim focus:border-ink"
          />
          {body.trim() ? (
            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setBody("");
                  field.current?.focus();
                }}
                className="h-8 rounded-full px-3 text-[13px] font-medium text-dim transition-colors hover:bg-ink-6 hover:text-ink"
              >
                <span className="relative -top-[1px]">{tr("Cancel")}</span>
              </button>
              <button
                type="submit"
                disabled={sending}
                className="h-8 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent transition-[filter] hover:brightness-105 disabled:opacity-50"
              >
                <span className="relative -top-[1px]">{tr("Comment")}</span>
              </button>
            </div>
          ) : null}
        </form>
      </div>

      {list.isLoading ? (
        <div className="mt-6 space-y-5">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex gap-3">
              <div className="size-9 flex-none rounded-full bg-line-58" />
              <div className="min-w-0 flex-1 space-y-2 pt-1">
                <div className="h-3 w-1/4 rounded-full bg-line-58" />
                <div className="h-3.5 w-3/4 rounded-full bg-line-58" />
              </div>
            </div>
          ))}
        </div>
      ) : list.isError ? (
        <p className="mt-6 text-[13px] text-dim">
          {tr("Comments could not be loaded.")}{" "}
          <button
            type="button"
            onClick={() => void list.refetch()}
            className="font-medium text-accent"
          >
            {tr("Try again")}
          </button>
        </p>
      ) : !threads.length ? (
        <p className="mt-5 text-[13px] text-dim">
          {tr("No comments yet. Start the conversation.")}
        </p>
      ) : (
        <div className="mt-5 space-y-1">
          {threads.map((row) => (
            <CommentLine
              key={String(row.id)}
              comment={row}
              base={base}
              reply={Boolean(row.parent)}
              onReply={() => startReply(row)}
              onMenu={(event) => openMenuAt(row, event)}
              replySlot={
                replyTo && String(replyTo.id) === String(row.id) ? (
                  <div className="mt-2 flex items-start gap-2">
                    {user ? <Avatar user={user} size={24} /> : null}
                    <form
                      className="min-w-0 flex-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void postReply();
                      }}
                    >
                      <input
                        ref={replyField}
                        value={replyBody}
                        onChange={(event) => setReplyBody(event.target.value)}
                        placeholder={`Reply to @${replyTo.author.username}`}
                        aria-label={`Reply to @${replyTo.author.username}`}
                        title={`Reply to @${replyTo.author.username}`}
                        className="h-full w-full border-b border-line bg-transparent text-[13.5px] text-ink outline-none transition-colors placeholder:text-dim focus:border-ink"
                      />
                      <div className="mt-1 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={stopReplying}
                          className="h-8 rounded-full px-3 text-[13px] font-medium text-dim transition-colors hover:bg-ink-6 hover:text-ink"
                        >
                          <span className="relative -top-[1px]">{tr("Cancel")}</span>
                        </button>
                        <button
                          type="submit"
                          disabled={replySending || !replyBody.trim()}
                          className="h-8 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-on-accent transition-[filter] hover:brightness-105 disabled:opacity-50"
                        >
                          <span className="relative -top-[1px]">
                            {replySending ? "Sending..." : "Reply"}
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>
                ) : null
              }
            />
          ))}
        </div>
      )}

      {menuFor && menuPos
        ? createPortal(
            <div className="fixed inset-0 z-[70]">
              <button
                type="button"
                className="absolute inset-0 bg-transparent"
                onClick={closeMenu}
                aria-label={tr("Close")}
                title={tr("Close")}
                tabIndex={-1}
              />
              <div
                role="menu"
                aria-label={tr("Comment options")}
                style={{
                  top: menuPos.top,
                  left: menuPos.left,
                  maxHeight: menuPos.maxHeight,
                }}
                className="absolute w-[208px] overflow-y-auto overscroll-contain rounded-[10px] border border-line bg-card p-1 shadow-[0_8px_12px_-14px_color-mix(in_srgb,var(--ink)_40%,transparent)]"
              >
                {menuFor.mine ? (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setEditing(menuFor);
                        setEditText(menuFor.body ?? "");
                        closeMenu();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition-colors hover:bg-ink-6"
                    >
                      <Pencil className="size-4 text-dim" aria-hidden />
                      {tr("Edit")}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setRemoving(menuFor);
                        closeMenu();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition-colors hover:bg-ink-6"
                    >
                      <Delete className="size-4 text-dim" aria-hidden />
                      {tr("Remove")}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        navigate(`/profile/${menuFor.author.username}`);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition-colors hover:bg-ink-6"
                    >
                      <UserRound className="size-4 text-dim" aria-hidden />
                      {tr("About this account")}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setReportFor(menuFor);
                        closeMenu();
                      }}
                      className="flex w-full items-start gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-ink-6"
                    >
                      <Flag className="mt-0.5 size-4 shrink-0 text-dim" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium text-ink">
                          {tr("Report this comment")}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-[1.3] text-dim">
                          {`A moderator looks at it. ${menuFor.author.name?.split(" ")[0] || menuFor.author.username} is not told.`}
                        </span>
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}

      {reportFor ? (
        <ReportSheet
          open={Boolean(reportFor)}
          onClose={() => setReportFor(null)}
          kind={dropIsVibe(drop) ? "vibe_comment" : "drop_comment"}
          id={String(reportFor.id)}
          who={reportFor.author.name || reportFor.author.username}
          handle={reportFor.author.username}
          avatar={reportFor.author.avatar}
          preview={reportFor.body}
        />
      ) : null}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={tr("Edit")}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-line bg-card px-4 text-[13.5px] font-bold text-ink transition hover:bg-ink-5"
              onClick={() => setEditing(null)}
            >
              <span className="relative -top-[1px]">{tr("Cancel")}</span>
            </button>
            <button
              type="button"
              disabled={savingEdit}
              className="inline-flex min-h-9 items-center justify-center rounded-lg bg-accent px-4 text-[13.5px] font-bold text-on-accent transition hover:brightness-105 disabled:opacity-55"
              onClick={() => void saveEdit()}
            >
              <span className="relative -top-[1px]">
                {savingEdit ? "Working..." : "Save"}
              </span>
            </button>
          </div>
        }
      >
        <div className="px-4 py-3">
          <textarea
            value={editText}
            onChange={(event) => setEditText(event.target.value)}
            maxLength={1000}
            rows={3}
            className="min-h-[96px] w-full resize-y rounded-control border border-line bg-card px-4 py-3 text-[14px] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-dim focus:border-accent focus:outline-none"
            aria-label={tr("Reword your comment")}
            title={tr("Reword your comment")}
            placeholder={tr("Say something")}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={() => void removeComment()}
        title={tr("Remove this comment?")}
        body="It goes away for everybody."
        confirmLabel="Remove"
        destructive
        loading={removingBusy}
      />
    </section>
  );
}

function CommentLine({
  comment,
  base,
  reply,
  onReply,
  onMenu,
  replySlot,
}: {
  comment: Comment;
  base: string;
  reply: boolean;
  onReply: () => void;
  onMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  replySlot?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [liked, setLiked] = useState(Boolean(comment.liked));
  const [likes, setLikes] = useState(comment.likes ?? 0);
  const busy = useRef(false);

  async function tap() {
    if (busy.current) return;
    busy.current = true;
    const wanted = !liked;
    const before = likes;
    setLiked(wanted);
    setLikes(Math.max(0, likes + (wanted ? 1 : -1)));
    try {
      await dropsService.likeComment(base, comment.id, wanted);
      await queryClient.invalidateQueries({
        queryKey: ["drop-comments", comment.parent ?? comment.id],
      });
    } catch {
      setLiked(!wanted);
      setLikes(before);
    } finally {
      busy.current = false;
    }
  }

  return (
    <article className={cn("flex gap-3", reply && "ml-11")}>
      <Avatar user={comment.author} size={reply ? 24 : 36} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-[13px]">
          <Link
            to={`/profile/${comment.author.username}`}
            className="truncate font-medium text-ink hover:underline"
          >
            {comment.author.name || comment.author.username}
          </Link>
          {comment.author.verified ? <VerifiedTick size={12} /> : null}
          <span className="flex-none text-[12px] text-dim">
            {ago(comment.created_at)}
          </span>
        </p>
        <div className="mt-[1px]">
          <RespondBody body={comment.body} mentions={comment.mentions} />
        </div>
        {comment.sticker ? (
          <div className="mt-0.5">
            <RespondSticker sticker={comment.sticker} />
          </div>
        ) : null}
        {comment.asset ? (
          <div className="mt-0.5">
            <RespondMedia asset={comment.asset} />
          </div>
        ) : null}
        <div className="mt-0.5 flex items-center gap-1">
          <button
            type="button"
            onClick={() => void tap()}
            aria-pressed={liked}
            aria-label={tr("Felt")}
            title={tr("Felt")}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-2 text-[12px] tabular-nums text-dim transition-colors hover:bg-ink-6 hover:text-ink",
              liked && "text-accent hover:text-accent",
            )}
          >
            <Heart className={cn("size-4", liked && "fill-current")} aria-hidden />
            <span className="relative -top-[1px]">
              {likes ? count(likes) : "Like"}
            </span>
          </button>
          <button
            type="button"
            onClick={onReply}
            className="inline-flex h-7 items-center gap-1.5 rounded-full px-2 text-[12px] text-dim transition-colors hover:bg-ink-6 hover:text-ink"
          >
            <Reply className="size-4" aria-hidden />
            <span className="relative">{tr("Reply")}</span>
          </button>
          <button
            type="button"
            onClick={onMenu}
            aria-label={tr("Comment options")}
            title={tr("Comment options")}
            className="inline-flex size-7 items-center justify-center rounded-full text-dim transition-colors hover:bg-ink-6 hover:text-ink"
          >
            <MoreVertical className="size-4" aria-hidden />
          </button>
        </div>
        {replySlot}
      </div>
    </article>
  );
}