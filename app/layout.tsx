import type { Metadata, Viewport } from "next";
// Label fonts, bundled locally so the canvas can draw with them offline.
// Latin subset only: labels are Spanish/English text, and the full files pull in ~80 KB of
// render-blocking CSS (Nanum Pen Script alone has ~100 Korean subsets).
// values / captions
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/share-tech/latin-400.css";
import "@fontsource/jetbrains-mono/latin-800.css";
import "@fontsource/space-mono/latin-700.css";
import "@fontsource/share-tech-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-700.css";
// handwriting (date)
import "@fontsource/caveat/latin-500.css";
import "@fontsource/shadows-into-light/latin-400.css";
import "@fontsource/reenie-beanie/latin-400.css";
import "@fontsource/nanum-pen-script/latin-400.css";
import "@fontsource/homemade-apple/latin-400.css";
// slab / typewriter (left cell text)
import "@fontsource/rokkitt/latin-500.css";
import "@fontsource/courier-prime/latin-400.css";
import "@fontsource/special-elite/latin-400.css";
import "@fontsource/zilla-slab/latin-500.css";
import "@fontsource/arvo/latin-400.css";
// bold captions
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/rajdhani/latin-700.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/saira-semi-condensed/latin-700.css";
import "./globals.css";
import { ToastHost } from "@/components/Toast";
import { PrinterProvider } from "@/components/PrinterProvider";

export const metadata: Metadata = {
  title: "Lot Label Printer",
  description: "Print lot/date labels on a NIIMBOT B1 over Web Bluetooth",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full"><PrinterProvider>{children}</PrinterProvider><ToastHost /></body>
    </html>
  );
}
