// The words the editor's paid rows need (batch, presets, the before/after
// report and the plan gate). They live here rather than in lib/ui-strings.ts so
// the tool can grow its controls without rewriting every locale's block; the
// numbers they print come from lib/plans.ts and the pricing contract.

export const toolStrings = {
  // Batch
  batchTitle: "Batch — {count} of {limit} photos",
  batchPlanLine: "{plan} plan · {limit} photos per batch",
  batchReady: "Ready to edit",
  batchChanges: "{count} to save",
  batchSaved: "Saved",
  batchFailed: "Failed",
  batchAdd: "Add more photos",
  batchRoom: "Add up to {room} more",
  runBatch: "Run batch — {count} photos",
  batchRunning: "Running the batch…",
  batchProgress: "{done} of {total} photos done",
  batchDone: "Batch finished: {count} photos saved to {name}.",
  batchDoneFailed: "Batch finished: {count} photos saved, {failed} left out.",
  batchNothing: "Nothing to apply yet: erase or change a field on this photo, then the batch repeats it on every photo.",
  batchLoadOne: "Added one photo. The free plan edits one photo at a time.",
  batchGate: "Free edits one photo at a time. Pro runs up to 25 photos in one batch and Studio up to 200; each photo gets its own status row and its own saved file.",
  // Presets
  presetsAction: "Presets",
  presetsTitle: "Saved presets",
  presetsHint: "A preset keeps the fields you erase and the values you set, so the next photo — or the whole batch — takes the same setup in one click.",
  presetsLocked: "Saved presets come with a plan: Pro keeps 10, Studio keeps 50. Free edits one photo at a time and keeps no presets.",
  presetsCap: "{count} of {cap} presets used",
  presetNameLabel: "Preset name",
  presetNamePlaceholder: "e.g. Before sending to a client",
  presetSave: "Save preset",
  presetApply: "Apply",
  presetApplyAll: "Apply to all {count}",
  presetDelete: "Delete",
  presetSaved: "Preset “{name}” saved.",
  presetApplied: "“{name}” applied to {name2}.",
  presetAppliedAll: "“{name}” applied to {count} photos.",
  presetEmptyName: "Give the preset a name first.",
  presetEmpty: "No preset saved yet.",
  presetCapReached: "This plan keeps {cap} presets. Delete one to save another.",
  // Report
  reportTitle: "Before/after report",
  reportHint: "One row per changed field: the photo, the field, what it said before and what it says now. Files that failed are listed too.",
  reportLocked: "The report file comes with Pro (CSV) and Studio (CSV and JSON).",
  reportCsv: "Download report — CSV",
  reportJson: "Download report — JSON",
  reportEmpty: "Save a photo first and the report picks up what changed.",
  reportSaved: "Report saved.",
  reportGate: "The before/after report is part of Pro (CSV) and Studio (CSV and JSON).",
  // Plan gate
  gateTitle: "That is a paid plan's job",
  gateBody: "Free edits one photo at a time. Pro: 25 photos per batch, 10 saved presets and a CSV report, $2.99 a month. Studio: 200 photos per batch, 50 presets, CSV and JSON reports, $6.99 a month.",
  gateNote: "Paid plans add batch runs and report exports — see the pricing page.",
  gateCta: "See the plans",
  gateClose: "Not now",
  planPreview: "Plan preview",
  planPreviewCta: "Preview {plan} in the editor",
  planComingSoon: "Coming soon",
  planRecommended: "Most popular",
  planBuyCta: "Get {plan} — {price}",
  planNotBuyable: "Not on sale yet",
  planComingSoonCta: "See what {plan} adds",
  planComingSoonNote: "{plan} opens once payments are connected. The free tool works today, no account needed.",
  planComingSoonNoteAlt: "{plan} opens once payments are connected, after Pro. The free editor keeps working in the meantime.",
  planPreviewNote: "Previewing {plan}. Plans are not on sale yet.",
} as const;

export type ToolStrings = typeof toolStrings;
