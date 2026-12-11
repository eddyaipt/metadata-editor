"use client";

import { useState } from "react";
import { trackEvent } from "./site-events.ts";

/** The honest line beside every checkout link: a signed-out click goes to Google first. */
export const SIGN_IN_THEN_CHECKOUT = "Sign in with Google first, then checkout.";

/**
 * The paid plan's buy control. It is a real link to /api/pay/checkout, so a
 * visitor with JavaScript off still reaches checkout (and, when signed out,
 * Google sign-in). With JavaScript it shows that the click was taken: the
 * label changes to a loading line at once, and if the navigation has not left
 * the page a few seconds later it says so and offers the same link again,
 * instead of leaving the visitor on the pricing page with no sign the click
 * did anything.
 */
/** Shown beside every checkout link before the click, including with JavaScript off. */
export const SIGN_IN_BEFORE_CHECKOUT = "Sign in with Google first, then checkout.";

export default function PlanCheckoutButton({
  href,
  label,
  product,
  ghost = false,
}: {
  href: string;
  label: string;
  product: string;
  ghost?: boolean;
}) {
  const [state, setState] = useState<"idle" | "opening" | "failed">("idle");

  function openCheckout() {
    // Record the buy press before navigation. The Worker writes checkout_open
    // and checkout_started when the hosted page is created; a signed-out press
    // is redirected to Google first (signin_redirect). If this page is still
    // here a few seconds later, the click did not leave: record checkout_error.
    trackEvent("buy_click", { plan: product, step: "checkout_open" });
    trackEvent("checkout_click", { plan: product, step: "checkout_open" });
    setState("opening");
    window.setTimeout(() => {
      setState((current) => {
        if (current !== "opening") return current;
        trackEvent("checkout_error", { plan: product, reason: "still_on_page" });
        return "failed";
      });
    }, 4000);
  }

  return (
    <span className="plan-cta-wrap">
      <a
        className={ghost ? "btn btn--outline plan-cta" : "btn btn--primary plan-cta"}
        href={href}
        data-shipsite-checkout="true"
        data-shipsite-cta=""
        data-shipsite-offer={product}
        data-product={product}
        aria-busy={state === "opening" ? "true" : undefined}
        onClick={openCheckout}
      >
        {state === "opening" ? "Opening checkout…" : label}
      </a>
      <p className="plan-cta-note">{SIGN_IN_BEFORE_CHECKOUT}</p>
      {state === "opening" ? (
        <p className="plan-cta-status" role="status">
          Opening checkout. If you are not signed in, Google sign-in opens first.
        </p>
      ) : null}
      {state === "failed" ? (
        <p className="plan-cta-status" role="alert">
          Checkout did not open. Check your connection, then try the same checkout again.
          {" "}
          <a href={href} data-shipsite-checkout="true" data-shipsite-cta="" data-shipsite-offer={product} data-product={product} onClick={openCheckout}>
            Try {label} again
          </a>
        </p>
      ) : null}
    </span>
  );
}
