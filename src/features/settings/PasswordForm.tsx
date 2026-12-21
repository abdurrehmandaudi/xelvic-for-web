import { useState } from "react";
import { SettingsSwitch } from "@/features/settings/parts";
import { authService } from "@/services/auth.service";
import { usePreferences } from "@/hooks/usePreferences";
import { useToast } from "@/hooks/useToast";
import { errorMessage } from "@/utils/errors";

export function PasswordForm({ className }: { className?: string }) {
  const { t } = usePreferences();
  const { toast } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [logoutEverywhere, setLogoutEverywhere] = useState(true);
  const [busy, setBusy] = useState(false);

  async function changePassword() {
    if (newPassword !== confirmPassword) {
      toast({ title: t("The new passwords do not match"), tone: "error" });
      return;
    }
    setBusy(true);
    try {
      const answer = await authService.changePassword(currentPassword, newPassword, logoutEverywhere);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      const ended = Number(answer?.signed_out ?? 0);
      toast({
        title:
          logoutEverywhere && ended > 0
            ? t("Password changed. Other phones have been signed out.")
            : t("Password changed"),
        tone: "success",
      });
    } catch (error) {
      toast({ title: errorMessage(error), tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={className}>
      <form
        className="space-y-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          void changePassword();
        }}
      >
        <input
          type="password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          placeholder={t("Current password")}
          className="w-full min-h-10 rounded-control border border-line bg-card px-4 py-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
          autoComplete="current-password"
        />
        <input
          type="password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          placeholder={t("New password (8+ characters)")}
          className="w-full min-h-10 rounded-control border border-line bg-card px-4 py-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
          autoComplete="new-password"
          minLength={8}
        />
        <input
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          placeholder={t("Repeat the new password")}
          className="w-full min-h-10 rounded-control border border-line bg-card px-4 py-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
          autoComplete="new-password"
          minLength={8}
        />
        {confirmPassword && confirmPassword !== newPassword ? (
          <p className="text-[12px] font-medium text-[var(--bad)]">{t("Those two do not match.")}</p>
        ) : null}
        <div className="flex items-center justify-between gap-3 pt-0.5">
          <span className="min-w-0">
            <span className="block text-[14px] font-semibold">{t("Log out from all places")}</span>
            <span className="mt-0.5 block text-[12px] text-dim">{t("This phone stays signed in.")}</span>
          </span>
          <SettingsSwitch
            on={logoutEverywhere}
            onChange={() => setLogoutEverywhere((current) => !current)}
            label={t("Log out from all places")}
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={
              busy ||
              !currentPassword ||
              newPassword.length < 8 ||
              newPassword !== confirmPassword
            }
            className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed border border-transparent bg-accent text-on-accent hover:[&:not(:disabled)]:brightness-105 disabled:opacity-45"
          >
            {busy ? t("Working...") : t("Change password")}
          </button>
        </div>
      </form>
    </section>
  );
}