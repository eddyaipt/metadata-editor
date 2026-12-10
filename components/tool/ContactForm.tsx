"use client";

import { useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";

// The contact form every site of this workspace carries: an email to reply to,
// a message, a status line. It posts to the site's own Worker, which keeps the
// message in D1 and answers whether it was stored.
export default function ContactForm({ t }: { t: UiStrings }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "stored" | "failed">("idle");
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError(t.contactRequired);
      return;
    }
    setError("");
    setState("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          message: message.trim(),
          path: typeof window === "undefined" ? "/contact/" : window.location.pathname,
        }),
      });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok || !answer.stored) {
        setState("failed");
        setError(typeof answer.error === "string" ? t.contactFailed : t.contactFailed);
        return;
      }
      setState("stored");
      setMessage("");
    } catch {
      setState("failed");
      setError(t.contactFailed);
    }
  }

  return (
    <form
      className="contact-form"
      data-shipsite-contact
      data-capability="contact-message"
      data-operation="send"
      onSubmit={onSubmit}
      noValidate
    >
      <div className="field">
        <label htmlFor="contact-name">{t.contactNameLabel}</label>
        <input
          id="contact-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t.contactNameHint}
        />
      </div>
      <div className="field">
        <label htmlFor="contact-email">{t.contactEmailLabel}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t.contactEmailHint}
        />
      </div>
      <div className="field">
        <label htmlFor="contact-message">{t.contactMessageLabel}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={7}
          required
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={t.contactMessageHint}
        />
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <button className="btn btn--primary" type="submit" aria-busy={state === "sending"}>
        {state === "sending" ? t.contactSending : t.contactSend}
      </button>
      <p className="contact-status" data-shipsite-status role="status" aria-live="polite">
        {state === "stored" ? t.contactStored : state === "failed" ? t.contactFailed : ""}
      </p>
    </form>
  );
}
