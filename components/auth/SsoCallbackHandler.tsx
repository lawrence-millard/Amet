"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

export function SsoCallbackHandler() {
  const router = useRouter();

  return (
    <HandleSSOCallback
      navigateToApp={({ decorateUrl }) => {
        const destination = decorateUrl("/app");
        if (destination.startsWith("http")) {
          window.location.assign(destination);
          return;
        }
        router.replace(destination);
      }}
      navigateToSignIn={() => router.replace("/sign-in")}
      navigateToSignUp={() => router.replace("/sign-up")}
    />
  );
}
