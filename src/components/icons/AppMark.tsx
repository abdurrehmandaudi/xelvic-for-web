import { cn } from "@/utils/cn";

export type AppMarkName =
  | "back"
  | "bolt"
  | "bookmark"
  | "bookmark-filled"
  | "chat"
  | "flame"
  | "marketplace"
  | "person-add"
  | "person-remove"
  | "search"
  | "share";

const MARKS: Record<AppMarkName, string> = {
  back: "back",
  bolt: "bolt",
  bookmark: "bookmark",
  "bookmark-filled": "bookmark_filled",
  chat: "chat",
  flame: "flame",
  marketplace: "marketplace",
  "person-add": "person_add",
  "person-remove": "person_remove",
  search: "search",
  share: "share",
};

export function AppMark({
  name,
  className,
  mirror = false,
}: {
  name: AppMarkName;
  className?: string;
  mirror?: boolean;
}) {
  const file = MARKS[name];
  const image = `url(/ui-icons/${file}.png)`;
  return (
    <span
      aria-hidden
      className={cn("inline-block shrink-0 bg-current", mirror && "rtl:-scale-x-100", className)}
      style={{
        WebkitMaskImage: image,
        maskImage: image,
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
      }}
    />
  );
}