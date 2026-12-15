import type { Metadata } from "next";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Privacy & data retention",
  description:
    "What Amet stores, where it lives, who processes it, and what happens when you delete a meeting or your account.",
};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10">
      <h2 className="text-h3 font-semibold text-ink">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <div
          role="note"
          className="border-b border-warn/30 bg-warn-soft px-6 py-3 text-center text-ui-sm font-semibold text-warn"
        >
          Amet is in development — the formal privacy policy will be published
          with the first release, before any real recordings are collected.
        </div>
        <article className="mx-auto max-w-2xl px-6 py-16">
          <h1 className="text-h1 font-semibold tracking-tight text-ink">
            Privacy &amp; data retention
          </h1>
          <p className="mt-6 text-body leading-relaxed text-ink-2">
            This page describes, in plain terms, what Amet stores, where it
            lives, who processes it, and exactly what happens when you delete a
            meeting or your account. Every statement here describes how the
            product works today, not what we intend it to do.
          </p>

          <Section title="What Amet stores">
            <p className="text-body leading-relaxed text-ink-2">
              Amet never joins your calls or records anything on its own. When
              you use the app, the following is stored for your account: the
              meetings you add (title, duration, format, language), the
              recordings you upload, transcripts you paste, the transcript
              segments produced from your recordings, the generated summaries,
              action items, the questions you ask about a meeting with the
              answers, and your account name and email address.
            </p>
          </Section>

          <Section title="Where your data lives">
            <p className="text-body leading-relaxed text-ink-2">
              All text data — transcripts, summaries, action items, questions
              and answers, meeting details — is stored in a PostgreSQL database
              hosted by Neon. Recordings are stored as audio files in
              Cloudflare R2 object storage. The application itself runs on
              Vercel. Each account&apos;s data is separate: app access is
              scoped to the signed-in user, and requests for another
              account&apos;s data return nothing.
            </p>
          </Section>

          <Section title="Your recordings">
            <p className="text-body leading-relaxed text-ink-2">
              A recording is uploaded directly from your browser to Cloudflare
              R2 through a pre-signed URL that expires after five minutes — the
              audio does not pass through the application server. To transcribe
              it, the processing service downloads the recording and sends it
              to Groq (the Whisper large-v3-turbo speech-to-text model).
            </p>
            <p className="text-body leading-relaxed text-ink-2">
              Today, a recording is kept in storage for as long as its meeting
              exists. Deleting the meeting or your account deletes the
              recording from storage. Storage deletion is best-effort: if a
              deletion fails (for example, during a storage outage), the
              recording may remain in storage after the meeting or account is
              gone. A recording is{" "}
              <strong className="font-semibold text-ink">not</strong> deleted
              automatically after transcription; we intend that to change
              before the first release.
            </p>
          </Section>

          <Section title="Pasted transcripts">
            <p className="text-body leading-relaxed text-ink-2">
              If you paste a transcript instead of uploading a recording, no
              audio is involved at all. The pasted text is stored in the
              database like any other meeting content, and summaries and action
              items are generated from it the same way.
            </p>
          </Section>

          <Section title="Who processes your data">
            <p className="text-body leading-relaxed text-ink-2">
              A small number of services process data on Amet&apos;s behalf:
            </p>
            <ul className="list-disc space-y-2 pl-6 text-body leading-relaxed text-ink-2">
              <li>
                <strong className="font-semibold text-ink">Clerk</strong> —
                account creation and sign-in. Your email address and name come
                from your Clerk account.
              </li>
              <li>
                <strong className="font-semibold text-ink">Groq</strong> —
                transcription. When you upload a recording, the audio is sent
                to Groq&apos;s speech-to-text API. Groq&apos;s terms do not
                permit training its models on your data.
              </li>
              <li>
                <strong className="font-semibold text-ink">OpenRouter</strong>{" "}
                — summaries and question answering. The transcript text (and
                your question, when you ask one) is sent to a language model
                through OpenRouter. Free third-party models are used, and
                transcript text may be processed by the provider behind the
                model selected.
              </li>
              <li>
                <strong className="font-semibold text-ink">Neon</strong> —
                hosting of the PostgreSQL database that holds your account and
                meeting data.
              </li>
              <li>
                <strong className="font-semibold text-ink">Cloudflare</strong>{" "}
                — storage of your recordings in R2 object storage.
              </li>
              <li>
                <strong className="font-semibold text-ink">Vercel</strong> —
                hosting of the application.
              </li>
            </ul>
          </Section>

          <Section title="Deleting a meeting">
            <p className="text-body leading-relaxed text-ink-2">
              When you delete a meeting, Amet immediately deletes its recording
              from Cloudflare R2 storage, and the meeting disappears from your
              account. Storage deletion is best-effort: if it fails (for
              example, during a storage outage), the meeting still disappears
              while its recording may remain in storage. Today, the transcript,
              summary, and action items of a deleted meeting are kept in our
              database afterwards — they are hidden from the app but not yet
              erased, and they are removed when you delete your account. We
              intend to erase this text data with the meeting before the first
              release.
            </p>
          </Section>

          <Section title="Deleting your account">
            <p className="text-body leading-relaxed text-ink-2">
              Deleting your account from Settings permanently removes
              everything: every recording from storage, all meetings,
              transcripts, summaries, action items, questions and answers from
              the database, and your Clerk sign-in account. If any recording
              cannot be removed from storage, the process stops before your
              database is touched — no meeting data is purged, and you can
              retry. Recordings already removed are not restored, and removing
              your sign-in identity can occasionally need a retry after
              everything else is gone.
            </p>
          </Section>

          <Section title="The waitlist">
            <p className="text-body leading-relaxed text-ink-2">
              The only data the public website collects is the email address
              (and optional name) you submit to the waitlist. It is used solely
              to tell you when the first release is ready, and it is removed on
              request.
            </p>
          </Section>

          <Section title="What comes next">
            <p className="text-body leading-relaxed text-ink-2">
              This page describes today&apos;s behaviour. A complete privacy
              policy covering the full retention policy will be published with
              the first release, before any real recordings are collected, and
              reviewed by a qualified legal professional. Until then, if you
              have a question or want your waitlist email removed, contact us
              and we will take care of it.
            </p>
          </Section>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
