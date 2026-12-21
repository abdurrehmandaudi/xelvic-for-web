import { useCallback, useState, type ReactElement } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { kidActivity } from "@/features/kids/activity";
import {
  KidOutOfTime,
  KidSticker,
  KidWinPanel,
  KidsBar,
  KidsMat,
  KidsShell,
  KidsStars,
  KID,
  kidHeading,
} from "@/features/kids/style";
import { KID_GAMES, KID_LAST_LEVEL, clampLevel, type KidGame } from "@/features/kids/tuning";
import { kidProgress, useKidProgress } from "@/features/kids/progress";
import type { KidGameOutcome, KidGameProps } from "@/features/kids/games/types";
import { MemoryGame } from "@/features/kids/games/MemoryGame";
import { OddOneGame } from "@/features/kids/games/OddOneGame";
import { QuizGame } from "@/features/kids/games/QuizGame";
import { CountingGame } from "@/features/kids/games/CountingGame";
import { PatternGame } from "@/features/kids/games/PatternGame";
import { SudokuGame } from "@/features/kids/games/SudokuGame";
import { PuzzleGame } from "@/features/kids/games/PuzzleGame";
import { SlideGame } from "@/features/kids/games/SlideGame";
import { MazeGame } from "@/features/kids/games/MazeGame";
import { MathGame } from "@/features/kids/games/MathGame";
import { ColoringGame } from "@/features/kids/games/ColoringGame";
import { DrawingGame } from "@/features/kids/games/DrawingGame";
import { useAuth } from "@/hooks/useAuth";
import { NotFoundPage } from "@/routes/ProtectedRoute";
import { tr } from "@/i18n/live";

const BOARDS: Record<KidGame, (props: KidGameProps) => ReactElement | null> = {
  memory: MemoryGame,
  oddOne: OddOneGame,
  quiz: QuizGame,
  counting: CountingGame,
  pattern: PatternGame,
  sudoku: SudokuGame,
  puzzle: PuzzleGame,
  slide: SlideGame,
  maze: MazeGame,
  mathSprint: MathGame,
  coloring: ColoringGame,
  drawing: DrawingGame,
};

export function KidsGamePage() {
  const { game, level } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  useKidProgress(user?.username ?? "");

  const picked = KID_GAMES.find((one) => one === game);
  const activity = kidActivity(picked);
  const at = clampLevel(Number(level ?? 1));
  const [outcome, setOutcome] = useState<KidGameOutcome | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const finish = useCallback(
    (next: KidGameOutcome) => {
      if (!picked) return;
      kidProgress.record(picked, at, next.stars);
      setOutcome(next);
    },
    [at, picked],
  );

  const timeout = useCallback(() => setTimedOut(true), []);

  if (!picked || !activity) return <NotFoundPage />;

  const Board = BOARDS[picked];

  function again() {
    setOutcome(null);
    setTimedOut(false);
    setAttempt((count) => count + 1);
  }

  function next() {
    const up = Math.min(at + 1, 100);
    setOutcome(null);
    setTimedOut(false);
    setAttempt((count) => count + 1);
    navigate(`/app/kids/play/${picked}/${up}`, { replace: true });
  }

  return (
    <div className="relative min-h-dvh" style={{ background: KID.sky }}>
      <KidsShell className="pb-4">
        <KidsBar
          title={activity.label}
          onBack={() => navigate(`/app/kids/play/${picked}`)}
          actions={
            <span
              className="rounded-full px-3 py-1.5"
              style={{ ...kidHeading(14, KID.blue), background: KID.card }}
            >
              {tr("Level")} {at}
            </span>
          }
        />
        <KidsMat>
          <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row lg:gap-6">
            <div className="flex min-h-0 flex-1 flex-col">
              <Board key={`${picked}-${at}-${attempt}`} level={at} onFinish={finish} onTimeout={timeout} />
            </div>
            <aside
              className="hidden w-[236px] shrink-0 flex-col justify-center rounded-[24px] p-3.5 lg:flex"
              style={{ background: KID.sky }}
            >
              <span
                className="grid aspect-[5/4] w-full place-items-center rounded-[18px]"
                style={{ background: activity.wash }}
              >
                {activity.face ? (
                  <KidSticker src={activity.face} size="80%" />
                ) : (
                  <activity.icon size={54} color={KID.ink} aria-hidden />
                )}
              </span>
              <p className="mt-3" style={kidHeading(20)}>
                {activity.label}
              </p>
              <p className="mt-0.5" style={kidHeading(13, KID.quiet)}>
                {tr("Level")} {at} {tr("of")} {KID_LAST_LEVEL}
              </p>
              <div className="mt-2">
                <KidsStars stars={kidProgress.stars(picked, at)} size={22} empty="#C7D6EE" />
              </div>
              <button
                type="button"
                onClick={() => navigate(`/app/kids/play/${picked}`)}
                className="mt-4 w-full rounded-full px-4 py-2.5 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2"
                style={{ background: KID.card, color: KID.blue }}
              >
                {tr("All levels")}
              </button>
            </aside>
          </div>
        </KidsMat>
      </KidsShell>
      {outcome ? (
        <KidWinPanel
          level={at}
          stars={outcome.stars}
          headline={outcome.headline}
          sticker={outcome.sticker}
          detail={outcome.detail}
          nextOpen={outcome.nextOpen ?? true}
          seed={outcome.seed ?? 3}
          onNext={next}
          onPlayAgain={again}
          onAllLevels={() => navigate(`/app/kids/play/${picked}`)}
        />
      ) : timedOut ? (
        <KidOutOfTime
          sticker={activity.face ?? "/kids/kid_panda.png"}
          onPlayAgain={again}
          onAllLevels={() => navigate(`/app/kids/play/${picked}`)}
        />
      ) : null}
    </div>
  );
}

export default KidsGamePage;
