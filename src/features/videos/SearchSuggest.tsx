import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Search, Trash2, X } from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { STORAGE_KEYS } from "@/constants/storage";
import { cn } from "@/utils/cn";
import { clipAuthor, clipStill, clipTitle } from "./model";
import type { Drop } from "@/types/api";

const RECENT_KEY = STORAGE_KEYS.recentSearches;
const MOST = 6;
const CLIPS = 5;

type Item =
  | { kind: "recent"; text: string }
  | { kind: "clip"; drop: Drop }
  | { kind: "ask"; text: string };

function readRecent(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]") as unknown;
    return Array.isArray(value)
      ? value.filter((one): one is string => typeof one === "string").slice(0, MOST)
      : [];
  } catch {
    return [];
  }
}

function keepRecent(text: string) {
  const next = [
    text,
    ...readRecent().filter((one) => one.toLowerCase() !== text.toLowerCase()),
  ].slice(0, MOST);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    return next;
  }
  return next;
}

function clearRecent() {
  try {
    window.localStorage.removeItem(RECENT_KEY);
  } catch {
    return;
  }
}

export function SearchSuggest({
  clips,
  initial = "",
  onDraft,
  onSearch,
  onOpenClip,
  className,
}: {
  clips: Drop[];
  initial?: string;
  onDraft?: (word: string) => void;
  onSearch: (word: string) => void;
  onOpenClip: (drop: Drop) => void;
  className?: string;
}) {
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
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
      const hay = `${clipTitle(drop)} ${clipAuthor(drop)}`.toLowerCase();
      if (!hay.includes(asked)) continue;
      seen.add(id);
      out.push(drop);
      if (out.length >= CLIPS) break;
    }
    return out;
  }, [clips, word]);

  const items = useMemo<Item[]>(() => {
    if (!word) return recent.map((text) => ({ kind: "recent" as const, text }));
    return [
      ...matched.map((drop) => ({ kind: "clip" as const, drop })),
      { kind: "ask" as const, text: word },
    ];
  }, [word, recent, matched]);

  const showing = Boolean(word) || recent.length > 0;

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

  function ask(text = value) {
    const clean = text.trim().replace(/^@/, "");
    if (!clean) return;
    setRecent(keepRecent(clean));
    setValue(clean);
    setOpen(false);
    onSearch(clean);
  }

  function pick(item: Item) {
    if (item.kind === "clip") {
      setOpen(false);
      setValue(clipTitle(item.drop));
      setRecent(keepRecent(clipTitle(item.drop)));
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
            setRecent(readRecent());
            setOpen(true);
          }}
          onKeyDown={onKey}
          placeholder="Search"
          aria-label="Search clips and vibes" title="Search clips and vibes"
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
              setActive(-1);
              field.current?.focus();
            }}
            aria-label="Clear search" title="Clear search"
            className="flex size-6 flex-none items-center justify-center rounded-full text-dim transition-colors hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {open && showing ? (
        <div
          id="videos-search-suggestions"
          role="listbox"
          aria-label="Search suggestions"
          className="absolute inset-x-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-[14px] border border-line bg-card p-1.5"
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
                    {clipTitle(item.drop)}
                  </span>
                  <span className="block truncate text-[12px] text-dim">
                    {clipAuthor(item.drop)}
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
                      Search for <span className="text-ink">“{item.text}”</span>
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
                clearRecent();
                setRecent([]);
                setActive(-1);
              }}
              className="mt-0.5 flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left text-[13.5px] text-dim transition-colors hover:bg-ink-6 hover:text-ink"
            >
              <Trash2 className="size-[18px] flex-none" aria-hidden />
              Clear search history
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}