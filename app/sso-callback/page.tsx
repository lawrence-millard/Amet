import { Suspense } from "react";

import { AuthShell } from "@/components/AuthShell";
import { AuthLoading } from "@/components/auth/AuthPrimitives";
import { SsoCallbackHandler } from "@/components/auth/SsoCallbackHandler";

export default function SsoCallbackPage() {
  return (
    <AuthShell>
      <Suspense fallback={<AuthLoading label="Completing connected account sign-in" />}>
        <SsoCallbackHandler />
      </Suspense>
      <AuthLoading label="Completing connected account sign-in" />
    </AuthShell>
  );
}
