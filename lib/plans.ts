// The tiers the pricing contract (.shipsite/plan/pricing.md) sets: three
// monthly plans, no annual billing. The pricing page, the worker's
// /api/pay/plan and the editor's plan gate all read these numbers; the
// checkout prices the worker charges are the same numbers.
export type PlanTier = {
  id: "free" | "pro" | "studio";
  name: string;
  priceUsd: number;
  filesPerBatch: number;
  batchRunsPerMonth: number;
  savedPresets: number;
  reportExportsPerMonth: number;
  entitlements: string[];
  mostPopular?: boolean;
};

export const PLAN_TIERS: PlanTier[] = [
  {
    id: "free",
    name: "Free",
    priceUsd: 0,
    filesPerBatch: 1,
    batchRunsPerMonth: 0,
    savedPresets: 0,
    reportExportsPerMonth: 0,
    entitlements: [
      "Edit one photo at a time on your own device: read every field, change or clear EXIF, IPTC and XMP, and download the file in its original format",
      "See the before/after field diff on screen before you download",
      "No account, no sign-in, no ads, no watermark — the same photo can be re-run as often as you need",
      "Writable formats: JPEG, PNG, WebP and TIFF; HEIC, AVIF and RAW open read-only with the fields shown",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceUsd: 2.99,
    filesPerBatch: 25,
    batchRunsPerMonth: 30,
    savedPresets: 10,
    reportExportsPerMonth: 30,
    mostPopular: true,
    entitlements: [
      "Run a whole set at once — up to 25 files in one go, each one edited and downloaded in its original format",
      "Keep your field presets: save 10 setups (the fields you always keep, the ones you always strip) and apply one across a batch",
      "Download the before/after report as a CSV you can send with the files or keep as your record",
      "30 batch runs a month and the whole single-file tool, on your own device, with no upload and no watermark",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    priceUsd: 6.99,
    filesPerBatch: 200,
    batchRunsPerMonth: 200,
    savedPresets: 50,
    reportExportsPerMonth: 200,
    entitlements: [
      "Finish a whole shoot in one run — up to 200 files in a single batch",
      "Up to 50 saved presets, applied across the whole batch, so a studio's house rule is one click",
      "Download the before/after report as CSV and JSON, one line per file with every field that changed",
      "200 batch runs a month — the highest limit here — plus 50 presets, 200 report exports and the same browser-only editing with no watermark",
    ],
  },
];

export function planById(id: string): PlanTier | undefined {
  return PLAN_TIERS.find((t) => t.id === id);
}
