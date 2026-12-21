import { useState } from "react";
import { Lock, Play, Trophy } from "lucide-react";
import { KidsBar, KidsShell, KidsStars, KID, kidHeading, KidTrophy } from "@/features/kids/style";
import {
  KID_LAST_LEVEL,
  KID_WORLDS,
  KID_LEVELS_PER_WORLD,
  firstLevelOfWorld,
  type KidGame,
} from "@/features/kids/tuning";
import { kidWorldName } from "@/features/kids/activity";
import { kidProgress, useKidProgress } from "@/features/kids/progress";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { tr } from "@/i18n/live";

export function LevelMap({
  game,
  title,
  onPlay,
  onBack,
}: {
  game: KidGame;
  title: string;
  onPlay: (level: number) => void;
  onBack: () => void;
}) {
  const { user } = useAuth();
  useKidProgress(user?.username ?? "");
  const toast = useToast().toast;
  const [, bump] = useState(0);

  const next = kidProgress.continueLevel(game);
  const done = kidProgress.totalStars(game) === KID_LAST_LEVEL * 3;
  const stars = kidProgress.stars(game, next);

  function locked(level: number) {
    toast({
      title: `Level ${level} is locked`,
      description: `Finish Level ${level - 1} first.`,
      tone: "info",
    });
  }

  return (
    <KidsShell>
      <KidsBar title={title} onBack={onBack} />
      <div className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <button
          type="button"
          onClick={() => onPlay(next)}
          className="flex w-full items-center gap-3.5 rounded-[26px] px-4.5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 sm:px-6"
          style={{ background: KID.card }}
        >
          <span
            className="flex size-14 shrink-0 items-center justify-center rounded-full"
            style={{ background: KID.blue }}
          >
            <Play size={30} color="#FFFFFF" fill="#FFFFFF" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block" style={kidHeading(24)}>
              {done ? "Every level done!" : "Continue"}
            </span>
            <span className="mt-0.5 block" style={kidHeading(15, KID.quiet)}>
              {tr("Level")} {next}
            </span>
          </span>
          {done ? <KidTrophy /> : <KidsStars stars={stars} size={18} />}
        </button>

        <div
          className="flex items-center gap-3 rounded-[26px] border-2 px-4.5 py-4 sm:px-6"
          style={{ background: KID.card, borderColor: KID.line }}
        >
          <span className="min-w-0 flex-1">
            <span className="block" style={kidHeading(18)}>
              {tr("Free play")}
            </span>
            <span className="block" style={kidHeading(13, KID.quiet)}>
              {tr("Grown-ups: open any level")}
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={kidProgress.freePlay}
            aria-label={tr("Free play")}
            onClick={() => {
              kidProgress.setFreePlay(!kidProgress.freePlay);
              bump((at) => at + 1);
            }}
            className="relative h-8 w-14 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2"
            style={{ background: kidProgress.freePlay ? KID.blue : KID.line }}
          >
            <span
              className="absolute top-1 size-6 rounded-full bg-white shadow-sm transition-[left]"
              style={{ left: kidProgress.freePlay ? 28 : 4 }}
            />
          </button>
        </div>

        </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:gap-4 2xl:grid-cols-3">
          {Array.from({ length: KID_WORLDS }, (_, world) => {
            const first = firstLevelOfWorld(world);
            const picked = Array.from(
              { length: KID_LEVELS_PER_WORLD },
              (_, step) => kidProgress.stars(game, first + step),
            );
            const held = picked.reduce((sum, one) => sum + one, 0);
            const reached = picked.some((_, step) => kidProgress.isOpen(game, first + step));
            return (
              <section
                key={world}
                className="rounded-[24px] border p-3.5"
                style={{ background: KID.card, borderColor: KID.line }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-1"
                    style={{
                      ...kidHeading(13, "#FFFFFF"),
                      background: reached ? KID.blue : "#A9B6D6",
                    }}
                  >
                    {tr("World")} {world + 1}
                  </span>
                  <h2 className="truncate" style={kidHeading(21)}>
                    {kidWorldName(world)}
                  </h2>
                  <span className="ms-auto shrink-0" style={kidHeading(13, KID.quiet)}>
                    {held} / {KID_LEVELS_PER_WORLD * 3}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-2">
                  {Array.from({ length: KID_LEVELS_PER_WORLD }, (_, step) => {
                    const level = first + step;
                    const open = kidProgress.isOpen(game, level);
                    const earned = kidProgress.stars(game, level);
                    const here = next === level && !kidProgress.freePlay;
                    const climb = (level - 1) / (KID_LAST_LEVEL - 1);
                    const plate = open
                      ? `color-mix(in srgb, ${KID.blue} ${Math.round(
                          (0.05 + 0.25 * climb) * 100,
                        )}%, ${KID.card})`
                      : "#F1F4FA";
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => (open ? onPlay(level) : locked(level))}
                        className="flex aspect-square flex-col items-center justify-center rounded-2xl border-2 focus-visible:outline-none focus-visible:ring-2"
                        style={{
                          background: plate,
                          borderColor: here ? KID.blue : KID.line,
                          borderWidth: here ? 3 : 1.5,
                        }}
                      >
                        {open ? (
                          <>
                            <span style={kidHeading(19, here ? KID.blue : KID.ink)}>
                              {level}
                            </span>
                            <KidsStars stars={earned} size={11} empty="rgba(43,42,70,0.18)" />
                            <span
                              className="mt-1 overflow-hidden rounded-full"
                              style={{ width: 30, height: 3, background: "rgba(43,42,70,0.16)" }}
                            >
                              <span
                                className="block h-full rounded-full"
                                style={{
                                  width: `${(0.12 + 0.88 * climb) * 100}%`,
                                  background: KID.blue,
                                }}
                              />
                            </span>
                          </>
                        ) : (
                          <Lock size={20} color={KID.quiet} aria-hidden />
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
      </div>
    </KidsShell>
  );
}

export function LevelTrophy() {
  return <Trophy size={30} color={KID.gold} aria-hidden />;
}
