import { cn } from "@/utils/cn";
import { tr } from "@/i18n/live";

/**
 * The verified mark, in one place.
 *
 * `verifiedTick` in `app/lib/screens/widgets.dart` — a mark drawn beside a name
 * anywhere a name is drawn, which is why the app keeps it in its shared widgets
 * file rather than in the folder of whichever screen needed it first. The web
 * grew its copy inside `features/deals/parts.tsx` because deals was the first
 * port to need one; the crew list needs exactly the same mark, and a second copy
 * is a second colour waiting to drift.
 *
 * The blue is the app's own literal, `0xFF1D9BF0` — deliberately not a theme
 * token. A verified mark is a fact about the account rather than about the
 * screen it is drawn on, so it keeps its colour when the theme changes, which is
 * what the phone does too.
 */
export function VerifiedTick({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("shrink-0 fill-current text-[#1D9BF0]", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={tr("Verified")}
    >
      <path d="M23 12l-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.5 6.71 4.69 3.1 5.5l.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12zm-12.91 4.72l-3.8-3.81 1.48-1.48 2.32 2.33 5.85-5.87 1.48 1.48-7.33 7.35z" />
    </svg>
  );
}
