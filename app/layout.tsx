import { Inter, Instrument_Serif } from "next/font/google";
import type { Metadata } from "next";

import { ClerkProviderGate } from "@/components/ClerkProviderGate";
import { baseOpenGraph, siteUrl } from "@/lib/site";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const display = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-instrument-serif",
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
      className={`${inter.variable} ${display.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-paper font-sans text-ink antialiased">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <ClerkProviderGate>{children}</ClerkProviderGate>
      </body>
    </html>
  );
}
