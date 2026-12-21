import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Circle,
  CircleDashed,
  Clapperboard,
  Flag,
  Lock,
  MessageCircle,
  Palette,
  PersonStanding,
  PlayCircle,
  Search,
  Sparkles,
  Sun,
  UserPlus,
} from "lucide-react";
import { Spinner } from "@/components/ui/Button";
import { onboardingService } from "@/services/onboarding.service";
import { marketKeys } from "@/store/marketplace";
import { usePreferences } from "@/hooks/usePreferences";
import { useToast } from "@/hooks/useToast";
import { errorMessage } from "@/utils/errors";
import { cn } from "@/utils/cn";
import type { OnboardingTask } from "@/types/api";
import { tr } from "@/i18n/live";

const GROUPS: { key: string; label: string }[] = [
  { key: "profile", label: "Profile setup" },
  { key: "connect", label: "Connect" },
  { key: "explore", label: "Explore" },
  { key: "create", label: "Create" },
  { key: "personalise", label: "Personalise" },
];

function taskRoute(task: OnboardingTask): string | null {
  switch (task.action) {
    case "edit_profile":
    case "profile":
      return "/app/settings?section=profile";
    case "search":
    case "follow":
      return "/app/search";
    case "spark":
      return "/app/sparks";
    case "message":
    case "convo":
    case "chat":
      return "/app/convo";
    case "moment":
    case "moments":
      return "/app/moments";
    case "drop":
    case "drops":
    case "create":
      return "/app/drops";
    case "vibe":
    case "vibes":
      return "/app/drops";
    case "kept":
    case "saved":
      return "/app/saved";
    case "theme":
      return "/app/settings?section=marketplace&tab=themes";
    default:
      return null;
  }
}

function TaskIcon({ action }: { action: string }) {
  const icon = (() => {
    switch (action) {
      case "edit_profile":
      case "profile":
        return <PersonStanding className="size-[19px]" aria-hidden />;
      case "search":
        return <Search className="size-[19px]" aria-hidden />;
      case "spark":
        return <Sparkles className="size-[19px]" aria-hidden />;
      case "message":
      case "convo":
      case "chat":
        return <MessageCircle className="size-[19px]" aria-hidden />;
      case "moment":
      case "moments":
        return <Sun className="size-[19px]" aria-hidden />;
      case "drop":
      case "drops":
      case "create":
        return <PlayCircle className="size-[19px]" aria-hidden />;
      case "vibe":
      case "vibes":
        return <Clapperboard className="size-[19px]" aria-hidden />;
      case "kept":
      case "saved":
        return <Bookmark className="size-[19px]" aria-hidden />;
      case "theme":
        return <Palette className="size-[19px]" aria-hidden />;
      case "follow":
        return <UserPlus className="size-[19px]" aria-hidden />;
      default:
        return <Flag className="size-[19px]" aria-hidden />;
    }
  })();
  return icon;
}

function statusOf(task: OnboardingTask) {
  if (task.done) {
    return {
      label: "Completed",
      tone: "text-[var(--good)]",
      mark: <CheckCircle2 className="size-3" aria-hidden />,
    };
  }
  if (task.status === "in_progress") {
    return {
      label: "In progress",
      tone: "text-accent",
      mark: <CircleDashed className="size-3" aria-hidden />,
    };
  }
  if (task.status === "locked") {
    return {
      label: "Locked",
      tone: "text-dim",
      mark: <Lock className="size-3" aria-hidden />,
    };
  }
  return {
    label: "Not started",
    tone: "text-dim",
    mark: <Circle className="size-3" aria-hidden />,
  };
}

function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        "rounded-[18px] border border-line bg-card p-4",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function OnboardingView() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = usePreferences();
  const { toast } = useToast();
  const status = useQuery({
    queryKey: ["onboarding"],
    queryFn: () => onboardingService.status(),
    refetchOnMount: "always",
  });
  const [claiming, setClaiming] = useState(false);

  async function openTask(task: OnboardingTask) {
    if (task.status === "locked") {
      toast({ title: t("This step is locked for now.") });
      return;
    }
    const href = taskRoute(task);
    if (task.action === "theme") {
      try {
        await onboardingService.visit("theme");
        void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
      } catch {
        // The shelf still opens; the step is recorded on the next visit.
      }
    }
    if (href) navigate(href);
  }

  async function claim() {
    if (claiming) return;
    setClaiming(true);
    try {
      const answer = await onboardingService.claim();
      if (answer.claimed) {
        toast({
          title: t("Reward claimed"),
          description: `${answer.spark} ${t("Spark is in your wallet.")}`,
          tone: "success",
        });
      } else {
        toast({ title: t("Finish the steps above to earn the reward."), tone: "info" });
      }
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
      void queryClient.invalidateQueries({ queryKey: marketKeys.wallet });
    } catch (error) {
      toast({ title: tr("Could not claim it"), description: errorMessage(error), tone: "error" });
    } finally {
      setClaiming(false);
    }
  }

  if (status.isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="size-5 text-accent" />
      </div>
    );
  }

  if (!status.data) {
    return (
      <div className="mx-4 mt-6 rounded-[16px] border border-line bg-card p-5 text-[13px] text-dim">
        {t("Could not load your progress.")}
      </div>
    );
  }

  const data = status.data;
  const percent = Math.max(0, Math.min(100, data.percent));
  const done = data.tasks.filter((task) => task.done).length;
  const remaining = data.tasks.length - done;
  const reward = data.reward;

  return (
    <div className="mx-auto w-full max-w-[680px] px-4 pb-10 pt-3">
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[15.5px] font-bold text-ink">{t("Overall progress")}</p>
            <p className="mt-1 text-[12.5px] text-dim">
              {t("Profile")} {data.profile.percent}%
            </p>
            <p className="text-[12.5px] text-dim">
              {done} {t("of")} {data.tasks.length} {t("steps")}
            </p>
          </div>
          <div
            className="flex size-[78px] shrink-0 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(var(--accent) ${percent * 3.6}deg, color-mix(in srgb, var(--ink) 10%, transparent) 0deg)`,
            }}
          >
            <span className="flex size-[64px] items-center justify-center rounded-full bg-card text-[18px] font-extrabold tabular-nums tracking-[-0.02em]">
              {percent}%
            </span>
          </div>
        </div>
        <div className="mt-3 h-[7px] overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-[650ms] ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
      </Card>

      {GROUPS.map((group) => {
        const rows = data.tasks.filter((task) => task.group === group.key);
        if (!rows.length) return null;
        return (
          <section key={group.key} className="mt-5">
            <h2 className="px-1 pb-2 text-[12px] font-bold text-dim">{t(group.label)}</h2>
            <div className="space-y-2">
              {rows.map((task) => {
                const state = statusOf(task);
                const actionable = task.action !== "" && task.status !== "locked";
                return (
                  <button
                    key={task.id}
                    type="button"
                    disabled={!actionable}
                    onClick={() => void openTask(task)}
                    className="flex w-full items-center gap-3 rounded-[14px] border border-line bg-card px-3 py-2.5 text-left transition-colors enabled:hover:bg-[color-mix(in_srgb,var(--ink)_3%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-default"
                  >
                    <span
                      className={cn(
                        "flex size-[38px] shrink-0 items-center justify-center rounded-[11px]",
                        task.done
                          ? "bg-[color-mix(in_srgb,var(--good)_10%,transparent)] text-[var(--good)]"
                          : "bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent",
                      )}
                    >
                      <TaskIcon action={task.action} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-[14px] font-bold",
                          task.status === "locked" ? "text-dim" : "text-ink",
                        )}
                      >
                        {t(task.title)}
                      </span>
                      {task.hint ? (
                        <span className="mt-0.5 block text-[12px] leading-[1.3] text-dim">
                          {t(task.hint)}
                        </span>
                      ) : null}
                      <span className={cn("mt-1 flex items-center gap-1 text-[11px] font-bold", state.tone)}>
                        {state.mark}
                        {t(state.label)}
                      </span>
                    </span>
                    {actionable ? (
                      <ChevronRight className="size-[18px] shrink-0 text-dim" aria-hidden />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      <Card className="mt-5">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-full",
              reward.claimed || reward.eligible
                ? "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent"
                : "bg-[color-mix(in_srgb,var(--ink)_7%,transparent)] text-dim",
            )}
          >
            {reward.claimed ? (
              <CheckCircle2 className="size-5" aria-hidden />
            ) : reward.eligible ? (
              <Sparkles className="size-5" aria-hidden />
            ) : (
              <Lock className="size-4" aria-hidden />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-bold text-ink">
              {reward.claimed
                ? t("Reward claimed")
                : reward.eligible
                  ? t("Profile complete!")
                  : t("Finish the steps above to earn the reward.")}
            </p>
            <p className="mt-0.5 text-[12px] leading-[1.4] text-dim">
              {reward.claimed || reward.eligible
                ? `${t("You earned")} ${reward.spark} ${t("Spark for finishing your profile.")}`
                : `${remaining} ${t(remaining === 1 ? "step left" : "steps left")}`}
            </p>
          </div>
          {reward.eligible && !reward.claimed ? (
            <button
              type="button"
              disabled={claiming}
              onClick={() => void claim()}
              className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-accent px-4 text-[12.5px] font-semibold text-on-accent transition-transform duration-[160ms] active:scale-[0.97] disabled:opacity-70"
            >
              {claiming ? t("Working...") : t("Claim")}
            </button>
          ) : null}
        </div>
      </Card>
    </div>
  );
}