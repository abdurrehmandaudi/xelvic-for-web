import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/utils/cn";
import { errorMessage } from "@/utils/errors";
import { useToast } from "@/hooks/useToast";
import { socialService } from "@/services/social.service";
import type { UserCard } from "@/types/api";
import { tr } from "@/i18n/live";

/** What `/social/users/{id}/follow/` answers: the relation, the gate, the call to action. */
interface PeopleState {
  relation?: { following?: boolean; requested?: boolean; blocked?: boolean } | null;
  gate?: { action?: string | null; cta?: string | null } | null;
  cta?: string | null;
  action?: string | null;
}

export function KeepButton({
  author,
  known,
  kept,
  className,
}: {
  author: UserCard;
  /** The page already said this person is not kept, so nothing needs asking. */
  known?: boolean;
  /** The page already said this person *is* kept, so nothing needs asking. */
  kept?: boolean;
  className?: string;
}) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [gate, setGate] = useState<PeopleState | null>(null);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(known || kept);
  const [followed, setFollowed] = useState<boolean | null>(
    known ? false : kept ? true : null,
  );
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    if (known || kept) return;
    let live = true;
    setAsked(false);
    void socialService
      .gate<PeopleState>(author.id)
      .then((answer) => {
        if (!live) return;
        // The relation and the gate arrive side by side at the top of the
        // answer — a reader that looks for the relation *inside* the gate finds
        // nothing and draws a Keep for somebody already kept. See
        // `PeopleView.state` in the backend.
        const relation = answer?.relation ?? null;
        setGate(answer ?? null);
        setFollowed(relation?.following === true);
        setRequested(
          relation?.requested === true ||
            answer?.action === "withdraw" ||
            answer?.gate?.action === "withdraw",
        );
        setAsked(true);
      })
      .catch(() => {
        if (!live) return;
        setFollowed(null);
        setAsked(true);
      });
    return () => {
      live = false;
    };
  }, [known, kept, author.id]);

  if (!asked) {
    return (
      <span
        aria-hidden
        className={cn(
          "h-7 w-[62px] shrink-0 animate-pulse rounded-full bg-ink-6",
          className,
        )}
      />
    );
  }
  if (followed === null) return null;

  const on = followed || requested;

  function settle(answer: PeopleState) {
    const relation = answer?.relation ?? null;
    const following = relation?.following === true;
    const asking =
      relation?.requested === true ||
      answer?.action === "withdraw" ||
      answer?.gate?.action === "withdraw";
    setFollowed(following);
    setRequested(asking && !following);
  }

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ["drops"] });
    void queryClient.invalidateQueries({ queryKey: ["feed"] });
    void queryClient.invalidateQueries({ queryKey: ["profile", author.username] });
  }

  async function tap() {
    if (busy) return;
    setBusy(true);
    try {
      if (on) {
        settle(
          followed
            ? await socialService.unfollow<PeopleState>(author.id)
            : await socialService.withdraw<PeopleState>(author.id),
        );
        refresh();
        return;
      }
      if (gate?.action === "unblock" || gate?.gate?.action === "unblock") {
        const answer = await socialService.unblock<PeopleState>(author.id);
        settle(answer);
        setGate(answer);
        refresh();
        return;
      }
      const answer = await socialService.follow<PeopleState>(author.id);
      settle(answer);
      if (answer?.relation?.following === true) {
        refresh();
      } else if (answer?.relation?.requested === true) {
        toast({
          title: tr("Asked."),
          description: tr("They will see it when they look."),
          tone: "success",
        });
      }
    } catch (error) {
      toast({
        title: tr("That did not work"),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void tap()}
      disabled={busy}
      onDoubleClick={(event) => {
        event.stopPropagation();
        navigate(`/profile/${author.username}`);
      }}
      className={cn(
        "flex min-h-7 shrink-0 items-center rounded-full px-[12px] text-[12px] font-extrabold transition active:scale-[.97] disabled:opacity-60",
        on
          ? "border border-[color-mix(in_srgb,var(--accent)_38%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent"
          : "bg-accent text-on-accent",
        className,
      )}
    >
      <span className="relative">
        {busy ? "..." : requested ? "Requested" : followed ? "Following" : "Follow"}
      </span>
    </button>
  );
}
