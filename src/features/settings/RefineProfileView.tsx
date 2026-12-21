import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, Hourglass, Image as ImageIcon, ImagePlus, Lock, Trash2 } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { AuthedImage } from "@/components/media/Media";
import { Modal } from "@/components/overlays/Modal";
import { SettingsShell } from "@/features/settings/parts";
import { errorMessage } from "@/utils/errors";
import { cn } from "@/utils/cn";
import { useAuth } from "@/hooks/useAuth";
import { usePreferences } from "@/hooks/usePreferences";
import { useToast } from "@/hooks/useToast";
import { authService } from "@/services/auth.service";
import type { Me } from "@/types/api";

/**
 * Refine profile — the one screen that writes to the account rather than to a
 * conversation.
 *
 * Ported from `app/lib/screens/refine_profile.dart`. The photo, the cover, the
 * name and the era can be changed. The handle can be changed too, and it is the
 * only one of these the server can refuse — somebody else may already be going
 * by it — so its error is what comes back and lands in a toast over the field it
 * belongs to.
 *
 * **The photo and the cover go up the moment they are picked; everything else
 * waits for Save.** That is not an accident of the app's build and it is why the
 * footer says so in as many words: a face is a single file with its own upload
 * call, while the three fields are one `PATCH` that the server can refuse as a
 * whole. Reading the two the other way round is what the footer is there to
 * prevent.
 *
 * The app's between-step for a picture is its framing screen, where the part of
 * the rectangle that fills the disc is chosen. A browser has no such step and
 * this page does not pretend to: a phone's library hands over a rectangle at
 * whatever size the camera kept, and the disc's `object-cover` crop is the same
 * choice made by the CSS. Everything else — the pick, the picture on screen
 * before the upload lands, the removal sheet — is the app's.
 */

/** The app's own cap on the era, and the one on the handle. */
const ERA_MAX = 200;

/**
 * When the @handle may next be changed, or null when it is free right now.
 *
 * Worked out on the server (`username_next_change_at`), because this page knows
 * the handle but not when it last moved. A date already in the past reads as
 * free, which is the rule the server holds.
 */
function handleFreeAt(me: Me | null): Date | null {
  const raw = me?.username_next_change_at;
  if (!raw) return null;
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) return null;
  return at.getTime() > Date.now() ? at : null;
}

/** Which picture a sheet is about. The two share every row but their words. */
type PictureKind = "avatar" | "cover";

/** One row of the pick sheet: an icon, a label, a line, and what tapping it does. */
function SheetRow({
  icon,
  label,
  line,
  bad,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  line?: string;
  bad?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
    >
      <span className={cn("flex size-6 shrink-0 items-center justify-center", bad ? "text-[var(--bad)]" : "text-dim")}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[15px] font-semibold", bad && "text-[var(--bad)]")}>{label}</span>
        {line ? <span className="mt-0.5 block text-[12px] leading-[1.35] text-dim">{line}</span> : null}
      </span>
    </button>
  );
}

export function RefineProfileView({ onBack }: { onBack: () => void }) {
  const { user, updateUser } = useAuth();
  const { t } = usePreferences();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [era, setEra] = useState(user?.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<PictureKind | null>(null);
  /** Which picture's sheet is open, and the answer to "remove or keep". */
  const [sheet, setSheet] = useState<PictureKind | null>(null);
  const [removeAsk, setRemoveAsk] = useState<PictureKind | null>(null);

  const libraryInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  /** Which picture the file dialog that is about to open is for. */
  const picking = useRef<PictureKind>("avatar");

  /** The picture on its way up, so the new one is on screen the moment it is picked. */
  const [preview, setPreview] = useState<{ kind: PictureKind; url: string } | null>(null);

  // The fields start from whatever the account held when this screen opened, and
  // follow it if a save lands somewhere else — but a refetch of "me" while
  // somebody is typing must not overwrite what they are typing.
  useEffect(() => {
    setName((current) => current || user?.name || "");
    setUsername((current) => current || user?.username || "");
    setEra((current) => current || user?.bio || "");
  }, [user?.name, user?.username, user?.bio]);

  const locked = handleFreeAt(user);
  /**
   * The line under a locked handle field: how long is left before it opens.
   *
   * Whole days, counted the way the app counts them — the difference in days
   * plus one, so an hour short of a week reads as seven days rather than six.
   */
  const daysLeft = locked ? Math.floor((locked.getTime() - Date.now()) / 86_400_000) + 1 : 0;
  const lockedLine = locked
    ? daysLeft <= 1
      ? t("You can change your handle again tomorrow.")
      : t(`You can change your handle again in ${daysLeft} days.`)
    : null;

  /**
   * Open the file dialog for one picture.
   *
   * The sheet closes first and the answer to "which picture" is remembered
   * outside React state, because the dialog's change event lands after the sheet
   * is gone — and a handler that reads what is no longer on screen would send the
   * cover into the disc.
   */
  function pick(kind: PictureKind, fromCamera: boolean) {
    picking.current = kind;
    setSheet(null);
    if (fromCamera) cameraInput.current?.click();
    else libraryInput.current?.click();
  }

  /**
   * Send one picture up and keep whatever the server says the account now is.
   *
   * The local preview is shown first, then steps aside once the account carries
   * the uploaded copy: leaving it up would mean the page is drawing a blob URL
   * that is about to be revoked, which is how a photo that uploaded perfectly
   * well ends up looking like a blank disc.
   */
  async function sendPicture(kind: PictureKind, file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({
        title: t(kind === "avatar" ? "A profile photo has to be a picture." : "A cover has to be a picture."),
        tone: "error",
      });
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview({ kind, url });
    setUploading(kind);
    try {
      const form = new FormData();
      form.append(kind, file);
      const me = await authService.uploadImage(kind, form);
      updateUser(me);
      toast({
        title: t(kind === "avatar" ? "Photo changed." : "Cover changed."),
        tone: "success",
      });
    } catch (error) {
      toast({ title: errorMessage(error), tone: "error" });
    } finally {
      URL.revokeObjectURL(url);
      setPreview(null);
      setUploading(null);
    }
  }

  /** Take the picture off the account, after the sheet has been answered. */
  async function removePicture(kind: PictureKind) {
    setRemoveAsk(null);
    setUploading(kind);
    try {
      const me = await authService.removeImage(kind);
      updateUser(me);
      toast({
        title: t(kind === "avatar" ? "Photo removed." : "Cover removed."),
        tone: "success",
      });
    } catch (error) {
      toast({ title: errorMessage(error), tone: "error" });
    } finally {
      setUploading(null);
    }
  }

  /**
   * The three fields, as one write.
   *
   * The handle is sent lowercased, which is what the app sends — the server
   * would fold it anyway, but a save that does not name what it means is a save
   * whose result surprises whoever typed it.
   */
  async function save() {
    if (saving) return;
    if (!name.trim()) {
      toast({ title: t("A name is how people find you."), tone: "error" });
      return;
    }
    const handle = username.trim().toLowerCase();
    if (!handle) {
      toast({ title: t("A handle is how people reach you."), tone: "error" });
      return;
    }
    if (!/^[a-z0-9_]+$/.test(handle)) {
      toast({ title: t("Letters, numbers and underscores only."), tone: "error" });
      return;
    }
    setSaving(true);
    try {
      const me = await authService.updateMe({
        name: name.trim(),
        username: handle,
        bio: era.trim(),
      });
      updateUser(me);
      toast({ title: t("Profile saved."), tone: "success" });
      onBack();
    } catch (error) {
      // The one refusal that reaches here is the server's — a handle somebody
      // else has taken, or the once-a-month cooldown when the field was not
      // greyed in time (a stale "me", a clock a little ahead). Both arrive as
      // the same envelope, so the server's own sentence is what is shown.
      toast({ title: errorMessage(error), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  const photo = preview?.kind === "avatar" ? preview.url : user?.avatar;
  const cover = preview?.kind === "cover" ? preview.url : user?.cover;

  return (
    <SettingsShell
      title={t("Refine profile")}
      onBack={onBack}
      action={
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex min-h-9 items-center justify-center rounded-full bg-accent px-4 text-[13px] font-semibold text-[var(--on-accent)] transition-opacity duration-150 disabled:opacity-50"
        >
          {saving ? (
            <span className="size-4 animate-spin rounded-full border-2 border-[var(--on-accent)] border-t-transparent" />
          ) : (
            t("Save")
          )}
        </button>
      }
    >
      <div className="mx-auto w-full max-w-[560px] px-5 pb-12 pt-4">
        <section className="overflow-hidden rounded-[20px] border border-line bg-card">
          <button
            type="button"
            onClick={() => setSheet("cover")}
            disabled={saving}
            className="relative block h-32 w-full bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] md:h-36"
            aria-label={t("Change cover")}
            title={t("Change cover")}
          >
            {cover ? (
              <AuthedImage src={cover} alt="" className="h-full w-full" />
            ) : (
              <span className="flex h-full w-full items-center justify-center">
                <ImageIcon className="size-6 text-dim" aria-hidden />
              </span>
            )}
            <span className="absolute bottom-2.5 right-2.5 flex size-8 items-center justify-center rounded-full border border-line bg-card text-dim">
              {uploading === "cover" ? <Hourglass className="size-3.5" /> : <Camera className="size-3.5" />}
            </span>
          </button>

          <div className="px-5 pb-5">
            <div className="-mt-9 flex items-end justify-between gap-3">
              <button
                type="button"
                onClick={() => setSheet("avatar")}
                disabled={saving}
                className="relative rounded-full ring-4 ring-[var(--card)]"
                aria-label={t("Change photo")}
                title={t("Change photo")}
              >
                <Avatar name={name} src={photo} size={84} />
                <span className="absolute -bottom-0.5 -right-0.5 flex size-7 items-center justify-center rounded-full border border-line bg-card text-dim">
                  {uploading === "avatar" ? <Hourglass className="size-3.5" /> : <Camera className="size-3.5" />}
                </span>
              </button>
              <span className="pb-1 text-[11.5px] font-medium text-dim">{t("Preview")}</span>
            </div>

            <div className="mt-3 min-w-0">
              <p className="truncate text-[21px] font-semibold leading-[1.2] text-ink">
                {name.trim() || t("Your name")}
              </p>
              <p className="mt-0.5 truncate text-[13px] text-dim">
                @{username.trim().toLowerCase() || "handle"}
              </p>
              {era.trim() ? (
                <p className="mt-2 line-clamp-2 text-[13px] leading-[1.45] text-dim">{era.trim()}</p>
              ) : null}
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setSheet("avatar")}
                disabled={saving}
                className="min-h-9 flex-1 rounded-[10px] border border-line px-3 text-[12.5px] font-semibold text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] disabled:opacity-45"
              >
                {t("Change photo")}
              </button>
              <button
                type="button"
                onClick={() => setSheet("cover")}
                disabled={saving}
                className="min-h-9 flex-1 rounded-[10px] border border-line px-3 text-[12.5px] font-semibold text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] disabled:opacity-45"
              >
                {t("Change cover")}
              </button>
            </div>
          </div>
        </section>

        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-dim">{t("Name")}</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              autoCapitalize="words"
              className="min-h-11 w-full rounded-[12px] border border-line bg-card px-3.5 py-2.5 text-[15px] text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-dim">{t("Handle")}</span>
            <div
              className={cn(
                "flex min-h-11 items-center rounded-[12px] border border-line px-3.5 transition-colors duration-150",
                locked ? "bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]" : "bg-card focus-within:border-accent focus-within:shadow-field-focus",
              )}
            >
              <span className="text-[15px] text-dim">@</span>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                disabled={Boolean(locked)}
                maxLength={30}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent px-0.5 py-2.5 text-[15px] font-medium outline-none disabled:text-dim"
              />
              {locked ? <Lock className="size-4 shrink-0 text-dim" aria-hidden /> : null}
            </div>
            <p className="mt-1.5 text-[11.5px] leading-[1.4] text-dim">
              {lockedLine ?? t("Letters, numbers and underscores. Lowercase.")}
            </p>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-dim">{t("Era")}</span>
            <textarea
              value={era}
              onChange={(event) => setEra(event.target.value)}
              rows={3}
              maxLength={ERA_MAX}
              className="min-h-11 w-full resize-none rounded-[12px] border border-line bg-card px-3.5 py-2.5 text-[15px] text-ink transition-[border-color,box-shadow] duration-150 placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
            />
            <span className="mt-1 block text-right text-[10.5px] tabular-nums text-dim">
              {era.length}/{ERA_MAX}
            </span>
          </label>

          <p className="pt-1 text-[11.5px] leading-[1.45] text-dim">
            {t("The photo and the cover go up as soon as you choose them. Everything else waits for Save.")}
          </p>
        </form>
      </div>

      <input
        ref={libraryInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          void sendPicture(picking.current, event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(event) => {
          void sendPicture(picking.current, event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {/* The app's sheet: where the picture is coming from, and the one destructive
          row when there is something to take away. */}
      <Modal open={sheet !== null} onClose={() => setSheet(null)} size="sm" hideClose>
        <div className="pb-2 pt-2">
          <SheetRow
            icon={<ImagePlus className="size-[21px]" />}
            label={t(sheet === "cover" ? "Choose a cover" : "Choose a photo")}
            line={t("Out of your library.")}
            onClick={() => sheet && pick(sheet, false)}
          />
          <SheetRow
            icon={<Camera className="size-[21px]" />}
            label={t(sheet === "cover" ? "Take a cover" : "Take a photo")}
            line={t("Right now, with the camera.")}
            onClick={() => sheet && pick(sheet, true)}
          />
          {(sheet === "avatar" ? user?.avatar : user?.cover) ? (
            <SheetRow
              icon={<Trash2 className="size-[21px]" />}
              label={t(sheet === "cover" ? "Remove cover" : "Remove photo")}
              bad
              onClick={() => {
                const kind = sheet;
                setSheet(null);
                if (kind) setRemoveAsk(kind);
              }}
            />
          ) : null}
        </div>
      </Modal>

      <Modal
        open={removeAsk !== null}
        onClose={() => setRemoveAsk(null)}
        title={t(removeAsk === "cover" ? "Remove cover" : "Remove photo")}
        size="sm"
      >
        <p className="px-5 py-4 text-sm leading-6 text-dim">
          {t(removeAsk === "cover" ? "The band comes down and the tint shows through." : "The disc goes back to your letter.")}
        </p>
        <div className="flex justify-end gap-2 px-5 pb-5 pt-2">
          <button type="button" className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 border border-line bg-card text-ink hover:[&:not(:disabled)]:border-accent-30 hover:[&:not(:disabled)]:bg-accent-5" onClick={() => setRemoveAsk(null)}>
            {t("Cancel")}
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 border border-bad-24 bg-bad-10 text-bad"
            onClick={() => removeAsk && void removePicture(removeAsk)}
          >
            {t(removeAsk === "cover" ? "Remove cover" : "Remove photo")}
          </button>
        </div>
      </Modal>
    </SettingsShell>
  );
}