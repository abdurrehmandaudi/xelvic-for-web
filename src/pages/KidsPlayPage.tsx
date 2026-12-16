import { useNavigate } from "react-router-dom";
import { KID_ACTIVITIES } from "@/features/kids/activity";
import { KID, kidHeading, KidSticker, KidsBar } from "@/features/kids/style";
import { kidProgress, useKidProgress } from "@/features/kids/progress";
import type { KidGame } from "@/features/kids/tuning";
import { useAuth } from "@/hooks/useAuth";

export function KidsPlayPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  useKidProgress(user?.username ?? "");

  return (
    <div className="min-h-dvh" style={{ background: KID.sky }}>
      <KidsBar title="Fun Activities" onBack={() => navigate("/app/kids")} />
      <div className="mx-auto w-full max-w-[720px] px-4 pb-8">
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
          {KID_ACTIVITIES.map((activity) => {
            const Mark = activity.icon;
            const played = kidProgress.totalStars(activity.game as KidGame);
            return (
              <button
                key={activity.game}
                type="button"
                onClick={() => navigate(`/app/kids/play/${activity.game}`)}
                className="flex flex-col rounded-[28px] p-2.5 text-center focus-visible:outline-none focus-visible:ring-2"
                style={{ background: KID.card }}
              >
                <span
                  className="flex aspect-square w-full items-center justify-center rounded-[22px]"
                  style={{ background: activity.wash }}
                >
                  {activity.face ? (
                    <KidSticker src={activity.face} size="60%" />
                  ) : (
                    <Mark size={44} color={KID.ink} aria-hidden />
                  )}
                </span>
                <span className="mt-2 block truncate" style={kidHeading(19)}>
                  {activity.label}
                </span>
                <span className="mt-0.5 block" style={kidHeading(12, KID.quiet)}>
                  {played ? `${played} stars` : "Not played yet"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default KidsPlayPage;