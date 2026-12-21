// The marketplace: the three shops the app has, on one page.
//
// Ported from `screens/marketplace.dart`. Two of the shelves used to be rows in
// Settings with pages of their own — **Drip**, the figures a convo draws, and
// **Themes**, the colour the whole app is read in — and each looked like the
// only shop in the app. They are one page with a tab strip now, and **Logos** is
// the third.
//
// This file owns what the aisles used to own each on their own: the strip. The
// title and the way out are the Settings header's, because the web reaches the
// marketplace as a view of one page rather than as a route of its own — and a
// second header under the first would be exactly the two-titles-two-ways-back
// the app merged away. The three bodies under the strip are *bodies*: no header,
// no title, no back button, which is what makes them three shelves of one shop.
//
// **The purse sits up here rather than in any aisle**, because all three charge
// sparks: a figure costs what the server says, so does a designed theme, and so
// does a logo other than the free one. One number at the top is one answer to
// "what have I got", which is the question every aisle is about to ask — and it
// is one read of `/sparks/wallet/`, so the header and the tiles cannot disagree.

import { cn } from "@/utils/cn";
import { DripView } from "./DripView";
import { LogoShopView } from "./LogoShopView";
import { RewardsView } from "./RewardsView";
import { SparkPurse } from "./parts";
import { useMarketWallet } from "@/hooks/useMarketplace";
import { ThemeShopView } from "./ThemeShopView";
import { tr } from "@/i18n/live";

/** Which of the four aisles the page opens on. See `ShopTab`. */
export type MarketTab = "drip" | "themes" | "logos" | "rewards";

/**
 * The strip, in the app's order.
 *
 * Drip leads and Themes follows — the order the two rows had in Settings. Logos
 * comes last because it is the one that was asked for by number, and because a
 * mark is the smallest thing on the shelf: the figure and the colour are both
 * bigger changes to a page than the picture in its corner.
 */
export const MARKET_TABS: ReadonlyArray<{ key: MarketTab; label: string }> = [
  { key: "drip", label: "Drip" },
  { key: "themes", label: "Themes" },
  { key: "logos", label: "Logos" },
  { key: "rewards", label: "Rewards" },
];

/** The purse, for the header above the strip. One reading, one number. */
export function MarketPurse() {
  const wallet = useMarketWallet();
  return <SparkPurse balance={wallet.data?.balance ?? 0} loaded={Boolean(wallet.data)} compact />;
}

/**
 * The four aisles, as the header's own links.
 *
 * The same strip the app draws under the title — each label is the indicator's
 * width, so the accent line sits under the word rather than across a quarter of
 * the page — but drawn inside the page header rather than as a second bar
 * beneath it.
 */
export function MarketNav({ tab, onTab }: { tab: MarketTab; onTab: (next: MarketTab) => void }) {
  return (
    <nav aria-label={tr("Marketplace")} className="flex justify-center gap-0 md:gap-1">
      {MARKET_TABS.map((aisle) => {
        const on = tab === aisle.key;
        return (
          <button
            key={aisle.key}
            type="button"
            onClick={() => onTab(aisle.key)}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative px-4 py-2.5 text-[13.5px] font-semibold transition-colors duration-200 md:py-3",
              on ? "text-ink" : "text-dim hover:text-ink",
            )}
          >
            {aisle.label}
            <span
              className={cn(
                "absolute inset-x-2 bottom-1 h-[2px] origin-center rounded-full bg-accent transition-transform duration-200 ease-out",
                on ? "scale-x-100" : "scale-x-0",
              )}
              aria-hidden
            />
          </button>
        );
      })}
    </nav>
  );
}

/**
 * The page: whichever aisle is chosen under the header's links.
 *
 * The tab lives in `SettingsPage`, because the links that choose it are drawn
 * in the page header rather than in a bar under it.
 */
export function MarketplaceView({ tab, item }: { tab: MarketTab; item?: string | null }) {
  return (
    <div key={tab} className="market-rise px-4 py-4 md:px-6">
      {tab === "drip" ? <DripView /> : null}
      {tab === "themes" ? <ThemeShopView key={item} initialKey={item} /> : null}
      {tab === "logos" ? <LogoShopView key={item} initialKey={item} /> : null}
      {tab === "rewards" ? <RewardsView /> : null}
    </div>
  );
}
