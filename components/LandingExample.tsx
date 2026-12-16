const decisions = [
  { text: "Starter moves to $19; existing customers keep $12 for two billing cycles.", time: "0:52" },
  { text: "Team-tier packaging waits for customer research on SSO demand.", time: "1:22" },
  { text: "The annual discount stays at 20%.", time: "2:12" },
];

const actions = [
  { text: "Update billing config and pricing copy by Friday", owner: "Priya" },
  { text: "Draft the customer email for review by Wednesday", owner: "Ava" },
  { text: "Set up the SSO demand survey for next month", owner: "Marcus" },
];

export function LandingExample() {
  return (
    <figure className="mt-16 min-w-0 text-left lg:mt-20">
      <figcaption className="max-w-xl text-meta leading-relaxed text-muted-foreground">
        Worked example — the sample transcript included in Amet’s getting-started guide, not a customer meeting
      </figcaption>
      <div className="mt-4 border-t border-foreground">
        <div className="flex flex-col justify-between gap-3 border-b border-border py-5 sm:flex-row sm:items-end">
          <div>
            <h3 className="font-heading text-h2 tracking-[-0.025em] text-foreground">Pricing review — product &amp; growth sync</h3>
            <p className="mt-1.5 text-meta text-muted-foreground">Sample meeting · 2 min 12 sec · Pasted transcript</p>
          </div>
          <p className="flex items-center gap-2 text-ui-sm font-medium text-success-foreground"><span className="size-1.5 bg-success" aria-hidden="true" />Ready</p>
        </div>
        <div className="grid lg:grid-cols-12">
          <section className="py-7 lg:col-span-4 lg:pr-7" aria-labelledby="example-brief">
            <h4 id="example-brief" className="text-ui font-semibold text-foreground">In brief</h4>
            <p className="mt-3 text-body leading-relaxed text-foreground">
              The team raises Starter to $19, protects existing customers for
              two billing cycles, and leaves the annual discount unchanged.
              Team-tier packaging waits for evidence of SSO demand.
            </p>
            <p className="mt-6 max-w-sm text-ui-sm leading-relaxed text-muted-foreground">
              Summaries, decisions, and actions stay connected to the passages that support them.
            </p>
          </section>
          <section className="border-t border-border py-7 lg:col-span-4 lg:border-l lg:border-t-0 lg:px-7" aria-labelledby="example-decisions">
            <h4 id="example-decisions" className="text-ui font-semibold text-foreground">Decisions made</h4>
            <ul className="mt-3 border-t border-border">
              {decisions.map((decision, index) => (
                <li key={decision.time} className="grid grid-cols-[2.5rem_1fr] gap-2 border-b border-border py-3 text-ui-sm leading-relaxed text-muted-foreground">
                  <span className="font-mono text-meta tabular-nums text-foreground">0{index + 1}</span>
                  <span>{decision.text} <span className="whitespace-nowrap text-meta">— from {decision.time}</span></span>
                </li>
              ))}
            </ul>
          </section>
          <section className="border-t border-border py-7 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-7" aria-labelledby="example-transcript">
            <blockquote>
              <h4 id="example-transcript" className="text-ui font-semibold text-foreground">From the transcript</h4>
              <p className="mt-3 border-l border-foreground pl-4 text-ui leading-relaxed text-muted-foreground">
                “Let’s go with 19 dollars for Starter, and existing customers
                keep 12 dollars for two billing cycles. That is the decision.”
              </p>
              <cite className="mt-2 block pl-4 font-mono text-meta not-italic text-muted-foreground">Felix · 0:52</cite>
            </blockquote>
            <div className="mt-7">
              <h4 className="text-ui font-semibold text-foreground">Action items</h4>
              <ul className="mt-3 space-y-3">
                {actions.map((action) => (
                  <li key={action.text} className="flex items-start gap-3">
                    <span className="mt-1 size-3.5 shrink-0 border border-input" aria-hidden="true" />
                    <p className="text-ui-sm leading-relaxed text-foreground">{action.text} <span className="text-muted-foreground">— {action.owner}</span></p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </figure>
  );
}
