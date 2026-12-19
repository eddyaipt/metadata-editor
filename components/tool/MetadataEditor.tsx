"use client";

import { loadPresets, removePreset, storePresets, upsertPreset, type Preset } from "../../lib/metadata/presets";
import { PLAN_TIERS } from "../../lib/plans";
import { OfferCard } from "../Paywall";
import { useAccount } from "../AccountArea";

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
import PlanCheckoutButton from "../native/PlanCheckoutButton.tsx";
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

export default function MetadataEditor({ t, plan: planProp, variant = "editor", onFrameState }: ToolProps) {
  const account = useAccount();
  const isSignedIn = account.status === "signed-in";
  const accountPlan =
    isSignedIn && (account.plan === "pro" || account.plan === "studio") ? account.plan : "free";
  const plan: "free" | "pro" | "studio" =
    planProp === "pro" || planProp === "studio" ? planProp : accountPlan;

  const [here, setHere] = useState("/");
  useEffect(() => {
    setHere(`${window.location.pathname}${window.location.search}`);
  }, []);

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
  const [actionNote, setActionNote] = useState("");
  const [state, setState] = useState<"empty" | "ready" | "working" | "result" | "error" | "readonly">("empty");
  const [stage, setStage] = useState(-1);
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [gate, setGate] = useState<null | "batch" | "presets" | "report">(null);
  const paywallSeen = useRef(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [presetNote, setPresetNote] = useState("");
  const [reportNote, setReportNote] = useState("");
  const [presets, setPresets] = useState<Preset[]>([]);
  // The free tier stops at files_per_batch. Past that, the editor shows the
  // plans and a checkout link. Prices come from the plan contract, not copy.
  const [preview] = useState<null | "pro" | "studio">(null);
  const [reportLinks, setReportLinks] = useState<
    null | { csv?: string; json?: string; name: string; nameJson: string; files: number }
  >(null);
  const [batchSummary, setBatchSummary] = useState<
    null | { files: number; saved: number; failed: number }
  >(null);
  const [batchDownloadUrls, setBatchDownloadUrls] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  // The plan the editor runs at, derived from the signed-in account's active
  // subscription (defaulting to free until signed in on a paid tier).
  const tier = PLAN_TIERS.find((item) => item.id === (preview ?? plan)) ?? PLAN_TIERS[0];
  const proPlan = PLAN_TIERS.find((item) => item.id === "pro") ?? PLAN_TIERS[1];
  const studioPlan = PLAN_TIERS.find((item) => item.id === "studio") ?? PLAN_TIERS[2];
  const limit = tier.batch;
  const presetCap = PRESET_CAP[tier.id] ?? 0;
  const reportFormats = tier.reports;
  const tierName = String(tier.name ?? tier.id);
  const doc = docs[active];
  const formatReadOnly = !!doc && !doc.facts.writable;
  const readOnly = formatReadOnly;
  const ro = variant === "viewer" || formatReadOnly;

  useEffect(() => {
    setPresets(loadPresets());
    if (!isSignedIn || presetCap < 1) {
      setPresetsOpen(false);
      return;
    }
    let cancelled = false;
    void fetch("/api/presets", {
      credentials: "same-origin",
      headers: { accept: "application/json" },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (cancelled || !body || body.ok !== true || !Array.isArray(body.presets)) return;
        const remote = body.presets as Preset[];
        setPresets(remote);
        storePresets(remote);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, presetCap]);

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
      lastFiles.current = list;
      retryFiles.current = list;
      setFail(null);
      // A viewer read is both the start and the result. Tell the frame the run
      // has started before the fields land, so the kit records a start and then
      // a result rather than a result with no open run.
      if (variant === "viewer") onFrameState?.("working");
      setState("working");
      setStage(0);
      setProgress(0);
      setActionNote("");
      const room = Math.max(0, limit - (append ? docs.length : 0));
      const take = list.slice(0, room);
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
          const presetRemoved =
            variant === "remove" && read.facts.writable
              ? FIELDS.filter((f) => {
                  const kind = /date|time/i.test(f.key)
                    ? "dates"
                    : /software/i.test(f.key) || f.group === "source"
                      ? "source"
                      : f.group;
                  return (kind === "privacy" || kind === "dates" || kind === "source") && (read.values[f.key] ?? "") !== "";
                }).map((f) => f.key)
              : [];
          const draft = { ...read.values };
          for (const key of presetRemoved) draft[key] = "";
          next.push({
            id: `${file.name}-${next.length}`,
            name: file.name,
            bytes: buffer,
            facts: read.facts,
            values: read.values,
            draft,
            removed: presetRemoved,
            status: "ready",
            changes: [],
            missing: [],
          });
        } catch (err) {
          failure = err instanceof Error && err.message && err.message !== "not a photo" ? err.message : t.errorNotPhoto;
          setFail({ where: "upload", message: failure });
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
          trackEvent("task_error", { reason: failure ? "unsupported" : "corrupt" });
        }
        setBusy(null);
        return;
      }
      setFail(null);
      setBusy(null);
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
      setReportNote("");
      const first = append ? docs[active] ?? next[0] : next[0];
      setState(first.facts.writable ? "ready" : "readonly");
      if (variant === "remove" && first.facts.writable && first.removed.length > 0 && skipped === 0) {
        setActionNote(
          `${first.removed.length} privacy, date and source field${first.removed.length === 1 ? "" : "s"} marked to remove — keep any you need or click “Save ${first.removed.length} change${first.removed.length === 1 ? "" : "s"}” to download.`,
        );
      }
      setStatus(skipped > 0 ? `${skipped} more photo${skipped === 1 ? "" : "s"} were skipped — the ${tierName} plan takes ${limit} file${limit === 1 ? "" : "s"} in one batch.` : "");
    },
    [active, docs, limit, onFrameState, t, tierName, variant],
  );

  const pendingSave = useRef(false);
  const retrySave = useRef(false);
  const retryFiles = useRef<File[]>([]);
  const lastFiles = useRef<File[]>([]);
  const [fail, setFail] = useState<{ where: "upload" | "file" | "save"; message: string } | null>(null);
  const [busy, setBusy] = useState<null | "upload" | "file" | "save">(null);
  const resultPaywallSeen = useRef(false);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const retrySame = () => {
    const list = retryFiles.current.length ? retryFiles.current : lastFiles.current;
    if (!list.length) {
      inputRef.current?.click();
      return;
    }
    const where = fail?.where ?? "upload";
    setBusy(where);
    setFail(null);
    if (where === "save" || retrySave.current) {
      retrySave.current = true;
      pendingSave.current = true;
    }
    void loadFiles(list).finally(() => {
      if (!pendingSave.current) setBusy(null);
    });
  };

  // A visitor's file picker (or a test driver) can set files on the input
  // before React has attached its change listener. On mount, pick up whatever
  // is already in the input so the photo still loads.
  useEffect(() => {
    const el = inputRef.current;
    if (el?.files?.length) {
      retryFiles.current = Array.from(el.files);
      void loadFiles(el.files);
    }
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
    if (!doc) return;
    if (readOnly) {
      setStatus(t.readOnlySaveBlocked);
      setActionNote(t.readOnlySaveBlocked);
      return;
    }
    const present = FIELDS.filter((f) => f.group === group.id && (doc.values[f.key] ?? "") !== "").map(
      (f) => f.key,
    );
    const newlyCleared = FIELDS.filter(
      (f) =>
        f.group === group.id &&
        (((doc.values[f.key] ?? "") !== "" && !doc.removed.includes(f.key)) || (doc.draft[f.key] ?? "") !== ""),
    ).map((f) => f.key);
    const draft = { ...doc.draft };
    for (const k of newlyCleared) draft[k] = "";
    const nextRemoved = Array.from(new Set([...doc.removed, ...present]));
    updateDoc({ draft, removed: nextRemoved });
    if (state === "result" && newlyCleared.length > 0) setState("ready");
    const msg = formatMessage(t.eraseDone, { count: newlyCleared.length });
    setStatus(msg);
    setActionNote(msg);
  };

  // Clear every populated field in one step (the tool spec's data-remove-all):
  // the group-clear logic applied to all groups at once.
  const removeAll = () => {
    if (!doc) return;
    if (readOnly) {
      setStatus(t.readOnlySaveBlocked);
      setActionNote(t.readOnlySaveBlocked);
      return;
    }
    const valueKeys = FIELDS.filter((f) => (doc.values[f.key] ?? "") !== "").map((f) => f.key);
    const newlyCleared = FIELDS.filter(
      (f) =>
        ((doc.values[f.key] ?? "") !== "" && !doc.removed.includes(f.key)) ||
        (doc.draft[f.key] ?? "") !== "",
    ).map((f) => f.key);
    const draft = { ...doc.draft };
    for (const k of newlyCleared) draft[k] = "";
    const nextRemoved = Array.from(new Set([...doc.removed, ...valueKeys]));
    updateDoc({ draft, removed: nextRemoved });
    if (state === "result" && newlyCleared.length > 0) setState("ready");
    let nextCount = nextRemoved.length;
    for (const key of Object.keys(draft)) {
      if (nextRemoved.includes(key)) continue;
      if ((draft[key] ?? "") !== (doc.values[key] ?? "")) nextCount += 1;
    }
    const msg =
      newlyCleared.length > 0
        ? `${formatMessage(t.eraseDone, { count: newlyCleared.length })} Click “Save ${nextCount} change${nextCount === 1 ? "" : "s"}” to download.`
        : nextRemoved.length > 0
          ? `All ${nextRemoved.length} field${nextRemoved.length === 1 ? "" : "s"} already marked to remove — click “Save ${nextCount} change${nextCount === 1 ? "" : "s"}” to download.`
          : "This photo has no metadata fields left to remove.";
    setStatus(msg);
    setActionNote(msg);
  };

  const undoKey = (key: string) => {
    if (!doc) return;
    setActionNote("");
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
    if (state === "result" && present.length > 0) setState("ready");
    setEraseOpen(false);
    const msg = formatMessage(t.eraseDone, { count: present.length });
    setStatus(msg);
    setActionNote(msg);
  };

  const undoErase = () => {
    if (!doc) return;
    updateDoc({ draft: { ...doc.values }, removed: [] });
    setStatus("");
    setActionNote("");
    setReportNote("");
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
    return {
      ...base,
      status: "saved",
      saved: { values: { ...base.values }, removed: [...base.removed] },
      values: { ...base.draft },
      removed: [],
      changes: result.changes,
      missing: result.missing,
      out: result.bytes,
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
    setActionNote("");
    setReportNote("");
    trackEvent("task_start", { files: 1 });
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
      trackEvent("task_complete", { format: saved.facts.format, changes: saved.changes.length });
      if (plan === "pro" || plan === "studio") trackEvent("first_paid_use", { plan, plan_id: plan });
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : t.errorWrite;
      updateDoc({ status: "error", error: message });
      setFail({ where: "save", message });
      setState("error");
      setStatus(message);
      trackEvent("task_error", { reason: "write" });
    } finally {
      retrySave.current = false;
      setBusy(null);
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
    if (docs.length > limit) {
      setGate("batch");
      onFrameState?.("paywall", "files_per_batch");
      if (!paywallSeen.current) {
        paywallSeen.current = true;
        trackEvent("paywall_shown", { reason: "files_per_batch", files: docs.length, limit });
      }
      setDocs((prev) => prev.slice(0, limit));
      setActive(0);
      setState("error");
      setStatus(
        `This plan saves ${limit} photo${limit === 1 ? "" : "s"} at a time. The extra files were set aside. Retry saves the ${limit} that stayed open.`,
      );
      return;
    }
    if (!isSignedIn) {
      setGate("batch");
      setStatus("Sign in with Google to run a batch.");
      return;
    }
    let batchRemaining: number | null = null;
    try {
      const res = await fetch("/api/batch/start", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", accept: "application/json" },
        body: JSON.stringify({ files: docs.length }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401) {
          setStatus("Sign in with Google to run a batch.");
          return;
        }
        if (res.status === 403 || res.status === 400) {
          setGate("batch");
          setStatus("This batch requires a Pro or Studio plan.");
          return;
        }
        if (res.status === 429) {
          const used = typeof body?.used === "number" ? body.used : 0;
          const cap = typeof body?.batch_runs_per_month === "number" ? body.batch_runs_per_month : 0;
          setState("error");
          setStatus(
            cap
              ? `Monthly batch limit reached (${used}/${cap} runs used on ${tierName}).`
              : `Monthly batch limit reached on ${tierName}.`,
          );
          if (plan === "pro") setGate("batch");
          return;
        }
        setState("error");
        setStatus("Could not verify your monthly batch quota right now. Please try again.");
        return;
      }
      if (typeof body?.remaining === "number") batchRemaining = body.remaining;
    } catch {
      setState("error");
      setStatus("Could not verify your monthly batch quota right now. Please try again.");
      return;
    }
    setState("working");
    setStage(1);
    setProgress(6);
    setStatus("");
    setActionNote("");
    setReportNote("");
    setReportNote("");
    setBatchSummary(null);
    trackEvent("task_start", { files: docs.length });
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
        } catch (err) {
          const message = err instanceof Error && err.message ? err.message : t.errorWrite;
          working[i] = { ...base, status: "error", error: message };
          failed += 1;
          setFail({ where: "file", message });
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
    if (allFailed && !fail) setFail({ where: "save", message: t.errorWrite });
    setState(allFailed ? "error" : "result");
    setBusy(null);
    const quotaSuffix = batchRemaining !== null ? ` · ${batchRemaining} batch runs remaining this month.` : ".";
    setStatus(`${done} of ${working.length} photos saved${failed ? `, ${failed} could not be` : ""}${quotaSuffix}`);
    if (allFailed) trackEvent("task_error", { reason: "write", files: working.length });
    else {
      trackEvent("task_complete", { files: working.length, saved: done, failed });
      if (plan === "pro" || plan === "studio") trackEvent("first_paid_use", { plan, plan_id: plan, files: working.length });
    }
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

  const savePreset = async () => {
    if (presetCap < 1) {
      setGate("presets");
      return;
    }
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
    if (isSignedIn) {
      try {
        const res = await fetch("/api/presets", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            name: presetName.trim().slice(0, 60),
            removed: setup.removed,
            values: setup.values,
          }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok) {
          if (res.status === 409) {
            setPresetNote(`The ${tierName} plan keeps ${presetCap} presets; delete one to save another.`);
            return;
          }
          if (res.status === 403) {
            setGate("presets");
            return;
          }
          setPresetNote("Could not save preset to your account right now.");
          return;
        }
        if (body?.preset) {
          const saved = body.preset as Preset;
          const idx = presets.findIndex((p) => p.name.toLowerCase() === saved.name.toLowerCase());
          const synced = idx >= 0 ? presets.map((p, i) => (i === idx ? saved : p)) : [...presets, saved];
          setPresets(synced);
          storePresets(synced);
          setPresetName("");
          setPresetNote("Preset saved to your account.");
          return;
        }
      } catch {
        setPresetNote("Could not save preset to your account right now.");
        return;
      }
    }
    setPresets(result.presets);
    setPresetName("");
    setPresetNote("Preset saved on this device.");
  };

  const deletePreset = async (id: string) => {
    const next = removePreset(presets, id);
    setPresets(next);
    setPresetNote("Preset deleted.");
    if (isSignedIn && presetCap > 0) {
      try {
        await fetch(`/api/presets?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
          credentials: "same-origin",
          headers: { accept: "application/json" },
        });
      } catch {
        // local state is already updated
      }
    }
  };

  const resetDocs = () => {
    setDocs((prev) => prev.slice(0, 1));
    setActive(0);
    setBatchSummary(null);
    setReportNote("");
    setStatus("");
  };

  // Count one completed edit download at the Worker (a number only — the
  // photo and its fields stay in the browser), for the pricing page's real
  // weekly-results figure.
  const countDownload = () => {
    trackExport("download");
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

  const viewerDownloadUrl = useMemo(() => {
    if (variant !== "viewer" || !doc) return "";
    return URL.createObjectURL(new Blob([doc.bytes as unknown as BlobPart], { type: doc.facts.mime || "application/octet-stream" }));
  }, [variant, doc]);

  useEffect(
    () => () => {
      if (viewerDownloadUrl) URL.revokeObjectURL(viewerDownloadUrl);
    },
    [viewerDownloadUrl],
  );

  useEffect(() => {
    if (!isSignedIn || !batchSummary) {
      setBatchDownloadUrls({});
      return;
    }
    const created: Record<string, string> = {};
    for (const item of docs) {
      if (item.status === "saved" && item.out) {
        created[item.id] = URL.createObjectURL(new Blob([item.out as unknown as BlobPart], { type: item.facts.mime }));
      }
    }
    setBatchDownloadUrls(created);
    return () => {
      Object.values(created).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [isSignedIn, batchSummary, docs]);

  const downloadReport = async (format: "csv" | "json") => {
    if (!reportLinks) return;
    if (!isSignedIn) {
      setReportNote("Sign in with Google to download the before/after report.");
      return;
    }
    const href = format === "json" ? reportLinks.json : reportLinks.csv;
    const filename = format === "json" ? reportLinks.nameJson : reportLinks.name;
    if (!href) return;
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", accept: "application/json" },
        body: JSON.stringify({ format, files: reportLinks.files }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 401) {
          setReportNote("Sign in with Google to download the before/after report.");
          return;
        }
        if (res.status === 403) {
          setGate("report");
          return;
        }
        if (res.status === 429) {
          const used = typeof body?.used === "number" ? body.used : 0;
          const cap = typeof body?.report_exports_per_month === "number" ? body.report_exports_per_month : 0;
          setReportNote(
            cap
              ? `Monthly report export limit reached (${used}/${cap} used on ${tierName}).`
              : `Monthly report export limit reached on ${tierName}.`,
          );
          return;
        }
        setReportNote("Could not verify monthly report quota right now. Please try again.");
        return;
      }
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      trackExport(`report_${format}`);
      const remaining = typeof body?.remaining === "number" ? ` (${body.remaining} report exports remaining this month)` : "";
      setReportNote(`${format.toUpperCase()} report downloaded${remaining}.`);
    } catch {
      setReportNote("Could not verify monthly report quota right now. Please try again.");
    }
  };

  const renderSignInDownloadCta = (label: string) => {
    if (account.status === "loading") {
      return (
        <button type="button" className="btn btn--primary" disabled data-download-signin-gate="true">
          Checking sign-in…
        </button>
      );
    }
    if (account.status === "signed-out" && account.signInReady) {
      return (
        <a
          className="btn btn--primary"
          href={`/api/auth/google/start?returnTo=${encodeURIComponent(here)}`}
          data-shipsite-google-login="true"
          data-download-signin-gate="true"
        >
          {label}
        </a>
      );
    }
    return (
      <button type="button" className="btn btn--primary" disabled data-shipsite-google-login="true" data-download-signin-gate="true">
        Sign in required to download
      </button>
    );
  };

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
    }
    else if (variant !== "viewer" && (state === "result" || state === "ready" || state === "readonly")) next = state === "readonly" ? "ready" : state;
    if (!next || next === frameStateRef.current) return;
    frameStateRef.current = next;
    onFrameState(next, reason);
  }, [state, variant, onFrameState]);

  const openSample = async (file: string) => {
    setState("working");
    setStage(0);
    setProgress(0);
    setStatus("");
    setActionNote("");
    setReportNote("");
    try {
      const res = await fetch(`/samples/${file}`);
      if (!res.ok) throw new Error("sample");
      const blob = await res.blob();
      await loadFiles([new File([blob], file, { type: blob.type || "image/jpeg" })]);
    } catch (err) {
      const message = err instanceof Error && err.message && err.message !== "sample" ? err.message : t.errorNotPhoto;
      setFail({ where: "upload", message });
      setState("error");
      setStatus(message);
    } finally {
      setBusy(null);
    }
  };

  // Arriving through an anchor link (/#editor from other pages): put the
  // visitor's hand on the choose-file control and light the drop zone. A
  // browser refuses a programmatically opened file picker without a click,
  // so focus plus a highlighted border is the graceful fallback.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.location.hash.includes("editor")) return;
    const label = document.querySelector<HTMLElement>("#photo-editor .dropzone, #editor .dropzone");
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
                onClick={() => void openSample(sample.file)}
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
            {formatReadOnly ? (
              <span className="fact fact-dim">
                <b>{t.factReadOnly}</b>
              </span>
            ) : null}
            {variant === "viewer" && doc && viewerDownloadUrl ? (
              <a
                className="btn btn--primary"
                href={viewerDownloadUrl}
                download={doc.name}
                onClick={countDownload}
                data-shipsite-export="download"
              >
                Download photo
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

          {variant !== "viewer" ? (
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
          ) : null}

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
            {variant !== "viewer" ? (
              <button
                type="button"
                className="btn btn--outline"
                data-add-field
                onClick={() => setAddOpen((v) => !v)}
                aria-expanded={addOpen}
              >
                {t.addField}
              </button>
            ) : null}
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
                  {variant !== "viewer" ? (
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
                  ) : null}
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
                <PlanCheckoutButton
                  href={plan === "pro" ? "/api/pay/checkout?plan=studio" : "/api/pay/checkout?plan=pro"}
                  label={
                    plan === "pro"
                      ? `Get Studio — $${studioPlan.monthly.toFixed(2)}/month`
                      : `Get Pro — $${proPlan.monthly.toFixed(2)}/month`
                  }
                  product={plan === "pro" ? "studio" : "pro"}
                />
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
                write. Applying it to another photo or the whole batch saves doing it twice. Presets sync with your
                account.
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
                    {item.status === "error" ? (
                      <button
                        type="button"
                        className="btn btn--outline"
                        data-file-retry
                        aria-busy={busy === "file" ? "true" : undefined}
                        onClick={() => {
                          const again = retryFiles.current[docs.indexOf(item)] ?? lastFiles.current[docs.indexOf(item)];
                          if (!again) {
                            retrySame();
                            return;
                          }
                          setActive(docs.indexOf(item));
                          setBusy("file");
                          setFail(null);
                          void loadFiles([again]).finally(() => setBusy(null));
                        }}
                      >
                        Retry
                      </button>
                    ) : null}
                    {isSignedIn && batchDownloadUrls[item.id] ? (
                      <a
                        className="btn btn--quiet"
                        href={batchDownloadUrls[item.id]}
                        download={downloadName(item.name, item.facts)}
                        onClick={countDownload}
                        data-batch-download
                        data-shipsite-export="download"
                      >
                        Download
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
              {!isSignedIn ? (
                <div className="result-actions">
                  {renderSignInDownloadCta("Sign in to download photos")}
                  <span className="field-hint" data-download-auth-note>
                    Sign in with Google to download the edited photos.
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          {reportLinks ? (
            <div className="report" data-report>
              <h3>Before/after report</h3>
              <p className="field-hint">
                {`${reportLinks.files} photo${reportLinks.files === 1 ? "" : "s"}, with the value each field carried before the run and what it carries now.`}
              </p>
              {reportFormats.length ? (
                <>
                  <div className="report-actions">
                    {isSignedIn ? (
                      <>
                        <button
                          type="button"
                          className="btn btn--outline"
                          data-report-format="csv"
                          onClick={() => void downloadReport("csv")}
                        >
                          Download report: CSV
                        </button>
                        {reportFormats.indexOf("JSON") >= 0 && reportLinks.json ? (
                          <button
                            type="button"
                            className="btn btn--outline"
                            data-report-format="json"
                            onClick={() => void downloadReport("json")}
                          >
                            Download report: JSON
                          </button>
                        ) : null}
                      </>
                    ) : (
                      renderSignInDownloadCta("Sign in to download report")
                    )}
                  </div>
                  {reportNote ? <p className="field-hint" role="status">{reportNote}</p> : null}
                </>
              ) : (
                <div className="report-actions">
                  <PlanCheckoutButton
                    href="/api/pay/checkout?plan=pro"
                    label={`Get Pro — $${proPlan.monthly.toFixed(2)}/month`}
                    product="pro"
                    ghost
                  />
                  <span className="field-hint">
                    Free is 1 file and no report file. Pro is 25 files and a CSV report. Studio is 200 files and CSV plus JSON. Nothing here is held back from what you saved.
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
              {!isSignedIn ? (
                <p className="field-hint" data-download-auth-note>
                  Editing, verification and the download all run in your browser — no account needed.
                </p>
              ) : null}
              <div className="result-actions">
                {downloadUrl ? (
                  <a
                    className="btn btn--primary"
                    href={downloadUrl}
                    download={downloadName(doc.name, doc.facts)}
                    onClick={countDownload}
                    data-shipsite-export="download"
                  >
                    {t.download}
                  </a>
                ) : (
                  renderSignInDownloadCta("Sign in to download edited photo")
                )}
                {plan === "free" && docs.length === 1 && doc.out && !resultPaywallSeen.current ? (
                  <OfferCard
                    moment="result"
                    offer={{
                      id: "pro",
                      tierId: "pro",
                      button: "Get Pro — $2.99/month",
                      terms: null,
                      href: "/api/pay/checkout?plan=pro",
                    }}
                    title="One photo is free. A batch is Pro."
                    bullets={[
                      "Up to 25 files in one run",
                      "10 saved presets",
                      "A CSV before-and-after report",
                    ]}
                    workaround="Single-photo editing stays free: download the complete file with no watermark, no account needed."
                  />
                ) : null}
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
              <button type="button" className="btn btn--outline" onClick={retrySame} aria-busy={busy === "file" || busy === "save" ? "true" : undefined}>
                Retry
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

          {variant === "viewer" ? (
            <div className="tool-actions" data-viewer-actions>
              <a className="btn btn--outline" href="/">
                Edit fields in Metadata Editor
              </a>
              <a className="btn btn--outline" href="/remove-metadata/">
                Strip metadata in Remover
              </a>
            </div>
          ) : (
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
            {actionNote ? (
              <p className="tool-edit-note" role="status" aria-live="polite" data-edit-note>
                {actionNote}
              </p>
            ) : null}
          </div>
          )}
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

      {state === "error" && !doc ? (
        <div className="tool-error" role="alert" data-tool-output data-state="error">
          <p>{status || t.errorRead}</p>
          <button type="button" className="btn btn--outline" onClick={retrySame} aria-busy={busy === "upload" || busy === "save" ? "true" : undefined}>
            Retry
          </button>
        </div>
      ) : null}
      </div>
      </div>
      </div>
    </div>
  );
}

export { FIELD_BY_KEY };
