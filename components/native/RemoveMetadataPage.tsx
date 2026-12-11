"use client";

import { useState } from "react";
import MetadataEditor from "../tool/MetadataEditor.tsx";
import { ToolFrame } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageRendererProps } from "./types.ts";
import { Faq, Inline, Sections, pageBody } from "./page-parts.tsx";

// The strip tool is the first screen. Reading below it is the approved copy,
// in the order the page's sections already set.
export default function RemoveMetadataPage({ content, config }: PageRendererProps) {
  const body = pageBody(content);
  const language = config.language || "en";
  const t = uiStringsFor(language);
  const reading = (body.sections ?? []).filter((section) => section.id !== "tool" && section.id !== "get-started" && section.id !== "faq");
  const [frameState, setFrameState] = useState("empty");
  const [frameReason, setFrameReason] = useState("");
  const onFrameState = (next: string, reason?: string) => {
    setFrameState(next);
    if (reason) setFrameReason(reason);
  };
  // The kit records a start when the frame turns working, and a result when it
  // turns success. The remover reports working as soon as the first photo is
  // readable, and success only after the cleaned file is written.
  const frameForKit =
    frameState === "working"
      ? "working"
      : frameState === "success" || frameState === "result"
        ? "success"
        : frameState === "error"
          ? "error"
          : "idle";
  return (
    <>
      <SiteHeader config={config} currentPath="/remove-metadata/" />
      <main id="main">
        <div className="container">
          <div className="first-screen">
            <h1 className="masthead">{body.h1}</h1>
            <p className="lede">
              <Inline text={body.heroText} />
            </p>
            <ToolFrame
              id="remove-metadata-tool"
              label="Remove photo metadata"
              state={frameForKit}
              error={frameState === "error" ? frameReason || "read_failed" : undefined}
            >
              <MetadataEditor t={t} variant="remove" onFrameState={onFrameState} />
            </ToolFrame>
          </div>
          <Sections sections={reading} />
          <Faq title={body.sections?.find((section) => section.id === "faq")?.title} entries={body.faq} id="faq" />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
