"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const ClerkProvider = dynamic(() =>
  import("@clerk/nextjs").then((module) => module.ClerkProvider),
);

const clerkRoutes = ["/app", "/sign-in", "/sign-up", "/sso-callback"];

export function ClerkProviderGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const needsClerk = clerkRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );

  return needsClerk ? <ClerkProvider>{children}</ClerkProvider> : children;
}
