import type { Metadata } from "next";
import { StickerHistory } from "@/components/StickerHistory";

export const metadata: Metadata = { title: "Barcode history · Lot Label Printer" };

export default function Page() {
  return <StickerHistory kind="barcode" />;
}
