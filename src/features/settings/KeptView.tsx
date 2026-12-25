import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  MdChevronRight,
  MdClose,
  MdLockOutline,
  MdOutlineBookmarkBorder,
  MdOutlineSearchOff,
  MdOutlineWifiTetheringOff,
} from "react-icons/md";
import { Avatar } from "@/components/ui/Avatar";
import { Blank } from "@/components/ui/Blank";
import { AppMark } from "@/components/icons/AppMark";
import { VerifiedTick } from "@/components/icons/Tick";
import { SettingsShell } from "@/features/settings/parts";
import { usePreferences } from "@/hooks/usePreferences";
import { socialService } from "@/services/social.service";
import type { UserCard } from "@/types/api";
import { Link } from "react-router-dom";

/** The name a row carries. `Aliases.it.card` — my own name for them, else theirs. */
function nameOf(person: UserCard): string {
  return (person.name || person.username || "").trim();
}

export function KeptView({ ownerId, onBack }: { ownerId: string; onBack: () => void }) {
  const { t } = usePreferences();
  const [typed, setTyped] = useState("");

  const people = useQuery({
    queryKey: ["settings-kept", ownerId],
    // A bare list, which the endpoint answers with directly — it has no page to
    // it. The app's comment on the same line is worth repeating: reading
    // `results` here matched nothing and left the list permanently empty, which
    // looks exactly like a person nobody keeps.
    queryFn: () => socialService.crew(ownerId, "following"),
    enabled: Boolean(ownerId),
  });

  const rows = useMemo(() => people.data ?? [], [people.data]);

  /** The query as it is matched: trimmed, lower-cased, with a leading `@` off. */
  const query = useMemo(() => {
    const value = typed.trim().toLowerCase();
    return value.startsWith("@") ? value.slice(1) : value;
  }, [typed]);

  const matching = useMemo(() => {
    if (!query) return rows;
    return rows.filter(
      (person) =>
        nameOf(person).toLowerCase().includes(query) ||
        (person.username ?? "").toLowerCase().includes(query),
    );
  }, [rows, query]);

  /**
   * Whether this list gets the search box at all.
   *
   * Any list with somebody on it does — the box is not furniture to somebody who
   * does not know how many rows they have, and a Kept of six and a Kept of sixty
   * are one product, so the same control is in the same place on both. An *empty*
   * list still has none: there is nothing to search, and its own blank state is
   * the whole of what it has to say.
   */
  const searchable = rows.length > 0;

  const searchField = searchable ? (
    <div className="w-full max-w-[560px] px-4 pb-3 md:p-0">
      <div className="relative">
        <AppMark
          name="search"
          className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-dim"
        />
        <input
          className="min-h-10 w-full rounded-[10px] border border-line bg-card py-2 pl-10 pr-9 text-[13px] text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={t("Name or @handle...")}
          aria-label={t("Name or @handle...")} title={t("Name or @handle...")}
          type="search"
          enterKeyHint="search"
        />
        {typed ? (
          <button
            type="button"
            onClick={() => setTyped("")}
            aria-label={t("Clear")} title={t("Clear")}
            className="absolute right-1 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-5 hover:text-ink"
          >
            <MdClose className="size-[18px]" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  ) : undefined;

  return (
    <SettingsShell
      title={t("Following")}
      onBack={onBack}
      wide
      navAlign="end"
      nav={!people.isLoading && !people.isError ? searchField : undefined}
    >
      {people.isLoading ? (
        <div className="flex justify-center py-16">
          <span className="size-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      ) : people.isError ? (
        <Blank
          top="pt-20"
          icon={<MdOutlineWifiTetheringOff className="size-[46px]" aria-hidden />}
          title={t("No answer from the server")}
          line={people.error instanceof Error ? people.error.message : ""}
          action={
            <button
              type="button"
              className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 border border-line bg-card text-ink hover:[&:not(:disabled)]:border-accent-30 hover:[&:not(:disabled)]:bg-accent-5 mt-4"
              onClick={() => void people.refetch()}
            >
              {t("Try again")}
            </button>
          }
        />
      ) : (
        <div className="mx-auto w-full max-w-[1440px] px-4 pb-12 pt-4">
          {rows.length === 0 ? (
        <div className="flex min-h-[50dvh] items-center justify-center">
          <Blank
            top=""
            icon={<MdOutlineBookmarkBorder className="size-[46px]" aria-hidden />}
            title={t("Not following anyone yet")}
            line={t("Follow someone and they turn up here.")}
          />
        </div>
      ) : matching.length === 0 ? (
        <div className="flex min-h-[50dvh] items-center justify-center">
          <Blank
            top=""
            icon={<MdOutlineSearchOff className="size-[46px]" aria-hidden />}
            title={t(`Nobody matches "${typed.trim()}"`)}
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {matching.map((person) => {
            const name = nameOf(person);
            return (
              <Link
                key={String(person.id)}
                to={`/profile/${person.username}`}
                className="group flex items-center gap-3 rounded-[12px] border border-line bg-card p-2.5 transition-colors duration-150 hover:border-[color-mix(in_srgb,var(--ink)_14%,var(--line))] hover:bg-[color-mix(in_srgb,var(--ink)_2%,var(--card))]"
              >
                <Avatar name={name} src={person.avatar} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[14.5px] font-semibold leading-5">{name}</span>
                    {person.verified ? <VerifiedTick size={15} /> : null}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[12px] leading-4 text-dim">
                    <span className="truncate">@{person.username ?? ""}</span>
                    {person.is_private ? (
                      <MdLockOutline className="size-3.5 shrink-0" aria-hidden />
                    ) : null}
                  </span>
                </span>
                <MdChevronRight
                  className="size-[18px] shrink-0 text-dim/60 transition-colors duration-150 group-hover:text-dim"
                  aria-hidden
                />
              </Link>
            );
          })}
        </div>
      )}
        </div>
      )}
    </SettingsShell>
  );
}

