"use client";

// The editor: the whole job on the visitor's own device.
//
// One photo goes in (free), the fields it carries are listed by group, the
// visitor changes or clears them, and Save rewrites the whole file in its own
// container and downloads it. Nothing leaves the page: the bytes are read with
// FileReader and written with the engine in lib/metadata, and the saved file is
// read back before the result card says every change landed.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FIELDS,
  FIELD_BY_KEY,
  FIELD_GROUPS,
  type FieldDef,
  type FieldGroupId,
} from "../../lib/metadata/fields";
import { editPhoto, readPhoto, FORMAT_LABEL, type Change, type PhotoFacts } from "../../lib/metadata/engine";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";

type DocStatus = "ready" | "saving" | "saved" | "error";

type Doc = {
  id: string;
  name: string;
  bytes: Uint8Array;
  facts: PhotoFacts;
  values: Record<string, string>;
  draft: Record<string, string>;
  removed: string[];
  status: DocStatus;
  changes: Change[];
  missing: string[];
  out?: Uint8Array;
  error?: string;
};

type ToolProps = {
  t: UiStrings;
  /** The visitor's plan; free unless the page says otherwise. */
  plan?: "free" | "pro" | "studio";
};

const RAW_EXT = /\.(heic|heif|avif|dng|cr2|cr3|nef|arw|raf|orf|rw2|srw|pef)$/i;

function readOnlyByExtension(name: string): boolean {
  return RAW_EXT.test(name);
}

function bytesLabel(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

function downloadName(name: string, facts: PhotoFacts): string {
  const base = name.replace(/\.[^.]+$/, "") || "photo";
  return `${base}.${facts.extension}`;
}

export default function MetadataEditor({ t, plan = "free" }: ToolProps) {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [active, setActive] = useState(0);
  const [filter, setFilter] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [addQuery, setAddQuery] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseGroups, setEraseGroups] = useState<Record<string, boolean>>({
    privacy: true,
    dates: true,
    source: true,
  });
  const [status, setStatus] = useState("");
  const [state, setState] = useState<"empty" | "ready" | "working" | "result" | "error" | "readonly">("empty");
  const [stage, setStage] = useState(-1);
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const urls = useRef<string[]>([]);

  const limit = plan === "studio" ? 200 : plan === "pro" ? 25 : 1;
  const doc = docs[active];
  const readOnly = !!doc && !doc.facts.writable;

  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    },
    [],
  );

  const tick = (ms = 90) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  const changeCount = useMemo(() => {
    if (!doc) return 0;
    let n = doc.removed.length;
    for (const key of Object.keys(doc.draft)) {
      if (doc.removed.includes(key)) continue;
      if ((doc.draft[key] ?? "") !== (doc.values[key] ?? "")) n += 1;
    }
    return n;
  }, [doc]);

  const loadFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      const take = list.slice(0, limit);
      const skipped = list.length - take.length;
      const next: Doc[] = [];
      let failure = "";
      for (const file of take) {
        try {
          const buffer = new Uint8Array(await file.arrayBuffer());
          if (readOnlyByExtension(file.name)) {
            const probe = readPhoto(buffer, file.name);
            next.push({
              id: `${file.name}-${next.length}`,
              name: file.name,
              bytes: buffer,
              facts: { ...probe.facts, writable: false },
              values: probe.values,
              draft: { ...probe.values },
              removed: [],
              status: "ready",
              changes: [],
              missing: [],
            });
            continue;
          }
          const read = readPhoto(buffer, file.name);
          if (["jpeg", "png", "webp", "tiff", "heic", "avif", "raw"].indexOf(read.facts.format) === -1 || !String(read.facts.mime).startsWith("image/")) {
            throw new Error("not a photo");
          }
          next.push({
            id: `${file.name}-${next.length}`,
            name: file.name,
            bytes: buffer,
            facts: read.facts,
            values: read.values,
            draft: { ...read.values },
            removed: [],
            status: "ready",
            changes: [],
            missing: [],
          });
        } catch {
          failure = t.errorNotPhoto;
        }
      }
      if (!next.length) {
        setState("error");
        setStatus(failure || t.errorNotPhoto);
        return;
      }
      setDocs(next);
      setActive(0);
      setAdded([]);
      setFilter("");
      setAddOpen(false);
      setEraseOpen(false);
      setStage(-1);
      setProgress(0);
      const first = next[0];
      if (!first.facts.writable) {
        setState("readonly");
        setStatus(t.readOnlyBody);
      } else {
        setState("ready");
        setStatus(skipped ? formatMessage(t.skippedFiles, { count: skipped }) : "");
      }
    },
    [limit, t],
  );

  const pendingSave = useRef(false);

  useEffect(() => {
    if (doc && pendingSave.current) {
      pendingSave.current = false;
      void save();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  const updateDoc = (patch: Partial<Doc>) => {
    setDocs((prev) => prev.map((d, i) => (i === active ? { ...d, ...patch } : d)));
  };

  const setValue = (key: string, value: string) => {
    if (!doc) return;
    updateDoc({ draft: { ...doc.draft, [key]: value } });
  };

  const toggleRemove = (key: string) => {
    if (!doc) return;
    const has = doc.removed.includes(key);
    updateDoc({ removed: has ? doc.removed.filter((k) => k !== key) : [...doc.removed, key] });
  };

  const undoKey = (key: string) => {
    if (!doc) return;
    updateDoc({
      draft: { ...doc.draft, [key]: doc.values[key] ?? "" },
      removed: doc.removed.filter((k) => k !== key),
    });
  };

  const eraseKeys = useMemo(() => {
    const keys: string[] = [];
    for (const f of FIELDS) {
      const group = f.group === "privacy" && (f.key.startsWith("context.city") || f.key.startsWith("context.country")) ? "source" : f.group;
      if (eraseGroups[group]) keys.push(f.key);
    }
    if (eraseGroups.source) {
      for (const f of FIELDS) {
        if (/software/i.test(f.key) && !keys.includes(f.key)) keys.push(f.key);
      }
    }
    return keys;
  }, [eraseGroups]);

  const applyErase = () => {
    if (!doc) return;
    const present = eraseKeys.filter((k) => (doc.values[k] ?? "") !== "");
    const draft = { ...doc.draft };
    for (const k of present) draft[k] = "";
    updateDoc({ draft, removed: Array.from(new Set([...doc.removed, ...present])) });
    setEraseOpen(false);
    setStatus(formatMessage(t.eraseDone, { count: present.length }));
  };

  const undoErase = () => {
    if (!doc) return;
    updateDoc({ draft: { ...doc.values }, removed: [] });
    setStatus("");
  };

  const save = async () => {
    if (!doc) return;
    if (!doc.facts.writable) {
      setStatus(t.readOnlySaveBlocked);
      return;
    }
    setState("working");
    setStage(0);
    setProgress(6);
    setStatus("");
    await tick();
    setStage(1);
    setProgress(38);
    await tick();
    try {
      const set: Record<string, string> = {};
      for (const key of Object.keys(doc.draft)) {
        if (doc.removed.includes(key)) continue;
        if ((doc.draft[key] ?? "") !== (doc.values[key] ?? "")) set[key] = doc.draft[key];
      }
      setStage(2);
      setProgress(62);
      await tick();
      const result = editPhoto(doc.bytes, set, doc.removed);
      setProgress(92);
      await tick(60);
      const url = URL.createObjectURL(new Blob([result.bytes as unknown as BlobPart], { type: doc.facts.mime }));
      urls.current.push(url);
      const saved: Doc = {
        ...doc,
        status: "saved",
        values: { ...doc.draft },
        removed: [],
        changes: result.changes,
        missing: result.missing,
        out: result.bytes,
        error: undefined,
      };
      setDocs((prev) => prev.map((d, i) => (i === active ? saved : d)));
      setProgress(100);
      setState("result");
      setStatus(
        result.missing.length ? formatMessage(t.resultUnverified, { count: result.missing.length }) : t.resultVerified,
      );
    } catch {
      updateDoc({ status: "error", error: t.errorWrite });
      setState("error");
      setStatus(t.errorWrite);
    }
  };

  const downloadUrl = useMemo(() => {
    if (!doc || !doc.out) return "";
    return URL.createObjectURL(new Blob([doc.out as unknown as BlobPart], { type: doc.facts.mime }));
  }, [doc]);

  useEffect(
    () => () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    },
    [downloadUrl],
  );

  const shown = useMemo(() => {
    if (!doc) return [] as { group: (typeof FIELD_GROUPS)[number]; fields: FieldDef[] }[];
    const q = filter.trim().toLowerCase();
    const visible = FIELDS.filter((f) => {
      const carried = (doc.draft[f.key] ?? "") !== "" || (doc.values[f.key] ?? "") !== "";
      const isNew = added.includes(f.key);
      const dirty = doc.removed.includes(f.key) || (doc.draft[f.key] ?? "") !== (doc.values[f.key] ?? "");
      return carried || isNew || dirty;
    });
    const matched = visible.filter((f) =>
      !q ? true : `${f.label} ${f.tag} ${f.key}`.toLowerCase().includes(q),
    );
    return FIELD_GROUPS.map((group) => ({
      group,
      fields: matched.filter((f) => f.group === group.id),
    })).filter((entry) => entry.fields.length > 0 || !q);
  }, [doc, filter, added]);

  const addable = useMemo(() => {
    if (!doc) return [];
    const q = addQuery.trim().toLowerCase();
    return FIELDS.filter((f) => {
      const present = added.includes(f.key) || (doc.values[f.key] ?? "") !== "";
      if (present) return false;
      if (!q) return true;
      return `${f.label} ${f.tag} ${f.key}`.toLowerCase().includes(q);
    });
  }, [doc, addQuery, added]);

  const countText = formatMessage(changeCount === 1 ? t.changesCount : t.changesCountPlural, {
    count: changeCount,
  });
  const primaryLabel = readOnly
    ? t.readOnlySaveBlocked
    : changeCount === 0
      ? t.savePhoto
      : changeCount === 1
        ? formatMessage(t.saveChanges, { count: 1 })
        : formatMessage(t.saveChangesPlural, { count: changeCount });

  const onDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (event.dataTransfer?.files?.length) void loadFiles(event.dataTransfer.files);
  };

  return (
    <div
      className="tool"
      id="photo-editor"
      data-tool="photo-metadata-editor"
      data-capability="photo-metadata-editor"
      data-operation="edit"
      data-state={state}
      data-readonly={readOnly ? "true" : undefined}
    >
      {doc ? (
        <div className="tool-top">
          <h2 className="tool-title">{doc.name}</h2>

          <span className="tool-local">{t.localNote}</span>
        </div>
      ) : (
        <p className="tool-local tool-local--top">{t.localNote}</p>
      )}

      <p className="tool-status" data-tool-status role="status" aria-live="polite">
        {status}
      </p>

      {!doc ? (
        <label
          className={`dropzone${dragOver ? " is-over" : ""}`}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <input
            ref={inputRef}
            className="dz-input"
            type="file"
            id="photo"
            name="photo"
            data-tool-input="photo"
            accept="image/*,.heic,.heif,.avif,.tif,.tiff,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2"
            onChange={(e) => {
              if (e.target.files) void loadFiles(e.target.files);
            }}
          />
          <span className="dz-mark" aria-hidden="true">
            +
          </span>
          <span className="dropzone-title">{dragOver ? t.dropActive : t.chooseTitle}</span>
          <span className="dropzone-sub">{t.chooseHint}</span>
          <span className="dz-button">{t.chooseButton}</span>
          <span className="dz-formats">
            <span className="chip chip--write">{t.formatsWrite}</span>
            <span className="chip chip--read">{t.formatsRead}</span>
          </span>
        </label>
      ) : null}

      {!doc ? (
        <div className="tool-footer">
          <p className="tool-count">{t.saveEmptyHint}</p>
          <button
            type="button"
            className="btn btn--primary btn--save"
            data-jtbd-action="save"
            aria-disabled="true"
            onClick={() => {
              pendingSave.current = true;
              inputRef.current?.click();
            }}
          >
            {t.saveNeedsPhoto}
          </button>
        </div>
      ) : null}

      {doc ? (
        <>
          <div className="facts" data-tool-facts>
            <span className="fact">
              <span className="fact-k">{t.factFormat}</span>
              <b>{FORMAT_LABEL[doc.facts.format] ?? doc.facts.format}</b>
              <span className="fact-dim">{doc.facts.mime}</span>
            </span>
            <span className="fact">
              <span className="fact-k">{t.factDimensions}</span>
              <b>{formatMessage(t.factSize, { width: doc.facts.width, height: doc.facts.height })}</b>
            </span>
            <span className="fact">
              <span className="fact-k">{t.factFileSize}</span>
              <b>{bytesLabel(doc.facts.bytes)}</b>
            </span>
            <span className="fact fact-file">
              <span className="fact-k">{t.factFile}</span>
              <b>{doc.name}</b>
            </span>
            {readOnly ? (
              <span className="fact fact-dim">
                <b>{t.factReadOnly}</b>
              </span>
            ) : null}
          </div>

          {docs.length > 1 ? (
            <div className="queue" role="list">
              {docs.map((d, i) => (
                <button
                  key={d.id}
                  type="button"
                  role="listitem"
                  className={`queue-item${i === active ? " is-active" : ""}`}
                  onClick={() => setActive(i)}
                >
                  {d.name}
                </button>
              ))}
            </div>
          ) : null}

          <div className="tool-actions">
            <button type="button" className="btn btn--outline" onClick={() => setEraseOpen((v) => !v)} aria-expanded={eraseOpen}>
              {t.eraseAction}
            </button>
            <span className="tool-count">{countText}</span>
            {changeCount > 0 ? (
              <button type="button" className="btn btn--quiet" onClick={undoErase}>
                {t.undoErase}
              </button>
            ) : null}
          </div>

          {eraseOpen ? (
            <div className="erase-panel" role="group" aria-label={t.eraseTitle}>
              <h3>{t.eraseTitle}</h3>
              <p>{t.eraseBody}</p>
              <div className="erase-groups">
                {[
                  { id: "privacy", label: t.eraseGroupLocation },
                  { id: "privacy:device", label: t.eraseGroupDevice },
                  { id: "dates", label: t.eraseGroupTime },
                  { id: "source", label: t.eraseGroupSource },
                ].map((group) => (
                  <label key={group.id} className="check">
                    <input
                      type="checkbox"
                      checked={!!eraseGroups[group.id === "privacy:device" ? "privacy" : group.id]}
                      onChange={(e) =>
                        setEraseGroups((prev) => ({
                          ...prev,
                          [group.id === "privacy:device" ? "privacy" : group.id]: e.target.checked,
                        }))
                      }
                    />
                    <span>{group.label}</span>
                  </label>
                ))}
              </div>
              <div className="erase-actions">
                <button type="button" className="btn btn--primary" onClick={applyErase}>
                  {formatMessage(t.eraseConfirm, { count: eraseKeys.filter((k) => (doc.values[k] ?? "") !== "").length })}
                </button>
                <button type="button" className="btn btn--quiet" onClick={() => setEraseOpen(false)}>
                  {t.eraseCancel}
                </button>
              </div>
            </div>
          ) : null}

          <div className="field-tools">
            <label className="filter">
              <span>{t.filterLabel}</span>
              <input
                type="search"
                value={filter}
                placeholder={t.filterPlaceholder}
                onChange={(e) => setFilter(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => setAddOpen((v) => !v)}
              aria-expanded={addOpen}
            >
              {t.addField}
            </button>
          </div>

          {addOpen ? (
            <div className="add-field" role="group" aria-label={t.addFieldTitle}>
              <label className="filter">
                <span>{t.addFieldSearch}</span>
                <input
                  type="search"
                  value={addQuery}
                  autoFocus
                  placeholder={t.filterPlaceholder}
                  onChange={(e) => setAddQuery(e.target.value)}
                />
              </label>
              <div className="add-list">
                {addable.length === 0 ? <p className="field-hint">{t.addFieldEmpty}</p> : null}
                {addable.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className="add-option"
                    onClick={() => {
                      setAdded((prev) => [...prev, f.key]);
                      setAddOpen(false);
                      setAddQuery("");
                      if (doc) updateDoc({ draft: { ...doc.draft, [f.key]: doc.draft[f.key] ?? "" } });
                    }}
                  >
                    <span>{f.label}</span>
                    <span className="field-tag">{f.tag}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="ledger" role="region" aria-label={t.fieldsTitle}>
            {shown.length === 0 ? (
              <div className="field-empty">
                <p>{filter ? t.filterEmpty : t.fieldsEmpty}</p>
                <button type="button" className="btn btn--outline" onClick={() => setAddOpen(true)}>
                  {t.addField}
                </button>
              </div>
            ) : null}
            {shown.map(({ group, fields }) => (
              <section className="field-group" data-field-group={group.id} key={group.id}>
                <header className="field-head">
                  <h3>{group.title}</h3>
                  <span>{group.hint}</span>
                </header>
                {fields.map((f) => {
                  const changed =
                    doc.removed.includes(f.key) || (doc.draft[f.key] ?? "") !== (doc.values[f.key] ?? "");
                  const original = doc.values[f.key] ?? "";
                  return (
                    <div className="field-row" data-field-row={f.key} data-changed={changed ? "true" : undefined} key={f.key}>
                      <input
                        type="checkbox"
                        className="field-remove"
                        aria-label={`${t.removeField}: ${f.label}`}
                        checked={doc.removed.includes(f.key)}
                        disabled={readOnly}
                        onChange={() => toggleRemove(f.key)}
                      />
                      <label className="field-name" htmlFor={`f-${f.key}`}>
                        <span>{f.label}</span>
                        <span className="field-tag">{f.tag}</span>
                      </label>
                      <input
                        id={`f-${f.key}`}
                        className="field-input"
                        type="text"
                        value={doc.removed.includes(f.key) ? "" : (doc.draft[f.key] ?? "")}
                        readOnly={readOnly}
                        placeholder={original ? "" : t.unchanged}
                        onChange={(e) => setValue(f.key, e.target.value)}
                      />
                      {changed ? (
                        <button
                          type="button"
                          className="field-undo"
                          onClick={() => undoKey(f.key)}
                          aria-label={`${t.undoOne}: ${f.label}`}
                        >
                          ↺
                        </button>
                      ) : null}
                    </div>
                  );
                })}
                {fields.length === 0 ? <p className="field-hint">{t.groupEmpty}</p> : null}
              </section>
            ))}
          </div>

          {state === "working" ? (
            <div className="stages" data-tool-working>
              <h3>{t.workingTitle}</h3>
              <div className="stage-list">
                {[t.stageRead, t.stageWrite, t.stageVerify].map((label, i) => (
                  <span key={label} className={`stage${i < stage ? " is-done" : ""}${i === stage ? " is-now" : ""}`}>
                    {label}
                  </span>
                ))}
              </div>
              <div
                className="bar"
                role="progressbar"
                aria-label={t.progressLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <span style={{ width: `${progress}%` }} />
              </div>
              <p className="field-hint">{t.workingNote}</p>
            </div>
          ) : null}

          <div className="tool-footer">
            <button
              type="button"
              className="btn btn--primary btn--save"
              data-jtbd-action="save"
              aria-disabled={readOnly ? "true" : undefined}
              onClick={() => void save()}
            >
              {primaryLabel}
            </button>
          </div>

          {state === "result" && doc.out ? (
            <div className="result" data-tool-result data-tool-output>
              <div className="result-head">
                <h3>{formatMessage(t.resultTitle, { name: downloadName(doc.name, doc.facts) })}</h3>
                <p>
                  {formatMessage(t.resultMeta, {
                    format: FORMAT_LABEL[doc.facts.format] ?? doc.facts.format,
                    size: doc.out.length,
                    count: doc.changes.length,
                  })}
                </p>
              </div>
              {doc.changes.length ? (
                <ul className="diff">
                  {doc.changes.map((c) => (
                    <li key={c.key}>
                      <span className="diff-label">{c.label}</span>
                      <span className="diff-old">{c.from || t.emptyValue}</span>
                      <span aria-hidden="true">→</span>
                      <span className="diff-new">{c.to || t.emptyValue}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="field-hint">{t.noChanges}</p>
              )}
              <p className="result-note">{t.resultNote}</p>
              <div className="result-actions">
                <a className="btn btn--primary" href={downloadUrl} download={downloadName(doc.name, doc.facts)}>
                  {t.download}
                </a>
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => {
                    setDocs([]);
                    setActive(0);
                    setState("empty");
                    setStatus("");
                    setStage(-1);
                    setProgress(0);
                    inputRef.current?.focus();
                  }}
                >
                  {t.another}
                </button>
              </div>
            </div>
          ) : null}

          {state === "error" ? (
            <div className="tool-error" role="alert">
              <p>{doc.error || status || t.errorRead}</p>
              <button type="button" className="btn btn--outline" onClick={() => inputRef.current?.click()}>
                {t.retry}
              </button>
            </div>
          ) : null}

          {state === "readonly" ? (
            <div className="tool-readonly" role="note">
              <h3>{t.readOnlyTitle}</h3>
              <p>{t.readOnlyBody}</p>
              <button type="button" className="btn btn--outline" onClick={() => inputRef.current?.click()}>
                {t.readOnlyAction}
              </button>
            </div>
          ) : null}

          <input
            ref={inputRef}
            className="dz-input"
            type="file"
            id="photo"
            name="photo"
            data-tool-input="photo"
            accept="image/*,.heic,.heif,.avif,.tif,.tiff,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2"
            onChange={(e) => {
              if (e.target.files) void loadFiles(e.target.files);
            }}
          />
        </>
      ) : null}
    </div>
  );
}

export { FIELD_BY_KEY };
