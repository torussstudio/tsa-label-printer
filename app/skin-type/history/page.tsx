import type { Metadata } from "next";
import { StickerHistory } from "@/components/StickerHistory";

export const metadata: Metadata = { title: "Skin type history · Lot Label Printer" };

export default function Page() {
  return <StickerHistory kind="skin" />;
}
