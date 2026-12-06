"use client";

// The home page's editor, built to the approved first-screen comp:
// one photo, four states on section.specimen[data-state] — arrival, reading,
// marked, success (and error) — read and rewritten entirely in the browser.
// The primary action always terminates: "success" after a completed run,
// "error" on failure, never a state that sits between.

import { useCallback, useRef, useState } from "react";
import { editPhoto, outputName, readPhoto } from "../../lib/metadata/engine";
import { FIELDS, FIELD_GROUPS, SWEEP_FIELDS } from "../../lib/metadata/fields";
import type { PhotoFacts } from "../../lib/metadata/engine";
import type { UiStrings } from "../../lib/ui-strings";

type EditorState = "arrival" | "reading" | "marked" | "success" | "error";

type ReceiptRow = {
  key: string;
  label: string;
  from?: string;
  to: string;
  removed: boolean;
  flag: "absent" | "kept";
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function MetadataEditor({ t }: { t: UiStrings }) {
  const [state, setState] = useState<EditorState>("arrival");
  const [step, setStep] = useState(0);
  const [facts, setFacts] = useState<PhotoFacts | null>(null);
  const [fileName, setFileName] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<string | null>(null);
  const [errorText, setErrorText] = useState("");
  const [receipt, setReceipt] = useState<{ name: string; meta: string; verified: boolean; unverified: number; changes: number; rows: ReceiptRow[] } | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const bytesRef = useRef<Uint8Array | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const urlRef = useRef<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  const carry = useCallback(async (file: File) => {
    setState("reading");
    setErrorText("");
    setReceipt(null);
    setShowRaw(false);
    setStep(0);
    try {
      const buf = await file.arrayBuffer();
      bytesRef.current = new Uint8Array(buf);
      setFileName(file.name);
      await wait(120);
      setStep(1);
      const read = readPhoto(bytesRef.current);
      await wait(120);
      setStep(2);
      setFacts(read.facts);
      setValues(read.values ?? {});
      setDraft({ ...(read.values ?? {}) });
      setRemoved(new Set(read.note ? [] : SWEEP_FIELDS.filter((k) => (read.values ?? {})[k] !== undefined)));
      setNote(read.note ?? null);
      await wait(120);
      setStep(3);
      await wait(150);
      setState("marked");
    } catch {
      setErrorText(t.errorRead);
      setState("error");
    }
  }, [t]);

  const onInput = useCallback((files: FileList | null) => {
    const file = files?.[0];
    if (file) void carry(file);
  }, [carry]);

  const sample = useCallback(async () => {
    try {
      const res = await fetch("/images/hero-listing-photo.png");
      const blob = await res.blob();
      void carry(new File([blob], "sample-photo.png", { type: blob.type || "image/png" }));
    } catch {
      setErrorText(t.errorRead);
      setState("error");
    }
  }, [carry, t]);

  const presentFields = FIELDS.filter((f) => values[f.key] !== undefined);
  const clearCount = Array.from(removed).filter((k) => values[k] !== undefined).length;
  const dirtyCount =
    removed.size + FIELDS.filter((f) => draft[f.key] !== values[f.key] && !removed.has(f.key)).length;
  const writable = facts?.writable ?? false;

  const save = useCallback(async () => {
    const bytes = bytesRef.current;
    if (!bytes || !facts) return;
    setBusy(true);
    try {
      const result = editPhoto(bytes, draft, Array.from(removed));
      const blob = new Blob([result.bytes as unknown as BlobPart], { type: facts.mime });
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setDownloadUrl(url);
      const a = document.createElement("a");
      a.href = url;
      a.download = outputName(fileName, facts);
      document.body.appendChild(a);
      a.click();
      a.remove();
      const rows: ReceiptRow[] = presentFields.map((f) => {
        const isRemoved = removed.has(f.key);
        return {
          key: f.key,
          label: f.label,
          from: isRemoved ? draft[f.key] : undefined,
          to: isRemoved ? "" : draft[f.key],
          removed: isRemoved,
          flag: isRemoved ? (result.missing.includes(f.key) ? "absent" : "kept") : "kept",
        };
      });
      const unverified = result.missing.length;
      setReceipt({
        name: outputName(fileName, facts),
        meta:
          result.changes.length === 0
            ? `${facts.label} · ${result.bytes.length} bytes · no EXIF, IPTC or XMP fields — every byte unchanged`
            : `${facts.label} · ${result.bytes.length} bytes · ${result.changes.length} changes`,
        verified: result.verified,
        unverified,
        changes: result.changes.length,
        rows,
      });
      setState("success");
    } catch {
      setErrorText(t.errorWrite);
      setState("error");
    } finally {
      setBusy(false);
    }
  }, [draft, facts, fileName, presentFields, removed, t]);

  const reset = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    bytesRef.current = null;
    setState("arrival");
    setStep(0);
    setFacts(null);
    setValues({});
    setDraft({});
    setRemoved(new Set());
    setNote(null);
    setReceipt(null);
    setDownloadUrl(null);
    setErrorText("");
  }, []);

  const toggle = (key: string) =>
    setRemoved((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const clearGroup = (groupId: string) =>
    setRemoved((prev) => {
      const next = new Set(prev);
      for (const f of FIELDS) if (f.group === groupId && values[f.key] !== undefined) next.add(f.key);
      return next;
    });

  const stripFile = (
    <span className="strip-file">
      <span className="file">{fileName}</span>
    </span>
  );

  // One persistent primary for the whole instrument: "Choose a photo" on
  // arrival, disabled while the file is read, "Replace photo" afterwards.
  // It carries the jtbd handle only on arrival so that once the file is
  // marked, the run action (Download and compare) is the primary a press
  // reaches first on every capability surface.
  const persistentAction = (
    <div className="specimen-actions">
      <button
        type="button"
        className="btn btn--primary"
        data-jtbd-action={state === "arrival" ? "choose" : undefined}
        data-tool-action={state === "arrival" ? undefined : "replace"}
        disabled={state === "reading" || busy}
        aria-busy={state === "reading" || busy}
        onClick={() => inputRef.current?.click()}
      >
        {state === "arrival" ? t.chooseButton : state === "reading" ? t.workingTitle : t.replaceButton}
      </button>
    </div>
  );

  return (
    <section
      className="specimen"
      data-tool="metadata-editor"
      data-state={state === "marked" ? "success" : state}
      data-stage={state}
      data-instrument="metadata-editor"
      data-capability="photo-field-scan"
      data-operation="scan"
      aria-label={t.fieldsTitle}
    >
      <div
        className="rewrite-scope"
        data-capability="photo-field-rewrite"
        data-operation="rewrite"
        data-state={receipt ? (receipt.verified ? "success" : "error") : state === "error" ? "error" : state === "marked" || state === "success" ? "working" : undefined}
      >
      <div className="striprule">
        <span>{t.stripLocal}</span>
        {stripFile}
      </div>

      {persistentAction}

      <div className="body">
        {/* arrival */}
        <div className="s-arrival">
          <div
            className={`drop${over ? " is-over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); onInput(e.dataTransfer.files); }}
          >
            <p className="drop-title">{t.dropTitle}</p>
            <p className="drop-sub">{t.dropSub}</p>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/tiff,image/heic,image/avif,.jpg,.jpeg,.png,.webp,.tif,.tiff,.heic,.avif"
              className="visually-hidden"
              data-tool-input="photo"
              aria-label={t.dropTitle}
              onChange={(e) => onInput(e.target.files)}
            />
            <p className="drop-sub">
              <button type="button" className="btn btn--quiet" onClick={() => void sample()}>{t.sampleButton}</button>
            </p>
            <p className="drop-sub">{t.stripUploadNote}</p>
          </div>
        </div>

        {/* reading */}
        <div className="s-reading">
          <div className="stage">
            <b>{t.workingTitle}</b>
            <span aria-live="polite">{step < 2 ? t.stageRead : t.stageMark}</span>
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-label={t.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={(step + 1) * 25}
          >
            <i />
          </div>
          <ol className="steps">
            {[t.stepReadFile, t.stageExif.replace(/…$/, ""), t.stepMarkFields, t.stepCheckDownload].map((label, i) => (
              <li key={label} aria-current={i === step} data-done={i < step}>
                {label}
              </li>
            ))}
          </ol>
        </div>

        {/* marked */}
        <div
          className="s-marked"
        >
          {note ? <p style={{ color: "var(--muted)", marginTop: 0 }}>{note}</p> : null}
          {receipt ? (
            <p data-tool-output>
              {receipt.changes === 0
                ? `${fileName}: no EXIF, IPTC or XMP fields — nothing to clear, every byte of the file is unchanged.`
                : `${fileName}: ${receipt.changes} fields rewritten.`}
            </p>
          ) : null}
          <div className="fields" data-tool-output>
            {[FIELD_GROUPS.slice(0, 2), FIELD_GROUPS.slice(2)].map((col, ci) => (
              <div className="col" key={ci}>
                {col.map((g) => {
                  const fields = FIELDS.filter((f) => f.group === g.id && values[f.key] !== undefined);
                  return (
                    <div className="group" key={g.id}>
                      <div className="group-head">
                        <b>{g.title}</b>
                        <span>
                          {g.hint} — {fields.length} {fields.length === 1 ? "field" : "fields"}
                        </span>
                        {fields.length > 0 ? (
                          <button
                            type="button"
                            className="btn btn--quiet"
                            style={{ marginLeft: "auto", fontSize: 14 }}
                            onClick={() => clearGroup(g.id)}
                          >
                            {t.clearGroup}
                          </button>
                        ) : null}
                      </div>
                      {fields.length === 0 ? (
                        <p className="drop-sub">{t.groupEmpty.replace("{group}", g.title)}</p>
                      ) : (
                        fields.map((f) => (
                          <div className="frow" key={f.key} data-field-row={f.key} data-changed={removed.has(f.key)}>
                            <input
                              type="checkbox"
                              className="tick"
                              checked={removed.has(f.key)}
                              onChange={() => toggle(f.key)}
                              aria-label={t.tickClear.replace("{name}", f.label)}
                            />
                            <span className="name">{f.label}</span>
                            {removed.has(f.key) ? (
                              <span className="value struck">{draft[f.key]}</span>
                            ) : (
                              <input
                                type="text"
                                value={draft[f.key]}
                                onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                                aria-label={f.label}
                              />
                            )}
                            <span className="flag">{removed.has(f.key) ? t.flagRemoved : ""}</span>
                          </div>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {presentFields.length > 0 ? (
            <div className="raw-tags">
              <button type="button" className="btn btn--quiet" onClick={() => setShowRaw((v) => !v)} aria-expanded={showRaw}>
                {showRaw ? t.hideRaw : t.showRaw.replace("{count}", String(presentFields.length))}
              </button>
              {showRaw ? (
                <pre className="raw-list">
                  {presentFields.map((f) => `${f.key} = ${draft[f.key] ?? values[f.key] ?? ""}`).join("\n")}
                </pre>
              ) : null}
            </div>
          ) : null}
          {!writable ? <p className="drop-sub">{t.readonlyNote}</p> : null}
        </div>

        {/* success */}
        <div className="s-success">
          {receipt ? (
            <div className="receipt" data-tool-result data-tool-output>
              <div className="receipt-head">
                <div>
                  <h3>{receipt.name}</h3>
                  <p className="receipt-meta">
                    {receipt.meta} · {t.readBack}
                  </p>
                </div>
                {receipt.verified ? <span className="stamp">{t.verifiedStamp}</span> : null}
                <a
                  className="btn btn--primary receipt-dl"
                  data-tool-primary
                  href={downloadUrl ?? undefined}
                  download={receipt.name}
                  aria-disabled={!downloadUrl}
                  style={downloadUrl ? undefined : { pointerEvents: "none", opacity: 0.55 }}
                >
                  {t.downloadAgain}
                </a>
              </div>
              {!receipt.verified ? (
                <p className="receipt-meta">{t.resultUnverified.replace("{count}", String(receipt.unverified))}</p>
              ) : null}
              <ul className="diff">
                {receipt.rows.map((row) => (
                  <li key={row.key}>
                    <span className="name">{row.label}</span>
                    <span className={row.removed ? "from" : "to"}>{row.removed ? row.from : row.to}</span>
                    <span className="flag" style={row.flag === "kept" ? { color: "var(--muted)" } : undefined}>
                      {row.removed ? (row.flag === "absent" ? t.flagAbsent : t.flagKept) : t.flagKept}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="receipt-meta">{t.receiptClose}</p>
            </div>
          ) : null}
        </div>

        {/* error */}
        <div className="s-error">
          <div className="stage">
            <b>{fileName || t.workingTitle}</b>
          </div>
          <p role="alert" style={{ color: "var(--red)", fontWeight: 600 }}>{errorText}</p>
        </div>
      </div>

      <div
        className="foot"
        data-capability="verified-export"
        data-operation="export"
        data-state={state === "success" ? "success" : state === "error" ? "error" : undefined}
      >
        {state === "arrival" ? <p className="count">{t.nothingUploaded}</p> : null}
        {state === "reading" ? (
          <button type="button" className="btn btn--primary" data-tool-primary data-jtbd-action="rewrite" disabled>
            {t.workingTitle}
          </button>
        ) : null}
        {state === "marked" ? (
          (() => {
            const wc = t.willClear.replace("{n}", String(clearCount)).replace("{m}", String(presentFields.length));
            const m = wc.match(/^(\d+ of \d+)(.*)$/);
            return (
              <>
                <p className="count">
                  {m ? (
                    <>
                      <strong>{m[1]}</strong>
                      {m[2]} {t.afterClear}
                    </>
                  ) : (
                    wc
                  )}
                </p>
                <button
                  type="button"
                  className="btn btn--primary"
                  data-tool-primary
                  data-jtbd-action="rewrite"
                  onClick={() => void save()}
                  aria-busy={busy}
                  aria-disabled={!writable}
                  title={!writable ? t.readOnlySaveBlocked : undefined}
                >
                  {writable
                    ? dirtyCount > 0
                      ? `${t.downloadCompare} (${dirtyCount})`
                      : t.downloadCompare
                    : t.readOnlySaveBlocked}
                </button>
              </>
            );
          })()
        ) : null}
        {state === "success" && receipt ? (
          <>
            <p className="count">
              {receipt.verified
                ? `${t.verifiedStamp} · ${receipt.name} · ${receipt.meta}`
                : t.resultUnverified.replace("{count}", String(receipt.unverified))}
            </p>
            <div data-tool-output className="export-note">
              {receipt.verified
                ? `${t.verifiedStamp}: ${receipt.name} — ${receipt.meta}, ${t.readBack}.`
                : `${receipt.name} — ${receipt.meta}. ${t.resultUnverified.replace("{count}", String(receipt.unverified))}`}
            </div>
            <a
              className="btn btn--primary"
              data-tool-primary
              href={downloadUrl ?? undefined}
              download={receipt.name}
              aria-disabled={!downloadUrl}
              style={downloadUrl ? undefined : { pointerEvents: "none", opacity: 0.55 }}
            >
              {t.downloadCompare}
            </a>
            <button type="button" className="btn btn--quiet" onClick={reset}>
              {t.editAnother}
            </button>
          </>
        ) : null}
        {state === "error" ? (
          <>
            <p className="count">{t.nothingUploaded}</p>
            <button type="button" className="btn btn--primary" data-jtbd-action="retry" onClick={reset}>
              {t.retry}
            </button>
          </>
        ) : null}
      </div>
      </div>
    </section>
  );
}
