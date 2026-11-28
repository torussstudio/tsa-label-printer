import { connection } from "next/server";
import { deleteBarcode, saveBarcode } from "@/lib/db";
import { handle, int, parseBarcode, readJson } from "@/lib/http";

/** PUT /api/barcodes/:id { name, code } → the edited barcode. */
export function PUT(request: Request, ctx: RouteContext<"/api/barcodes/[id]">) {
  return handle("PUT /api/barcodes/[id]", async () => {
    await connection();
    const { id } = await ctx.params;
    return saveBarcode(int(id, "Barcode id", 1, 2 ** 31 - 1), parseBarcode(await readJson(request)));
  });
}

/** DELETE /api/barcodes/:id */
export function DELETE(_request: Request, ctx: RouteContext<"/api/barcodes/[id]">) {
  return handle("DELETE /api/barcodes/[id]", async () => {
    await connection();
    const { id } = await ctx.params;
    return deleteBarcode(int(id, "Barcode id", 1, 2 ** 31 - 1));
  });
}
