import { useNavigate, useParams } from "react-router-dom";
import { kidActivity } from "@/features/kids/activity";
import { LevelMap } from "@/features/kids/LevelMap";
import { KID_GAMES, type KidGame } from "@/features/kids/tuning";
import { NotFoundPage } from "@/routes/ProtectedRoute";

export function KidsLevelsPage() {
  const { game } = useParams();
  const navigate = useNavigate();
  const picked = KID_GAMES.find((one) => one === game);
  const activity = kidActivity(picked);

  if (!picked || !activity) return <NotFoundPage />;

  return (
    <LevelMap
      game={picked as KidGame}
      title={activity.label}
      onPlay={(level) => navigate(`/app/kids/play/${picked}/${level}`)}
      onBack={() => navigate("/app/kids/play")}
    />
  );
}

export default KidsLevelsPage;