// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to the editor",
  menuLabel: "Menu",
  menuOpen: "Open menu",
  menuClose: "Close menu",
  navLabel: "Site",
  brandHome: "Metadata Editor home",

  // The editor: choosing a photo
  chooseTitle: "Add one photo",
  chooseHint: "Drop a photo here, or choose one from your device.",
  chooseButton: "Choose photo",
  chooseMore: "Add more photos",
  formatsWrite: "Editable: JPEG, PNG, WebP, TIFF",
  formatsRead: "Opens read-only: HEIC, AVIF, RAW",
  localNote: "Read and rewritten on your device. Nothing is uploaded.",
  dropActive: "Release to add the photo",

  // The editor surface, in the states the approved home drawing gives
  stripLocal: "Read and rewritten in your browser",
  stripUploadNote: "Nothing is uploaded",
  sampleButton: "Try the sample photo",
  replaceButton: "Replace photo",
  clearGroup: "Clear this group",
  showRaw: "Show every raw tag ({count} more)",
  hideRaw: "Show fewer raw tags",
  downloadCompare: "Download and compare",
  downloadAgain: "Download again",
  editAnother: "Edit another photo",
  verifiedStamp: "Verified",
  flagRemoved: "removed",
  flagAbsent: "absent",
  flagKept: "kept",
  unchanged: "unchanged",
  willClear: "{n} of {m} fields will be cleared.",
  afterClear: "Every other byte comes back as it is.",
  nothingUploaded: "Nothing was uploaded at any point.",
  readBack: "read back from the file you just saved",
  receiptClose: "Every cleared field is absent and every kept field holds its value. Same format, same pixels, every other byte as it was.",
  stageRead: "Reading the file…",
  stageExif: "Reading EXIF…",
  stageMark: "Marking fields…",
  stepReadFile: "Read file",
  stepReadExif: "Read EXIF",
  stepMarkFields: "Mark fields",
  stepCheckDownload: "Check download",
  dropTitle: "Drop a photo here",
  dropSub: "or choose one from your device",
  errorRead: "This file could not be read as a photo. Try a JPEG, PNG, WebP, TIFF, HEIC or AVIF file.",
  readonlyNote: "This format opens read-only: the fields are shown, but the download is not rewritten.",
  tickClear: "Clear {name}",
  rawAbsent: "not present",

  // Facts
  factSize: "{width} × {height} px",
  factFormat: "Format",
  factDimensions: "Dimensions",
  factFileSize: "Size",
  factFile: "File",
  factBytes: "{size} bytes",
  factMime: "{mime}",
  factReadOnly: "Read-only format",
  factOne: "1 photo",
  factMany: "{count} photos",
  selected: "Editing",

  // Field editing
  filterLabel: "Filter fields",
  filterPlaceholder: "Filter by name or tag",
  filterEmpty: "No field matches that filter.",
  addField: "Add field",
  addFieldTitle: "Add a field the photo does not carry yet",
  addFieldSearch: "Search fields",
  addFieldEmpty: "No more fields match that name.",
  addFieldClose: "Close",
  fieldsTitle: "What this photo carries",
  fieldsEmpty: "This photo carries none of the fields below. Add one to write it.",
  removeField: "Remove this field",
  removeFieldHint: "Remove on save",
  saveEmptyHint: "The field list appears once a photo is in.",
  saveNeedsPhoto: "Add a photo first",
  groupEmpty: "No {group} fields are written on this photo yet — Add field puts one in.",
  changedFrom: "Was {value}",
  emptyValue: "(empty)",
  undoOne: "Undo this change",

  // Erasing
  eraseAction: "Erase personal fields",
  eraseTitle: "Erase these fields?",
  eraseBody: "Clears the selected fields from the copy you save. The original on your device is untouched.",
  eraseGroupLocation: "Location",
  eraseGroupDevice: "Device",
  eraseGroupTime: "Time",
  eraseGroupSource: "Software and source",
  eraseConfirm: "Erase {count} fields",
  eraseCancel: "Cancel",
  eraseDone: "Cleared {count} fields in the draft. Undo puts them back.",
  undoErase: "Undo",

  // Saving
  savePhoto: "Save photo",
  saveChanges: "Save {count} change",
  saveChangesPlural: "Save {count} changes",
  saveBatch: "Save {count} photos",
  changesCount: "{count} change, not saved",
  changesCountPlural: "{count} changes, not saved",
  noChanges: "No changes yet",
  notReady: "Add a photo to start",
  workingTitle: "Rewriting the photo",
  stageWrite: "Writing fields",
  stageVerify: "Checking the saved file",
  stageDone: "Done",
  progressLabel: "Saving progress",
  workingNote: "The bytes are being rewritten in this page. Nothing is uploaded.",
  batchFile: "{name}: {status}",

  // Result
  resultTitle: "Saved {name}",
  resultMeta: "{format} · {size} bytes · {count} changes",
  resultVerified: "Re-read from the saved file: every change landed.",
  resultUnverified: "{count} fields did not read back.",
  resultNote: "The whole photo is downloaded, not a preview. Pixels are copied, never re-encoded.",
  download: "Download in the original format",
  another: "Edit another photo",
  changeOf: "{label}: {from} → {to}",
  added: "(added)",

  // Errors and read-only
  errorNotPhoto: "That file is not a photo this editor opens. Use JPEG, PNG, WebP or TIFF to edit, or HEIC, AVIF or RAW to inspect.",
  errorWrite: "The rewrite stopped before a file was produced. Try again with the original photo.",
  errorTooLarge: "That photo is over {limit}. Pick a smaller one.",
  retry: "Choose another photo",
  readOnlyTitle: "This format opens read-only",
  readOnlyBody: "HEIC, AVIF and RAW photos are listed field by field so you can see what they carry. Saving is available for JPEG, PNG, WebP and TIFF.",
  readOnlyAction: "Choose a JPEG, PNG, WebP or TIFF",
  readOnlySaveBlocked: "Read-only format — use a JPEG, PNG, WebP or TIFF to save",
  noteWithheld: "Fields this build does not read are listed as not in the file.",
  skippedFiles: "{count} more photos were left out: Free edits one photo at a time.",

  // Contact form
  contactEmailLabel: "Your email",
  contactEmailHint: "So we can reply to you.",
  contactMessageLabel: "Your message",
  contactMessageHint: "What you ran into, and the browser you used.",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStored: "Message stored. We reply to the address you gave.",
  contactFailed: "The message did not reach us. Check your connection and send it again.",
  contactRequired: "Add an email address and a message first.",

  // Shared bits
  backToTop: "Back to the editor",
  lastChecked: "Checked",
  openEditor: "Open the editor",
  footerRunsOnDevice: "Photos are read and rewritten in your browser. Nothing is uploaded and no file leaves your device.",
  footerBuiltWith: "Built with ShipSite",
  // Pricing page
  billingLabel: "Billing period",
  billingMonthly: "Monthly",
  billingYearly: "Yearly",
  planPerMonth: "a month",
  planFreeUnit: "no charge",
  planBilledYearly: "Billed {price} a year",
  planSave: "Save {percent}% against paying monthly",
  planNotOnSale:
    "Subscriptions are not on sale at the moment. Editing one photo at a time in the editor is free.",
  // Legal pages
  contentsLabel: "On this page",
  figFileMapTitle: "Inside a JPEG: where the editor writes",
  figFileMapAlt: "A JPEG drawn as its parts: EXIF, IPTC and XMP metadata in the first segments, then the compressed image data.",
  figFileMapCaption: "Saving rewrites the three metadata segments and copies the compressed image data through untouched, so the photo's pixels and quality stay exactly as they were.",
  figRewritten: "Rewritten when you save",
  figCopied: "Copied byte for byte",
  figFieldsTitle: "Every field the editor can change",
  figFieldsCaption: "A field that is not listed here is left exactly as the photo carries it. Each one is read, changed or cleared on your device.",
  figExif: "EXIF",
  figIptc: "IPTC",
  figXmp: "XMP",
  figImageData: "Image data",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
