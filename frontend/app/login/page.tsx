"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type PinMode = "setup" | "verify" | null;

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [sent, setSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [pinMode, setPinMode] = useState<PinMode>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [available, setAvailable] = useState(true);
  useEffect(() => {
    let live = true;
    fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json()).then((b) => { if (live) setAvailable(b.authConfigured === true); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const stage = !sent ? 1 : !phoneVerified ? 2 : 3;

  async function checkPinMode() {
    setError(null);
    const response = await fetch("/api/auth/household-pin", { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || "Household identity setup is unavailable.");
    if (body.mode !== "setup" && body.mode !== "verify") throw new Error("Household identity setup is unavailable.");
    setPinMode(body.mode);
    setNotice(body.mode === "setup"
      ? "Create an eight-digit household PIN. Avoid repeated digits and numbers in order."
      : "Enter your household PIN to unlock this household on this device.");
  }

  async function sendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "OTP could not be sent.");
      setSent(true);
      setNotice("If phone sign-in is enabled for this project, a verification code has been sent.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "OTP delivery is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim(), token: code.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Verification failed.");
      setPhoneVerified(true);
      await checkPinMode();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Phone verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pinMode) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/auth/household-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: pinMode, pin }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || "Household verification failed.");
      router.replace("/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Household verification failed.");
    } finally {
      setBusy(false);
    }
  }

  function resetPhone() {
    setSent(false);
    setPhoneVerified(false);
    setPinMode(null);
    setCode("");
    setPin("");
    setNotice(null);
    setError(null);
  }

  return (
    <main className="wrap page">
      <div className="narrow">
        <header className="page-head">
          <h1>Sign in with your phone</h1>
          <p>Signing in keeps tasks and reminders for your household. You do not need it to <Link href="/journey">get work done</Link>.</p>
        </header>
        <section className="card" aria-labelledby="phone-login-title">
          <h2 id="phone-login-title">{stage === 1 ? "Your phone number" : stage === 2 ? "Code from the SMS" : "Household PIN"}</h2>
          <p className="muted">Step {stage} of 3</p>
          {!available && <p className="note">Phone sign-in is not set up on this site yet, so no code can be sent.</p>}
          {!sent ? (
            <form onSubmit={sendOtp} className="form">
              <div className="field"><label htmlFor="phone-number">Phone number with +91</label>
              <input id="phone-number" type="tel" inputMode="tel" autoComplete="tel" placeholder="+919876543210" pattern="\+[1-9][0-9]{7,14}" value={phone} onChange={(event) => setPhone(event.target.value)} required maxLength={16} /></div>
              <button type="submit" className="btn" disabled={busy || !available || !phone.trim()}>{busy ? "Sending code…" : "Send verification code"}</button>
            </form>
          ) : !phoneVerified ? (
            <form onSubmit={verifyOtp} className="form">
              <div className="field"><label htmlFor="phone-code">Six-digit SMS verification code</label>
              <input id="phone-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></div>
              <button type="submit" className="btn" disabled={busy || code.length !== 6}>{busy ? "Verifying…" : "Verify phone"}</button>
              <button type="button" className="btn is-quiet" onClick={resetPhone} disabled={busy}>Change phone number</button>
            </form>
          ) : pinMode ? (
            <form onSubmit={submitPin} className="form">
              <div className="field"><label htmlFor="household-pin">{pinMode === "setup" ? "Create an eight-digit household PIN" : "Enter your eight-digit household PIN"}</label>
              <input id="household-pin" type="password" inputMode="numeric" autoComplete="off" pattern="[0-9]{8}" maxLength={8} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 8))} required /></div>
              <button type="submit" className="btn" disabled={busy || pin.length !== 8}>{busy ? "Verifying…" : pinMode === "setup" ? "Create PIN and continue" : "Unlock household"}</button>
              <button type="button" className="btn is-quiet" onClick={resetPhone} disabled={busy}>Use another phone</button>
            </form>
          ) : (
            <div className="form">
              <p>Your phone is verified, but households are not set up on this site yet. Try again later.</p>
              <button type="button" className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await checkPinMode(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Household setup unavailable."); } finally { setBusy(false); } }}>Retry household setup</button>
              <button type="button" className="btn is-quiet" onClick={resetPhone} disabled={busy}>Use another phone</button>
            </div>
          )}

          {notice && <p role="status" aria-live="polite">{notice}</p>}
          {error && <p className="warn" role="alert" aria-live="assertive">{error}</p>}
          <p className="muted">The PIN is separate from the SMS code. It protects your household if your phone number is ever given to someone else.</p>
        </section>
      </div>
    </main>
  );
}
