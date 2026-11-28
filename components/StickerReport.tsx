"use client";

import { useEffect, useState } from "react";
import { showToast } from "@/components/Toast";
import { errorText, fetchStickerPrints, type StickerKind, type StickerPrint } from "@/lib/api";
import { cnOf } from "@/lib/barcode";

const KINDS: { kind: StickerKind; title: string }[] = [
  { kind: "barcode", title: "Barcode labels" },
  { kind: "skin", title: "Skin type labels" },
];

/** Barcode and skin type stickers printed between two days (Spain time), per item. */
export function StickerReport({ from, to }: { from: string; to: string }) {
  const [jobs, setJobs] = useState<StickerPrint[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchStickerPrints(from, to)
      .then((r) => { if (!cancelled) setJobs(r); })
      .catch((e) => { if (!cancelled) showToast("error", errorText(e)); });
    return () => { cancelled = true; };
  }, [from, to]);

  const printed = jobs?.filter((j) => j.status === "printed") ?? [];
  return (
    <section className="mt-3 grid gap-3 border-y border-line bg-white p-4 sm:mt-4 sm:grid-cols-2 sm:gap-4 sm:rounded-2xl sm:border sm:p-5">
      {KINDS.map(({ kind, title }) => {
        const items = new Map<string, { name: string; n: number }>();
        for (const j of printed.filter((x) => x.kind === kind)) {
          const it = items.get(j.item) ?? { name: j.name, n: 0 };
          it.n += j.quantity;
          items.set(j.item, it);
        }
        const rows = [...items.entries()].sort((a, b) => b[1].n - a[1].n);
        const total = rows.reduce((s, [, r]) => s + r.n, 0);
        return (
          <div key={kind} className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{title}</h2>
              <span className="text-sm font-semibold tabular-nums">{total}</span>
            </div>
            <ul className="divide-y divide-line rounded-xl border border-line text-sm">
              {rows.map(([item, r]) => (
                <li key={item} className="flex items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{r.name}</p>
                    {kind === "barcode" && <p className="truncate font-mono text-xs text-muted">{cnOf(item) ? `C.N. ${cnOf(item)}` : item}</p>}
                  </div>
                  <span className="font-semibold tabular-nums">{r.n}</span>
                </li>
              ))}
              {jobs && rows.length === 0 && <li className="px-3 py-5 text-center text-muted">None printed in this period.</li>}
              {!jobs && <li className="px-3 py-5 text-center text-muted">Loading…</li>}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
