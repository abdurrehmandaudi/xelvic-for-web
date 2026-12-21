import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Search, UserPlus, X } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { aliasOf } from "@/features/convo/names";
import { threadFace, threadGone } from "@/features/convo/model";
import { chatService } from "@/services/chat.service";
import type { UserCard } from "@/types/api";
import { cn } from "@/utils/cn";
import { tr } from "@/i18n/live";

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40";

const PANEL =
  "mx-auto mb-2 w-full max-w-[420px] overflow-hidden rounded-[16px] border border-white/15 bg-[var(--solid)] [color-scheme:dark]";

function Head({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex items-center justify-between px-3 pt-2">
      <span className="h-1 w-[38px] rounded-full bg-white/20" aria-hidden />
      <button
        type="button"
        onClick={onClose}
        aria-label={tr("Close")}
        title={tr("Close")}
        className={cn(
          "grid size-8 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white",
          RING,
        )}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

function Line({
  icon,
  label,
  note,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  note?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition-colors hover:bg-white/10",
        RING,
      )}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-white/85">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold text-white">{label}</span>
        {note ? (
          <span className="block truncate text-[11.5px] font-medium text-white/55">{note}</span>
        ) : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-white/35" aria-hidden />
    </button>
  );
}

/**
 * Everything a call can do that its control card cannot.
 *
 * A sheet rather than more dots, because these are the things somebody reaches
 * for once — and because one of them is the only way to do something the card
 * has no room for: bringing somebody else in. `_more` in `call.dart`, row for
 * row and gate for gate.
 */
export function CallMore({
  canAdd,
  onAdd,
  onMinimise,
  onClose,
}: {
  canAdd: boolean;
  onAdd: () => void;
  onMinimise: () => void;
  onClose: () => void;
}) {
  return (
    <div className={PANEL}>
      <Head onClose={onClose} />
      <div className="grid gap-0.5 p-1.5 pt-1">
        {canAdd ? (
          <Line
            icon={<UserPlus className="size-[18px]" aria-hidden />}
            label="Add someone"
            onClick={onAdd}
          />
        ) : null}
        <Line
          icon={<ChevronDown className="size-[18px]" aria-hidden />}
          label="Minimise"
          note="Keep the call going in a window"
          onClick={onMinimise}
        />
      </div>
    </div>
  );
}

/**
 * Who to bring into the call.
 *
 * The list is the convos, because those are the only people the server will let
 * in — `_PickPerson` in `call.dart` reads the same road for the same reason.
 * The names it draws are the names the convo list draws (`aliasOf`), a person
 * already on the call is not offered, and the word under each handle says
 * whether ringing them will do anything at all.
 */
export function AddPeople({
  skip,
  onPick,
  onClose,
}: {
  skip: string[];
  onPick: (person: UserCard) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);

  const threads = useQuery({
    queryKey: ["threads"],
    queryFn: () => chatService.threads(),
    staleTime: 15_000,
  });

  useEffect(() => {
    field.current?.focus();
  }, []);

  const rows = useMemo(() => {
    const seen = new Set<string>();
    const out: UserCard[] = [];
    for (const thread of threads.data?.threads ?? []) {
      if (threadGone(thread)) continue;
      const person = threadFace(thread);
      if (!person?.id || skip.includes(person.id) || seen.has(person.id)) continue;
      seen.add(person.id);
      out.push(person);
    }
    return out;
  }, [threads.data, skip]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/^@/, "");
    if (!needle) return rows;
    return rows.filter((person) => {
      const name = aliasOf(person.id, person.username) ?? person.name ?? "";
      return `${name} ${person.name ?? ""} ${person.username ?? ""}`
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, query]);

  return (
    <div className={cn(PANEL, "flex max-h-[min(72dvh,480px)] flex-col")}>
      <Head onClose={onClose} />
      <p className="px-4 pb-2.5 pt-1 text-[15px] font-bold text-white">{tr("Add to call")}</p>
      {rows.length ? (
        <div className="px-3 pb-2.5">
          <span className="relative block">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40"
              aria-hidden
            />
            <input
              ref={field}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tr("Name or @handle…")}
              aria-label={tr("Name or @handle")}
              className={cn(
                "h-10 w-full rounded-[12px] border border-white/15 bg-white/10 pl-9 pr-9 text-[13px] font-medium text-white outline-none transition-colors placeholder:text-white/40 hover:bg-white/15 focus-visible:border-white/30",
                RING,
              )}
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={tr("Clear")}
                title={tr("Clear")}
                className={cn(
                  "absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white",
                  RING,
                )}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </span>
        </div>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
        {threads.isPending ? (
          <p className="px-3 py-6 text-center text-[12.5px] font-medium text-white/50">
            {tr("Looking for the people you can call…")}
          </p>
        ) : threads.isError ? (
          <p className="px-3 py-6 text-center text-[12.5px] font-medium text-white/60">
            {threads.error instanceof Error ? threads.error.message : "Could not load your convos."}
          </p>
        ) : rows.length === 0 ? (
          <p className="px-3 py-6 text-center text-[12.5px] font-medium text-white/50">
            {tr("Nobody else you can call yet.")}
          </p>
        ) : shown.length === 0 ? (
          <p className="px-3 py-6 text-center text-[12.5px] font-medium text-white/50">
            {tr("Nothing for “")}{query.trim()}”
          </p>
        ) : (
          shown.map((person) => {
            const name = aliasOf(person.id, person.username) ?? person.name ?? person.username;
            return (
              <button
                key={person.id}
                type="button"
                onClick={() => onPick(person)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-[14px] px-2 py-2 text-left transition-colors hover:bg-white/10",
                  RING,
                )}
              >
                <Avatar user={person} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-white">
                    {name}
                  </span>
                  <span className="block truncate text-[11.5px] font-medium text-white/55">
                    {person.online
                      ? `@${person.username}`
                      : `@${person.username} · Offline`}
                  </span>
                </span>
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    person.online
                      ? "bg-[var(--good)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--good)_18%,transparent)]"
                      : "bg-white/20",
                  )}
                  aria-hidden
                />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}