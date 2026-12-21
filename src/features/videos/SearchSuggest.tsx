import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Clock3, Search, Trash2, X } from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { STORAGE_KEYS } from "@/constants/storage";
import { cn } from "@/utils/cn";
import { clipAuthor, clipStill, clipTitle } from "./model";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

const MOST = 6;
const CLIPS = 5;

export interface SuggestPalette {
  card: string;
  line: string;
  ink: string;
  dim: string;
  solid?: string;
  accent?: string;
}

type Item =
  | { kind: "recent"; text: string }
  | { kind: "clip"; drop: Drop }
  | { kind: "ask"; text: string };

function readRecent(key: string): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "[]") as unknown;
    return Array.isArray(value)
      ? value.filter((one): one is string => typeof one === "string").slice(0, MOST)
      : [];
  } catch {
    return [];
  }
}

function keepRecent(key: string, text: string) {
  const next = [
    text,
    ...readRecent(key).filter((one) => one.toLowerCase() !== text.toLowerCase()),
  ].slice(0, MOST);
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    return next;
  }
  return next;
}

function clearRecent(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
}

function triplet(hex: string): string | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const n = Number.parseInt(match[1], 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

function paletteStyle(palette?: SuggestPalette): CSSProperties | undefined {
  if (!palette) return undefined;
  const vars: Record<string, string> = {
    "--card": palette.card,
    "--line": palette.line,
    "--ink": palette.ink,
    "--dim": palette.dim,
  };
  const tones: [string, string][] = [
    ["card", palette.card],
    ["line", palette.line],
    ["ink", palette.ink],
    ["dim", palette.dim],
  ];
  for (const [name, value] of tones) {
    const rgb = triplet(value);
    if (rgb) vars[`--${name}-rgb`] = rgb;
  }
  if (palette.solid) {
    vars["--solid"] = palette.solid;
    const rgb = triplet(palette.solid);
    if (rgb) vars["--solid-rgb"] = rgb;
  }
  if (palette.accent) {
    vars["--accent"] = palette.accent;
    const rgb = triplet(palette.accent);
    if (rgb) vars["--accent-rgb"] = rgb;
  }
  return vars as unknown as CSSProperties;
}

export function SearchSuggest({
  clips,
  initial = "",
  onDraft,
  onSearch,
  onOpenClip,
  className,
  recentKey = STORAGE_KEYS.recentSearches,
  placeholder = "Search",
  label = "Search clips and vibes",
  titleOf = clipTitle,
  authorOf = clipAuthor,
  palette,
  autoFocus = false,
}: {
  clips: Drop[];
  initial?: string;
  onDraft?: (word: string) => void;
  onSearch: (word: string) => void;
  onOpenClip: (drop: Drop) => void;
  className?: string;
  recentKey?: string;
  placeholder?: string;
  label?: string;
  titleOf?: (drop: Drop) => string;
  authorOf?: (drop: Drop) => string;
  palette?: SuggestPalette;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const [shown, setShown] = useState(false);
  const [live, setLive] = useState(false);
  const box = useRef<HTMLFormElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);

  const word = value.trim();

  const matched = useMemo(() => {
    const asked = word.toLowerCase();
    if (!asked) return [];
    const seen = new Set<string>();
    const out: Drop[] = [];
    for (const drop of clips) {
      const id = String(drop.id);
      if (seen.has(id)) continue;
      const hay = `${titleOf(drop)} ${authorOf(drop)}`.toLowerCase();
      if (!hay.includes(asked)) continue;
      seen.add(id);
      out.push(drop);
      if (out.length >= CLIPS) break;
    }
    return out;
  }, [clips, word, titleOf, authorOf]);

  const items = useMemo<Item[]>(() => {
    if (!word) return recent.map((text) => ({ kind: "recent" as const, text }));
    return [
      ...matched.map((drop) => ({ kind: "clip" as const, drop })),
      { kind: "ask" as const, text: word },
    ];
  }, [word, recent, matched]);

  const showing = Boolean(word) || recent.length > 0;
  const wants = open && showing;

  useEffect(() => {
    setActive(-1);
  }, [word, open]);

  useEffect(() => {
    setValue((current) => (current.trim() === initial.trim() ? current : initial));
  }, [initial]);

  useEffect(() => {
    if (!open) return;
    function away(event: PointerEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (wants) setShown(true);
  }, [wants]);

  useEffect(() => {
    if (!shown) return;
    if (wants) {
      let inner = 0;
      const outer = window.requestAnimationFrame(() => {
        inner = window.requestAnimationFrame(() => setLive(true));
      });
      return () => {
        window.cancelAnimationFrame(outer);
        window.cancelAnimationFrame(inner);
      };
    }
    setLive(false);
    const timer = window.setTimeout(() => setShown(false), 160);
    return () => window.clearTimeout(timer);
  }, [shown, wants]);

  function ask(text = value) {
    const clean = text.trim().replace(/^@/, "");
    if (!clean) return;
    setRecent(keepRecent(recentKey, clean));
    setValue(clean);
    setOpen(false);
    onSearch(clean);
  }

  function pick(item: Item) {
    if (item.kind === "clip") {
      setOpen(false);
      setValue(titleOf(item.drop));
      setRecent(keepRecent(recentKey, titleOf(item.drop)));
      onOpenClip(item.drop);
      return;
    }
    ask(item.text);
  }

  function onKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (!items.length) return;
      setActive((at) => (at + 1) % items.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open || !items.length) return;
      setActive((at) => (at <= 0 ? items.length - 1 : at - 1));
      return;
    }
    if (event.key === "Enter" && open && active >= 0 && items[active]) {
      event.preventDefault();
      pick(items[active]);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      field.current?.blur();
    }
  }

  return (
    <form
      ref={box}
      onSubmit={(event) => {
        event.preventDefault();
        ask();
      }}
      className={cn("relative", className)}
      style={paletteStyle(palette)}
    >
      <div className="flex h-10 w-full items-center gap-2.5 rounded-full border border-line bg-card px-3 transition-colors focus-within:border-accent/50">
        <Search className="size-5 flex-none text-dim" aria-hidden />
        <input
          ref={field}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            onDraft?.(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setRecent(readRecent(recentKey));
            setOpen(true);
          }}
          onKeyDown={onKey}
          placeholder={placeholder}
          aria-label={label} title={label}
          autoFocus={autoFocus}
          role="combobox"
          aria-expanded={open && showing}
          aria-controls="videos-search-suggestions"
          aria-autocomplete="list"
          aria-activedescendant={
            active >= 0 && items[active] ? `videos-search-option-${active}` : undefined
          }
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-dim"
        />
        {value ? (
          <button
            type="button"
            onClick={() => {
              setValue("");
              onDraft?.("");
              setActive(-1);
              field.current?.focus();
            }}
            aria-label={tr("Clear search")} title={tr("Clear search")}
            className="flex size-6 flex-none items-center justify-center rounded-full text-dim transition-colors hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {shown ? (
        <div
          id="videos-search-suggestions"
          role="listbox"
          aria-label={tr("Search suggestions")}
          aria-hidden={!live}
          className={cn(
            "absolute inset-x-0 top-[calc(100%+6px)] z-40 origin-top overflow-hidden rounded-[14px] border border-line bg-card p-1.5 motion-safe:transition motion-safe:duration-150 motion-safe:ease-out",
            live
              ? "translate-y-0 scale-100 opacity-100"
              : "pointer-events-none -translate-y-1 scale-[0.98] opacity-0",
          )}
        >
          {items.map((item, at) =>
            item.kind === "clip" ? (
              <button
                key={`clip-${item.drop.id}`}
                id={`videos-search-option-${at}`}
                type="button"
                role="option"
                aria-selected={active === at}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(item)}
                onMouseEnter={() => setActive(at)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-[10px] px-2 py-1.5 text-left transition-colors",
                  active === at ? "bg-ink-6" : "hover:bg-ink-6",
                )}
              >
                <span className="relative aspect-video w-[64px] flex-none overflow-hidden rounded-[6px] bg-solid">
                  {clipStill(item.drop) ? (
                    <AuthedImage
                      src={clipStill(item.drop)}
                      alt=""
                      className="size-full object-cover"
                      quiet
                    />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">
                    {titleOf(item.drop)}
                  </span>
                  <span className="block truncate text-[12px] text-dim">
                    {authorOf(item.drop)}
                  </span>
                </span>
              </button>
            ) : (
              <button
                key={`${item.kind}-${item.text}`}
                id={`videos-search-option-${at}`}
                type="button"
                role="option"
                aria-selected={active === at}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(item)}
                onMouseEnter={() => setActive(at)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] transition-colors",
                  active === at ? "bg-ink-6" : "hover:bg-ink-6",
                )}
              >
                {item.kind === "recent" ? (
                  <Clock3 className="size-[18px] flex-none text-dim" aria-hidden />
                ) : (
                  <Search className="size-[18px] flex-none text-dim" aria-hidden />
                )}
                <span className="min-w-0 flex-1 truncate">
                  {item.kind === "ask" ? (
                    <>
                      {tr("Search for")} <span className="text-ink">“{item.text}”</span>
                    </>
                  ) : (
                    item.text
                  )}
                </span>
              </button>
            ),
          )}
          {!word && recent.length ? (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                clearRecent(recentKey);
                setRecent([]);
                setActive(-1);
              }}
              className="mt-0.5 flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] text-dim transition-colors hover:bg-ink-6 hover:text-ink"
            >
              <Trash2 className="size-[18px] flex-none" aria-hidden />
              {tr("Clear search history")}
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}