import type { Metadata } from "next";
import { SkinTypePrinter } from "@/components/SkinTypePrinter";

export const metadata: Metadata = { title: "Skin type · Lot Label Printer" };

export default function Page() {
  return <SkinTypePrinter />;
}
