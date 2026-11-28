// // Browser-side calls to the route handlers in app/api.
// import type {
//   Lot, LotSummary, LotTotals, Material, PrintJob, Product, ProductInput, SettingKey, StatsGroup, StatsRow,
// } from "@/lib/db";
// import type { LabelTemplate } from "@/lib/label";

// export type { Lot, LotSummary, LotTotals, Material, PrintJob, Product, ProductInput, StatsGroup, StatsRow };

// async function call<T>(url: string, init?: RequestInit): Promise<T> {
//   const res = await fetch(url, {
//     ...init,
//     headers: { "content-type": "application/json", ...init?.headers },
//     cache: "no-store",
//   });
//   const body = await res.json().catch(() => ({}));
//   if (!res.ok) throw new Error(body?.error || `Server error ${res.status}`);
//   return body as T;
// }

// const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

// export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// // Products
// export const fetchProducts = () => call<Product[]>("/api/products");
// export const saveProduct = (id: number | null, p: ProductInput) =>
//   id === null ? call<Product>("/api/products", json("POST", p)) : call<Product>(`/api/products/${id}`, json("PUT", p));

// // Lots
// /** The product's lot for that day (null until its first print). `today` is the server's day. */
// export const fetchDayLot = (productId: number, date?: string) =>
//   call<{ today: string; lot: Lot | null }>(`/api/lots/day?${new URLSearchParams({ product: String(productId), ...(date ? { date } : {}) })}`);
// export const searchLots = (q: string, from: string, to: string) =>
//   call<{ lots: LotSummary[]; totals: LotTotals; more: boolean }>(`/api/lots?${new URLSearchParams({ q, ...(from ? { from } : {}), ...(to ? { to } : {}) })}`);
// export const fetchLot = (id: number) =>
//   call<{ lot: LotSummary; product: Product | null; prints: PrintJob[]; materials: Material[] }>(`/api/lots/${id}`);
// export const addMaterial = (lotId: number, m: Omit<Material, "id">) =>
//   call<Material>(`/api/lots/${lotId}/materials`, json("POST", m));
// export const deleteMaterial = (lotId: number, id: number) =>
//   call<{ ok: true }>(`/api/lots/${lotId}/materials/${id}`, { method: "DELETE" });

// // Print jobs
// export interface StartPrint {
//   productId: number;
//   quantity: number;
//   date: string | null; // null = today
//   note: string;
// }

// /** Records a pending print job and returns its id with the lot to print. */
// export const startPrint = (tpl: LabelTemplate, job: StartPrint) =>
//   call<{ id: number; lot: Lot; product: Product }>("/api/prints", json("POST", {
//     ...job, preset: tpl.preset, lotPrefix: tpl.lotPrefix, lotWithYear: tpl.lotWithYear,
//   }));
// export const finishPrint = (id: number, status: "printed" | "failed") =>
//   call<{ ok: true }>(`/api/prints/${id}`, json("PATCH", { status }));
// export const fetchPrints = (from: string, to: string, by: "lot" | "printed", productId?: number | null) =>
//   call<PrintJob[]>(`/api/prints?${new URLSearchParams({ from, to, by, ...(productId ? { product: String(productId) } : {}) })}`);

// // Reports
// export const fetchStats = (from: string, to: string, group: StatsGroup, productId?: number | null) =>
//   call<{ rows: StatsRow[] }>(`/api/stats?${new URLSearchParams({ from, to, group, ...(productId ? { product: String(productId) } : {}) })}`);

// // Settings shared by every device
// export const fetchSetting = <T>(key: SettingKey) => call<{ value: T | null }>(`/api/settings/${key}`).then((r) => r.value);
// export const saveSetting = (key: SettingKey, value: object, keepalive = false) =>
//   call<{ ok: true }>(`/api/settings/${key}`, { ...json("PUT", { value }), keepalive });

// Browser-side calls to the route handlers in app/api.
import type {
  Barcode, BarcodeInput, Lot, LotSummary, LotTotals, Material, PrintJob, Product, ProductInput, SettingKey, StatsGroup, StatsRow,
  StickerKind, StickerPrint,
} from "@/lib/db";
import { PRESETS, type LabelPreset, type LabelTemplate, type LotKind } from "@/lib/label";

export type { Barcode, BarcodeInput, Lot, LotSummary, LotTotals, Material, PrintJob, Product, ProductInput, StatsGroup, StatsRow, StickerKind, StickerPrint };

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `Server error ${res.status}`);
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

// ---------------------------------------------------------------------------
// Small in-memory cache for data that rarely changes (products, label types, barcodes, settings).
// Moving between pages reuses the answer instead of waiting for the database again, and two
// components asking at the same moment share one request. Saves here update or clear it, and it
// expires after CACHE_MS so changes made on another device still show up soon.
// ---------------------------------------------------------------------------
const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

function cachedCall<T>(url: string): Promise<T> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as Promise<T>;
  const value = call<T>(url);
  cache.set(url, { at: Date.now(), value });
  value.catch(() => { if (cache.get(url)?.value === value) cache.delete(url); }); // errors are never kept
  return value;
}
const prime = (url: string, value: unknown) => cache.set(url, { at: Date.now(), value: Promise.resolve(value) });
const forget = (...urls: string[]) => { for (const u of urls) cache.delete(u); };

/** Clears the cache after a write that changes cached data. */
async function thenForget<T>(p: Promise<T>, ...urls: string[]): Promise<T> {
  try { return await p; } finally { forget(...urls); }
}

const PRODUCTS = "/api/products";
const BARCODES = "/api/barcodes";
const settingUrl = (key: SettingKey) => `/api/settings/${key}`;

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const fetchProducts = () => cachedCall<Product[]>(PRODUCTS);
export const saveProduct = (id: number, product: ProductInput) =>
  thenForget(call<Product>(`/api/products/${id}`, json("PUT", product)), PRODUCTS);
export const deleteProduct = (id: number) =>
  thenForget(call<{ ok: true }>(`/api/products/${id}`, { method: "DELETE" }), PRODUCTS, settingUrl("presets"));

// Saving a product also saves its label type (presets setting)
export const saveProductWithLabel = (id: number | null, product: ProductInput, label: Omit<LabelPreset, "name">) =>
  thenForget(
    id === null
      ? call<Product>("/api/products", json("POST", { product, label }))
      : call<Product>(`/api/products/${id}`, json("PUT", { product, label })),
    PRODUCTS, settingUrl("presets"),
  );

export const fetchPresets = async () => (await fetchSetting<{ items: LabelPreset[] }>("presets"))?.items ?? PRESETS;
export const savePresets = (presets: LabelPreset[]) => saveSetting("presets", { items: presets });

// Lots
/** The day's box or bottle lot (null until its first print). `today` is the server's day. */
export const fetchDayLot = (kind: LotKind, date?: string) =>
  call<{ today: string; lot: Lot | null }>(`/api/lots/day?${new URLSearchParams({ kind, ...(date ? { date } : {}) })}`);
export const searchLots = (q: string, from: string, to: string) =>
  call<{ lots: LotSummary[]; totals: LotTotals; more: boolean }>(`/api/lots?${new URLSearchParams({ q, ...(from ? { from } : {}), ...(to ? { to } : {}) })}`);
export const fetchLot = (id: number) =>
  call<{ lot: LotSummary; prints: PrintJob[]; materials: Material[] }>(`/api/lots/${id}`);
export const addMaterial = (lotId: number, m: Omit<Material, "id">) =>
  call<Material>(`/api/lots/${lotId}/materials`, json("POST", m));
export const deleteMaterial = (lotId: number, id: number) =>
  call<{ ok: true }>(`/api/lots/${lotId}/materials/${id}`, { method: "DELETE" });

// Print jobs
export interface StartPrint {
  productId: number;
  quantity: number;
  date: string | null; // null = today
  note: string;
}

/** Records a pending print job and returns its id with the lot to print. */
export const startPrint = (tpl: LabelTemplate, job: StartPrint) =>
  call<{ id: number; lot: Lot; product: Product }>("/api/prints", json("POST", {
    ...job, preset: tpl.preset, lotPrefix: tpl.lotPrefix, lotWithYear: tpl.lotWithYear,
  }));
export const finishPrint = (id: number, status: "printed" | "failed") =>
  call<{ ok: true }>(`/api/prints/${id}`, json("PATCH", { status }));
export const fetchPrints = (from: string, to: string, by: "lot" | "printed") =>
  call<PrintJob[]>(`/api/prints?${new URLSearchParams({ from, to, by })}`);

// Reports
export const fetchStats = (from: string, to: string, group: StatsGroup) =>
  call<{ rows: StatsRow[] }>(`/api/stats?${new URLSearchParams({ from, to, group })}`);

// Settings shared by every device
export const fetchSetting = <T>(key: SettingKey) => cachedCall<{ value: T | null }>(settingUrl(key)).then((r) => r.value);
export async function saveSetting(key: SettingKey, value: object, keepalive = false) {
  prime(settingUrl(key), { value }); // the next page shows this edit straight away
  try {
    return await call<{ ok: true }>(settingUrl(key), { ...json("PUT", { value }), keepalive });
  } catch (e) {
    forget(settingUrl(key)); // not saved: load it from the database next time
    throw e;
  }
}

// Barcodes
export const fetchBarcodes = () => cachedCall<Barcode[]>(BARCODES);
/** `code` as typed (CN or EAN-13); the server stores it as EAN-13. */
export const saveBarcode = (id: number | null, b: BarcodeInput) =>
  thenForget(id === null ? call<Barcode>(BARCODES, json("POST", b)) : call<Barcode>(`/api/barcodes/${id}`, json("PUT", b)), BARCODES);
export const deleteBarcode = (id: number) => thenForget(call<{ ok: true }>(`/api/barcodes/${id}`, { method: "DELETE" }), BARCODES);

// Barcode and skin type sticker print jobs
export const startStickerPrint = (job: { kind: StickerKind; item: string; name?: string; quantity: number }) =>
  call<StickerPrint>("/api/sticker-prints", json("POST", job));
export const finishStickerPrint = (id: number, status: "printed" | "failed") =>
  call<{ ok: true }>(`/api/sticker-prints/${id}`, json("PATCH", { status }));
export const fetchStickerPrints = (from: string, to: string, kind?: StickerKind) =>
  call<StickerPrint[]>(`/api/sticker-prints?${new URLSearchParams({ from, to, ...(kind ? { kind } : {}) })}`);
export const fetchTodayStickerPrints = (kind: StickerKind) =>
  call<StickerPrint[]>(`/api/sticker-prints?${new URLSearchParams({ today: "1", kind })}`);
