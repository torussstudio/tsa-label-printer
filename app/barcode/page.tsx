import type { Metadata } from "next";
import { BarcodePrinter } from "@/components/BarcodePrinter";

export const metadata: Metadata = { title: "Barcode · Lot Label Printer" };

export default function Page() {
  return <BarcodePrinter />;
}
