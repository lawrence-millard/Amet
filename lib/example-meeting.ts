export const EXAMPLE_MEETING = {
  slug: "pricing-review",
  title: "Example — pricing review",
  transcript: `[Facilitator 0:00] Pricing review, Monday. Present: Felix, Ava, Priya, and Marcus.
[Ava 0:04] Since we shipped the trial last month, 62 percent of trials pick the Starter plan, and only 9 percent ever touch the Pro tier.
[Felix 0:14] The numbers say Starter is underpriced. Average usage is 40 percent over the included quota, and we are absorbing that cost.
[Priya 0:26] If we move Starter from 12 to 19 dollars a month, churn modelling says we stay under 3 percent monthly churn. I modelled it against the last two quarters.
[Ava 0:40] I am worried about the notification. A sudden increase will generate support tickets. We should give existing customers two billing cycles at the old price.
[Felix 0:52] Agreed. Let's go with 19 dollars for Starter, and existing customers keep 12 dollars for two billing cycles. That is the decision.
[Marcus 1:00] On Pro, nobody buys it because the name says nothing. If we bundled SSO and audit logs into it and called it Team, that might move it.
[Priya 1:12] Interesting, but we have no data on what SSO demand looks like. I would want to survey customers first.
[Ava 1:22] Let's park that one. It is not something we can decide today without the survey numbers.
[Felix 1:30] Fair. Priya, can you own the price change? Update the billing config and the pricing page copy by Friday.
[Priya 1:42] Yes, I will update the billing config and the pricing page copy by Friday.
[Ava 1:50] I will draft the customer email announcing the change and the two-cycle grandfathering, and send it to Felix for review by Wednesday.
[Marcus 2:02] I will set up the SSO demand survey so we have numbers for the Team-tier discussion next month.
[Felix 2:12] One more thing: the annual discount. We decided in September to keep it at 20 percent, and that stays as is.`,
} as const;
