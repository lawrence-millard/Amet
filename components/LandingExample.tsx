import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const decisions = [
  {
    text: "Starter moves to $19; existing customers keep $12 for two billing cycles.",
    time: "0:52",
  },
  {
    text: "Team-tier packaging waits for customer research on SSO demand.",
    time: "1:22",
  },
  {
    text: "The annual discount stays at 20%.",
    time: "2:12",
  },
];

const actions = [
  { text: "Update billing config and pricing copy by Friday", owner: "Priya" },
  { text: "Draft the customer email for review by Wednesday", owner: "Ava" },
  { text: "Set up the SSO demand survey for next month", owner: "Marcus" },
];

function CheckIcon() {
  return (
    <svg
      className="mt-1 shrink-0 text-success-foreground"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2.5 6l2.5 2.5L9.5 3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LandingExample() {
  return (
    <figure className="min-w-0 text-left lg:mt-0">
      <figcaption className="mb-3 flex items-start gap-1.5 text-meta font-medium leading-relaxed text-muted-foreground">
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-foreground"
        >
          <rect x="1.5" y="2" width="9" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
          <path d="M4 7.5h4M4 4.5h2.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </svg>
        Worked example — the sample transcript included in Amet’s getting-started guide, not a customer meeting
      </figcaption>
      <Card className="overflow-hidden rounded-2xl shadow-overlay">
        <div className="flex items-center justify-between gap-4 border-b border-border bg-muted/60 px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2 rounded-full border border-input bg-card" />
            <span className="size-2 rounded-full border border-input bg-card" />
            <span className="size-2 rounded-full border border-input bg-card" />
          </div>
          <span className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-muted-foreground">Meeting / 001</span>
        </div>
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h3 className="text-ui font-medium text-foreground">
              Pricing review — product &amp; growth sync
            </h3>
            <p className="mt-1 text-meta text-muted-foreground">
              Sample meeting · 2 min 12 sec · Pasted transcript
            </p>
          </div>
          <Badge variant="success" size="lg" className="gap-1.5 px-2.5">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            Ready
          </Badge>
        </div>
        <div className="grid gap-6 px-4 py-5 sm:px-5 xl:grid-cols-2">
          <div>
            <h4 className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">In brief</h4>
            <p className="mt-2 text-ui leading-relaxed text-foreground">
              The team raises Starter to $19, protects existing customers for
              two billing cycles, and leaves the annual discount unchanged.
              Team-tier packaging waits for evidence of SSO demand.
            </p>
            <h4 className="mt-5 font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Decisions made</h4>
            <ul className="mt-2.5 space-y-2.5">
              {decisions.map((decision) => (
                <li
                  key={decision.time}
                  className="flex items-start gap-2.5 text-ui-sm leading-relaxed text-muted-foreground"
                >
                  <CheckIcon />
                  <span>
                    {decision.text}{" "}
                    <span className="whitespace-nowrap font-mono text-meta tabular-nums text-muted-foreground">
                      — from {decision.time}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <blockquote className="rounded-xl border border-border bg-muted/70 px-4 py-3.5">
              <p className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">From the transcript</p>
              <p className="mt-2 text-ui-sm leading-relaxed text-foreground">
                “Let’s go with 19 dollars for Starter, and existing customers
                keep 12 dollars for two billing cycles. That is the decision.”
              </p>
              <cite className="mt-2 block font-mono text-meta not-italic text-muted-foreground">
                Felix · 0:52
              </cite>
            </blockquote>
            <div className="mt-4 rounded-xl border border-border px-4 py-3.5">
              <h4 className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Action items</h4>
              <ul className="mt-3 space-y-3">
                {actions.map((action) => (
                  <li key={action.text} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-input bg-card shadow-card" aria-hidden="true" />
                    <p className="text-ui-sm leading-relaxed text-foreground">
                      {action.text}{" "}
                      <span className="text-muted-foreground">— {action.owner}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <p className="border-t border-border bg-muted/60 px-4 py-3 text-meta leading-relaxed text-muted-foreground sm:px-5">
          Summaries, decisions, and actions stay connected to the passages that support them.
        </p>
      </Card>
    </figure>
  );
}
