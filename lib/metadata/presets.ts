// Saved presets: the keep/strip setup a visitor reuses. They live on the
// visitor's own device, so a preset works with no account and no upload; when
// the site has a signed-in Pro or Studio customer the same list is mirrored to
// the site's own /api/presets, and nothing about a photo is ever sent with it.

export type Preset = {
  id: string;
  name: string;
  /** Field keys the preset strips. */
  removed: string[];
  /** Field keys the preset writes, with their values. */
  values: Record<string, string>;
  savedAt: string;
};

const STORAGE_KEY = "metadata-editor:presets:v1";

export function loadPresets(): Preset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object" && typeof item.name === "string")
      .map((item) => ({
        id: String(item.id ?? item.name),
        name: String(item.name).slice(0, 60),
        removed: Array.isArray(item.removed) ? item.removed.map(String) : [],
        values: item.values && typeof item.values === "object" ? item.values : {},
        savedAt: String(item.savedAt ?? new Date().toISOString()),
      }))
      .slice(0, 200);
  } catch {
    return [];
  }
}

export function storePresets(presets: Preset[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    /* a full or blocked store leaves the in-memory list working for this visit */
  }
}

/** Saves a preset under a name, replacing one of the same name; cap checked. */
export function upsertPreset(
  presets: Preset[],
  name: string,
  removed: string[],
  values: Record<string, string>,
  cap: number,
): { presets: Preset[]; error?: "empty" | "cap" } {
  const clean = name.trim().slice(0, 60);
  if (!clean) return { presets, error: "empty" };
  const existing = presets.findIndex((preset) => preset.name.toLowerCase() === clean.toLowerCase());
  const entry: Preset = {
    id: existing >= 0 ? presets[existing].id : `preset_${Date.now().toString(36)}`,
    name: clean,
    removed: [...new Set(removed)],
    values,
    savedAt: new Date().toISOString(),
  };
  if (existing < 0 && presets.length >= cap) return { presets, error: "cap" };
  const next = existing >= 0 ? presets.map((p, i) => (i === existing ? entry : p)) : [...presets, entry];
  storePresets(next);
  return { presets: next };
}

export function removePreset(presets: Preset[], id: string): Preset[] {
  const next = presets.filter((preset) => preset.id !== id);
  storePresets(next);
  return next;
}
