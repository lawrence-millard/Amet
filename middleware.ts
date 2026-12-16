import { clerkMiddleware } from "@clerk/nextjs/server";
import type { NextFetchEvent, NextRequest } from "next/server";

const runClerkMiddleware = clerkMiddleware();
const privateNoStore =
  "private, no-cache, no-store, max-age=0, must-revalidate";

export default async function middleware(
  request: NextRequest,
  event: NextFetchEvent,
) {
  const response = await runClerkMiddleware(request, event);
  response?.headers.set("Cache-Control", privateNoStore);
  response?.headers.set("Vercel-CDN-Cache-Control", "no-store");
  return response;
}

export const config = {
  matcher: [
    "/app/:path*",
    "/sign-in/:path*",
    "/sign-up/:path*",
    "/sso-callback/:path*",
    "/api/:path*",
  ],
};
