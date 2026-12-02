"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlignmentDialog } from "@/components/AlignmentDialog";
import { PageHeader } from "@/components/Nav";
import { BluetoothWarning, PrinterStatus } from "@/components/PrinterProvider";
import { usePrinter } from "@/components/PrinterProvider";
import {
  PrintBar, STICKER_PAPERS, StickerPreview, TodayStickerPrints, useStickerPrint, useStickerSettings,
  type StickerDraw, type StickerPaper,
} from "@/components/StickerKit";
import { showToast } from "@/components/Toast";
import { deleteBarcode, errorText, fetchBarcodes, saveBarcode, type Barcode } from "@/lib/api";
import { cnOf, drawBarcodeLabel, drawBarcodeStrip, drawStripAlignmentTest, ensureBarcodeFont, parseBarcodeInput } from "@/lib/barcode";
import { drawAlignmentTest } from "@/lib/label";

/** 8470002283183 → "8 470002 283183" (as printed under the bars). */
const spaced = (ean: string) => `${ean[0]} ${ean.slice(1, 7)} ${ean.slice(7)}`;

type Form = { id: number | null; name: string; code: string };
const EMPTY: Form = { id: null, name: "", code: "" };

/** Paper rolls the barcode can be printed on, picked on the page. */
type BarcodePaperId = "standard" | "strip";
const BARCODE_PAPERS: Record<BarcodePaperId, { name: string; subtitle: string; paper: StickerPaper; draw: typeof drawBarcodeLabel }> = {
  standard: {
    name: "40×30 · Horizontal",
    subtitle: "40×30 sticker",
    paper: STICKER_PAPERS.barcode,
    draw: drawBarcodeLabel,
  },
  strip: {
    name: "13×35 · Vertical (2 per row)",
    subtitle: "13×35 stickers, 2 per row",
    // A row of the 2-up roll: 13 + 2 + 13 mm across, 35 mm along, white stickers with gaps
    paper: {
      wMm: 28, hMm: 35, paper: "gaps",
      note: "13 × 35 mm white stickers, 2 per row: both get the same barcode and count as 1. Darkness is the one set on the Labels page; this roll has its own alignment.",
    },
    draw: drawBarcodeStrip,
  },
};
const isPaperId = (v: unknown): v is BarcodePaperId => v === "standard" || v === "strip";

export function BarcodePrinter() {
  const { settings, update } = useStickerSettings();
  const [barcodes, setBarcodes] = useState<Barcode[] | null>(null);
  const [qty, setQty] = useState(1);
  const [rev, setRev] = useState(0);
  const refresh = useCallback(() => setRev((r) => r + 1), []);
  const { print, printTest, printing, ready } = useStickerPrint(refresh);
  const { conn } = usePrinter();
  const paperId: BarcodePaperId = isPaperId(settings.barcodePaper) ? settings.barcodePaper : "standard";
  const PAPER = BARCODE_PAPERS[paperId].paper;
  const drawFn = BARCODE_PAPERS[paperId].draw;
  const stripCal = settings.stripCal ?? { x: 0, y: 0 };
  const [alignOpen, setAlignOpen] = useState(false);
  const setStripCal = (axis: "x" | "y", v: number) => {
    const next = Math.round(Math.max(-8, Math.min(8, v)) * 2) / 2; // 0.5 mm steps, ±8 mm
    update("stripCal", { ...stripCal, [axis]: next });
  };

  useEffect(() => {
    fetchBarcodes().then(setBarcodes).catch((e) => showToast("error", `Database: ${errorText(e)}`));
  }, []);

  const selected = barcodes?.find((b) => b.id === settings.barcodeId) ?? barcodes?.[0] ?? null;
  const code = selected?.code ?? null;

  const draw = useMemo<StickerDraw | null>(() => code
    ? (canvas, o) => drawFn(canvas, code, o)
    : null, [code, drawFn]);

  const blocker = !barcodes ? "Loading barcodes…" : !selected ? "Add a barcode first" : !ready ? "Loading print settings…" : null;
  const onPrint = () => {
    if (!selected || !draw) return;
    print({ kind: "barcode", item: selected.code, name: selected.name, quantity: qty }, draw, ensureBarcodeFont,
      paperId === "strip" ? { paper: PAPER, cal: stripCal } : {});
  };

  // List: search + add / edit form
  const [q, setQ] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const digits = q.replace(/\D/g, "");
    return (barcodes ?? []).filter((b) => {
      const hay = `${b.name} ${b.code} ${cnOf(b.code) ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w)) || (digits.length >= 3 && b.code.includes(digits));
    });
  }, [barcodes, q]);

  const parsed = form && form.code.trim() ? parseBarcodeInput(form.code) : null;
  const formError = !form ? null
    : !form.name.trim() ? "Give it a product name"
    : !parsed ? "Type the CN (228318.3) or EAN-13 number"
    : "error" in parsed ? parsed.error : null;

  const openForm = (f: Form) => { setForm(f); setConfirmDelete(false); };
  const onSave = async () => {
    if (!form || formError || saving) return;
    setSaving(true);
    try {
      const saved = await saveBarcode(form.id, { name: form.name.trim(), code: form.code });
      setBarcodes((list) => {
        const rest = (list ?? []).filter((b) => b.id !== saved.id);
        return form.id === null ? [...rest, saved] : (list ?? []).map((b) => (b.id === saved.id ? saved : b));
      });
      update("barcodeId", saved.id);
      showToast("success", form.id === null ? `Barcode added: ${saved.name}` : `Saved: ${saved.name}`);
      setForm(null);
    } catch (e) {
      showToast("error", errorText(e));
    } finally {
      setSaving(false);
    }
  };
  const onDelete = async () => {
    if (!form || form.id === null) return;
    if (!confirmDelete) { setConfirmDelete(true); return; }
    setSaving(true);
    try {
      await deleteBarcode(form.id);
      setBarcodes((list) => (list ?? []).filter((b) => b.id !== form.id));
      showToast("success", `Deleted: ${form.name}`);
      setForm(null);
    } catch (e) {
      showToast("error", errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const input = "h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-ink";

  return (
    <div className="mx-auto w-full max-w-[1100px] pt-4 pb-10 sm:px-6 sm:pt-6 sm:pb-16 lg:px-8">
      <PageHeader title="Barcode" subtitle={`EAN-13 · ${BARCODE_PAPERS[paperId].subtitle}`}>
        <PrinterStatus />
      </PageHeader>
      <BluetoothWarning />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3 self-start sm:gap-4">
          <section className="border-y border-line bg-white p-4 sm:rounded-2xl sm:border sm:p-5">
            <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Print</h2>

            <div role="radiogroup" aria-label="Paper" className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-page p-1">
              {(Object.keys(BARCODE_PAPERS) as BarcodePaperId[]).map((id) => (
                <button key={id} type="button" role="radio" aria-checked={paperId === id} disabled={printing}
                  onClick={() => update("barcodePaper", id)}
                  className={`h-10 rounded-lg px-2 text-xs font-semibold transition sm:text-sm ${
                    paperId === id ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
                  {BARCODE_PAPERS[id].name}
                </button>
              ))}
            </div>

            {barcodes && barcodes.length > 0 && (
              <select aria-label="Product" value={selected?.id ?? ""} onChange={(e) => update("barcodeId", Number(e.target.value))}
                className="mb-3 h-11 w-full rounded-lg border border-line bg-white px-3 text-sm font-semibold outline-none focus:border-ink">
                {barcodes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            )}

            <StickerPreview paper={PAPER} draw={draw} fontsReady={ensureBarcodeFont} label={selected ? `Barcode label for ${selected.name}` : "No barcode selected"} />

            {selected ? (
              <dl className="mt-3 grid grid-cols-2 gap-2 text-center text-xs">
                <div className="rounded-lg bg-page px-2 py-1.5"><dt className="text-muted">EAN-13</dt><dd className="font-mono font-semibold">{selected.code}</dd></div>
                <div className="rounded-lg bg-page px-2 py-1.5"><dt className="text-muted">C.N.</dt><dd className="font-mono font-semibold">{cnOf(selected.code) ?? "—"}</dd></div>
              </dl>
            ) : barcodes && (
              <p className="mt-3 text-center text-sm text-muted">No barcodes yet. Add one in the list.</p>
            )}

            <PrintBar paper={PAPER} qty={qty} setQty={setQty} onPrint={onPrint} printing={printing} blocker={blocker} />

            {paperId === "strip" && (
              <>
                <button type="button" onClick={() => setAlignOpen(true)}
                  className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white text-sm hover:bg-[#f6f5f1]">
                  <span className="font-semibold">Alignment · 13×35 roll</span>
                  <span className="text-xs text-muted tabular-nums">{stripCal.x > 0 ? "+" : ""}{stripCal.x} / {stripCal.y > 0 ? "+" : ""}{stripCal.y} mm</span>
                </button>
                <AlignmentDialog
                  open={alignOpen}
                  onClose={() => setAlignOpen(false)}
                  paperName="13 × 35 mm strip (2 per row)"
                  cal={stripCal}
                  onMove={(axis, d) => setStripCal(axis, stripCal[axis] + d)}
                  onReset={() => update("stripCal", { x: 0, y: 0 })}
                  onTest={() => printTest(PAPER, stripCal, (c) => drawStripAlignmentTest(c, drawAlignmentTest))}
                  canTest={conn === "connected" && !printing}
                  testHint={conn !== "connected" ? "Connect the printer first." : null}
                  message={null}
                />
              </>
            )}
          </section>

          <TodayStickerPrints kind="barcode" rev={rev} detail={(j) => spaced(j.item)} />
        </div>

        <section className="self-start border-y border-line bg-white p-4 sm:rounded-2xl sm:border sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Barcodes {barcodes && <span className="tabular-nums">· {barcodes.length}</span>}</h2>
            {!form && (
              <button type="button" onClick={() => openForm(EMPTY)}
                className="h-9 rounded-lg bg-ink px-3 text-sm font-semibold text-white hover:brightness-125">+ New barcode</button>
            )}
          </div>

          {form && (
            <div className="mb-4 rounded-xl border border-line bg-page p-3.5">
              <p className="mb-2.5 text-sm font-semibold">{form.id === null ? "New barcode" : "Edit barcode"}</p>
              <label className="mb-2.5 block text-xs font-semibold text-muted">
                Product name
                <input className={`${input} mt-1 font-normal text-ink`} value={form.name} maxLength={80} autoFocus
                  placeholder="e.g. Ageless Lift Cream · Piel Grasa 30 ml"
                  onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="block text-xs font-semibold text-muted">
                Barcode number (C.N. or EAN-13)
                <input className={`${input} mt-1 font-mono font-normal text-ink`} value={form.code} inputMode="decimal" maxLength={20}
                  placeholder="228318.3 or 8470002283183"
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") onSave(); }} />
              </label>
              <p className={`mt-1.5 min-h-4 text-xs ${parsed && "ean" in parsed ? "text-ok" : "text-err"}`}>
                {parsed && "ean" in parsed
                  ? <>EAN-13 <span className="font-mono font-semibold">{parsed.ean}</span>{cnOf(parsed.ean) && <> · C.N. {cnOf(parsed.ean)}</>}</>
                  : form.code.trim() ? formError : ""}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" onClick={onSave} disabled={!!formError || saving}
                  className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">
                  {saving ? "Saving…" : form.id === null ? "Generate & save" : "Save changes"}
                </button>
                <button type="button" onClick={() => setForm(null)} disabled={saving}
                  className="h-10 rounded-lg border border-line bg-white px-4 text-sm font-semibold hover:bg-[#f6f5f1]">Cancel</button>
                {form.id !== null && (
                  <button type="button" onClick={onDelete} disabled={saving}
                    className={`ml-auto h-10 rounded-lg px-3 text-sm font-semibold ${confirmDelete ? "bg-err text-white" : "text-err hover:bg-err/10"}`}>
                    {confirmDelete ? "Tap again to delete" : "Delete"}
                  </button>
                )}
              </div>
            </div>
          )}

          <input type="search" className={input} placeholder="Search name, C.N. or EAN…" value={q} onChange={(e) => setQ(e.target.value)}
            aria-label="Search barcodes" />

          <ul className="mt-2 max-h-[560px] divide-y divide-line overflow-y-auto">
            {shown.map((b) => {
              const on = b.id === selected?.id;
              return (
                <li key={b.id} className={`flex items-center gap-2 rounded-lg ${on ? "bg-ink/[.06]" : ""}`}>
                  <button type="button" onClick={() => update("barcodeId", b.id)} aria-pressed={on}
                    className="min-w-0 flex-1 px-2.5 py-2.5 text-left">
                    <p className={`truncate text-sm ${on ? "font-semibold" : "font-medium"}`}>{b.name}</p>
                    <p className="truncate font-mono text-xs text-muted">{b.code}{cnOf(b.code) && <> · C.N. {cnOf(b.code)}</>}</p>
                  </button>
                  <button type="button" onClick={() => openForm({ id: b.id, name: b.name, code: b.code })}
                    className="mr-1 h-8 shrink-0 rounded-lg px-2.5 text-xs font-semibold text-accent hover:bg-accent/10">Edit</button>
                </li>
              );
            })}
            {barcodes && shown.length === 0 && (
              <li className="py-6 text-center text-sm text-muted">{barcodes.length ? "No barcode matches." : "No barcodes yet."}</li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
