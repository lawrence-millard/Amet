"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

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

type SignInView = "credentials" | "reset-email" | "reset-code" | "reset-password";

export function SignInForm() {
  const { signIn } = useSignIn();
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const [view, setView] = useState<SignInView>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [oauthPending, setOauthPending] = useState<AmetOAuthStrategy | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (isLoaded && isSignedIn) router.replace("/app");
  }, [isLoaded, isSignedIn, router]);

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
      } else {
        setError("This account needs an additional verification step. Try a connected account or reset your password.");
      }
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t sign you in. Check your details and try again."));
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

  if (view === "reset-email") {
    return (
      <div>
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
      <div>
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
      <div>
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
