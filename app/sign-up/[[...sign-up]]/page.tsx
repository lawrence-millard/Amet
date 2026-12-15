import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

import { AuthShell, clerkAppearance } from "@/components/AuthShell";
import { Spinner } from "@/components/ui/spinner";

export default function SignUpPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="flex min-h-24 items-center justify-center gap-2 text-ui text-muted-foreground" role="status"><Spinner />Loading…</div>}>
        <SignUp appearance={clerkAppearance} />
      </Suspense>
    </AuthShell>
  );
}
