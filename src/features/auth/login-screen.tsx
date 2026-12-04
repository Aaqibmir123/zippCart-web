"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useAuth } from "./auth-provider";
import { SessionBoundary } from "./session-boundary";
import { authApi } from "../../lib/api/auth-api";
import { markSessionMayExist } from "../../lib/auth/session-storage";
import { Button, Field, Notice } from "../../components/ui";
import { APP_NAME } from "../../lib/brand";
import styles from "./login-screen.module.css";

export function LoginScreen() {
  const { setUser } = useAuth();
  const search = useSearchParams();
  const lock = useRef(false);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    const values = new FormData(event.currentTarget as HTMLFormElement);
    const submittedPhone = String(values.get("phone") ?? "");
    const submittedPassword = String(values.get("password") ?? "");
    if (!/^[6-9]\d{9}$/.test(submittedPhone)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (submittedPassword.length < 8 || submittedPassword.length > 128) {
      setError("Enter a password between 8 and 128 characters.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const { user: loginUser } = await authApi.passwordLogin(
        submittedPhone,
        submittedPassword,
      );
      if (
        !loginUser?.id ||
        loginUser.authMethod !== "password" ||
        !loginUser.roles?.some((role) => role === "admin" || role === "seller")
      )
        throw new Error(
          "The backend did not return an authorized workspace account.",
        );
      let user;
      try {
        // A 200 login response alone does not prove this browser retained the
        // HttpOnly cookie. Verify the cookie round-trip before opening a
        // workspace whose server-side routes depend on it.
        ({ user } = await authApi.me());
      } catch {
        throw new Error(
          "Your password was accepted, but the secure session could not be verified. Please try again. If this continues, contact support.",
        );
      }
      if (
        !user?.id ||
        user.id !== loginUser.id ||
        user.authMethod !== "password" ||
        !user.roles?.some((role) => role === "admin" || role === "seller")
      )
        throw new Error(
          "Your secure session could not be matched to this account. Please sign in again.",
        );
      await markSessionMayExist().catch(() => undefined);
      setUser(user);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Sign-in failed. Please try again.",
      );
    } finally {
      setPassword("");
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <SessionBoundary role="login">
      <main className={styles.page}>
        <div className={styles.shell}>
          <div className={styles.visual} aria-hidden="true" />
          <section aria-labelledby="login-heading" className={styles.panel}>
            <div className={styles.content}>
              <header className={styles.header}>
                <p className={styles.brand}>
                  {APP_NAME}
                  <span className="text-pink-500">.</span>
                </p>
                <h1 id="login-heading" className={styles.title}>
                  Welcome back
                </h1>
                <p className={styles.description}>
                  Sign in to your {APP_NAME} account.
                </p>
              </header>
              <div className={styles.feedback}>
                {search.has("passwordChanged") && (
                  <Notice>
                    Password changed. Sign in with your new password.
                  </Notice>
                )}
                <form
                  onSubmit={submit}
                  className={styles.form}
                  aria-busy={busy}
                >
                  <Field
                    label="Mobile Number"
                    id="login-phone"
                    name="phone"
                    type="tel"
                    value={phone}
                    onChange={(event) => {
                      setPhone(
                        event.target.value.replace(/\D/g, "").slice(0, 10),
                      );
                      setError("");
                    }}
                    disabled={busy}
                    autoComplete="tel-national"
                    inputMode="tel"
                    required
                    pattern="[6-9][0-9]{9}"
                    maxLength={10}
                  />
                  <Field
                    label="Password"
                    id="login-password"
                    name="password"
                    type="password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                    required
                    minLength={8}
                    maxLength={128}
                    disabled={busy}
                    autoComplete="current-password"
                  />
                  {error && <Notice error>{error}</Notice>}
                  <Button
                    type="submit"
                    disabled={busy}
                    aria-live="polite"
                    className="min-h-12 w-full bg-gradient-to-b from-purple-600 to-purple-700 shadow-sm shadow-purple-900/15 hover:from-purple-700 hover:to-purple-800"
                  >
                    {busy ? "Signing in..." : "Login"}
                  </Button>
                </form>
              </div>
              <p className={styles.legal}>
                By continuing, you agree to our <br />
                <Link
                  prefetch={false}
                  href="/terms"
                  className={styles.legalLink}
                >
                  Terms & Conditions
                </Link>{" "}
                and{" "}
                <Link
                  prefetch={false}
                  href="/privacy"
                  className={styles.legalLink}
                >
                  Privacy Policy
                </Link>
                .
              </p>
            </div>
          </section>
        </div>
      </main>
    </SessionBoundary>
  );
}
