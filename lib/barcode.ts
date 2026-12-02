// EAN-13 barcodes for the Spanish pharmacy "Código Nacional" (CN), drawn dot-exact for the NIIMBOT B1.
//
// A CN like 228318.3 is 6 digits + a check digit. Its pharmacy barcode is the EAN-13
// 847000 + those 6 digits + the EAN check digit, which is the same as the CN check digit
// (e.g. 228318.3 → 8470002283183). Shared by the browser and the server.

/** GS1 prefix used for Spanish pharmacy codes. */
export const CN_PREFIX = "847000";

/** EAN-13 check digit for the first 12 digits. */
export function eanCheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

export const isValidEan13 = (code: string) => /^\d{13}$/.test(code) && eanCheckDigit(code) === Number(code[12]);

/** "228318.3" for a pharmacy EAN-13 (847000…), otherwise null. */
export function cnOf(ean: string): string | null {
  return ean.startsWith(CN_PREFIX) && ean.length === 13 ? `${ean.slice(6, 12)}.${ean[12]}` : null;
}

/**
 * What was typed → EAN-13, or an error in words.
 * Accepts a CN (228318.3, 2283183, or 228318 without its check digit) or a full EAN-13
 * (12 digits get their check digit added). Spaces, dots, dashes and a "C.N." in front are ignored.
 */
export function parseBarcodeInput(raw: string): { ean: string } | { error: string } {
  const digits = raw.replace(/^\s*c\.?\s*n\.?\s*:?/i, "").replace(/[\s.\-]/g, "");
  if (!digits) return { error: "Type the CN or EAN-13 number" };
  if (!/^\d+$/.test(digits)) return { error: "Only digits, please (e.g. 228318.3 or 8470002283183)" };
  if (digits.length === 6) {
    const first12 = CN_PREFIX + digits;
    return { ean: first12 + eanCheckDigit(first12) };
  }
  if (digits.length === 7) {
    const first12 = CN_PREFIX + digits.slice(0, 6);
    const check = eanCheckDigit(first12);
    if (check !== Number(digits[6])) return { error: `CN check digit doesn't match: ${digits.slice(0, 6)}.${digits[6]} should end in .${check}` };
    return { ean: first12 + check };
  }
  if (digits.length === 12) return { ean: digits + eanCheckDigit(digits) };
  if (digits.length === 13) {
    if (!isValidEan13(digits)) return { error: `EAN-13 check digit is wrong: the last digit should be ${eanCheckDigit(digits)}` };
    return { ean: digits };
  }
  return { error: "A CN has 7 digits (228318.3) and an EAN-13 has 13" };
}

// ---------------------------------------------------------------------------
// Encoding
// ---------------------------------------------------------------------------

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((c) => c.replace(/./g, (b) => (b === "0" ? "1" : "0")));
const G = R.map((c) => c.split("").reverse().join(""));
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

/** The 95 modules of an EAN-13 ("1" = bar), guards included. */
export function encodeEan13(ean: string): string {
  if (!isValidEan13(ean)) throw new Error(`Not a valid EAN-13: ${ean}`);
  const parity = PARITY[Number(ean[0])];
  let out = "101";
  for (let i = 0; i < 6; i++) out += (parity[i] === "L" ? L : G)[Number(ean[i + 1])];
  out += "01010";
  for (let i = 0; i < 6; i++) out += R[Number(ean[i + 7])];
  return out + "101";
}

/** Module index ranges of the guard bars (they run longer, down between the digits). */
const isGuard = (i: number) => i < 3 || (i >= 45 && i < 50) || i >= 92;

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** Bar (module) width in printer dots: 2 dots = 0.25 mm. 95 modules = 23.75 mm, fits a 30 mm sticker with quiet zones. */
const MODULE_DOTS = 2;

export interface BarcodeDrawOptions {
  /** Canvas pixels per printer dot (preview only). */
  res?: number;
  /** Dashed outline of the sticker (preview only). */
  guide?: boolean;
}

/** Digits font: bundled IBM Plex Mono Bold. */
export const BARCODE_FONT = { family: "IBM Plex Mono", weight: 700 };

export async function ensureBarcodeFont() {
  try {
    await document.fonts.load(`${BARCODE_FONT.weight} 40px "${BARCODE_FONT.family}"`, "0123456789");
  } catch { /* falls back to the system monospace */ }
}

/**
 * Draws a paper-sized barcode label: the EAN-13 bars with its 13 digits underneath, centred.
 * The canvas must be (paper width × res) by (paper height × res); every bar is a whole number of dots.
 */
export function drawBarcodeLabel(canvas: HTMLCanvasElement, ean: string, opts: BarcodeDrawOptions = {}) {
  const res = opts.res ?? 1;
  const m = MODULE_DOTS;
  const ctx = canvas.getContext("2d")!;
  const W = Math.round(canvas.width / res), H = Math.round(canvas.height / res);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";

  const modules = encodeEan13(ean);
  const fs = Math.round(m * 11);            // digit height in dots
  const lead = Math.round(fs * 0.75);       // room for the first digit, left of the bars
  const x0 = Math.round((W - (95 * m + lead)) / 2) + lead;
  const top = Math.round(H * 0.1);
  const bottom = H - Math.round(H * 0.1);
  const barBottom = bottom - fs - Math.round(m * 1.5);
  const guardBottom = barBottom + Math.round(fs * 0.55);

  for (let i = 0; i < 95; i++) {
    if (modules[i] !== "1") continue;
    const yEnd = isGuard(i) ? guardBottom : barBottom;
    ctx.fillRect((x0 + i * m) * res, top * res, m * res, (yEnd - top) * res);
  }

  ctx.font = `${BARCODE_FONT.weight} ${fs * res}px "${BARCODE_FONT.family}", ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const baseline = bottom * res;
  const digitAt = (d: string, centreModules: number) => ctx.fillText(d, (x0 + centreModules * m) * res, baseline);
  ctx.textAlign = "right";
  ctx.fillText(ean[0], (x0 - m) * res, baseline);
  ctx.textAlign = "center";
  for (let i = 0; i < 6; i++) digitAt(ean[i + 1], 3 + 7 * i + 3.5);
  for (let i = 0; i < 6; i++) digitAt(ean[i + 7], 50 + 7 * i + 3.5);

  if (opts.guide) drawGuide(ctx, W, H, res);
}

/** Dashed sticker outline for the on-screen preview. */
export function drawGuide(ctx: CanvasRenderingContext2D, W: number, H: number, res: number) {
  ctx.save();
  ctx.strokeStyle = "rgba(31, 94, 255, .35)";
  ctx.lineWidth = res;
  ctx.setLineDash([4 * res, 4 * res]);
  ctx.strokeRect(res / 2, res / 2, W * res - res, H * res - res);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 2-up strip paper: two 13 × 35 mm stickers side by side, 2 mm apart, barcode vertical
// ---------------------------------------------------------------------------

/** One sticker of the strip roll, in printer dots (8 dots = 1 mm): 13 mm across × 35 mm along the roll. */
export const STRIP_LABEL = { wDots: 104, hDots: 280 };
/** Gap between the two stickers of a row: 2 mm. */
export const STRIP_GAP_DOTS = 16;
/** Left edge (dots) of each sticker on the 28 mm wide row. */
export const STRIP_SLOTS = [0, STRIP_LABEL.wDots + STRIP_GAP_DOTS];

/**
 * Draws `drawOne` (a horizontal 35 × 13 mm label) turned 90° clockwise into each sticker of the row.
 * The canvas must be 28 × 35 mm (224 × 280 dots) × res. The turn is an exact matrix, so dots stay whole.
 */
function drawStrip(canvas: HTMLCanvasElement, res: number, drawOne: (c: HTMLCanvasElement) => void, guide: boolean) {
  const { wDots, hDots } = STRIP_LABEL;
  const one = document.createElement("canvas");
  one.width = hDots * res;   // drawn lying down: 35 mm wide …
  one.height = wDots * res;  // … 13 mm high
  drawOne(one);

  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  for (const sx of STRIP_SLOTS) {
    // (x, y) → (sx + wDots − y, x): 90° clockwise, the top of the lying label ends up on the right
    ctx.setTransform(0, 1, -1, 0, (sx + wDots) * res, 0);
    ctx.drawImage(one, 0, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (guide) {
    ctx.save();
    ctx.strokeStyle = "rgba(31, 94, 255, .35)";
    ctx.lineWidth = res;
    ctx.setLineDash([4 * res, 4 * res]);
    for (const sx of STRIP_SLOTS) ctx.strokeRect(sx * res + res / 2, res / 2, wDots * res - res, hDots * res - res);
    ctx.restore();
  }
}

/** A row of the strip roll: the same EAN-13 on both stickers, bars running along the 35 mm side. */
export function drawBarcodeStrip(canvas: HTMLCanvasElement, ean: string, opts: BarcodeDrawOptions = {}) {
  const res = opts.res ?? 1;
  drawStrip(canvas, res, (one) => drawBarcodeLabel(one, ean, { res }), !!opts.guide);
}

/** Alignment test for the strip roll: a frame 1 mm inside each sticker, a centre cross and mm ticks. */
export function drawStripAlignmentTest(canvas: HTMLCanvasElement, drawTest: (c: HTMLCanvasElement) => void) {
  const { wDots, hDots } = STRIP_LABEL;
  const one = document.createElement("canvas");
  one.width = wDots;
  one.height = hDots;
  drawTest(one);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const sx of STRIP_SLOTS) ctx.drawImage(one, sx, 0);
}
