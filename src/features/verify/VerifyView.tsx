import {
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FaFileLines } from "react-icons/fa6";
import {
  BadgeCheck,
  CalendarClock,
  Gavel,
  Hourglass,
  IdCard,
  ImagePlus,
  Info,
  Plus,
  Paperclip,
  ShieldCheck,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button, Spinner } from "@/components/ui/Button";
import { DocumentGlyph } from "@/components/icons/DocumentGlyph";
import { Modal } from "@/components/overlays/Modal";
import { VerifiedTick } from "@/components/icons/Tick";
import { verifyService } from "@/services/verify.service";
import { cn } from "@/utils/cn";
import { ApiError } from "@/utils/errors";
import { useAuth } from "@/hooks/useAuth";
import { usePreferences } from "@/hooks/usePreferences";
import { useToast } from "@/hooks/useToast";
import type { VerifyStatus } from "@/types/api";
import { tr } from "@/i18n/live";

const KINDS: { value: string; word: string }[] = [
  { value: "creator", word: "Creator" },
  { value: "business", word: "Business or brand" },
  { value: "public", word: "Public figure" },
  { value: "other", word: "Something else" },
];

/** The month names, in the order a date needs them. */
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const REASON_MAX = 2000;
const LINK_MAX = 300;

const FIELD =
  "w-full rounded-[12px] border border-line bg-page text-[14.5px] text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none";

const PHOTO_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif";
const FILE_TYPES = `${PHOTO_TYPES},application/pdf`;

/** One row in the link list. Keyed, so removing a middle row does not re-key the rest. */
interface LinkRow {
  id: number;
  value: string;
}

/** One picked document: the file, and the label the person may give it. */
interface DocRow {
  id: number;
  file: File;
  label: string;
}

export function VerifyView() {
  const { t } = usePreferences();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const status = useQuery({
    queryKey: ["verify-status"],
    queryFn: () => verifyService.status(),
  });

  // The form.
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState(KINDS[0].value);
  const [links, setLinks] = useState<LinkRow[]>([{ id: 1, value: "" }]);
  const [docs, setDocs] = useState<DocRow[]>([]);

  /** A submit is in the air. Only one at a time — a second is a second request for the same thing. */
  const [submitting, setSubmitting] = useState(false);
  /** A withdraw is in the air. */
  const [withdrawing, setWithdrawing] = useState(false);
 
  const [sent, setSent] = useState(false);

  /** The proof picker sheet, and which of its two doors is being asked for. */
  const [pickerOpen, setPickerOpen] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const nextId = useRef(2);

  const fresh = () =>
    queryClient.invalidateQueries({ queryKey: ["verify-status"] });

  
  function refusalOf(error: unknown): string {
    if (error instanceof ApiError) {
      for (const value of Object.values(error.fields)) {
        const said = Array.isArray(value) ? value[0] : value;
        if (typeof said === "string" && said) return said;
      }
      return error.message;
    }
    return t("Something went wrong. Try again.");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    const text = reason.trim();
    if (!text) {
      toast({ title: t("Say why you should be verified."), tone: "error" });
      return;
    }
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("reason", text);
      form.append("kind", kind);
      // A JSON-array string, not a repeated field: the server reads one string
      // and decodes it. Blank rows are dropped here rather than sent as empty
      // links, which is what the app does too — an empty box is a row somebody
      // did not use, not a link they meant to give.
      form.append(
        "links",
        JSON.stringify(links.map((row) => row.value.trim()).filter(Boolean)),
      );
      for (const doc of docs) {
        // One label per document, in the same order, so the two lists stay
        // aligned; an empty one is still a place held in the line.
        form.append("documents", doc.file);
        form.append("labels", doc.label.trim());
      }
      await verifyService.submit(form);
      setSent(true);
      await fresh();
    } catch (error) {
      toast({ title: refusalOf(error), tone: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  async function withdraw() {
    if (withdrawing) return;
    setWithdrawing(true);
    try {
      await verifyService.withdraw();
      setSent(false);
      await fresh();
    } catch (error) {
      toast({ title: refusalOf(error), tone: "error" });
    } finally {
      setWithdrawing(false);
    }
  }

  function addLink() {
    setLinks((current) => [...current, { id: nextId.current++, value: "" }]);
  }

  function removeLink(id: number) {
    setLinks((current) => {
      // The last row is cleared rather than removed, which is the app's own
      // rule: a list that can reach zero rows has no way back to one, and the
      // links are optional — an empty single box is how "I have none" is said.
      if (current.length === 1)
        return current.map((row) => ({ ...row, value: "" }));
      return current.filter((row) => row.id !== id);
    });
  }

  function picked(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length) {
      setDocs((current) => [
        ...current,
        ...files.map((file) => ({ id: nextId.current++, file, label: "" })),
      ]);
    }
    // Cleared so the same file can be picked twice in a row: the input fires no
    // change event when its value has not changed, so a document removed and
    // added back would otherwise silently do nothing.
    event.target.value = "";
  }

  if (status.isLoading) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center">
        <Spinner className="size-7 text-accent" />
      </div>
    );
  }

  if (status.isError) {
    return (
      <Panel
        icon={<WifiOff className="size-5" strokeWidth={1.5} />}
        title={t("Could not load")}
        body={t("We could not reach the server. Try again in a moment.")}
        action={t("Try again")}
        onAction={() => void status.refetch()}
      />
    );
  }

  const data = status.data;
  const request = data?.request ?? null;
  const state = request?.status ?? "";

  /*
   * The order of these four is the app's, and it is load-bearing.
   *
   * Waiting is asked first because it is true of a person who is *not* verified
   * as well as of one who is: a badge that has lapsed with a new request in the
   * queue is somebody waiting, and drawing them the form because `verified` was
   * false would offer a second ask the server would refuse. `can_apply` is then
   * the server's own arithmetic rather than a rule repeated here.
   */
  if (sent || state === "pending") {
    return (
      <Reviewing
        withdrawing={withdrawing}
        onWithdraw={() => void withdraw()}
        t={t}
      />
    );
  }

  if (data?.verified) {
    return <Verified until={data.verified_until} t={t} />;
  }

  if (data?.can_apply) {
    return (
      <>
        <Form
          request={request}
          state={state}
          reason={reason}
          onReason={setReason}
          kind={kind}
          onKind={setKind}
          links={links}
          onLink={(id, value) =>
            setLinks((current) =>
              current.map((row) => (row.id === id ? { ...row, value } : row)),
            )
          }
          onAddLink={addLink}
          onRemoveLink={removeLink}
          docs={docs}
          onDocLabel={(id, label) =>
            setDocs((current) =>
              current.map((row) => (row.id === id ? { ...row, label } : row)),
            )
          }
          onRemoveDoc={(id) =>
            setDocs((current) => current.filter((row) => row.id !== id))
          }
          onAddDoc={() => setPickerOpen(true)}
          submitting={submitting}
          onSubmit={submit}
          t={t}
        />
        {/* Two files inputs rather than one with a changing `accept`, because a
            changing attribute on a mounted input is a change the browser may not
            have read by the time the dialog opens. Each is hidden and clicked
            from the sheet, exactly as the app's two sheet rows lead to two
            sources. */}
        <input
          ref={photoInput}
          type="file"
          accept={PHOTO_TYPES}
          multiple
          className="hidden"
          onChange={picked}
        />
        <input
          ref={fileInput}
          type="file"
          accept={FILE_TYPES}
          multiple
          className="hidden"
          onChange={picked}
        />
        <Modal
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          title={t("Add a document")}
          size="sm"
        >
          <div className="space-y-2 pb-2">
            <PickRow
              icon={<ImagePlus className="size-5" />}
              label={t("Choose a photo")}
              line={t("A picture that shows who you are.")}
              onClick={() => {
                setPickerOpen(false);
                photoInput.current?.click();
              }}
            />
            <PickRow
              icon={<FaFileLines className="size-5" />}
              label={t("Choose a file")}
              line={t("A document — a registration, a press page.")}
              onClick={() => {
                setPickerOpen(false);
                fileInput.current?.click();
              }}
            />
          </div>
        </Modal>
      </>
    );
  }

  // Anything else — an approved request whose window has closed with nothing new
  // allowed yet, say — is a standing the person cannot act on from here.
  return (
    <Panel
      icon={<BadgeCheck className="size-5" strokeWidth={1.5} />}
      title={t("Nothing to do right now")}
      body={t(
        "There is no request you can make at the moment. Check back later.",
      )}
    />
  );
}

/* ------------------------------------------------------------------ states -- */

/**
 * A centred message: the shape every state but the form takes.
 *
 * `_Panel` in the app, drawn at the same weight the rest of this page reads at.
 */
function Panel({
  icon,
  title,
  body,
  action,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex min-h-[52dvh] items-center justify-center px-5 py-12">
      <div className="w-full max-w-[380px] text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full border border-line bg-card text-dim">
          {icon}
        </span>
        <h2 className="mt-5 text-[19px] font-semibold leading-[1.25]">
          {title}
        </h2>
        <p className="mt-2 text-[13.5px] leading-[1.5] text-dim">{body}</p>
        {action ? (
          <Button className="mt-6" onClick={onAction}>
            {action}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Waiting on a human — the one state with a way back out of it. */
function Reviewing({
  withdrawing,
  onWithdraw,
  t,
}: {
  withdrawing: boolean;
  onWithdraw: () => void;
  t: (key: string) => string;
}) {
  return (
    <div className="flex min-h-[52dvh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-[440px] rounded-[20px] border border-line bg-card px-6 pb-8 pt-9 text-center md:px-8">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full border border-line text-dim">
          <Hourglass className="size-5" strokeWidth={1.5} aria-hidden />
        </span>
        <h2 className="mt-5 text-[19px] font-semibold leading-[1.25]">
          {t("We're reviewing your request")}
        </h2>
        <p className="mx-auto mt-2 max-w-[38ch] text-[13.5px] leading-[1.5] text-dim">
          {t(
            "Someone will look at what you sent and decide. You will see the answer here.",
          )}
        </p>
        <button
          type="button"
          onClick={onWithdraw}
          disabled={withdrawing}
          className="mt-6 inline-flex min-h-10 items-center justify-center rounded-full border border-line px-4 text-[12.5px] font-medium text-dim transition-colors duration-150 hover:bg-ink-5 hover:text-ink disabled:opacity-50"
        >
          {withdrawing ? (
            <Spinner className="text-accent" />
          ) : (
            t("Withdraw request")
          )}
        </button>
      </div>
    </div>
  );
}

/** The badge, and until when. */
function Verified({
  until,
  t,
}: {
  until: string | null;
  t: (key: string) => string;
}) {
  const { user } = useAuth();
  const when = dayOf(until, t);
  return (
    <div className="flex min-h-[52dvh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-[440px] rounded-[20px] border border-line bg-card px-6 pb-8 pt-10 text-center md:px-8">
        <span className="relative mx-auto block w-fit">
          <Avatar user={user} size={76} />
          <span className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full bg-[var(--card)]">
            <VerifiedTick size={24} />
          </span>
        </span>
        <h2 className="mt-4 text-[19px] font-semibold leading-[1.25]">
          {t("You're verified")}
        </h2>
        <p className="mx-auto mt-2 max-w-[38ch] text-[13.5px] leading-[1.5] text-dim">
          {when
            ? t(`Your account carries the mark until ${when}.`)
            : t("Your account carries the mark.")}
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- form -- */

function Form({
  request,
  state,
  reason,
  onReason,
  kind,
  onKind,
  links,
  onLink,
  onAddLink,
  onRemoveLink,
  docs,
  onDocLabel,
  onRemoveDoc,
  onAddDoc,
  submitting,
  onSubmit,
  t,
}: {
  request: VerifyStatus["request"];
  state: string;
  reason: string;
  onReason: (value: string) => void;
  kind: string;
  onKind: (value: string) => void;
  links: LinkRow[];
  onLink: (id: number, value: string) => void;
  onAddLink: () => void;
  onRemoveLink: (id: number) => void;
  docs: DocRow[];
  onDocLabel: (id: number, label: string) => void;
  onRemoveDoc: (id: number) => void;
  onAddDoc: () => void;
  submitting: boolean;
  onSubmit: (event: FormEvent) => void;
  t: (key: string) => string;
}) {
  /*
   * Shown to a person who has never asked, and to one who was turned down or had
   * the mark taken away — in which case the staff's reason is drawn above the
   * form, so it is read before it is answered.
   *
   * The page leads with what the mark is — what it gives and what it asks —
   * because a request is better made by somebody who knows what they are asking
   * for. The form itself is the last thing on the page.
   */
  const turnedDown = state === "rejected" || state === "revoked";
  const note = request?.note ?? "";

  return (
    <form
      className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-6"
      onSubmit={(event) => void onSubmit(event)}
    >
      {turnedDown && note ? (
        <>
          <NoteBanner
            title={
              state === "revoked"
                ? t("Your mark was taken away")
                : t("Your last request was turned down")
            }
            note={note}
          />
          <div className="h-5" />
        </>
      ) : null}

      <section className="overflow-hidden rounded-[16px] border border-[color-mix(in_srgb,var(--accent)_20%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_5%,var(--card))] md:grid md:grid-cols-[minmax(0,1fr)_360px] md:items-center">
        <div className="px-5 pb-5 pt-6 md:px-8 md:py-8">
          <VerifiedTick size={32} />
          <h2 className="mt-4 text-[26px] font-semibold leading-[1.15]">
            {t("The blue mark")}
          </h2>
          <p className="mt-2.5 max-w-[52ch] text-[14px] leading-[1.5] text-dim">
            {t(
              "It tells everyone an account is who it says it is. Here is what it gives you, and what it asks of you.",
            )}
          </p>
        </div>
        <div className="border-t border-[color-mix(in_srgb,var(--accent)_14%,var(--line))] p-4 md:border-l md:border-t-0 md:p-6">
          <Specimen t={t} />
        </div>
      </section>

      <div className="mx-auto mt-8 grid w-full max-w-[760px] gap-5 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,640px)] lg:items-start lg:gap-6">
        <div className="grid gap-5">
          <InfoCard
            title={t("What the mark gives you")}
            rows={[
              {
                icon: <VerifiedTick size={18} />,
                text: t(
                  "A blue check on your profile, and beside your name everywhere it shows — comments, moments, chat.",
                ),
              },
              {
                icon: (
                  <ShieldCheck
                    className="size-[18px] text-accent"
                    strokeWidth={1.5}
                  />
                ),
                text: t(
                  "It says the account is really you, so no one else can pass themselves off as you.",
                ),
              },
              {
                icon: (
                  <Users
                    className="size-[18px] text-accent"
                    strokeWidth={1.5}
                  />
                ),
                text: t(
                  "People who find you know at a glance they've found the real one.",
                ),
              },
            ]}
          />
          <InfoCard
            title={t("What it asks of you")}
            rows={[
              {
                icon: (
                  <IdCard
                    className="size-[18px] text-accent"
                    strokeWidth={1.5}
                  />
                ),
                text: t(
                  "Real proof of who you are — a document or a page that backs it up.",
                ),
              },
              {
                icon: (
                  <CalendarClock
                    className="size-[18px] text-accent"
                    strokeWidth={1.5}
                  />
                ),
                text: t(
                  "It lasts a set stretch of time, and has to be renewed when that runs out.",
                ),
              },
              {
                icon: (
                  <Gavel
                    className="size-[18px] text-accent"
                    strokeWidth={1.5}
                  />
                ),
                text: t(
                  "It can be taken back if the account stops being what it was verified as.",
                ),
              },
              {
                icon: (
                  <Hourglass
                    className="size-[18px] text-accent"
                    strokeWidth={1.5}
                  />
                ),
                text: t(
                  "A person reads every request, so an answer takes a little while.",
                ),
              },
            ]}
          />
        </div>

        <div className="rounded-[16px] border border-line bg-card">
          <h2 className="px-5 pb-3 pt-5 text-[17px] font-semibold">
            {turnedDown ? t("Apply again") : t("Your request")}
          </h2>
          <div className="space-y-5 border-t border-line px-5 pb-5 pt-4">
            <label className="block">
              <Label>{t("Why should you be verified?")}</Label>
              <textarea
                value={reason}
                onChange={(event) => onReason(event.target.value)}
                rows={4}
                maxLength={REASON_MAX}
                placeholder={t(
                  "Who you are, and why the mark belongs on your account.",
                )}
                className={cn(
                  FIELD,
                  "min-h-[112px] resize-none px-3.5 py-3 leading-[1.5]",
                )}
              />
              <span className="mt-1 block text-right text-[10.5px] tabular-nums text-dim">
                {reason.length}/{REASON_MAX}
              </span>
            </label>

            <div>
              <Label>{t("What kind of account is this?")}</Label>
              <div className="flex flex-wrap gap-2">
                {KINDS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onKind(option.value)}
                    aria-pressed={kind === option.value}
                    className={cn(
                      "min-h-9 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors duration-150",
                      kind === option.value
                        ? "border-accent bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent"
                        : "border-line bg-card text-ink hover:bg-ink-5",
                    )}
                  >
                    {t(option.word)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label>{t("Links")}</Label>
              <p className="-mt-0.5 mb-2 text-[12px] leading-[1.45] text-dim">
                {t(
                  "A site, a profile, a page — anywhere that shows this is you.",
                )}
              </p>
              <div className="space-y-2">
                {links.map((row) => (
                  <div key={row.id} className="flex items-center gap-2">
                    <input
                      value={row.value}
                      onChange={(event) => onLink(row.id, event.target.value)}
                      inputMode="url"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      maxLength={LINK_MAX}
                      placeholder={tr("https://")}
                      className={cn(
                        FIELD,
                        "min-h-11 min-w-0 flex-1 px-3.5 py-2.5",
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveLink(row.id)}
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-dim transition-[background-color,color] duration-150 hover:bg-ink-5 hover:text-ink"
                      aria-label={t("Remove")}
                      title={t("Remove")}
                    >
                      <X className="size-[18px]" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onAddLink}
                className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-full text-[12.5px] font-medium text-accent"
              >
                <Plus className="size-4" strokeWidth={1.5} aria-hidden />{" "}
                {t("Add another link")}
              </button>
            </div>

            <div>
              <Label>{t("Proof")}</Label>
              <p className="-mt-0.5 mb-2 text-[12px] leading-[1.45] text-dim">
                {t(
                  "A photo or a file that backs up who you are. Optional, but it helps.",
                )}
              </p>
              <div className="space-y-2">
                {docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center gap-3 rounded-[14px] border border-line bg-page py-2.5 pl-3.5 pr-1.5"
                  >
                    <DocumentGlyph
                      mime={doc.file.type}
                      name={doc.file.name}
                      className="size-[18px] shrink-0 text-accent"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium">
                        {doc.file.name}
                      </p>
                      <input
                        value={doc.label}
                        onChange={(event) =>
                          onDocLabel(doc.id, event.target.value)
                        }
                        maxLength={80}
                        placeholder={t("Add a label (optional)")}
                        className="mt-0.5 w-full bg-transparent text-[12.5px] text-ink outline-none placeholder:text-dim"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveDoc(doc.id)}
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-dim transition-[background-color,color] duration-150 hover:bg-ink-5 hover:text-ink"
                      aria-label={t("Remove")}
                      title={t("Remove")}
                    >
                      <X className="size-[18px]" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={onAddDoc}
                disabled={submitting}
                className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-full text-[12.5px] font-medium text-accent disabled:opacity-45"
              >
                <Paperclip className="size-4" strokeWidth={1.5} aria-hidden />{" "}
                {t("Add a document")}
              </button>
            </div>

            <Button type="submit" loading={submitting} full>
              {t("Submit request")}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ pieces -- */

/**
 * The staff's reason, in a card that reads as a warning without a colour
 * gradient — a single-tone wash of the bad tone under a hairline of it.
 */
function NoteBanner({ title, note }: { title: string; note: string }) {
  return (
    <div className="rounded-[16px] border border-bad-24 bg-bad-10 px-4 py-3.5">
      <div className="flex items-center gap-2">
        <Info
          className="size-[18px] shrink-0 text-[var(--bad)]"
          strokeWidth={1.5}
          aria-hidden
        />
        <p className="min-w-0 flex-1 text-[13.5px] font-semibold text-[var(--bad)]">
          {title}
        </p>
      </div>
      <p className="mt-1.5 text-[13px] leading-[1.5]">{note}</p>
    </div>
  );
}

/** A field's own heading. */
function Label({ children }: { children: ReactNode }) {
  return (
    <span className="mb-1.5 block text-[12px] font-medium text-dim">
      {children}
    </span>
  );
}

function Specimen({ t }: { t: (key: string) => string }) {
  const { user } = useAuth();
  const name = user?.name?.trim() || user?.username || "";
  return (
    <div className="rounded-[16px] border border-line bg-card p-4 shadow-[0_1px_2px_rgb(8_8_12_/_0.05)]">
      <span className="block text-[11px] font-medium text-dim">
        {t("Preview")}
      </span>
      <div className="mt-2.5 flex items-center gap-2.5">
        <Avatar user={user} size={36} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold leading-5">
              {name}
            </span>
            <VerifiedTick size={15} />
          </span>
          <span className="block truncate text-[12px] leading-4 text-dim">
            @{user?.username}
          </span>
        </span>
      </div>
    </div>
  );
}

/** One line in an `InfoCard`: a small icon and a short piece of text. */
interface InfoLine {
  icon: ReactNode;
  text: string;
}

function InfoCard({ title, rows }: { title: string; rows: InfoLine[] }) {
  return (
    <section className="rounded-[16px] border border-line bg-card p-4 xl:grid xl:grid-cols-[152px_minmax(0,1fr)] xl:gap-4 xl:p-5">
      <h3 className="text-[12px] font-medium text-dim xl:pt-0.5">{title}</h3>
      <div className="mt-3 space-y-3 xl:mt-0">
        {rows.map((row, index) => (
          <div key={index} className="flex items-start gap-2.5">
            <span className="mt-px flex size-5 shrink-0 items-center justify-center text-accent">
              {row.icon}
            </span>
            <p className="min-w-0 flex-1 text-[13px] leading-[1.5]">
              {row.text}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** One of the two doors in the proof sheet. */
function PickRow({
  icon,
  label,
  line,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  line: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3.5 rounded-[14px] border border-line px-4 py-3.5 text-left transition-colors duration-150 hover:bg-ink-5"
    >
      <span className="flex size-5 shrink-0 items-center justify-center text-accent">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium">{label}</span>
        <span className="mt-0.5 block text-[12px] leading-[1.4] text-dim">
          {line}
        </span>
      </span>
    </button>
  );
}

/**
 * The day part of an ISO timestamp, or null when there is none to read.
 *
 * Assembled and *then* translated, because `t()` is a lookup with no `{1}` in
 * it: "Your account carries the mark until Sep 25, 2026." is one finished
 * sentence, and the month name is itself looked up so the twelve short names are
 * the only part a translator has to supply.
 *
 * Not `shortDay()` from `lib/format.ts`, though that also draws a month: it is
 * day-first ('25 Sep'), it is untranslated, and it has no year — three things
 * the app's own date line has, in the app's order (`Str.otpDate`, '{1} {2}, {3}').
 */
function dayOf(iso: string | null, t: (key: string) => string): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return `${t(MONTHS[at.getMonth()])} ${at.getDate()}, ${at.getFullYear()}`;
}
