import { useNavigate } from "react-router-dom";
import { KID_ACTIVITIES } from "@/features/kids/activity";
import { KID, kidHeading, KidSticker, KidsBar, KidsShell } from "@/features/kids/style";
import { kidProgress, useKidProgress } from "@/features/kids/progress";
import type { KidGame } from "@/features/kids/tuning";
import { useAuth } from "@/hooks/useAuth";
import { tr } from "@/i18n/live";

export function KidsPlayPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  useKidProgress(user?.username ?? "");

  return (
    <KidsShell>
      <KidsBar title={tr("Fun Activities")} onBack={() => navigate("/app/kids")} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 xl:grid-cols-6">
        {KID_ACTIVITIES.map((activity) => {
          const Mark = activity.icon;
          const played = kidProgress.totalStars(activity.game as KidGame);
          return (
            <button
              key={activity.game}
              type="button"
              onClick={() => navigate(`/app/kids/play/${activity.game}`)}
              className="flex flex-col rounded-[28px] p-2.5 text-center transition-colors hover:bg-[#F7FAFF] focus-visible:outline-none focus-visible:ring-2"
              style={{ background: KID.card }}
            >
              <span
                className="flex aspect-[5/4] w-full items-center justify-center rounded-[22px]"
                style={{ background: activity.wash }}
              >
                {activity.face ? (
                  <KidSticker src={activity.face} size="82%" />
                ) : (
                  <Mark size={48} color={KID.ink} aria-hidden />
                )}
              </span>
              <span className="mt-2.5 block truncate" style={kidHeading(19)}>
                {activity.label}
              </span>
              <span className="mt-0.5 block" style={kidHeading(12, KID.quiet)}>
                {played ? `${played} stars` : "Not played yet"}
              </span>
            </button>
          );
        })}
      </div>
    </KidsShell>
  );
}

export default KidsPlayPage;