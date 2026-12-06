"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { RecaptchaVerifier, type ConfirmationResult } from "firebase/auth";
import { createPhoneVerifier, loginUser, loginWithGoogle, logoutUser, registerUser, requestPhoneCode, resetPassword, verifyPhoneCode } from "../../lib/auth";
import { friendlyAuthError } from "../../lib/auth-errors";
import { useAuth } from "../../lib/auth-context";
import { GoogleMark, LakshyaIcon } from "../components/lakshya-icon";
import { DEFAULT_APP_CONFIG, subscribeToAppConfig, type AppGlobalConfig } from "../../lib/admin-config";

export type AuthMode = "login" | "register" | "reset";

export default function AuthScreen({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [phoneMode, setPhoneMode] = useState(false);
  const [phone, setPhone] = useState("+91");
  const [smsCode, setSmsCode] = useState("");
  const [phoneConfirmation, setPhoneConfirmation] = useState<ConfirmationResult | null>(null);
  const [appConfig, setAppConfig] = useState<AppGlobalConfig>(DEFAULT_APP_CONFIG);
  const phoneVerifier = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => subscribeToAppConfig(setAppConfig), []);

  useEffect(() => () => {
    phoneVerifier.current?.clear();
    phoneVerifier.current = null;
  }, []);

  function continueAsGuest() {
    if (typeof window !== "undefined") window.localStorage.setItem("lakshya_guest_mode", "true");
    router.replace(nextPath);
  }

  const nextPath = params.get("next")?.startsWith("/") ? params.get("next")! : "/";

  useEffect(() => {
    if (!loading && user) router.replace(nextPath);
  }, [loading, user, router, nextPath]);

  if (loading || user) {
    return <main className="auth-splash"><div className="auth-orbit"><img src="/lakshya-mark.svg" alt="Lakshya" /></div><b>{user ? "Opening Lakshya…" : "Restoring your session…"}</b><span>Please wait a moment.</span></main>;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "register") {
        if (!appConfig.allowSignups) {
          setError("New student registrations are temporarily paused by the administrator.");
          return;
        }
        await registerUser(name, email, password);
        router.replace("/onboarding");
      } else if (mode === "login") {
        await loginUser(email, password);
        router.replace(nextPath);
      } else {
        await resetPassword(email);
        setNotice("Password reset email sent. Check your inbox and spam folder.");
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await loginWithGoogle();
      router.replace(nextPath);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleSendPhoneCode() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (!phoneVerifier.current) {
        phoneVerifier.current = createPhoneVerifier("lakshya-phone-recaptcha");
      }
      const confirmation = await requestPhoneCode(phone, phoneVerifier.current);
      setPhoneConfirmation(confirmation);
      setNotice("Verification code sent. Check your SMS messages.");
    } catch (err) {
      phoneVerifier.current?.clear();
      phoneVerifier.current = null;
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyPhoneCode() {
    if (!phoneConfirmation) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await verifyPhoneCode(phoneConfirmation, smsCode);
      router.replace(nextPath);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "login" ? "Sign in to Lakshya" : mode === "register" ? "Create your account" : "Reset your password";
  const subtitle = mode === "login" ? "Pick up exactly where you left off." : mode === "register" ? "Your personalized study space starts here." : "We’ll send a secure reset link to your email.";

  return <main className="auth-page-premium">
    <div className="auth-orb orb-one" aria-hidden="true" /><div className="auth-orb orb-two" aria-hidden="true" />
    <section className="auth-showcase">
      <Link href="/" className="auth-logo-wrap" aria-label="Back to Lakshya home"><img src="/lakshya-mark.svg" alt="Lakshya" /></Link>
      <p className="auth-kicker">LAKSHYA · STUDY OS</p>
      <h1>Turn your effort<br /><span>into your Lakshya.</span></h1>
      <p>One focused space for study, practice, revision and progress — built around your real activity.</p>
      <div className="auth-pills"><span><LakshyaIcon name="sparkles" size={14}/> AI Study Copilot</span><span><LakshyaIcon name="chart" size={14}/> Real Progress</span><span><LakshyaIcon name="notebook" size={14}/> Smart Revision</span></div>
    </section>

    <section className="auth-card-premium" aria-labelledby="auth-title">
      <div className="auth-card-top"><span>{mode === "login" ? "WELCOME BACK" : mode === "register" ? "GET STARTED" : "ACCOUNT RECOVERY"}</span><div className="secure-badge"><LakshyaIcon name="lock" size={13}/> Secure</div></div>
      <h2 id="auth-title">{title}</h2><p className="auth-subtitle">{subtitle}</p>{mode === "login" && nextPath === "/community" && <p className="auth-subtitle" role="status">Community discussions and study spaces are available after sign-in. You’ll return to Community when you’re done.</p>}
      <form onSubmit={handleSubmit} className="auth-form-premium">
        {mode === "register" && <label><span>Name</span><input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" autoComplete="name" required minLength={3} maxLength={30} /></label>}
        <label><span>Email</span><input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="you@example.com" autoComplete="email" required maxLength={254} /></label>
        {mode !== "reset" && <label><span>Password</span><div className="auth-password-wrap"><input id="lakshya-password" value={password} onChange={e => setPassword(e.target.value)} type={showPassword ? "text" : "password"} placeholder="At least 6 characters" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={6} maxLength={128} /><button type="button" className="auth-password-toggle" onClick={() => setShowPassword(v => !v)} aria-controls="lakshya-password" aria-pressed={showPassword} aria-label={showPassword ? "Hide password" : "Show password"}><LakshyaIcon name={showPassword ? "eye-off" : "eye"} size={15}/></button></div></label>}
        {error && <p className="auth-error-premium" role="alert">{error}</p>}
        {notice && <p className="auth-success-premium" role="status">{notice}</p>}
        <button className="auth-submit-premium" disabled={busy} type="submit"><span>{busy ? "Working…" : mode === "login" ? "Enter Lakshya" : mode === "register" ? "Create my Lakshya" : "Send reset link"}</span><b><LakshyaIcon name="arrow-right" size={15}/></b></button>
      </form>

      {mode !== "reset" && <div className="auth-provider-stack">
        <div className="auth-divider"><span>OR CONTINUE WITH</span></div>
        <button type="button" className="auth-provider-button" onClick={handleGoogleSignIn} disabled={busy}>
          <span className="auth-google-mark" aria-hidden="true"><GoogleMark size={17} /></span>
          <span>{busy ? "Please wait…" : "Continue with Google"}</span>
        </button>
      </div>}

      {mode === "login" && <div className="auth-phone-entry">
        <button type="button" className="auth-switch-premium" aria-expanded={phoneMode} onClick={() => {
          setPhoneMode(value => !value);
          setPhoneConfirmation(null);
          setSmsCode("");
          setError("");
          setNotice("");
        }}>{phoneMode ? "Use email and password instead" : "Sign in with phone number"}</button>
        {phoneMode && <div className="auth-phone-panel">
          <label><span>Phone number with country code</span>
            <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="+919876543210" maxLength={16} />
          </label>
          <div id="lakshya-phone-recaptcha" />
          <button type="button" className="auth-provider-button auth-provider-primary" onClick={handleSendPhoneCode} disabled={busy}>
            {busy ? "Sending…" : phoneConfirmation ? "Resend SMS code" : "Send SMS verification code"}
          </button>
          {phoneConfirmation && <>
            <label><span>6-digit SMS code</span>
              <input value={smsCode} onChange={event => setSmsCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={6} />
            </label>
            <button type="button" className="auth-provider-button auth-provider-primary" onClick={handleVerifyPhoneCode} disabled={busy || smsCode.length !== 6}>
              {busy ? "Verifying…" : "Verify code and sign in"}
            </button>
          </>}
        </div>}
      </div>}

      {mode === "login" && <Link className="auth-switch-premium" href="/auth/forgot-password">Forgot password?</Link>}
      {mode === "reset" && <Link className="auth-switch-premium" href="/auth/sign-in">Back to sign in</Link>}
      {mode === "login" && appConfig.allowGuestMode && <button type="button" className="auth-switch-premium" onClick={continueAsGuest}>Continue as Guest</button>}
      {mode === "login" && appConfig.allowSignups ? <Link className="auth-switch-premium" href="/auth/sign-up">New here? Create an account</Link> : mode === "register" ? <Link className="auth-switch-premium" href="/auth/sign-in">Already have an account? Sign in</Link> : null}
      <p className="auth-note-premium">Your password is handled by Firebase Authentication. Never share your password or OTP.</p>
    </section>
  </main>;
}

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return <button disabled={busy} onClick={async () => { setBusy(true); if (typeof window !== "undefined") window.localStorage.removeItem("lakshya_guest_mode"); await logoutUser(); router.replace("/auth/sign-in"); }} className="auth-logout-button">{busy ? "Signing out…" : "Sign out"}</button>;
}
