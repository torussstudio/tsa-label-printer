// Skin type stickers: a rounded "pill" outline with PIEL + the skin type in Montech SemiBold
// (final design, Asset_2/3/4). Drawn as vector so it stays sharp at the printer's 8 dots/mm.
import { drawGuide } from "@/lib/barcode";

export const SKIN_TYPES = [
  { id: "seca-normal", name: "Seca / Normal" },
  { id: "mixta-grasa", name: "Mixta / Grasa" },
  { id: "sensible", name: "Sensible" },
] as const;

export type SkinTypeId = (typeof SKIN_TYPES)[number]["id"];

export const isSkinType = (v: unknown): v is SkinTypeId => SKIN_TYPES.some((s) => s.id === v);
export const skinName = (id: string) => SKIN_TYPES.find((s) => s.id === id)?.name ?? id;

/** Montech (bundled in /public/fonts), the same family as the lot label. */
const FAMILY = "Montech";

export async function ensureSkinFonts() {
  try {
    await Promise.all([
      document.fonts.load(`600 40px "${FAMILY}"`, "ABCDEFGHIJKLMNOPQRSTUVWXYZ/"),
      document.fonts.load(`400 40px "${FAMILY}"`, "ABCDEFGHIJKLMNOPQRSTUVWXYZ"),
    ]);
  } catch { /* falls back to the system font */ }
}

/** Proportions of the design artwork (324 × 47 px). */
const PILL_RATIO = 47 / 324;  // height / width
const CAP_RATIO = 20 / 47;    // letter height / pill height
const TEXT_MAX = 0.8;         // longest text / pill width

/** Draws a paper-sized skin type sticker. Canvas = (paper width × res) by (paper height × res). */
export function drawSkinLabel(canvas: HTMLCanvasElement, id: SkinTypeId, opts: { res?: number; guide?: boolean } = {}) {
  const res = opts.res ?? 1;
  const ctx = canvas.getContext("2d")!;
  const W = Math.round(canvas.width / res), H = Math.round(canvas.height / res);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Pill: as wide as the sticker less 1 mm each side, centred
  const pw = W - 16;
  const ph = Math.round(pw * PILL_RATIO);
  const px0 = (W - pw) / 2, py0 = Math.round((H - ph) / 2);
  const line = Math.max(2, Math.round(ph / 20)); // outline in dots (2 = 0.25 mm, holds up on thermal paper)
  ctx.strokeStyle = "#000";
  ctx.lineWidth = line * res;
  ctx.beginPath();
  ctx.roundRect((px0 + line / 2) * res, (py0 + line / 2) * res, (pw - line) * res, (ph - line) * res, ((ph - line) / 2) * res);
  ctx.stroke();

  // Text: PIEL + skin type, capital height from the artwork, shrunk if it doesn't fit
  const text = `PIEL ${skinName(id).toUpperCase()}`;
  const font = (size: number) => `600 ${size}px "${FAMILY}", system-ui, sans-serif`;
  ctx.font = font(100);
  const capPer100 = ctx.measureText("PIEL").actualBoundingBoxAscent || 70;
  let size = ((ph * CAP_RATIO) / capPer100) * 100;
  ctx.font = font(size);
  const w = ctx.measureText(text).width;
  if (w > pw * TEXT_MAX) size *= (pw * TEXT_MAX) / w;
  ctx.font = font(size * res);
  const cap = (capPer100 * size) / 100;
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, (W / 2) * res, (py0 + ph / 2 + cap / 2) * res);

  if (opts.guide) drawGuide(ctx, W, H, res);
}
