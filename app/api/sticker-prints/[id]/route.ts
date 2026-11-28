import { connection } from "next/server";
import { finishStickerPrint } from "@/lib/db";
import { handle, HttpError, int, readJson } from "@/lib/http";

/** PATCH /api/sticker-prints/:id { status: "printed" | "failed" } once the printer is done. */
export function PATCH(request: Request, ctx: RouteContext<"/api/sticker-prints/[id]">) {
  return handle("PATCH /api/sticker-prints/[id]", async () => {
    await connection();
    const { id } = await ctx.params;
    const body = await readJson(request);
    if (body.status !== "printed" && body.status !== "failed") throw new HttpError(400, "Bad status");
    return finishStickerPrint(int(id, "Print id", 1, 2 ** 31 - 1), body.status);
  });
}
