import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Amet — turn conversations into searchable knowledge",
    template: "%s — Amet",
  },
  description:
    "Amet captures what was said, what was decided, and what needs to happen next — then lets you search, ask, and act on it. In development; join the waitlist.",
  openGraph: {
    title: "Amet — turn conversations into searchable knowledge",
    description:
      "Meeting recordings and transcripts become structured summaries, action items, cited answers, and a searchable archive. In development.",
    type: "website",
    siteName: "Amet",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
