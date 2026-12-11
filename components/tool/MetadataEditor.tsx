"use client";

import { loadPresets, removePreset, upsertPreset, type Preset } from "../../lib/metadata/presets";
import { PLAN_TIERS, planById } from "../../lib/plans";

const PRESET_CAP: Record<string, number> = { free: 0, pro: 10, studio: 50 };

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
  fieldAdvisory,
  type FieldDef,
  type FieldGroupId,
} from "../../lib/metadata/fields";
import { editPhoto, readPhoto, FORMAT_LABEL, type Change, type PhotoFacts } from "../../lib/metadata/engine";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { trackEvent, trackExport } from "../native/site-events.ts";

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
  /** The object URL the saved file downloads from, once this file is saved. */
  outUrl?: string;
  /** A preview of the original file, so a read-only format can still be downloaded. */
  preview?: string;
  /** The state this save started from, kept for the before/after report. */
  saved?: { values: Record<string, string>; removed: string[] };
  error?: string;
};

type ToolProps = {
  t: UiStrings;
  /** The visitor's plan; free unless the page says otherwise. */
  plan?: "free" | "pro" | "studio";
  /** editor: the home editor; remove: preset for stripping fields (privacy,
      dates and source switches already on); viewer: the same editor reached
      from the EXIF viewer page. */
  variant?: "editor" | "remove" | "viewer";
  /** The homepage frame records start and result from this state. */
  onFrameState?: (state: string, reason?: string) => void;
};

const RAW_EXT = /\.(heic|heif|avif|dng|cr2|cr3|nef|arw|raf|orf|rw2|srw|pef)$/i;

function readOnlyByExtension(name: string): boolean {
  return RAW_EXT.test(name);
}

function bytesLabel(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} bytes`;
}

function downloadName(name: string, facts: PhotoFacts): string {
  const base = name.replace(/\.[^.]+$/, "") || "photo";
  return `${base}.${facts.extension}`;
}

export default function MetadataEditor({ t, plan = "free", variant = "editor", onFrameState }: ToolProps) {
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
  const [gate, setGate] = useState<null | "batch" | "presets" | "report">(null);
  const paywallSeen = useRef(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [presetNote, setPresetNote] = useState("");
  const [presets, setPresets] = useState<Preset[]>([]);
  useEffect(() => {
    setPresets(loadPresets());
  }, []);
  // The free tier stops at files_per_batch. Past that, the editor shows the
  // plans and a checkout link. Prices come from the plan contract, not copy.
  const [preview] = useState<null | "pro" | "studio">(null);
  const [reportLinks, setReportLinks] = useState<
    null | { csv?: string; json?: string; name: string; nameJson: string; files: number }
  >(null);
  const [batchSummary, setBatchSummary] = useState<
    null | { files: number; saved: number; failed: number }
  >(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const urls = useRef<string[]>([]);

  // The plan the editor runs at. Until the owner connects sign-in and the
  // plans go on sale, a visitor may preview a paid tier's allowances — the
  // photo work is on their own device either way — and the page's own plan
  // governs once an account is in play.
  const tier = PLAN_TIERS.find((item) => item.id === (preview ?? plan)) ?? PLAN_TIERS[0];
  const proPlan = PLAN_TIERS.find((item) => item.id === "pro") ?? PLAN_TIERS[1];
  const studioPlan = PLAN_TIERS.find((item) => item.id === "studio") ?? PLAN_TIERS[2];
  const limit = tier.batch;
  const presetCap = PRESET_CAP[tier.id] ?? 0;
  const reportFormats = tier.reports;
  const tierName = String(tier.name ?? tier.id);
  const doc = docs[active];
  const readOnly = !!doc && !doc.facts.writable;
  const ro = readOnly;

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
    async (files: FileList | File[], append = false) => {
      const list = Array.from(files);
      if (!list.length) return;
      // A viewer read is both the start and the result. Tell the frame the run
      // has started before the fields land, so the kit records a start and then
      // a result rather than a result with no open run. The remover's start is
      // the first readable photo, reported once that read succeeds below.
      if (variant === "viewer") onFrameState?.("working");
      setState("working");
      setStage(0);
      setProgress(0);
      const room = Math.max(0, limit - (append ? docs.length : 0));
      const take = list.slice(0, room);
      const skipped = list.length - take.length;
      const next: Doc[] = [];
      let failure = "";
      const previewFor = (file: File, buffer: Uint8Array): string | undefined => {
        if (variant !== "viewer" && variant !== "remove") return undefined;
        const url = URL.createObjectURL(new Blob([buffer as unknown as BlobPart], { type: file.type || "application/octet-stream" }));
        urls.current.push(url);
        return url;
      };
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
              preview: previewFor(file, buffer),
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
            preview: previewFor(file, buffer),
          });
        } catch {
          failure = t.errorNotPhoto;
        }
      }
      if (skipped > 0) {
        setGate("batch");
        onFrameState?.("paywall", "files_per_batch");
        if (!paywallSeen.current) {
          paywallSeen.current = true;
          trackEvent("paywall_shown", { reason: "files_per_batch", files: list.length, limit });
        }
      }
      if (!next.length) {
        if (!skipped) {
          setState("error");
          setStatus(failure || t.errorNotPhoto);
          const reason = failure ? "unsupported" : "corrupt";
          // Home records the failure itself. The remover's frame is the kit's
          // record of /remove-metadata/, so a failed first photo opens and closes
          // that run with a short reason. The how-to guide keeps its frame idle.
          if (variant === "remove") {
            onFrameState?.("working");
            window.setTimeout(() => onFrameState?.("error", reason), 50);
          } else {
            trackEvent("task_error", { reason });
          }
        }
        return;
      }
      // The first readable photo is the remover's start. Other pages still
      // record task_start themselves; the remover's frame does it once.
      if (variant === "remove") onFrameState?.("working");
      else trackEvent("task_start", { files: next.length });
      setDocs((prev) => (append ? [...prev, ...next] : next));
      if (!append) {
        setActive(0);
        setAdded([]);
        setFilter("");
        setAddOpen(false);
        setEraseOpen(false);
      }
      setStage(-1);
      setProgress(0);
      setBatchSummary(null);
      const first = append ? docs[active] ?? next[0] : next[0];
      setState(first.facts.writable ? "ready" : "readonly");
      setStatus(skipped > 0 ? `${skipped} more photo${skipped === 1 ? "" : "s"} ${tierName === "Free" ? "were" : "were"} skipped — the ${tierName} plan takes ${limit} file${limit === 1 ? "" : "s"} in one batch.` : "");
    },
    [active, docs, limit, t],
  );

  const pendingSave = useRef(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  // A visitor's file picker (or a test driver) can set files on the input
  // before React has attached its change listener. On mount, pick up whatever
  // is already in the input so the photo still loads.
  useEffect(() => {
    const el = inputRef.current;
    if (el?.files?.length) void loadFiles(el.files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (doc && pendingSave.current) {
      pendingSave.current = false;
      void save();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  // A saved photo puts its receipt, its download and its diff below the fold on
  // a desktop screen: bring the result to the visitor who just pressed Save.
  useEffect(() => {
    if (state !== "result") return;
    const el = resultRef.current;
    if (!el) return;
    const frame = window.requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [state]);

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

  // Clear one group in one step: the same tick-to-clear logic the global
  // erase uses, but only for the group whose header carries the button.
  const clearGroup = (group: (typeof FIELD_GROUPS)[number]) => {
    if (!doc || readOnly) return;
    const present = FIELDS.filter((f) => f.group === group.id && (doc.values[f.key] ?? "") !== "").map(
      (f) => f.key,
    );
    const draft = { ...doc.draft };
    for (const k of present) draft[k] = "";
    updateDoc({ draft, removed: Array.from(new Set([...doc.removed, ...present])) });
    setStatus(formatMessage(t.eraseDone, { count: present.length }));
  };

  // Clear every populated field in one step (the tool spec's data-remove-all):
  // the group-clear logic applied to all groups at once.
  const removeAll = () => {
    if (!doc || readOnly) return;
    const present = FIELDS.filter((f) => (doc.values[f.key] ?? "") !== "").map((f) => f.key);
    const draft = { ...doc.draft };
    for (const k of present) draft[k] = "";
    updateDoc({ draft, removed: Array.from(new Set([...doc.removed, ...present])) });
    setStatus(formatMessage(t.eraseDone, { count: present.length }));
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
      // Which of the erase switches owns this field: dates stand on their own
      // (they are what most visitors clear first), the software tag travels
      // with provenance, everything else follows the field's own group.
      const kind = /date|time/i.test(f.key)
        ? "dates"
        : /software/i.test(f.key) || f.group === "source"
          ? "source"
          : f.group;
      if (eraseGroups[kind]) keys.push(f.key);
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

  const collectSetup = (base: Doc) => {
    const values: Record<string, string> = {};
    for (const key of Object.keys(base.draft)) {
      if (base.removed.includes(key)) continue;
      if ((base.draft[key] ?? "") !== (base.values[key] ?? "")) values[key] = base.draft[key];
    }
    return { values, removed: [...base.removed] };
  };

  const commit = (base: Doc): Doc => {
    const setup = collectSetup(base);
    const result = editPhoto(base.bytes, setup.values, base.removed);
    const url = URL.createObjectURL(new Blob([result.bytes as unknown as BlobPart], { type: base.facts.mime }));
    urls.current.push(url);
    return {
      ...base,
      status: "saved",
      saved: { values: { ...base.values }, removed: [...base.removed] },
      values: { ...base.draft },
      removed: [],
      changes: result.changes,
      missing: result.missing,
      out: result.bytes,
      outUrl: url,
      error: undefined,
    };
  };

  const rangeWarnings = useMemo(() => {
    if (!doc) return [] as { key: string; warning: string; suggestion: string }[];
    const out: { key: string; warning: string; suggestion: string }[] = [];
    for (const key of Object.keys(doc.draft)) {
      if (doc.removed.includes(key)) continue;
      const note = fieldAdvisory(key, doc.draft[key] ?? "");
      if (note) out.push({ key, ...note });
    }
    return out;
  }, [doc]);

  const save = async () => {
    if (!doc) return;
    if (!doc.facts.writable) {
      setStatus(t.readOnlySaveBlocked);
      return;
    }
    setState("working");
    setStage(1);
    setProgress(38);
    setStatus("");
    // The remover's start was already recorded when the photo was given. Home and
    // the guide record this save as their own run.
    if (variant !== "remove") trackEvent("task_start", { files: 1 });
    try {
      setStage(2);
      setProgress(62);
      const saved = commit(doc);
      setProgress(100);
      setDocs((prev) => prev.map((d, i) => (i === active ? saved : d)));
      // Stay on working for a frame so the kit records the start before the result.
      await new Promise((resolve) => window.setTimeout(resolve, 50));
      setState("result");
      setStatus(
        saved.missing.length ? formatMessage(t.resultUnverified, { count: saved.missing.length }) : t.resultVerified,
      );
      if (variant === "remove") onFrameState?.("success");
      else trackEvent("task_complete", { format: saved.facts.format, changes: saved.changes.length });
    } catch {
      updateDoc({ status: "error", error: t.errorWrite });
      setState("error");
      setStatus(t.errorWrite);
      if (variant === "remove") onFrameState?.("error", "write_failed");
      else trackEvent("task_error", { reason: "write" });
    }
  };

  // One setup, every file in the batch. A file that cannot be written is marked
  // and the batch carries on with the rest.
  const runBatch = async () => {
    if (!docs.length) return;
    if (docs.length === 1) {
      await save();
      return;
    }
    const batchLimit = planById(plan)?.batch ?? 1;
    if (docs.length > batchLimit) {
      setGate("batch");
      onFrameState?.("paywall", "files_per_batch");
      if (!paywallSeen.current) {
        paywallSeen.current = true;
        trackEvent("paywall_shown", { reason: "files_per_batch", files: docs.length, limit: batchLimit });
      }
      setStatus(
        `This plan saves ${batchLimit} photo${batchLimit === 1 ? "" : "s"} at a time. The first ${batchLimit} stay open; the rest wait until a plan that allows them.`,
      );
      return;
    }
    setState("working");
    setStage(1);
    setProgress(6);
    setStatus("");
    setBatchSummary(null);
    if (variant === "remove") onFrameState?.("working");
    else trackEvent("task_start", { files: docs.length });
    const setup = collectSetup(docs[active] ?? docs[0]);
    const working: Doc[] = docs.map((item) => ({ ...item, status: "ready" as Doc["status"] }));
    let done = 0;
    let failed = 0;
    for (let i = 0; i < working.length; i += 1) {
      const base: Doc = {
        ...working[i],
        draft: { ...working[i].draft, ...setup.values },
        removed: Array.from(new Set([...working[i].removed, ...setup.removed])),
      };
      if (!base.facts.writable) {
        working[i] = { ...base, status: "error", error: t.readOnlySaveBlocked };
        failed += 1;
      } else {
        try {
          working[i] = commit(base);
          done += 1;
        } catch {
          working[i] = { ...base, status: "error", error: t.errorWrite };
          failed += 1;
        }
      }
      setDocs(working.map((item) => ({ ...item })));
      setActive(i);
      setProgress(Math.round(((i + 1) / working.length) * 100));
      setStage(i + 1 < working.length ? 2 : 3);
    }
    setBatchSummary({ files: working.length, saved: done, failed });
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const allFailed = failed === working.length;
    setState(allFailed ? "error" : "result");
    setStatus(`${done} of ${working.length} photos saved${failed ? `, ${failed} could not be` : ""}.`);
    if (variant === "remove") onFrameState?.(allFailed ? "error" : "success", allFailed ? "write_failed" : undefined);
    else if (allFailed) trackEvent("task_error", { reason: "write", files: working.length });
    else trackEvent("task_complete", { files: working.length, saved: done, failed });
  };

  // The before/after report, from what each save actually changed.
  const reportRows = useMemo(() => {
    const finished = docs.filter((item) => item.status === "saved" && item.saved);
    return finished.map((item) => {
      // Before = the fields as they were read from the file when it arrived;
      // after = what the saved copy actually carries. The saved snapshot is the
      // written file, so comparing it with itself reported nothing.
      const before = item.saved?.values ?? {};
      const cleared = item.saved?.removed ?? [];
      const written = item.values;
      const rows: { field: string; before: string; after: string }[] = [];
      for (const field of FIELDS) {
        const from = before[field.key] ?? "";
        const to = cleared.indexOf(field.key) >= 0 ? "" : (written[field.key] ?? "");
        if (from === to) continue;
        rows.push({ field: field.key, before: from, after: to });
      }
      return { name: item.name, rows };
    });
  }, [docs]);

  useEffect(() => {
    if (!reportRows.length) {
      setReportLinks(null);
      return;
    }
    const cell = (value: string) => `"${String(value).replace(/"/g, '""')}"`;
    const lines = ["file,field,before,after"];
    for (const item of reportRows) {
      for (const row of item.rows) {
        const label = FIELD_BY_KEY[row.field]?.label ?? row.field;
        lines.push(
          [cell(item.name), cell(label), cell(row.before || "(empty)"), cell(row.after || "(empty)")].join(","),
        );
      }
    }
    const csv = `${lines.join("\r\n")}\r\n`;
    const json = JSON.stringify(
      {
        tool: "metadata-editor",
        generated_at: new Date().toISOString(),
        files: reportRows.map((item) => ({
          file: item.name,
          changes: item.rows.map((row) => ({
            field: FIELD_BY_KEY[row.field]?.label ?? row.field,
            before: row.before || null,
            after: row.after || null,
          })),
        })),
      },
      null,
      2,
    );
    const csvUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const jsonUrl = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    setReportLinks({
      csv: csvUrl,
      json: jsonUrl,
      name: `metadata-report-${reportRows.length}-photos.csv`,
      nameJson: `metadata-report-${reportRows.length}-photos.json`,
      files: reportRows.length,
    });
    return () => {
      URL.revokeObjectURL(csvUrl);
      URL.revokeObjectURL(jsonUrl);
    };
  }, [reportRows]);

  const openPresets = () => {
    if (presetCap === 0) {
      setGate("presets");
      return;
    }
    setPresetsOpen((open) => !open);
  };

  const applyPreset = (preset: Preset, all: boolean) => {
    setDocs((prev) =>
      prev.map((item, index) => {
        if (!all && index !== active) return item;
        const draft = { ...item.draft };
        for (const key of preset.removed) draft[key] = "";
        for (const key of Object.keys(preset.values)) draft[key] = preset.values[key];
        return { ...item, draft, removed: Array.from(new Set([...item.removed, ...preset.removed])) };
      }),
    );
    setPresetNote(`Preset “${preset.name}” applied to ${all ? docs.length : 1} photo${all && docs.length > 1 ? "s" : ""}.`);
  };

  const savePreset = () => {
    const setup = doc ? collectSetup(doc) : { values: {}, removed: [] as string[] };
    const result = upsertPreset(presets, presetName, setup.removed, setup.values, presetCap);
    if (result.error === "empty") {
      setPresetNote("Give the preset a name first.");
      return;
    }
    if (result.error === "cap") {
      setPresetNote(`The ${tierName} plan keeps ${presetCap} presets; delete one to save another.`);
      return;
    }
    setPresets(result.presets);
    setPresetName("");
    setPresetNote("Preset saved on this device.");
  };

  const deletePreset = (id: string) => {
    setPresets(removePreset(presets, id));
    setPresetNote("Preset deleted.");
  };

  const resetDocs = () => {
    setDocs((prev) => prev.slice(0, 1));
    setActive(0);
    setBatchSummary(null);
    setStatus("");
  };

  // Count one completed edit download at the Worker (a number only — the
  // photo and its fields stay in the browser), for the pricing page's real
  // weekly-results figure.
  // The kit records every <a download> click as an export, on every page. The
  // remover's clean file is a button instead, so only /remove-metadata/ marks
  // that click as the export step. Home and the viewer still record it here.
  const removerExport =
    variant === "remove" &&
    typeof window !== "undefined" &&
    window.location.pathname.replace(/\/$/, "") === "/remove-metadata";

  const saveBlob = (href: string, name: string) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const countDownload = () => {
    if (!removerExport) trackExport("download");
    try {
      void fetch("/api/usage/result", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ n: 1 }),
        keepalive: true,
      });
    } catch {
      // The download itself never depends on the counter.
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
  const primaryLabel = ro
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

  // The state the plan's acceptance samples wait for: a photo that has been
  // read is "marked", a completed save settles at "success" (a failed save at
  // "error") and stays there — the run has ended and the visitor can see it.
  const sampleState =
    state === "result" ? "success" : state === "ready" || state === "readonly" ? "marked" : state;
  const surfaceState = state === "result" ? "success" : state === "ready" || state === "readonly" ? "marked" : state;
  // The measurement kit records tool_start and tool_result from the frame that
  // wraps this editor. Report the visitor-facing state, not the sample alias.
  // A viewer read is the result: "ready" means the fields are on screen, so the
  // frame goes working then success. "result" is a later download, not a second
  // result. An error carries a reason code. Nothing fires while the frame is idle.
  const frameStateRef = useRef<string>("");
  useEffect(() => {
    if (!onFrameState) return;
    let next = "";
    let reason: string | undefined;
    if (state === "working") next = "working";
    else if (state === "error") {
      next = "error";
      reason = "read_failed";
    } else if (variant === "viewer" && (state === "ready" || state === "readonly")) {
      // The read started in loadFiles. This is the result the kit records.
      next = "success";
    } else if (variant === "remove") {
      // The remover's start and result are reported in loadFiles and save, once
      // each. Mapping "result" here would close the same run a second time.
      next = "";
    } else if (variant !== "viewer" && (state === "result" || state === "ready" || state === "readonly")) next = state === "readonly" ? "ready" : state;
    if (!next || next === frameStateRef.current) return;
    frameStateRef.current = next;
    onFrameState(next, reason);
  }, [state, variant, onFrameState]);

  const openSample = async (file: string) => {
    setState("working");
    setStage(0);
    setProgress(0);
    try {
      const res = await fetch(`/samples/${file}`);
      if (!res.ok) throw new Error("sample");
      const blob = await res.blob();
      await loadFiles([new File([blob], file, { type: blob.type || "image/png" })]);
    } catch {
      setStatus(t.errorNotPhoto);
    }
  };

  // Arriving through an anchor link (/#editor from other pages): put the
  // visitor's hand on the choose-file control and light the drop zone. A
  // browser refuses a programmatically opened file picker without a click,
  // so focus plus a highlighted border is the graceful fallback.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.location.hash.includes("editor")) return;
    const label = document.querySelector<HTMLElement>("#photo-editor .dropzone");
    label?.classList.add("is-arrived");
    const clear = window.setTimeout(() => label?.classList.remove("is-arrived"), 6000);
    label?.focus();
    return () => {
      window.clearTimeout(clear);
      label?.classList.remove("is-arrived");
    };
  }, []);

  return (
    <div
      className="tool"
      data-tool="photo-metadata-editor"
      data-capability="photo-metadata-editor"
      data-state={sampleState}
      data-error={state === "error" ? "write" : undefined}
      data-tool-output={state === "result" ? "" : undefined}
      data-instrument
      data-operation="edit"
      data-readonly={ro ? "true" : undefined}
    >
      {/* One card, three jobs: read what the photo carries, rewrite what the
          visitor chooses, and verify the file that comes back. The regions
          carry the tool ids the plan lists; none of them draws a box. */}
      <div className="tool-cap" data-operation="tool-spec" data-state={surfaceState} data-tool="photo-metadata-read" data-capability="photo-metadata-read">
      <div className="tool-cap" data-operation="tool-spec" data-state={surfaceState} data-tool="photo-metadata-rewrite" data-capability="photo-metadata-rewrite">
      <div className="tool-cap" data-operation="tool-spec" data-state={surfaceState} data-tool="photo-metadata-verify" data-capability="photo-metadata-verify">
      {doc ? (
        <div className="tool-top">
          <h2 className="tool-title">{doc.name}</h2>
        </div>
      ) : null}

      <p className="tool-status" data-tool-status role="status" aria-live="polite">
        {status}
      </p>

      {!doc ? (
        <label
          className={`dropzone${dragOver ? " is-over" : ""}`}
          tabIndex={-1}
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
            multiple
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

      {/* The samples stay on the page in every state. After a photo has been
          read, edited or saved the visitor can still open one, and it replaces
          the photo in the editor with the same fresh before/after state. */}
      <div className="samples" data-samples>
          <p className="samples-title">
              Or open a sample photo
            </p>
          <p className="tool-local">{t.localNote}</p>
          <div className="samples-row">
            {[
              { file: "phone-snapshot.jpg", title: "Try the sample photo" },
              { file: "dog-portrait.jpg", title: "Desk, daylight", quiet: true },
              { file: "listing-camera.jpg", title: "Flatbed scan", quiet: true },
            ].map((sample) => (
              <button
                key={sample.file}
                type="button"
                className={sample.quiet ? "chip chip--sample chip--quiet" : "chip chip--sample"}
                data-shipsite-example={sample.file}
                onClick={async () => {
                  setState("working");
                  setStage(0);
                  setProgress(0);
                  try {
                    const res = await fetch(`/samples/${sample.file}`);
                    if (!res.ok) throw new Error("sample");
                    const blob = await res.blob();
                    await loadFiles([new File([blob], sample.file, { type: blob.type || "image/jpeg" })]);
                  } catch {
                    setStatus(t.errorNotPhoto);
                  }
                }}
              >
                {sample.title}
              </button>
            ))}
          </div>
          <p className="samples-credit" data-shipsite-example-credit>
            The sample photos are CC0 (public domain).
          </p>
      </div>

      {!doc ? (
        <div className="tool-footer tool-footer--flat">
          <button
            type="button"
            className="btn btn--primary btn--save"
            data-tool-primary
            data-jtbd-action="save"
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
        <div className="tool-doc" {...(state === "result" ? {} : { "data-tool-output": "", ...(state === "error" ? { "data-state": "error" } : {}) })}>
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
              <span className="fact-dim">{formatMessage(t.factBytes, { size: doc.facts.bytes })}</span>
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
            {variant === "viewer" && doc.preview ? (
              <a
                className="btn btn--primary"
                href={doc.preview}
                download={doc.name}
                onClick={countDownload}
              >
                {t.download}
              </a>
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
            {changeCount > 0 ? (
              <span className="tool-count tool-count--pending">
                {formatMessage(changeCount === 1 ? t.clearPending : t.clearPendingPlural, { count: changeCount })}
              </span>
            ) : null}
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

          <div className="tool-body">
          <div className="tool-main">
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
              data-add-field
              onClick={() => setAddOpen((v) => !v)}
              aria-expanded={addOpen}
            >
              {t.addField}
            </button>
          </div>

          {addOpen ? (
            <div className="add-field" role="group" aria-label={t.addFieldTitle} id="add-field-picker">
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
                  <div key={f.key} className="add-option add-option--row">
                    <span className="add-option-name">{f.label}</span>
                    <span className="field-tag">{f.tag}</span>
                    <input
                      type="text"
                      data-field-value={f.sample ?? f.label}
                      value={doc?.draft[f.key] ?? ""}
                      placeholder={t.addFieldSearch}
                      onChange={(e) => {
                        setAdded((prev) => (prev.includes(f.key) ? prev : [...prev, f.key]));
                        if (doc) updateDoc({ draft: { ...doc.draft, [f.key]: e.target.value } });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="ledger">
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
                  <button
                    type="button"
                    className="field-group-clear"
                    data-field-group-clear={group.id}
                    disabled={ro}
                    aria-label={`${t.clearGroup}: ${group.title}`}
                    onClick={() => clearGroup(group)}
                  >
                    {t.clearGroup}
                  </button>
                </header>
                {fields.map((f) => {
                  const changed =
                    doc.removed.includes(f.key) || (doc.draft[f.key] ?? "") !== (doc.values[f.key] ?? "");
                  const original = doc.values[f.key] ?? "";
                  return (
                    <div className="field-row" data-field-row={f.key} data-changed={changed ? "true" : undefined} key={f.key}>
                      <input
                        type="checkbox"
                         data-field-tick className="field-remove"
                        aria-label={`${t.removeField}: ${f.label}`}
                        checked={doc.removed.includes(f.key)}
                        disabled={ro}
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
                        readOnly={ro}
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

          <div className="tool-side">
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


          {gate ? (
            <div className="plan-gate" role="group" aria-label="Plan needed" data-plan-gate data-shipsite-paywall="files_per_batch">
              <h3>
                {gate === "presets"
                  ? "Saved presets come with Pro"
                  : gate === "report"
                    ? "The before/after report comes with Pro"
                    : "A batch comes with Pro"}
              </h3>
              <p>
                {gate === "presets"
                  ? `Pro keeps 10 presets and Studio 50, so one keep-and-clear setup is reused on the next photo or the whole batch. Free saves no preset.`
                  : gate === "report"
                    ? `Pro downloads a before/after CSV of every file in the run; Studio adds the same report as JSON. Free downloads the photo itself.`
                    : <>
                        Free edits one photo at a time. Pro runs up to 25 files in one batch and Studio up to 200,
                        each file with its own status and its own download
                        {docs.length > 1 ? `: ${docs.length} photos are ready here, and each one is edited and saved on its own.` : ", so add every photo of the shoot at once."}
                      </>}
              </p>
              <p className="field-hint">
                {`Pro is $${proPlan.monthly.toFixed(2)} a month for ${proPlan.batch} files. Studio is $${studioPlan.monthly.toFixed(2)} a month for ${studioPlan.batch}. One photo stays free.`}
              </p>
              <div className="gate-actions">
                <a className="btn btn--primary" href="/api/pay/checkout?plan=pro" data-shipsite-checkout="true" data-product="pro">
                  {`Get Pro — $${proPlan.monthly.toFixed(2)}/month`}
                </a>
                <a className="btn btn--outline" href="/pricing/">See the plans</a>
                <button type="button" className="btn btn--quiet" onClick={() => setGate(null)}>
                  Not now
                </button>
              </div>
            </div>
          ) : null}

          {presetsOpen ? (
            <div className="preset-panel" id="preset-panel" role="group" aria-label="Saved presets" data-presets>
              <h3>Saved presets</h3>
              <p className="field-hint">
                A preset is the setup on this photo: the fields you keep, the fields you clear and the values you
                write. Applying it to another photo or the whole batch saves doing it twice. Presets stay on this
                device.
              </p>
              {presets.length ? (
                <ul className="preset-list" role="list">
                  {presets.map((preset) => (
                    <li key={preset.id} data-preset={preset.id}>
                      <span className="preset-name">{preset.name}</span>
                      <button type="button" className="btn btn--quiet" onClick={() => applyPreset(preset, false)}>
                        Apply
                      </button>
                      {docs.length > 1 ? (
                        <button type="button" className="btn btn--quiet" onClick={() => applyPreset(preset, true)}>
                          {`Apply to all ${docs.length}`}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn--quiet"
                        aria-label={`Delete preset ${preset.name}`}
                        onClick={() => deletePreset(preset.id)}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="field-hint">No preset saved yet.</p>
              )}
              <div className="preset-save">
                <input
                  type="text"
                  className="filter-input"
                  aria-label="Preset name"
                  placeholder="Marketplace upload"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                />
                <button type="button" className="btn btn--outline" onClick={savePreset}>
                  Save this setup
                </button>
              </div>
              <p className="field-hint">
                {presetNote ||
                  `${presets.length} of ${presetCap} presets on the ${tierName} plan.`}
              </p>
            </div>
          ) : null}

          {preview ? (
            <p className="field-hint" data-plan-preview>
              {`Previewing ${tierName}: ${limit} files a batch, ${presetCap} presets${
                reportFormats.length ? `, ${reportFormats.join(" and ")} report` : ""
              }. `}
              <button type="button" className="btn btn--quiet" onClick={resetDocs}>
                Back to Free
              </button>
            </p>
          ) : null}

          {batchSummary ? (
            <div className="batch-result" data-batch-result>
              <h3>{`Batch: ${batchSummary.saved} of ${batchSummary.files} photos saved`}</h3>
              {batchSummary.failed ? (
                <p className="field-hint">
                  {`${batchSummary.failed} file${batchSummary.failed === 1 ? "" : "s"} could not be saved and ${
                    batchSummary.failed === 1 ? "was" : "were"
                  } left out of the batch; the rest went through.`}
                </p>
              ) : null}
              <ul className="batch-list" role="list">
                {docs.map((item) => (
                  <li key={item.id} data-batch-row data-batch-status={item.status}>
                    <span className="batch-name">{item.name}</span>
                    <span className="batch-state">
                      {item.status === "saved"
                        ? `Saved · ${item.changes.length} change${item.changes.length === 1 ? "" : "s"}`
                        : item.status === "error"
                          ? (item.error ?? "Could not be saved")
                          : "Ready"}
                    </span>
                    {item.outUrl ? (
                      {variant === "remove" ? (
                        <button
                          type="button"
                          className="btn btn--quiet"
                          data-batch-download
                          {...(removerExport ? { "data-shipsite-export": "download" } : {})}
                          onClick={() => {
                            countDownload();
                            if (item.outUrl) saveBlob(item.outUrl, downloadName(item.name, item.facts));
                          }}
                        >
                          Download
                        </button>
                      ) : (
                        <a
                          className="btn btn--quiet"
                          href={item.outUrl}
                          download={downloadName(item.name, item.facts)}
                          onClick={countDownload}
                          data-batch-download
                        >
                          Download
                        </a>
                      )}
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {reportLinks ? (
            <div className="report" data-report>
              <h3>Before/after report</h3>
              <p className="field-hint">
                {`${reportLinks.files} photo${reportLinks.files === 1 ? "" : "s"}, with the value each field carried before the run and what it carries now.`}
              </p>
              {reportFormats.length ? (
                <div className="report-actions">
                  <a className="btn btn--outline" href={reportLinks.csv} download={reportLinks.name} data-report-format="csv">
                    Download report: CSV
                  </a>
                  {reportFormats.indexOf("JSON") >= 0 && reportLinks.json ? (
                    <a className="btn btn--outline" href={reportLinks.json} download={reportLinks.nameJson} data-report-format="json">
                      Download report: JSON
                    </a>
                  ) : null}
                </div>
              ) : (
                <div className="report-actions">
                  <a className="btn btn--outline" href="/pricing/">
                    See plans
                  </a>
                  <span className="field-hint">
                    The before/after file comes with Pro (CSV) and Studio (CSV and JSON). Nothing here is held back from what you saved.
                  </span>
                </div>
              )}
            </div>
          ) : null}

          {state === "result" && doc.out ? (
            <div className="result" data-tool-result data-tool-output data-state="success" ref={resultRef}>
              <div className="result-head">
                <h3>{formatMessage(t.resultTitle, { name: downloadName(doc.name, doc.facts) })}</h3>
                <p>
                  {formatMessage(t.resultMeta, {
                    format: FORMAT_LABEL[doc.facts.format] ?? doc.facts.format,
                    size: doc.out.length,
                    count: doc.changes.length,
                  })}
                </p>
                <p className={"result-check" + (doc.missing.length ? " result-check--bad" : "")} data-tool-verified={doc.missing.length ? "no" : "yes"}>
                  {doc.missing.length
                    ? formatMessage(t.resultUnverified, { count: doc.missing.length })
                    : t.resultVerifiedWord + " · " + t.resultVerified}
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
              {doc.changes.length ? (
                <p className="result-cleared">
                  {formatMessage(doc.changes.length === 1 ? t.resultRemoved : t.resultRemovedPlural, { count: doc.changes.length })}
                </p>
              ) : null}
              <p className="result-note">{t.resultNote}</p>
              <div className="result-actions">
                {variant === "remove" ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    {...(removerExport ? { "data-shipsite-export": "download" } : {})}
                    onClick={() => {
                      countDownload();
                      if (downloadUrl) saveBlob(downloadUrl, downloadName(doc.name, doc.facts));
                    }}
                  >
                    {t.download}
                  </button>
                ) : (
                  <a
                    className="btn btn--primary"
                    href={downloadUrl}
                    download={downloadName(doc.name, doc.facts)}
                    onClick={countDownload}
                  >
                    {t.download}
                  </a>
                )}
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
            <div className="tool-error" role="alert" data-tool-output data-state="error">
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

          </div>

          <div className="tool-foot-wrap" data-edit-bar>
            {rangeWarnings.length ? (
              <div className="tool-note field-advisory" role="status" data-range-warning>
                {rangeWarnings.map((note) => (
                  <p key={note.key}>
                    <strong>{FIELD_BY_KEY[note.key]?.label ?? note.key} may look or read off.</strong> {note.warning} {note.suggestion}
                  </p>
                ))}
                <p>Save stays available. The editor will still write what you typed. Only a corrupt file or an unsupported format stops it.</p>
              </div>
            ) : null}
            <button
              type="button"
              className="btn btn--outline edit-add-field-foot"
              data-add-field-foot
              aria-expanded={addOpen}
              aria-controls="add-field-picker"
              onClick={() => {
                setAddOpen(true);
                setTimeout(() => {
                  document.getElementById("add-field-picker")?.scrollIntoView({ block: "start", behavior: "smooth" });
                  document.getElementById("add-field-picker")?.querySelector("input")?.focus({ preventScroll: true });
                }, 80);
              }}
            >
              {t.addField}
            </button>
            <button
              type="button"
              className="btn btn--primary btn--save"
              data-tool-primary
              data-jtbd-action="save"
              aria-disabled={ro ? "true" : undefined}
              onClick={() => void (docs.length > 1 ? runBatch() : save())}
            >
              {docs.length > 1
                ? `Run batch: ${docs.length} photos`
                : primaryLabel}
            </button>
            <button
              type="button"
              className="btn btn--outline"
              data-presets-toggle
              aria-expanded={presetsOpen}
              aria-controls="preset-panel"
              onClick={openPresets}
            >
              Presets
            </button>
            <button
              type="button"
              className="btn btn--outline group-clear group-clear--all"
              data-remove-all
              aria-disabled={ro ? "true" : undefined}
              onClick={removeAll}
            >
              {t.clearAll}
            </button>
          </div>
          </div>
          </div>

          <input
            ref={inputRef}
            className="dz-input"
            type="file"
            id="photo"
            name="photo"
            data-tool-input="photo"
            multiple
            accept="image/*,.heic,.heif,.avif,.tif,.tiff,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2"
            onChange={(e) => {
              if (e.target.files) void loadFiles(e.target.files);
            }}
          />
        </div>
      ) : null}
      </div>
      </div>
      </div>
    </div>
  );
}

export { FIELD_BY_KEY };
