import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { HttpError, json, route } from "@/lib/http";
import { getRoom } from "@/lib/community";

export const GET = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const room = getRoom((await params).id);
  if (!room) throw new HttpError(404, "Room not found");
  if (room.level !== me.level) throw new HttpError(403, "This room is for members at another level");
  return json({ room, messages: await db.listMessages(`community:${room.id}`, 100) });
});
