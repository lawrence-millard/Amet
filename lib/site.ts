export const siteUrl = new URL("https://www.amett.tech");

export const baseOpenGraph = {
  title: "Amet — turn conversations into searchable knowledge",
  description:
    "Meeting recordings and transcripts become structured summaries, action items, cited answers, and a searchable archive. In development.",
  type: "website" as const,
  siteName: "Amet",
  images: [
    {
      url: "/og-image.png",
      width: 1200,
      height: 630,
      alt: "Amet — what was said, what was decided, what happens next",
    },
  ],
};
