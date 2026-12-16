import type { Metadata } from "next";

import { LegalShell } from "@/components/LegalShell";
import { baseOpenGraph } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy & data retention",
  description:
    "What Amet stores, where it lives, who processes it, and what happens when you delete a meeting or your account.",
  alternates: { canonical: "/privacy" },
  openGraph: { ...baseOpenGraph, url: "/privacy" },
};

const sectionTitles = [
  "What Amet stores",
  "Where your data lives",
  "Your recordings",
  "Pasted transcripts",
  "Who processes your data",
  "Deleting a meeting",
  "Deleting your account",
  "The waitlist",
  "What comes next",
];

function sectionId(title: string) {
  return title.toLowerCase().replaceAll(" ", "-");
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={sectionId(title)} className="scroll-mt-28 border-b border-border py-8 first:pt-0 last:border-b-0">
      <h2 className="font-heading text-h2 text-foreground">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <LegalShell
      title={<>Privacy &amp; data retention</>}
      notice={
        <>
          Amet is in development — the formal privacy policy will be published
          with the first release, before any real recordings are collected.
        </>
      }
      description={
        <>
          This page describes, in plain terms, what Amet stores, where it
          lives, who processes it, and exactly what happens when you delete a
          meeting or your account. Every statement here describes how the
          product works today, not what we intend it to do.
        </>
      }
      sections={sectionTitles.map((title) => ({ id: sectionId(title), title }))}
    >
          <Section title="What Amet stores">
            <p className="text-body leading-relaxed text-muted-foreground">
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
            <p className="text-body leading-relaxed text-muted-foreground">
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
            <p className="text-body leading-relaxed text-muted-foreground">
              A recording is uploaded directly from your browser to Cloudflare
              R2 through a pre-signed URL that expires after five minutes — the
              audio does not pass through the application server. To transcribe
              it, the processing service downloads the recording and sends it
              to Groq (the Whisper large-v3-turbo speech-to-text model).
            </p>
            <p className="text-body leading-relaxed text-muted-foreground">
              Once transcription has finished and the transcript segments are
              safely stored, Amet deletes the recording from R2 and removes the
              temporary server copy. If storage deletion fails, the recording
              is kept so processing can retry. Deleting a meeting or your
              account also removes any recording that remains.
            </p>
          </Section>

          <Section title="Pasted transcripts">
            <p className="text-body leading-relaxed text-muted-foreground">
              If you paste a transcript instead of uploading a recording, no
              audio is involved at all. The pasted text is stored in the
              database like any other meeting content, and summaries and action
              items are generated from it the same way.
            </p>
          </Section>

          <Section title="Who processes your data">
            <p className="text-body leading-relaxed text-muted-foreground">
              A small number of services process data on Amet&apos;s behalf:
            </p>
            <ul className="list-disc space-y-2 pl-6 text-body leading-relaxed text-muted-foreground">
              <li>
                <strong className="font-semibold text-foreground">Clerk</strong> —
                account creation and sign-in. Your email address and name come
                from your Clerk account.
              </li>
              <li>
                <strong className="font-semibold text-foreground">Groq</strong> —
                transcription. When you upload a recording, the audio is sent
                to Groq&apos;s speech-to-text API. Groq&apos;s terms do not
                permit training its models on your data.
              </li>
              <li>
                <strong className="font-semibold text-foreground">OpenRouter</strong>{" "}
                — summaries and question answering. The transcript text (and
                your question, when you ask one) is sent to a language model
                through OpenRouter. Free third-party models are used, and
                transcript text may be processed by the provider behind the
                model selected.
              </li>
              <li>
                <strong className="font-semibold text-foreground">Neon</strong> —
                hosting of the PostgreSQL database that holds your account and
                meeting data.
              </li>
              <li>
                <strong className="font-semibold text-foreground">Cloudflare</strong>{" "}
                — storage of your recordings in R2 object storage.
              </li>
              <li>
                <strong className="font-semibold text-foreground">Vercel</strong> —
                hosting of the application.
              </li>
            </ul>
          </Section>

          <Section title="Deleting a meeting">
            <p className="text-body leading-relaxed text-muted-foreground">
              When you delete a meeting, Amet permanently erases its recording,
              pasted or generated transcript, summary, action items, questions
              and answers, processing history, and meeting details. If the
              recording cannot be removed from Cloudflare R2, the database is
              left untouched and the meeting remains available so you can retry
              the deletion.
            </p>
          </Section>

          <Section title="Deleting your account">
            <p className="text-body leading-relaxed text-muted-foreground">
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
            <p className="text-body leading-relaxed text-muted-foreground">
              The only personal data the public website collects is the email
              address (and optional name) you submit to the waitlist. It is used
              solely to tell you when the first release is ready, and it is
              removed on request.
            </p>
            <p className="text-body leading-relaxed text-muted-foreground">
              The public site separately records waitlist funnel events (view,
              call-to-action click, submission, success, or error) with a source
              label and timestamp. Waitlist entries also include their source.
              These event records do not contain meeting content.
            </p>
          </Section>

          <Section title="What comes next">
            <p className="text-body leading-relaxed text-muted-foreground">
              This page describes today&apos;s behaviour. A complete privacy
              policy covering the full retention policy will be published with
              the first release, before any real recordings are collected, and
              reviewed by a qualified legal professional. Until then, if you
              have a question or want your waitlist email removed, contact us
              and we will take care of it.
            </p>
          </Section>
    </LegalShell>
  );
}
