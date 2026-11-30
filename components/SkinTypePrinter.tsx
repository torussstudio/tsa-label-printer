"use client";

import { useCallback, useMemo, useState } from "react";
import { PageHeader } from "@/components/Nav";
import { BluetoothWarning, PrinterStatus } from "@/components/PrinterProvider";
import {
  PrintBar, STICKER_PAPERS, StickerPreview, TodayStickerPrints, useStickerPrint, useStickerSettings, type StickerDraw,
} from "@/components/StickerKit";
import { SKIN_TYPES, drawSkinLabel, ensureSkinFonts, isSkinType } from "@/lib/skin";

const PAPER = STICKER_PAPERS.skin;

export function SkinTypePrinter() {
  const { settings, update } = useStickerSettings();
  const [qty, setQty] = useState(1);
  const [rev, setRev] = useState(0);
  const refresh = useCallback(() => setRev((r) => r + 1), []);
  const { print, printing, ready } = useStickerPrint(refresh);

  const skin = isSkinType(settings.skinType) ? settings.skinType : SKIN_TYPES[0].id;
  const name = SKIN_TYPES.find((s) => s.id === skin)!.name;
  const draw = useMemo<StickerDraw>(() => (canvas, o) => drawSkinLabel(canvas, skin, o), [skin]);

  const onPrint = () => print({ kind: "skin", item: skin, name, quantity: qty }, draw, ensureSkinFonts);

  return (
    <div className="mx-auto w-full max-w-[1100px] pt-4 pb-10 sm:px-6 sm:pt-6 sm:pb-16 lg:px-8">
      <PageHeader title="Skin type" subtitle={`${PAPER.wMm}×${PAPER.hMm} sticker`}>
        <PrinterStatus />
      </PageHeader>
      <BluetoothWarning />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="self-start border-y border-line bg-white p-4 sm:rounded-2xl sm:border sm:p-5">
          <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Print</h2>

          <div className="mb-4 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Skin type">
            {SKIN_TYPES.map((s, i) => {
              const on = s.id === skin;
              return (
                <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => update("skinType", s.id)}
                  className={`flex min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition ${
                    on ? "border-ink bg-ink text-white" : "border-line bg-white hover:bg-[#f6f5f1]"}`}>
                  <span className={`text-[11px] font-semibold tabular-nums ${on ? "text-white/60" : "text-muted"}`}>{i + 1}</span>
                  <span className="text-sm font-semibold leading-tight">{s.name}</span>
                </button>
              );
            })}
          </div>

          <StickerPreview paper={PAPER} draw={draw} fontsReady={ensureSkinFonts} label={`Skin type label: ${name}`} />

          <PrintBar paper={PAPER} qty={qty} setQty={setQty} onPrint={onPrint} printing={printing}
            blocker={!ready ? "Loading print settings…" : null} />
        </section>

        <TodayStickerPrints kind="skin" rev={rev} />
      </div>
    </div>
  );
}
