"use client";

import { useEffect, useState } from "react";
import PlanCheckoutButton from "./PlanCheckoutButton.tsx";

/**
 * One consented reminder for a checkout the visitor left, and the offer a
 * returning signed-in visitor left. The buy buttons themselves are unchanged.
 */
export function CheckoutRecovery() {
  const [plan, setPlan] = useState<"pro" | "studio" | null>(null);
  const [asked, setAsked] = useState(false);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [note, setNote] = useState("");
  const [left, setLeft] = useState<{ plan: string; amount_usd: number } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const abandoned = params.get("abandoned");
    if (abandoned === "pro" || abandoned === "studio") setPlan(abandoned);
    void fetch("/api/pay/left-offer", { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (body && (body.plan === "pro" || body.plan === "studio")) {
          setLeft(body);
          setPlan(body.plan);
        }
      })
      .catch(() => undefined);
  }, []);

  if (!plan && !left) return null;
  const showConsent = Boolean(plan) && !asked && !left;

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!plan || !consent) return;
    setNote("Saving the one reminder…");
    const response = await fetch("/api/pay/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, plan, consent: true }),
    });
    const body = await response.json().catch(() => ({}));
    if (body.already) {
      setAsked(true);
      setNote("That reminder was already saved. We will not save another.");
    } else if (body.ok) {
      setAsked(true);
      setNote("Saved. When you come back, this plan is still here.");
    } else setNote("Could not save that. Try again.");
  }

  const label = (id: string, amount: number) =>
    `${id === "studio" ? "Studio" : "Pro"} — $${amount.toFixed(2)}/mo`;

  return (
    <section className="recovery" aria-label="Checkout you left">
      {left ? (
        <div className="recovery-left">
          <p className="recovery-copy">
            You left the {label(left.plan, left.amount_usd)} checkout. Free is 1 file. Pro is 25 files. Studio is 200 files.
          </p>
          <PlanCheckoutButton
            href={`/api/pay/checkout?plan=${left.plan}`}
            product={left.plan}
            ghost
            label={left.plan === "studio" ? "Get Studio — $6.99/month" : "Get Pro — $2.99/month"}
          />
        </div>
      ) : null}
      {showConsent ? (
        <form className="recovery-form" onSubmit={send}>
          <p>You left checkout for {plan === "studio" ? "Studio" : "Pro"}. Save one reminder, only if you ask for it.</p>
          <label>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </label>
          <label>
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> Save this
            plan so I see it when I come back. Once only.
          </label>
          <button type="submit" className="btn btn--outline" disabled={!consent}>
            Save the one reminder
          </button>
          {note ? <p role="status">{note}</p> : null}
        </form>
      ) : null}
    </section>
  );
}
