"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  AuthError,
  AuthField,
  AuthHeading,
  AuthInfo,
  AuthLoading,
  AuthSubmit,
  AuthSwitch,
  AuthTextButton,
  OAuthButtons,
  authErrorMessage,
  type AmetOAuthStrategy,
} from "@/components/auth/AuthPrimitives";

type SignInView = "credentials" | "second-factor" | "reset-email" | "reset-code" | "reset-password";
type SecondFactor = "email_code" | "phone_code" | "totp" | "backup_code" | "passkey";

const SECOND_FACTOR_COPY: Record<SecondFactor, { title: string; description: string }> = {
  email_code: { title: "Check your inbox.", description: "Clerk requires one more check for this sign-in. Enter the six-digit code sent to your email." },
  phone_code: { title: "Check your phone.", description: "Clerk requires one more check for this sign-in. Enter the six-digit code sent to your phone." },
  totp: { title: "Use your authenticator.", description: "Enter the current six-digit code from your authenticator app to finish signing in." },
  backup_code: { title: "Use a backup code.", description: "Enter one of the backup codes you saved when you enabled two-factor authentication." },
  passkey: { title: "Use your device.", description: "Clerk requires a passkey check for this sign-in. Continue with a passkey stored on this device or in your password manager." },
};

const SECOND_FACTOR_ACTION: Record<SecondFactor, string> = {
  email_code: "Email a code",
  phone_code: "Text a code",
  totp: "Use authenticator",
  backup_code: "Use a backup code",
  passkey: "Use a passkey",
};

export function SignInForm() {
  const { signIn } = useSignIn();
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const [view, setView] = useState<SignInView>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [secondFactor, setSecondFactor] = useState<SecondFactor>("email_code");
  const [pending, setPending] = useState(false);
  const [oauthPending, setOauthPending] = useState<AmetOAuthStrategy | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const resetView = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isLoaded && isSignedIn) router.replace("/app");
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (pending || (view !== "reset-email" && view !== "reset-code" && view !== "reset-password")) return;
    resetView.current?.querySelector("input")?.focus();
  }, [pending, view]);

  if (!signIn || (isLoaded && isSignedIn)) return <AuthLoading label="Opening your meetings" />;

  const busy = pending || oauthPending !== null;

  const finish = async () => {
    const { error: finalizeError } = await signIn.finalize();
    if (finalizeError) throw finalizeError;
    router.replace("/app");
  };

  const submitCredentials = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    setInfo("");
    try {
      const { error: signInError } = await signIn.password({ identifier: email.trim(), password });
      if (signInError) throw signInError;
      if (signIn.status === "complete") {
        await finish();
      } else if (signIn.status === "needs_second_factor" || signIn.status === "needs_client_trust") {
        await beginSecondFactor();
      } else {
        setError("This account needs another sign-in method. Try a connected account or reset your password.");
      }
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t sign you in. Check your details and try again."));
    } finally {
      setPending(false);
    }
  };

  const beginSecondFactor = async (preferred?: SecondFactor) => {
    const available = new Set(signIn.supportedSecondFactors.map((factor) => factor.strategy));
    const priority: SecondFactor[] = preferred
      ? [preferred]
      : ["email_code", "phone_code", "totp", "backup_code", "passkey"];
    const strategy = priority.find((candidate) => available.has(candidate));
    if (!strategy) {
      setError("Clerk requires a verification method that isn’t available for this account. Contact us for help signing in.");
      return;
    }
    if (strategy === "email_code") {
      const { error: challengeError } = await signIn.mfa.sendEmailCode();
      if (challengeError) throw challengeError;
      setInfo("We sent a six-digit sign-in code to your email.");
    } else if (strategy === "phone_code") {
      const { error: challengeError } = await signIn.mfa.sendPhoneCode();
      if (challengeError) throw challengeError;
      setInfo("We sent a six-digit sign-in code to your phone.");
    } else {
      setInfo("");
    }
    setSecondFactor(strategy);
    setCode("");
    setView("second-factor");
  };

  const chooseSecondFactor = async (strategy: SecondFactor) => {
    setPending(true);
    setError("");
    try {
      await beginSecondFactor(strategy);
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t prepare that verification method. Try another one."));
    } finally {
      setPending(false);
    }
  };

  const submitSecondFactor = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const result = secondFactor === "email_code"
        ? await signIn.mfa.verifyEmailCode({ code })
        : secondFactor === "phone_code"
          ? await signIn.mfa.verifyPhoneCode({ code })
          : secondFactor === "totp"
            ? await signIn.mfa.verifyTOTP({ code })
            : secondFactor === "backup_code"
              ? await signIn.mfa.verifyBackupCode({ code })
              : await signIn.mfa.passkey();
      if (result.error) throw result.error;
      if (signIn.status === "complete") {
        await finish();
      } else {
        setError("That verification didn’t complete sign-in. Try the code again or choose another method.");
      }
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t verify this sign-in. Try again."));
    } finally {
      setPending(false);
    }
  };

  const startReset = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    setPending(true);
    setError("");
    setInfo("");
    try {
      const { error: createError } = await signIn.create({ identifier: email.trim() });
      if (createError) throw createError;
      const factor = signIn.supportedFirstFactors.find((candidate) => candidate.strategy === "reset_password_email_code");
      if (!factor) {
        setError("Email password reset isn’t available for this account. Try a connected account instead.");
        return;
      }
      const { error: codeError } = await signIn.resetPasswordEmailCode.sendCode();
      if (codeError) throw codeError;
      setCode("");
      setView("reset-code");
      setInfo("We sent a six-digit code to your email. It may take a moment to arrive.");
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t start the password reset. Check the email and try again."));
    } finally {
      setPending(false);
    }
  };

  const submitResetCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    setInfo("");
    try {
      const { error: codeError } = await signIn.resetPasswordEmailCode.verifyCode({ code });
      if (codeError) throw codeError;
      if (signIn.status === "needs_new_password") {
        setPassword("");
        setView("reset-password");
      } else if (signIn.status === "complete") {
        await finish();
      } else {
        setError("That code didn’t complete the reset. Request a new code and try again.");
      }
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t verify that code. Try again."));
    } finally {
      setPending(false);
    }
  };

  const submitNewPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const { error: resetError } = await signIn.resetPasswordEmailCode.submitPassword({ password, signOutOfOtherSessions: true });
      if (resetError) throw resetError;
      if (signIn.status === "complete") {
        await finish();
      } else {
        setError("Your password wasn’t reset. Request a new code and try again.");
      }
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t reset the password. Check it and try again."));
    } finally {
      setPending(false);
    }
  };

  const startOAuth = async (strategy: AmetOAuthStrategy) => {
    setOauthPending(strategy);
    setError("");
    try {
      const { error: oauthError } = await signIn.sso({ strategy, redirectUrl: "/app", redirectCallbackUrl: "/sso-callback" });
      if (oauthError) throw oauthError;
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t open that sign-in provider. Try again."));
      setOauthPending(null);
    }
  };

  if (view === "second-factor") {
    const copy = SECOND_FACTOR_COPY[secondFactor];
    const numericCode = secondFactor !== "backup_code";
    const alternatives = (["email_code", "phone_code", "totp", "backup_code", "passkey"] as SecondFactor[]).filter(
      (strategy) => strategy !== secondFactor && signIn.supportedSecondFactors.some((factor) => factor.strategy === strategy),
    );
    return (
      <div>
        <AuthHeading index="Account / additional verification" title={copy.title} description={copy.description} />
        <form onSubmit={submitSecondFactor} className="mt-6 grid gap-5" aria-busy={busy}>
          {error && <AuthError>{error}</AuthError>}
          {info && <AuthInfo>{info}</AuthInfo>}
          {secondFactor !== "passkey" && (
            <AuthField
              label={secondFactor === "backup_code" ? "Backup code" : "Authentication code"}
              hint={numericCode ? "6 digits" : undefined}
              type="text"
              inputMode={numericCode ? "numeric" : "text"}
              autoComplete={secondFactor === "backup_code" ? "off" : "one-time-code"}
              pattern={numericCode ? "[0-9]{6}" : undefined}
              maxLength={numericCode ? 6 : undefined}
              required
              value={code}
              disabled={busy}
              onChange={(event) => setCode(numericCode ? event.target.value.replace(/\D/g, "") : event.target.value.trim())}
              placeholder={secondFactor === "backup_code" ? "Your saved backup code" : "000000"}
              className={secondFactor === "backup_code" ? "font-mono" : "font-mono text-2xl tracking-[0.3em]"}
              autoFocus
            />
          )}
          <AuthSubmit loading={pending}>{secondFactor === "passkey" ? "Continue with passkey" : "Verify and sign in"}</AuthSubmit>
        </form>
        <div className="mt-6 flex flex-wrap gap-5">
          {(secondFactor === "email_code" || secondFactor === "phone_code") && (
            <AuthTextButton disabled={busy} onClick={() => void chooseSecondFactor(secondFactor)}>Send a new code</AuthTextButton>
          )}
          {alternatives.map((strategy) => (
            <AuthTextButton key={strategy} disabled={busy} onClick={() => void chooseSecondFactor(strategy)}>{SECOND_FACTOR_ACTION[strategy]}</AuthTextButton>
          ))}
          <AuthTextButton disabled={busy} onClick={() => { void signIn.reset(); setView("credentials"); setPassword(""); setError(""); setInfo(""); }}>Start over</AuthTextButton>
        </div>
      </div>
    );
  }

  if (view === "reset-email") {
    return (
      <div ref={resetView}>
        <AuthHeading index="Account / recovery 01" title="Reset your password." description="Enter the email on your Amet account and we’ll send a secure reset code." />
        <form onSubmit={startReset} className="mt-6 grid gap-5" aria-busy={busy}>
          {error && <AuthError>{error}</AuthError>}
          <AuthField label="Email address" type="email" autoComplete="email" required value={email} disabled={busy} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
          <AuthSubmit loading={pending}>Send reset code</AuthSubmit>
        </form>
        <div className="mt-6"><AuthTextButton onClick={() => { void signIn.reset(); setView("credentials"); setError(""); }}>Back to sign in</AuthTextButton></div>
      </div>
    );
  }

  if (view === "reset-code") {
    return (
      <div ref={resetView}>
        <AuthHeading index="Account / recovery 02" title="Check your inbox." description={`Enter the six-digit code sent to ${email.trim()}.`} />
        <form onSubmit={submitResetCode} className="mt-6 grid gap-5" aria-busy={busy}>
          {error && <AuthError>{error}</AuthError>}
          {info && <AuthInfo>{info}</AuthInfo>}
          <AuthField label="Verification code" hint="6 digits" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} disabled={busy} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" className="font-mono text-2xl tracking-[0.3em]" />
          <AuthSubmit loading={pending}>Verify code</AuthSubmit>
        </form>
        <div className="mt-6 flex flex-wrap gap-5">
          <AuthTextButton disabled={busy} onClick={() => void startReset()}>Send a new code</AuthTextButton>
          <AuthTextButton disabled={busy} onClick={() => { void signIn.reset(); setView("reset-email"); setError(""); setInfo(""); }}>Use a different email</AuthTextButton>
        </div>
      </div>
    );
  }

  if (view === "reset-password") {
    return (
      <div ref={resetView}>
        <AuthHeading index="Account / recovery 03" title="Choose a new password." description="Your code is verified. Set a new password to complete the reset and sign in." />
        <form onSubmit={submitNewPassword} className="mt-6 grid gap-5" aria-busy={busy}>
          {error && <AuthError>{error}</AuthError>}
          <AuthField label="New password" hint="At least 8 characters" type="password" autoComplete="new-password" minLength={8} required value={password} disabled={busy} onChange={(event) => setPassword(event.target.value)} placeholder="Create a secure password" />
          <AuthSubmit loading={pending}>Reset password and sign in</AuthSubmit>
        </form>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading index="Account / returning" title="Welcome back." description="Sign in to return to your meetings, decisions, and next steps." />
      <form onSubmit={submitCredentials} className="mt-6 grid gap-5" aria-busy={busy}>
        {error && <AuthError>{error}</AuthError>}
        <AuthField label="Email address" type="email" autoComplete="email" required value={email} disabled={busy} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
        <AuthField label="Password" type="password" autoComplete="current-password" required value={password} disabled={busy} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" />
        <div><AuthTextButton disabled={busy} onClick={() => { setView("reset-email"); setError(""); }}>Forgot your password?</AuthTextButton></div>
        <AuthSubmit loading={pending}>Sign in</AuthSubmit>
      </form>
      <OAuthButtons disabled={busy} pending={oauthPending} onSelect={(strategy) => void startOAuth(strategy)} />
      <AuthSwitch prompt="New to Amet?" href="/sign-up" label="Create an account" />
    </div>
  );
}
