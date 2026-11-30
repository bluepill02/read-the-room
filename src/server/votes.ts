import { createHmac, randomUUID } from "node:crypto";
import { redis } from "@devvit/web/server";
import { dayOf, type Entry } from "../shared/game.ts";

export const base = (community: string, day: string) =>
  "room:" + community + ":" + day;
const bucketCount = 64;
const bucket = (digest: string) =>
  parseInt(digest.slice(0, 2), 16) % bucketCount;
const expires = (day: string) => Date.parse(day) + 2 * 86400000;
export const expired = (day: string) => Date.now() >= expires(day);

export async function playerField(
  community: string,
  day: string,
  userId: string,
) {
  const key = "room:" + community + ":privacy-key";
  let secret = await redis.get(key);
  if (!secret) {
    await redis.set(key, randomUUID(), { nx: true });
    secret = await redis.get(key);
    if (!secret) throw Error("Missing installation key");
  }
  return createHmac("sha256", secret)
    .update(day + "/" + userId)
    .digest("hex");
}

export async function readEntry(
  round: string,
  field: string,
): Promise<Entry | undefined> {
  const raw = await redis.hGet(round + ":players:" + bucket(field), field);
  return raw ? JSON.parse(raw) : undefined;
}

type Action =
  { type: "vote"; entry: Entry } | { type: "copy" | "return" | "erase" };
export async function updatePlayer(
  community: string,
  day: string,
  field: string,
  action: Action,
) {
  const round = base(community, day);
  const players = round + ":players:" + bucket(field);
  const deleted = round + ":deleted";
  for (let attempt = 0; attempt < 8; attempt++) {
    const tx = await redis.watch(players, deleted);
    const [entry, removed] = await Promise.all([
      readEntry(round, field),
      redis.get(deleted),
    ]);
    if (
      removed ||
      expired(day) ||
      (action.type !== "erase" && day !== dayOf()) ||
      (action.type === "vote" && entry)
    ) {
      await tx.unwatch();
      return;
    }
    const ttl = Math.max(1, Math.ceil((expires(day) - Date.now()) / 1000));
    await tx.multi();
    if (action.type === "vote") {
      await tx.hSet(players, { [field]: JSON.stringify(action.entry) });
      await tx.expire(players, ttl);
      await tx.hIncrBy(round + ":counts", String(action.entry.side), 1);
      await tx.expire(round + ":counts", ttl);
    } else if (action.type === "erase") {
      if (entry) {
        await tx.hDel(players, [field]);
        await tx.hIncrBy(round + ":counts", String(entry.side), -1);
      }
      await tx.hDel(round + ":copies", [field]);
      await tx.hDel(round + ":returns", [field]);
    } else {
      const metric = round + (action.type === "copy" ? ":copies" : ":returns");
      await tx.hSetNX(metric, field, "1");
      await tx.expire(metric, ttl);
    }
    if ((await tx.exec())?.length) return;
  }
  throw Error("Concurrent updates; retry");
}

export async function deleteRound(community: string, day: string) {
  const round = base(community, day);
  await redis.set(round + ":deleted", "1");
  await redis.del(
    round + ":copies",
    round + ":returns",
    round + ":counts",
    round + ":publish",
    ...Array.from({ length: bucketCount }, (_, i) => round + ":players:" + i),
  );
}
