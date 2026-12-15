import localFont from "next/font/local";
import type { Metadata } from "next";

import { ClerkProviderGate } from "@/components/ClerkProviderGate";
import { baseOpenGraph, siteUrl } from "@/lib/site";

import "./globals.css";

const text = localFont({
  src: "./fonts/CalSansTextUI-latin.woff2",
  weight: "400 700",
  variable: "--font-text",
  display: "swap",
});

const heading = localFont({
  src: "./fonts/CalSans-latin.woff2",
  weight: "400 700",
  variable: "--font-cal-sans",
  display: "swap",
});

const mono = localFont({
  src: "./fonts/PaperMono-latin.woff2",
  weight: "400",
  variable: "--font-paper-mono",
  display: "swap",
});

const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: {
    default: "Amet — turn conversations into searchable knowledge",
    template: "%s — Amet",
  },
  description:
    "Amet captures what was said, what was decided, and what needs to happen next — then lets you search, ask, and act on it. In development; join the waitlist.",
  openGraph: baseOpenGraph,
  twitter: {
    card: "summary_large_image",
    title: "Amet — turn conversations into searchable knowledge",
    description:
      "Meeting recordings and transcripts become structured summaries, action items, cited answers, and a searchable archive. In development.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${text.variable} ${heading.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-background font-sans text-foreground antialiased">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <ClerkProviderGate>{children}</ClerkProviderGate>
      </body>
    </html>
  );
}
