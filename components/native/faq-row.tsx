"use client";

import { useState } from "react";
import { Paragraphs, type FaqEntry } from "./page-parts.tsx";

// One FAQ row: the question is a real button covering the whole row, the
// answer stays in the server HTML (hidden until opened), and the mark is a
// real character so no CSS escape leaks into the page.
export function FaqRow({ entry }: { entry: FaqEntry }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`faq-item${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="faq-question"
        aria-expanded={open}
        onClick={() => setOpen((next) => !next)}
      >
        <span className="faq-question-text">{entry.question}</span>
        <span className="faq-mark" aria-hidden="true">{open ? "\u2212" : "+"}</span>
      </button>
      <div className="faq-answer" hidden={!open}>
        <Paragraphs text={entry.answer} />
      </div>
    </div>
  );
}
