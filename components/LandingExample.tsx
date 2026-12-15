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
      className="mt-1 shrink-0 text-foreground"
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
    <figure className="mx-auto mt-14 max-w-3xl text-left">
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
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-raised">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h3 className="text-ui font-medium text-foreground">
              Pricing review — product &amp; growth sync
            </h3>
            <p className="mt-0.5 text-meta text-muted-foreground">
              Sample meeting · 2 min 12 sec · Pasted transcript
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-success/32 bg-success/10 px-2.5 py-1 text-meta font-medium text-success-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            Ready
          </span>
        </div>
        <div className="grid gap-6 px-5 py-6 sm:px-6 md:grid-cols-2">
          <div>
            <h4 className="text-ui font-semibold text-foreground">In brief</h4>
            <p className="mt-2 text-ui leading-relaxed text-muted-foreground">
              The team raises Starter to $19, protects existing customers for
              two billing cycles, and leaves the annual discount unchanged.
              Team-tier packaging waits for evidence of SSO demand.
            </p>
            <h4 className="mt-5 text-ui font-semibold text-foreground">Decisions made</h4>
            <ul className="mt-2.5 space-y-2.5">
              {decisions.map((decision) => (
                <li
                  key={decision.time}
                  className="flex items-start gap-2.5 text-ui leading-relaxed text-muted-foreground"
                >
                  <CheckIcon />
                  <span>
                    {decision.text}{" "}
                    <span className="whitespace-nowrap text-meta tabular-nums text-muted-foreground">
                      — from {decision.time}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <blockquote className="rounded-lg border-l-2 border-primary bg-muted px-4 py-3.5">
              <p className="text-ui-sm font-medium text-foreground">From the transcript</p>
              <p className="mt-1.5 text-ui leading-relaxed text-muted-foreground">
                “Let’s go with 19 dollars for Starter, and existing customers
                keep 12 dollars for two billing cycles. That is the decision.”
              </p>
              <cite className="mt-2 block text-meta not-italic text-muted-foreground">
                Felix · 0:52
              </cite>
            </blockquote>
            <div className="mt-4 rounded-lg border border-border px-4 py-3.5">
              <h4 className="text-ui font-semibold text-foreground">Action items</h4>
              <ul className="mt-3 space-y-3">
                {actions.map((action) => (
                  <li key={action.text} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-input bg-card" aria-hidden="true" />
                    <p className="text-ui leading-relaxed text-foreground">
                      {action.text}{" "}
                      <span className="text-muted-foreground">— {action.owner}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <p className="border-t border-border bg-muted px-5 py-3 text-meta leading-relaxed text-muted-foreground sm:px-6">
          Summaries, decisions, and actions stay connected to the passages that support them.
        </p>
      </div>
    </figure>
  );
}
