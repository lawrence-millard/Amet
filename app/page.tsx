import { WaitlistForm } from "@/components/WaitlistForm";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import {
  CitationIcon,
  SearchIcon,
  SummaryIcon,
  UploadIcon,
} from "@/components/icons";

const features = [
  {
    icon: UploadIcon,
    title: "Bring your own meetings",
    body: "Upload a meeting recording, or paste a transcript you already have. Amet never joins your calls or records anything on its own — you decide exactly what to share.",
  },
  {
    icon: SummaryIcon,
    title: "Summaries that end in actions",
    body: "Every meeting becomes a structured summary: the key points, the decisions made, and the action items with suggested owners — each traceable back to the moment it was said.",
  },
  {
    icon: CitationIcon,
    title: "Ask questions, get receipts",
    body: "Ask what was said about a topic and get an answer grounded in the transcript, with citations that link to the exact passages supporting it. No invented answers.",
  },
  {
    icon: SearchIcon,
    title: "Find any conversation again",
    body: "Search a word or phrase across everything you have added and jump straight to the matching moment. Your meetings stop disappearing into old notebooks and exports.",
  },
];

const faqs = [
  {
    question: "What does Amet record?",
    answer:
      "Nothing by itself. Amet does not join your calls, capture your screen, or record automatically. You bring a recording you already made — with the consent of everyone in it — or paste an existing transcript. What happens to your meetings is always your choice.",
  },
  {
    question: "How does transcription work?",
    answer:
      "In the first release, when you upload audio it is transcribed by a specialist speech-to-text provider that is not permitted to train its models on your data. The recording itself is deleted shortly after transcription — Amet keeps the text, not the audio. If you paste a transcript, no audio is involved at all.",
  },
  {
    question: "What happens to my data?",
    answer:
      "Your transcripts, summaries, and action items stay in your account until you delete them. Deleting a meeting removes its data, and deleting your account removes everything. The full retention policy will be published with the first release, before any real recordings are collected.",
  },
  {
    question: "How much will it cost?",
    answer:
      "Pricing is not decided yet. The first release will launch with a clear, simple pricing page, and people on the waitlist will hear the details first.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:font-medium"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        <section className="border-b border-line" aria-labelledby="hero-heading">
          <div className="mx-auto max-w-5xl px-6 py-20 sm:py-28">
            <p className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-white px-3.5 py-1.5 text-sm font-medium text-accent-strong">
              <span aria-hidden="true">•</span> In development — not yet
              available
            </p>
            <h1
              id="hero-heading"
              className="mt-6 max-w-2xl text-4xl font-bold leading-[1.12] tracking-tight text-ink sm:text-5xl"
            >
              Turn conversations into searchable knowledge and actionable
              outcomes
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
              Amet captures what was said, what was decided, and what needs to
              happen next — then lets you search, ask, and act on it. For teams
              that want their conversations to compound.
            </p>
            <div className="mt-10">
              <WaitlistForm />
            </div>
          </div>
        </section>

        <section id="features" aria-labelledby="features-heading" className="scroll-mt-16 border-b border-line">
          <div className="mx-auto max-w-5xl px-6 py-16 sm:py-20">
            <h2
              id="features-heading"
              className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
            >
              What the first release will do
            </h2>
            <p className="mt-3 max-w-xl text-ink-soft">
              Amet is being built as a web app. These are the capabilities we
              are building for the first release — described plainly, with no
              promises beyond them.
            </p>
            <ul className="mt-10 grid gap-4 sm:grid-cols-2">
              {features.map((feature) => (
                <li
                  key={feature.title}
                  className="rounded-lg border border-line bg-white p-6"
                >
                  <feature.icon className="h-7 w-7 text-accent" />
                  <h3 className="mt-4 text-lg font-semibold text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-ink-soft">
                    {feature.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-16">
          <div className="mx-auto max-w-3xl px-6 py-16 sm:py-20">
            <h2
              id="faq-heading"
              className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
            >
              Questions and answers
            </h2>
            <div className="mt-8 divide-y divide-line rounded-lg border border-line bg-white">
              {faqs.map((faq) => (
                <details key={faq.question} className="group px-6 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <span
                      aria-hidden="true"
                      className="text-xl leading-none text-accent transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 leading-relaxed text-ink-soft">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
