import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, LogOut } from "lucide-react";
import { Loader } from "@/components/shared/Loader";
import { useFirm } from "@/lib/firm/context";
import { api } from "@/lib/api/client";
import { signOut } from "@/lib/api/session";
import logo from "@/assets/logonew.jpeg";

/**
 * Shown, in place of everything else, to somebody signed in with a password
 * an administrator set - a new account, or a reset when they forgot theirs -
 * or whose password turned up in a known data breach (`reason`, Part VI
 * 21.5). Until they choose a new one, the server refuses every other request.
 */
const MIN_LENGTH = 12;

export default function ForcedPasswordChange({ onChanged, reason }) {
  const { firmInfo } = useFirm();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  const mismatch = confirm !== "" && confirm !== password;
  const submit = async (event) => {
    event.preventDefault();
    if (mismatch || password.length < MIN_LENGTH) return;
    setBusy(true);
    setErrors({});
    try {
      await api("auth/password", { method: "POST", body: { currentPassword: current, password, password_confirmation: confirm } });
      onChanged?.();
    } catch (failure) {
      setErrors({
        currentPassword: failure.field?.("currentPassword"),
        password: failure.field?.("password"),
        form: failure.field?.("currentPassword") || failure.field?.("password") ? "" : failure.message,
      });
    } finally {
      setBusy(false);
    }
  };

  const field = (id, label, value, set, hint, error, autoComplete) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="password" value={value} onChange={(e) => set(e.target.value)} autoComplete={autoComplete} aria-invalid={Boolean(error) || undefined} required />
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardContent className="space-y-6 p-6">
          <div className="text-center">
            <img src={logo} alt={firmInfo.nameEn} className="mx-auto h-12 w-auto" />
            <h1 className="mt-4 flex items-center justify-center gap-2 text-lg font-bold text-primary">
              <KeyRound className="size-5" aria-hidden="true" />
              Set a new password
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {reason || "You signed in with a password given to you by the administration. Choose your own to continue."}
            </p>
          </div>
          <form className="space-y-4" onSubmit={submit} noValidate>
            {field("currentPassword", reason ? "Current password" : "Password you were given", current, setCurrent, "", errors.currentPassword, "current-password")}
            {field("newPassword", "New password", password, setPassword, "At least " + MIN_LENGTH + " characters, and not a password known from a data breach. A passphrase works well.", errors.password, "new-password")}
            {field("confirmPassword", "Confirm new password", confirm, setConfirm, "", mismatch ? "The two passwords do not match." : "", "new-password")}
            {errors.form && (
              <p role="alert" className="text-sm text-destructive">
                {errors.form}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy || !current || password.length < 8 || mismatch || !confirm}>
              {busy ? <Loader size={16} label="Saving" className="me-2" /> : <KeyRound className="me-2 h-4 w-4" />}
              Save and continue
            </Button>
            <Button type="button" variant="ghost" className="w-full" onClick={() => signOut()}>
              <LogOut className="me-2 h-4 w-4" />
              Sign out
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
