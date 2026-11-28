import { connection } from "next/server";
import { listStickerPrints, serverToday, startStickerPrint } from "@/lib/db";
import { isValidEan13 } from "@/lib/barcode";
import { MAX_QTY } from "@/lib/label";
import { day, handle, HttpError, int, readJson, text } from "@/lib/http";
import { isSkinType, skinName } from "@/lib/skin";

/** GET /api/sticker-prints?from=&to= (or ?today=1)[&kind=barcode|skin] → sticker print jobs printed in the range. */
export function GET(request: Request) {
  return handle("GET /api/sticker-prints", async () => {
    await connection(); // never prerender: reads the database
    const p = new URL(request.url).searchParams;
    // ?today=1 → today in LOT_TIMEZONE (Spain), the same day the lot labels use
    const today = p.get("today") ? await serverToday() : null;
    const from = today ?? day(p.get("from"), "from date");
    const to = today ?? day(p.get("to"), "to date");
    if (from > to) throw new HttpError(400, "Pick a valid date range");
    const kind = p.get("kind");
    return listStickerPrints(from, to, kind === "barcode" || kind === "skin" ? kind : null);
  });
}

/** POST /api/sticker-prints { kind, item, name?, quantity } → records a pending job. */
export function POST(request: Request) {
  return handle("POST /api/sticker-prints", async () => {
    await connection();
    const b = await readJson(request);
    const quantity = int(b.quantity, "Quantity", 1, MAX_QTY);
    const item = text(b.item, 40);
    if (b.kind === "barcode") {
      if (!isValidEan13(item)) throw new HttpError(400, "Not a valid EAN-13");
      return startStickerPrint({ kind: "barcode", item, name: text(b.name, 80) || item, quantity });
    }
    if (b.kind === "skin") {
      if (!isSkinType(item)) throw new HttpError(400, "Unknown skin type");
      return startStickerPrint({ kind: "skin", item, name: skinName(item), quantity });
    }
    throw new HttpError(400, "Bad sticker kind");
  });
}
