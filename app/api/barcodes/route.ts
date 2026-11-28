import { connection } from "next/server";
import { listBarcodes, saveBarcode } from "@/lib/db";
import { handle, parseBarcode, readJson } from "@/lib/http";

/** GET /api/barcodes → every barcode, in order. */
export function GET() {
  return handle("GET /api/barcodes", async () => {
    await connection(); // never prerender: reads the database
    return listBarcodes();
  });
}

/** POST /api/barcodes { name, code } → the new barcode. `code` may be a CN or an EAN-13. */
export function POST(request: Request) {
  return handle("POST /api/barcodes", async () => {
    await connection();
    return saveBarcode(null, parseBarcode(await readJson(request)));
  });
}
