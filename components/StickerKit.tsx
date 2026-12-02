"use client";

// Shared parts of the Barcode and Skin type pages: preview, print flow, quantity + print bar, today's jobs.
import { useCallback, useEffect, useRef, useState } from "react";
import { usePrinter } from "@/components/PrinterProvider";
import { showToast } from "@/components/Toast";
import { useDbSetting, useTemplate } from "@/hooks/useTemplate";
import {
  errorText, fetchTodayStickerPrints, finishStickerPrint, startStickerPrint, type StickerKind, type StickerPrint,
} from "@/lib/api";
import { DEFAULT_CALIBRATION, DOTS_PER_MM, MAX_QTY, composeForPrinter, type LabelPaper } from "@/lib/label";
import { printCanvas } from "@/lib/printer";
import type { SkinTypeId } from "@/lib/skin";

export interface StickerPaper {
  wMm: number;
  hMm: number;
  paper: LabelPaper;
  /** Line under the print button; defaults to "<w> × <h> mm transparent sticker…". */
  note?: string;
}

/** Sticker paper per kind, both transparent: barcode 40 × 30 mm, skin type 30 × 20 mm. */
export const STICKER_PAPERS: Record<StickerKind, StickerPaper> = {
  barcode: { wMm: 40, hMm: 30, paper: "transparent" },
  skin: { wMm: 30, hMm: 20, paper: "transparent" },
};
const dots = (p: StickerPaper) => ({ pw: p.wMm * DOTS_PER_MM, ph: p.hMm * DOTS_PER_MM });
const SMOOTH_RES = 4;

/** Draws one sticker on a paper-sized canvas. `res` = canvas pixels per printer dot. */
export type StickerDraw = (canvas: HTMLCanvasElement, opts: { res: number; guide: boolean }) => void;

/** Choices on the Barcode and Skin type pages, shared by every device. */
export interface StickerSettings {
  barcodeId?: number;
  skinType?: SkinTypeId;
  /** Paper chosen on the Barcode page (see BARCODE_PAPERS). */
  barcodePaper?: string;
  /** Alignment of the 13 × 35 mm strip roll, mm (its own, so the white 4 × 3 labels keep theirs). */
  stripCal?: { x: number; y: number };
}

export function useStickerSettings() {
  const { value, update, error } = useDbSetting<StickerSettings>("stickers", {}, "tsa-sticker-settings-v1");
  useEffect(() => { if (error) showToast("error", error); }, [error]);
  return { settings: value, update };
}

export const clampQty = (v: number) => Math.min(MAX_QTY, Math.max(1, Number.isFinite(v) ? Math.floor(v) : 1));

/** On-screen sticker, drawn smooth at 4× the printer resolution. `draw` null = blank. */
export function StickerPreview({ draw, fontsReady, label, paper }: { draw: StickerDraw | null; fontsReady: () => Promise<void>; label: string; paper: StickerPaper }) {
  const { pw: PW, ph: PH } = dots(paper);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    if (!draw) { c.getContext("2d")?.clearRect(0, 0, c.width, c.height); return; }
    let cancelled = false;
    let frame = 0;
    fontsReady().then(() => {
      if (!cancelled) frame = requestAnimationFrame(() => { if (!cancelled && ref.current) draw(ref.current, { res: SMOOTH_RES, guide: true }); });
    });
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [draw, fontsReady, PW, PH]);
  return (
    <div className="grid place-items-center rounded-xl bg-[repeating-conic-gradient(#eeece6_0%_25%,#f7f6f2_0%_50%)] bg-[length:16px_16px] p-3 sm:p-5">
      <canvas key={`${PW}x${PH}`} ref={ref} width={PW * SMOOTH_RES} height={PH * SMOOTH_RES} style={{ aspectRatio: `${PW} / ${PH}` }}
        aria-label={label}
        className="w-full max-w-[380px] rounded-md bg-white shadow-[0_1px_2px_rgba(0,0,0,.08),0_6px_20px_rgba(0,0,0,.08)]" />
    </div>
  );
}

/**
 * Print flow for stickers: records a pending job, prints, then marks it printed (or failed).
 * Darkness and the white-sticker alignment come from the label template (set on the Labels page).
 */
export function useStickerPrint(onDone: () => void) {
  const printer = usePrinter();
  const { tpl, loaded } = useTemplate();
  const [printing, setPrinting] = useState(false);

  /** `paper` / `cal` override the kind's default paper and the Labels-page alignment for that paper. */
  const print = useCallback(async (
    job: { kind: StickerKind; item: string; name: string; quantity: number },
    draw: StickerDraw,
    fontsReady: () => Promise<void>,
    override: { paper?: StickerPaper; cal?: { x: number; y: number } } = {},
  ) => {
    const client = printer.client();
    if (!client || printing) return;
    const n = clampQty(job.quantity);
    const labels = `${n} label${n > 1 ? "s" : ""}`;
    setPrinting(true);
    printer.setProgress(0);
    let jobId: number | null = null;
    try {
      // The job is recorded while the sticker is drawn (the drawing doesn't depend on the job)
      const record = startStickerPrint({ ...job, quantity: n });
      record.catch(() => { /* handled where it is awaited below */ });
      const paper = override.paper ?? STICKER_PAPERS[job.kind];
      const c = document.createElement("canvas");
      c.width = dots(paper).pw;
      c.height = dots(paper).ph;
      await fontsReady();
      draw(c, { res: 1, guide: false });
      jobId = (await record).id;
      const cal = override.cal ?? (tpl.calibration ?? DEFAULT_CALIBRATION)[paper.paper] ?? { x: 0, y: 0 };
      await printCanvas(client, composeForPrinter(c, cal, printer.headDots()), n, tpl.density, paper.paper);
      printer.setProgress(100);
    } catch (e) {
      if (jobId !== null) finishStickerPrint(jobId, "failed").catch(() => { /* stays "pending", not counted */ });
      showToast("error", `Print failed: ${errorText(e)}`);
      setPrinting(false);
      setTimeout(() => printer.setProgress(null), 1500);
      onDone();
      return;
    }
    try {
      await finishStickerPrint(jobId, "printed");
      showToast("success", `${labels} printed successfully.`);
    } catch (e) {
      showToast("error", `${labels} printed, but not saved to the count: ${errorText(e)}`);
    } finally {
      setPrinting(false);
      setTimeout(() => printer.setProgress(null), 1500);
      onDone();
    }
  }, [printer, printing, tpl.calibration, tpl.density, onDone]);

  /** One unrecorded print (alignment test). */
  const printTest = useCallback(async (paper: StickerPaper, cal: { x: number; y: number }, draw: (c: HTMLCanvasElement) => void) => {
    const client = printer.client();
    if (!client || printing) return;
    setPrinting(true);
    printer.setProgress(0);
    try {
      const c = document.createElement("canvas");
      c.width = dots(paper).pw;
      c.height = dots(paper).ph;
      draw(c);
      await printCanvas(client, composeForPrinter(c, cal, printer.headDots()), 1, tpl.density, paper.paper);
      printer.setProgress(100);
      showToast("success", "Test frame printed.");
    } catch (e) {
      showToast("error", `Print failed: ${errorText(e)}`);
    } finally {
      setPrinting(false);
      setTimeout(() => printer.setProgress(null), 1500);
    }
  }, [printer, printing, tpl.density]);

  return { print, printTest, printing, ready: loaded };
}

/** Quantity stepper, Print, Connect printer and the progress bar. */
export function PrintBar({ qty, setQty, onPrint, printing, blocker, paper }: {
  qty: number;
  setQty: (f: (q: number) => number) => void;
  onPrint: () => void;
  printing: boolean;
  blocker: string | null;
  paper: StickerPaper;
}) {
  const { conn, toggle, progress, supported } = usePrinter();
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-3">
        <div className="flex items-center overflow-hidden rounded-xl border border-line">
          <button type="button" aria-label="Decrease" className="h-13 w-12 bg-[#f6f5f1] text-2xl hover:bg-[#eeece6]"
            onClick={() => setQty((q) => clampQty(q - 1))}>−</button>
          <input type="number" inputMode="numeric" min={1} max={MAX_QTY} value={qty} aria-label="Quantity"
            className="h-13 w-16 border-0 text-center text-xl font-semibold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            onChange={(e) => { const v = Number(e.target.value) || 1; setQty(() => v); }}
            onBlur={() => setQty((q) => clampQty(q))} />
          <button type="button" aria-label="Increase" className="h-13 w-12 bg-[#f6f5f1] text-2xl hover:bg-[#eeece6]"
            onClick={() => setQty((q) => clampQty(q + 1))}>+</button>
        </div>
        <button type="button" disabled={conn !== "connected" || printing || !!blocker} onClick={onPrint}
          title={blocker ?? undefined}
          className="h-13 min-w-40 flex-1 rounded-xl bg-accent text-lg font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">
          {printing ? "Printing…" : `Print ${clampQty(qty)}`}
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {[1, 5, 10, 25, 50, 100].map((n) => (
          <button key={n} type="button" onClick={() => setQty(() => n)}
            className={`h-8 rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition ${
              qty === n ? "border-ink bg-ink text-white" : "border-line bg-white text-muted hover:text-ink"}`}>
            ×{n}
          </button>
        ))}
      </div>
      {blocker && conn === "connected" && <p className="mt-1.5 text-xs text-muted">{blocker}</p>}
      <button type="button" onClick={toggle} disabled={!supported || printing || conn === "connecting"}
        className="mt-2.5 h-13 w-full rounded-xl border border-line bg-white font-semibold hover:bg-[#f6f5f1] disabled:cursor-not-allowed disabled:opacity-45">
        {conn === "connected" ? "Disconnect" : conn === "connecting" ? "Connecting…" : "Connect printer"}
      </button>
      {progress !== null && (
        <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-[#eceae4]">
          <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${progress}%` }} />
        </div>
      )}
      <p className="mt-2.5 text-xs text-muted">
        {paper.note ?? `${paper.wMm} × ${paper.hMm} mm transparent sticker. Darkness and transparent-sticker alignment are the ones set on the Labels page.`}
      </p>
    </>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const STATUS: Record<StickerPrint["status"], { label: string; cls: string }> = {
  printed: { label: "Printed", cls: "bg-ok/10 text-ok" },
  failed: { label: "Failed", cls: "bg-err/10 text-err" },
  pending: { label: "Not finished", cls: "bg-warn/10 text-warn" },
};

/** Today's sticker jobs of one kind, from every device. Reloads when `rev` changes. */
export function TodayStickerPrints({ kind, rev, detail }: { kind: StickerKind; rev: number; detail?: (j: StickerPrint) => string | null }) {
  const [jobs, setJobs] = useState<StickerPrint[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchTodayStickerPrints(kind)
      .then((r) => { if (!cancelled) setJobs(r); })
      .catch((e) => { if (!cancelled) showToast("error", errorText(e)); });
    return () => { cancelled = true; };
  }, [kind, rev]);
  const done = jobs?.filter((j) => j.status === "printed") ?? [];
  const printed = done.reduce((s, j) => s + j.quantity, 0);
  return (
    <section className="border-y border-line bg-white p-4 sm:rounded-2xl sm:border sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Printed today</h2>
        <p className="text-xs text-muted tabular-nums">
          <span className="font-semibold text-ink">{printed}</span> label{printed === 1 ? "" : "s"} · {done.length} job{done.length === 1 ? "" : "s"}
        </p>
      </div>
      {jobs?.length === 0 && <p className="py-4 text-center text-sm text-muted">Nothing printed yet today.</p>}
      <ul className="divide-y divide-line">
        {jobs?.map((j) => (
          <li key={j.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-sm">
            <span className="w-11 shrink-0 text-xs text-muted tabular-nums">{time(j.printedAt)}</span>
            <div className="min-w-0 flex-1 basis-44">
              <p className="truncate font-semibold">{j.name}</p>
              {detail?.(j) && <p className="truncate font-mono text-xs text-muted">{detail(j)}</p>}
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[j.status].cls}`}>{STATUS[j.status].label}</span>
            <span className="w-12 text-right font-semibold tabular-nums">×{j.quantity}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
