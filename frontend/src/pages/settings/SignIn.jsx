import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { Loader } from "@/components/shared/Loader";
import { useFirm } from "@/lib/firm/context";
import { signIn } from "@/lib/api/session";
import { api } from "@/lib/api/client";
import logo from "@/assets/logonew.jpeg";

/**
 * Signing in to the SADEED API. Shown by the session gate whenever nobody is
 * signed in - on first visit, after Sign Out, or when a session has expired.
 */
export default function SignIn({
  onSignedIn,
  stayOnPage = false,
  knownEmail = "",
  note = "",
}) {
  const navigate = useNavigate();
  const { firmInfo } = useFirm();

  // After a session lapses, the same person signs in again where they were.
  const [email, setEmail] = useState(knownEmail);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Forgot password (Part VI 21.3): the administration is asked to reset it.
  const [recovering, setRecovering] = useState(false);
  const [recovered, setRecovered] = useState("");

  const recover = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const json = await api("auth/recover", {
        method: "POST",
        body: { email: email.trim() },
      });
      setRecovered(json.data.message);
    } catch (failure) {
      setError(failure.field?.("email") || failure.message);
    } finally {
      setBusy(false);
    }
  };

  const backToSignIn = () => {
    setRecovering(false);
    setRecovered("");
    setError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await signIn(email.trim(), password);
      if (!stayOnPage) navigate("/dashboard");
      onSignedIn?.(user);
    } catch (failure) {
      setError(failure.field?.("email") || failure.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardContent className="space-y-6 p-6">
          <div className="text-center">
            <img
              src={logo}
              alt={firmInfo.nameEn}
              className="mx-auto h-12 w-auto"
            />
            <p className="mt-2 text-xs text-muted-foreground" dir="rtl">
              {firmInfo.nameAr}
            </p>
          </div>

          {note && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {note}
            </p>
          )}

          {recovering ? (
            <form className="space-y-4" onSubmit={recover} noValidate>
              <p className="text-sm text-primary">
                Enter your email. The administration will be asked to reset your
                password; they confirm it is you and give you a one-time
                password, and you choose your own when you sign in.
              </p>
              <div className="space-y-2">
                <Label htmlFor="recoverEmail">Email</Label>
                <Input
                  id="recoverEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  aria-invalid={Boolean(error)}
                  disabled={Boolean(recovered)}
                  required
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              {recovered && (
                <p
                  role="status"
                  className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                >
                  {recovered}
                </p>
              )}
              {!recovered && (
                <Button
                  type="submit"
                  className="w-full"
                  disabled={busy || !email}
                >
                  {busy && (
                    <Loader size={16} label="Sending" className="me-2" />
                  )}
                  Ask for a Password Reset
                </Button>
              )}
              <button
                type="button"
                onClick={backToSignIn}
                className="w-full text-center text-sm font-semibold text-record-link hover:underline"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form className="space-y-4" onSubmit={submit} noValidate>
              <div className="space-y-2">
                <Label htmlFor="signInEmail">Email</Label>
                <Input
                  id="signInEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  aria-invalid={Boolean(error)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="signInPassword">Password</Label>
                <div className="relative">
                  <Input
                    id="signInPassword"
                    type={visible ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    className="pe-10"
                    aria-invalid={Boolean(error)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setVisible((v) => !v)}
                    className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {visible ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                    <span className="sr-only">
                      {visible ? "Hide password" : "Show password"}
                    </span>
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                className="w-full"
                disabled={busy || !email || !password}
              >
                {busy ? (
                  <Loader size={16} label="Signing in" className="me-2" />
                ) : (
                  <LogIn className="me-2 h-4 w-4" />
                )}
                Sign In
              </Button>
              <button
                type="button"
                onClick={() => {
                  setRecovering(true);
                  setError("");
                }}
                className="w-full text-center text-sm font-semibold text-record-link hover:underline"
              >
                Forgot password?
              </button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
