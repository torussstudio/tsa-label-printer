"use client";

// One printer connection for the whole app. It lives in the root layout, so moving between
// Labels, Barcode and Skin type keeps the printer connected.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { showToast } from "@/components/Toast";
import { errorText } from "@/lib/api";
import { HEAD_DOTS } from "@/lib/label";
import { connectPrinter, isWebBluetoothSupported, type PrinterClient } from "@/lib/printer";

export type Conn = "idle" | "connecting" | "connected";

interface PrinterState {
  conn: Conn;
  model?: string;
  /** Print progress 0–100, null when not printing. */
  progress: number | null;
  setProgress: (p: number | null) => void;
  supported: boolean;
  /** The connected client, or null. */
  client: () => PrinterClient | null;
  /** Printhead width reported by the connected printer (B1 = 384 dots). */
  headDots: () => number;
  /** Connects (opens the browser's Bluetooth picker) or, when connected, disconnects. Call from a click. */
  toggle: () => Promise<void>;
}

const Ctx = createContext<PrinterState | null>(null);

export function PrinterProvider({ children }: { children: React.ReactNode }) {
  const clientRef = useRef<PrinterClient | null>(null);
  const [conn, setConn] = useState<Conn>("idle");
  const [model, setModel] = useState<string>();
  const [progress, setProgress] = useState<number | null>(null);
  const [supported, setSupported] = useState(true);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection is client-only
  useEffect(() => setSupported(isWebBluetoothSupported()), []);

  const toggle = useCallback(async () => {
    if (conn === "connected") {
      try { await clientRef.current?.disconnect(); } catch { /* ignore */ }
      return;
    }
    if (conn === "connecting") return;
    setConn("connecting");
    try {
      const { client, model } = await connectPrinter({
        onDisconnect: () => { clientRef.current = null; setConn("idle"); setModel(undefined); },
        onProgress: (p) => setProgress(p),
      });
      clientRef.current = client;
      setModel(model);
      setConn("connected");
    } catch (e) {
      setConn("idle");
      const text = errorText(e);
      if (!/cancel/i.test(text)) showToast("error", `Couldn't connect: ${text}`);
    }
  }, [conn]);

  const value = useMemo<PrinterState>(() => ({
    conn, model, progress, setProgress, supported, toggle,
    client: () => clientRef.current,
    headDots: () => clientRef.current?.getModelMetadata()?.printheadPixels ?? HEAD_DOTS,
  }), [conn, model, progress, supported, toggle]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrinter(): PrinterState {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePrinter must be used inside <PrinterProvider>");
  return v;
}

/** Green / amber / grey dot with "Connected · B1", for page headers. */
export function PrinterStatus() {
  const { conn, model } = usePrinter();
  const dot = conn === "connected" ? "bg-ok" : conn === "connecting" ? "bg-warn" : "bg-neutral-400";
  const text = conn === "connected" ? `Connected${model ? ` · ${model}` : ""}` : conn === "connecting" ? "Connecting…" : "Not connected";
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted">
      <span className={`size-2.5 rounded-full ${dot}`} />
      {text}
    </span>
  );
}

/** The Web Bluetooth warning shown on pages that print. */
export function BluetoothWarning() {
  const { supported } = usePrinter();
  if (supported) return null;
  return (
    <div className="mx-4 mb-4 rounded-xl border border-[#f1d3a1] bg-[#fff4e0] px-3 py-2.5 text-sm text-[#6d4300] sm:mx-0">
      This browser doesn&apos;t support Web Bluetooth. Use Chrome or Edge on Android, Windows, Mac or Linux, and open
      this page over HTTPS. iPhone/Safari won&apos;t work.
    </div>
  );
}
