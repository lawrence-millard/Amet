"use client";

import { useAuth, useSignUp } from "@clerk/nextjs";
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

export function SignUpForm() {
  const { signUp } = useSignUp();
  const { isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const [verifying, setVerifying] = useState(false);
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

  if (!signUp || (isLoaded && isSignedIn)) return <AuthLoading label="Opening your meetings" />;

  const busy = pending || oauthPending !== null;

  const finish = async () => {
    const { error: finalizeError } = await signUp.finalize();
    if (finalizeError) throw finalizeError;
    router.replace("/app");
  };

  const submitDetails = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    setInfo("");
    try {
      const { error: signUpError } = await signUp.password({ emailAddress: email.trim(), password });
      if (signUpError) throw signUpError;
      if (signUp.status === "complete") {
        await finish();
        return;
      }
      const { error: codeError } = await signUp.verifications.sendEmailCode();
      if (codeError) throw codeError;
      setCode("");
      setVerifying(true);
      setInfo("We sent a six-digit code to your email. It may take a moment to arrive.");
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t create your account. Check your details and try again."));
    } finally {
      setPending(false);
    }
  };

  const submitCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    setInfo("");
    try {
      const { error: codeError } = await signUp.verifications.verifyEmailCode({ code });
      if (codeError) throw codeError;
      if (signUp.status === "complete") {
        await finish();
      } else {
        setError("Your email is verified, but the account needs another step. Contact us if the problem continues.");
      }
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t verify that code. Try again."));
    } finally {
      setPending(false);
    }
  };

  const resendCode = async () => {
    setPending(true);
    setError("");
    setInfo("");
    try {
      const { error: codeError } = await signUp.verifications.sendEmailCode();
      if (codeError) throw codeError;
      setInfo("A new six-digit code is on its way.");
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t send a new code. Wait a moment and try again."));
    } finally {
      setPending(false);
    }
  };

  const startOAuth = async (strategy: AmetOAuthStrategy) => {
    setOauthPending(strategy);
    setError("");
    try {
      const { error: oauthError } = await signUp.sso({ strategy, redirectUrl: "/app", redirectCallbackUrl: "/sso-callback" });
      if (oauthError) throw oauthError;
    } catch (cause) {
      setError(authErrorMessage(cause, "We couldn’t open that sign-up provider. Try again."));
      setOauthPending(null);
    }
  };

  if (verifying) {
    return (
      <div>
        <AuthHeading index="Account / verification" title="One last step." description={`Enter the six-digit code sent to ${email.trim()}. This confirms the email belongs to you.`} />
        <form onSubmit={submitCode} className="mt-6 grid gap-5" aria-busy={busy}>
          {error && <AuthError>{error}</AuthError>}
          {info && <AuthInfo>{info}</AuthInfo>}
          <AuthField label="Verification code" hint="6 digits" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} disabled={busy} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" className="font-mono text-2xl tracking-[0.3em]" autoFocus />
          <AuthSubmit loading={pending}>Verify and create account</AuthSubmit>
        </form>
        <div className="mt-6 flex flex-wrap gap-5">
          <AuthTextButton disabled={busy} onClick={() => void resendCode()}>Send a new code</AuthTextButton>
          <AuthTextButton disabled={busy} onClick={() => { void signUp.reset(); setVerifying(false); setError(""); setInfo(""); }}>Change email or password</AuthTextButton>
        </div>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading index="Account / new" title="Start with your meetings." description="Create your Amet account. Your transcripts, summaries, and action items stay private to you." />
      <form onSubmit={submitDetails} className="mt-6 grid gap-5" aria-busy={busy}>
        {error && <AuthError>{error}</AuthError>}
        <AuthField label="Email address" type="email" autoComplete="email" required value={email} disabled={busy} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
        <AuthField label="Password" hint="At least 8 characters" type="password" autoComplete="new-password" minLength={8} required value={password} disabled={busy} onChange={(event) => setPassword(event.target.value)} placeholder="Create a secure password" />
        <AuthSubmit loading={pending}>Create account</AuthSubmit>
      </form>
      <OAuthButtons disabled={busy} pending={oauthPending} onSelect={(strategy) => void startOAuth(strategy)} />
      <AuthSwitch prompt="Already have an account?" href="/sign-in" label="Sign in" />
    </div>
  );
}
