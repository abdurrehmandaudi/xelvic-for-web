import { useCallback, useState, type ReactElement } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { kidActivity } from "@/features/kids/activity";
import { KidOutOfTime, KidWinPanel, KidsBar, KID, kidHeading } from "@/features/kids/style";
import { KID_GAMES, clampLevel, type KidGame } from "@/features/kids/tuning";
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
      <div className="mx-auto w-full max-w-[720px]">
        <KidsBar
          title={activity.label}
          onBack={() => navigate(`/app/kids/play/${picked}`)}
          actions={
            <span
              className="rounded-full px-3 py-1.5"
              style={{ ...kidHeading(14, KID.blue), background: KID.card }}
            >
              Level {at}
            </span>
          }
        />
        <Board key={`${picked}-${at}-${attempt}`} level={at} onFinish={finish} onTimeout={timeout} />
      </div>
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
