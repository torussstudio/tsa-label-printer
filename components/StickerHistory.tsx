"use client";

// History of barcode or skin type sticker prints: pick a period (or dates), see labels per product,
// every print job, and download it all as CSV.
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/Nav";
import { showToast } from "@/components/Toast";
import { errorText, fetchStickerPrints, type StickerKind, type StickerPrint } from "@/lib/api";
import { cnOf } from "@/lib/barcode";
import { addDays, toDay } from "@/lib/label";

type Range = { from: string; to: string };

const PERIODS: { id: string; label: string; make: (d: Date) => Range }[] = [
  { id: "today", label: "Today", make: (d) => ({ from: toDay(d), to: toDay(d) }) },
  { id: "week", label: "This week", make: (d) => {
    const monday = addDays(d, -((d.getDay() + 6) % 7));
    return { from: toDay(monday), to: toDay(addDays(monday, 6)) };
  } },
  { id: "this-month", label: "This month", make: (d) => ({ from: toDay(new Date(d.getFullYear(), d.getMonth(), 1)), to: toDay(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }) },
  { id: "last-month", label: "Last month", make: (d) => ({ from: toDay(new Date(d.getFullYear(), d.getMonth() - 1, 1)), to: toDay(new Date(d.getFullYear(), d.getMonth(), 0)) }) },
  { id: "this-year", label: "This year", make: (d) => ({ from: `${d.getFullYear()}-01-01`, to: `${d.getFullYear()}-12-31` }) },
];

const TITLES: Record<StickerKind, string> = { barcode: "Barcode", skin: "Skin type" };

const STATUS: Record<StickerPrint["status"], { label: string; cls: string }> = {
  printed: { label: "Printed", cls: "bg-ok/10 text-ok" },
  failed: { label: "Failed", cls: "bg-err/10 text-err" },
  pending: { label: "Not finished", cls: "bg-warn/10 text-warn" },
};

const dateTime = (iso: string) => {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
  };
};

/** "C.N. 228318.3" for a pharmacy barcode, the EAN-13 otherwise; nothing for skin types. */
const codeText = (j: Pick<StickerPrint, "kind" | "item">) =>
  j.kind === "barcode" ? (cnOf(j.item) ? `C.N. ${cnOf(j.item)}` : j.item) : "";

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function downloadCsv(kind: StickerKind, jobs: StickerPrint[], range: Range) {
  const head = ["Date", "Time", "Product", ...(kind === "barcode" ? ["EAN-13", "C.N."] : []), "Labels", "Status"];
  const lines = jobs.map((j) => {
    const { date, time } = dateTime(j.printedAt);
    return [date, time, j.name, ...(kind === "barcode" ? [j.item, cnOf(j.item) ?? ""] : []), j.quantity, j.status]
      .map(csvCell).join(",");
  });
  const blob = new Blob(["﻿" + [head.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${kind === "barcode" ? "barcode" : "skin-type"}-labels-${range.from}-to-${range.to}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function StickerHistory({ kind }: { kind: StickerKind }) {
  const [periodId, setPeriodId] = useState<string>("this-month");
  const [custom, setCustom] = useState<Range | null>(null);
  const [range, setRange] = useState<Range | null>(null);
  const [jobs, setJobs] = useState<StickerPrint[] | null>(null);
  const [item, setItem] = useState<string>(""); // "" = every product

  // Worked out on the client only, so the dates follow the device's clock
  useEffect(() => {
    if (periodId === "custom") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- needs the client clock
      if (custom && custom.from && custom.to && custom.from <= custom.to) setRange(custom);
      return;
    }
    const p = PERIODS.find((x) => x.id === periodId) ?? PERIODS[2];
    setRange(p.make(new Date()));
  }, [periodId, custom]);

  useEffect(() => {
    if (!range) return;
    let cancelled = false;
    fetchStickerPrints(range.from, range.to, kind)
      .then((r) => { if (!cancelled) setJobs(r); })
      .catch((e) => { if (!cancelled) showToast("error", errorText(e)); });
    return () => { cancelled = true; };
  }, [range, kind]);

  const printed = useMemo(() => jobs?.filter((j) => j.status === "printed") ?? [], [jobs]);
  const byItem = useMemo(() => {
    const m = new Map<string, { name: string; labels: number; jobs: number }>();
    for (const j of printed) {
      const r = m.get(j.item) ?? { name: j.name, labels: 0, jobs: 0 };
      r.labels += j.quantity;
      r.jobs += 1;
      m.set(j.item, r);
    }
    return [...m.entries()].sort((a, b) => b[1].labels - a[1].labels);
  }, [printed]);
  const total = printed.reduce((s, j) => s + j.quantity, 0);
  const top = Math.max(1, ...byItem.map(([, r]) => r.labels));
  const shownJobs = useMemo(() => (jobs ?? []).filter((j) => !item || j.item === item), [jobs, item]);
  const itemOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const j of jobs ?? []) if (!m.has(j.item)) m.set(j.item, j.name);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [jobs]);

  const chip = (on: boolean) =>
    `h-10 rounded-lg border px-3.5 text-sm font-semibold transition ${on ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-[#f6f5f1]"}`;
  const dateInput = "h-10 rounded-lg border border-line bg-white px-2.5 text-sm outline-none focus:border-ink";

  return (
    <div className="mx-auto w-full max-w-[1100px] pt-4 pb-10 sm:px-6 sm:pt-6 sm:pb-16 lg:px-8">
      <PageHeader title={TITLES[kind]} subtitle="history" />

      <section className="border-y border-line bg-white p-4 sm:rounded-2xl sm:border sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {PERIODS.map((p) => (
            <button key={p.id} type="button" onClick={() => setPeriodId(p.id)} className={chip(p.id === periodId)}>{p.label}</button>
          ))}
          <button type="button" className={chip(periodId === "custom")}
            onClick={() => { setPeriodId("custom"); setCustom((c) => c ?? range); }}>Dates…</button>
          <button type="button" onClick={() => range && jobs && downloadCsv(kind, shownJobs, range)} disabled={!jobs || shownJobs.length === 0}
            className="ml-auto h-10 rounded-lg px-3 text-sm font-semibold text-accent hover:underline disabled:opacity-45">
            Download CSV
          </button>
        </div>

        {periodId === "custom" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2 text-muted">From
              <input type="date" className={dateInput} value={custom?.from ?? ""} max={custom?.to || undefined}
                onChange={(e) => setCustom((c) => ({ from: e.target.value, to: c?.to ?? e.target.value }))} />
            </label>
            <label className="flex items-center gap-2 text-muted">To
              <input type="date" className={dateInput} value={custom?.to ?? ""} min={custom?.from || undefined}
                onChange={(e) => setCustom((c) => ({ from: c?.from ?? e.target.value, to: e.target.value }))} />
            </label>
          </div>
        )}

        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          {([["Labels printed", total], ["Print jobs", printed.length], [kind === "barcode" ? "Products" : "Skin types", byItem.length]] as const).map(([k, v]) => (
            <div key={k} className="rounded-lg bg-page px-2 py-3">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{jobs ? v : "–"}</dd>
            </div>
          ))}
        </dl>

        <h2 className="mt-5 mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Labels per {kind === "barcode" ? "product" : "skin type"}</h2>
        <ul className="divide-y divide-line rounded-xl border border-line text-sm">
          {byItem.map(([key, r]) => (
            <li key={key} className="px-3 py-2.5">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.name}</p>
                  {kind === "barcode" && <p className="truncate font-mono text-xs text-muted">{codeText({ kind, item: key })}</p>}
                </div>
                <span className="text-xs text-muted tabular-nums">{r.jobs} job{r.jobs === 1 ? "" : "s"}</span>
                <span className="w-14 text-right font-semibold tabular-nums">{r.labels}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eceae4]">
                <div className="h-full rounded-full bg-accent" style={{ width: `${(r.labels / top) * 100}%` }} />
              </div>
            </li>
          ))}
          {jobs && byItem.length === 0 && <li className="px-3 py-8 text-center text-muted">No labels printed in this period.</li>}
          {!jobs && <li className="px-3 py-8 text-center text-muted">Loading…</li>}
        </ul>
      </section>

      <section className="mt-3 border-y border-line bg-white p-4 sm:mt-4 sm:rounded-2xl sm:border sm:p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
            Print jobs {jobs && <span className="tabular-nums">· {shownJobs.length}</span>}
          </h2>
          {itemOptions.length > 1 && (
            <select aria-label="Filter by product" value={item} onChange={(e) => setItem(e.target.value)}
              className="h-9 max-w-full rounded-lg border border-line bg-white px-2.5 text-sm outline-none focus:border-ink">
              <option value="">Every {kind === "barcode" ? "product" : "skin type"}</option>
              {itemOptions.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
            </select>
          )}
        </div>
        <ul className="divide-y divide-line">
          {shownJobs.map((j) => {
            const { date, time } = dateTime(j.printedAt);
            return (
              <li key={j.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-sm">
                <span className="w-24 shrink-0 text-xs leading-tight text-muted tabular-nums">{date}<br />{time}</span>
                <div className="min-w-0 flex-1 basis-44">
                  <p className="truncate font-semibold">{j.name}</p>
                  {kind === "barcode" && <p className="truncate font-mono text-xs text-muted">{codeText(j)}</p>}
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[j.status].cls}`}>{STATUS[j.status].label}</span>
                <span className="w-12 text-right font-semibold tabular-nums">×{j.quantity}</span>
              </li>
            );
          })}
          {jobs && shownJobs.length === 0 && <li className="py-8 text-center text-sm text-muted">Nothing printed in this period.</li>}
        </ul>
        <p className="mt-2 text-xs text-muted">Totals count finished prints only. Days follow Spain time, like the lot labels.</p>
      </section>
    </div>
  );
}
