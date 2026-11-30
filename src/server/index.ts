import {
  createServer,
  getServerPort,
  redis,
  reddit,
  settings,
  context,
} from "@devvit/web/server";
import { randomUUID } from "node:crypto";
import {
  dayOf,
  offsetDay,
  promptFor,
  score,
  validEntry,
  type Round,
  type Entry,
} from "../shared/game.ts";
import {
  base,
  playerField,
  readEntry,
  updatePlayer,
  deleteRound,
  expired,
} from "./votes.ts";

import { selectedTheme } from "../shared/themes.ts";
async function preference(name: string) {
  const value = await settings.get<string | string[]>(name);
  return Array.isArray(value) ? value[0] : value;
}
class FlairError extends Error {}
const prefix = () => "room:" + context.subredditId;
async function publish() {
  const day = dayOf();
  const key = base(context.subredditId, day);
  const existing = await redis.get(key + ":post");
  if (await redis.get(key + ":deleted")) throw Error("Round removed");
  if (existing) return existing;
  const requestedFlair = (await settings.get<string>("postFlair"))?.trim();
  let flairId: string | undefined;
  if (requestedFlair) {
    const templates = await reddit.getPostFlairTemplates(context.subredditName);
    const matches = templates.filter(
      (t) => t.id === requestedFlair || t.text === requestedFlair,
    );
    if (matches.length !== 1)
      throw new FlairError(
        "Update Daily post flair to a current, unique flair name or template ID, then start again.",
      );
    flairId = matches[0].id;
  }
  // Keep the selected deck and its position stable across retries and setting changes.
  const claim = key + ":publish";
  const priorToken = await redis.hGet(claim, "token");
  await redis.hSetNX(
    claim,
    "theme",
    priorToken ? "general" : selectedTheme(await preference("theme")),
  );
  const theme = selectedTheme(await redis.hGet(claim, "theme"));
  const history = prefix() + (theme === "general" ? ":days" : ":days:" + theme);
  await redis.zAdd(history, { member: day, score: Date.parse(day) });
  const ordinal = (await redis.zRank(history, day)) ?? 0;
  const prompt = promptFor(context.subredditId, ordinal, theme);
  const title = "Read the Room · " + day + " · " + prompt[0];
  const token = randomUUID();
  if (!(await redis.hSetNX(key + ":publish", "token", token))) {
    const prior = await redis.hGet(key + ":publish", "token");
    const recent = await reddit
      .getNewPosts({ subredditName: context.subredditName, limit: 100 })
      .all();
    for (const post of recent.filter((p) => p.title === title)) {
      if ((await post.getPostData())?.token !== prior) continue;
      await redis.set(key + ":post", post.id);
      return post.id;
    }
    throw new Error(
      "Publication is pending. Check the subreddit and retry Start to reconcile the post.",
    );
  }
  const post = await reddit.submitCustomPost({
    title,
    subredditName: context.subredditName,
    runAs: "APP",
    flairId,
    postData: { day, ordinal, token, theme },
    textFallback: {
      text:
        prompt[0] +
        " Open this post on the current Reddit website or in the Reddit app to play.",
    },
  });
  await redis.set(key + ":post", post.id);
  return post.id;
}
async function counts(key: string): Promise<[number, number]> {
  const [a, b] = await redis.hMGet(key + ":counts", ["0", "1"]);
  return [Number(a), Number(b)];
}
function postRound() {
  const data = context.postData;
  if (
    !context.postId ||
    !data ||
    typeof data.day !== "string" ||
    typeof data.ordinal !== "number"
  )
    throw new Error("Open a Read the Room post to play.");
  return {
    day: data.day,
    ordinal: data.ordinal,
    theme: selectedTheme(data.theme),
  };
}
async function snapshot(): Promise<Round> {
  const { day, ordinal, theme } = postRound();
  const key = base(context.subredditId, day);
  const user = context.userId;
  if (await redis.get(key + ":deleted")) throw Error("Round removed");
  const closed = day !== dayOf();
  const field =
    user && !expired(day)
      ? await playerField(context.subredditId, day, user)
      : undefined;
  const entry = field ? await readEntry(key, field) : undefined;
  const previous = offsetDay(day, -1);
  const previousKey = base(context.subredditId, previous);
  const prior =
    user && !expired(previous)
      ? await readEntry(
          previousKey,
          await playerField(context.subredditId, previous, user),
        )
      : undefined;
  if (prior && !closed && field && !(await redis.hGet(key + ":returns", field)))
    await updatePlayer(context.subredditId, day, field, { type: "return" });
  return {
    day,
    community: context.subredditName,
    prompt: promptFor(context.subredditId, ordinal, theme),
    signedIn: !!user,
    closed,
    entry,
    expired: expired(day),
    counts: !expired(day) && (entry || closed) ? await counts(key) : undefined,
    yesterday: prior
      ? {
          day: previous,
          score: score(prior, await counts(previousKey)),
        }
      : undefined,
    url: "https://www.reddit.com/comments/" + context.postId!.slice(3),
  };
}
createServer(async (req, res) => {
  const reply = (status: number, body: unknown) => {
    res.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(body));
  };
  try {
    const path = req.url?.split("?")[0];
    if (req.method === "GET" && path === "/api/round")
      return reply(200, await snapshot());
    if (req.method !== "POST") return reply(404, { error: "Unknown route." });
    if (path === "/api/vote") {
      const { day } = postRound();
      if (!context.userId) return reply(401, { error: "Sign in to play." });
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 512) return reply(400, { error: "Invalid entry." });
      }
      let input: unknown;
      try {
        input = JSON.parse(raw);
      } catch {
        return reply(400, { error: "Invalid entry." });
      }
      if (!validEntry(input))
        return reply(400, { error: "Invalid prediction." });
      if (day !== dayOf())
        return reply(409, { error: "This round has closed." });
      await updatePlayer(
        context.subredditId,
        day,
        await playerField(context.subredditId, day, context.userId),
        { type: "vote", entry: { side: input.side, guess: input.guess } },
      );
      return reply(200, await snapshot());
    }
    if (path === "/api/copy") {
      const { day } = postRound();
      if (context.userId && day === dayOf())
        await updatePlayer(
          context.subredditId,
          day,
          await playerField(context.subredditId, day, context.userId),
          { type: "copy" },
        );
      return reply(200, {});
    }
    if (path === "/api/erase") {
      postRound();
      if (!context.userId)
        return reply(401, { error: "Sign in to delete your data." });
      const today = dayOf();
      for (const day of [offsetDay(today, -1), today]) {
        await updatePlayer(
          context.subredditId,
          day,
          await playerField(context.subredditId, day, context.userId),
          { type: "erase" },
        );
      }
      return reply(200, await snapshot());
    }
    if (path === "/internal/post-delete") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const { postId, createdAt } = JSON.parse(raw);
      // The post creation date is event metadata. Also check active days for midnight crossings.
      const dates = new Set([dayOf(), offsetDay(dayOf(), -1)]);
      if (createdAt && Number.isFinite(Date.parse(createdAt))) {
        const created = dayOf(Date.parse(createdAt));
        dates.add(created);
        dates.add(offsetDay(created, -1));
      }
      for (const day of dates) {
        if (
          postId &&
          (await redis.get(base(context.subredditId, day) + ":post")) === postId
        )
          await deleteRound(context.subredditId, day);
      }
      return reply(200, { status: "ok" });
    }
    if (path === "/internal/start" || path === "/internal/once") {
      let id;
      try {
        id = await publish();
      } catch (e) {
        if (e instanceof FlairError)
          return reply(200, { showToast: e.message });
        throw e;
      }
      if (path === "/internal/start")
        await redis.set(prefix() + ":active", "1");
      return reply(200, {
        navigateTo: "https://www.reddit.com/comments/" + id.slice(3),
      });
    }
    if (path === "/internal/pause") {
      await redis.set(prefix() + ":active", "0");
      return reply(200, { showToast: "Scheduled posts paused." });
    }
    if (path === "/internal/daily") {
      if (
        (await redis.get(prefix() + ":active")) === "1" &&
        ((await preference("cadence")) !== "weekly" ||
          new Date(Date.now()).getUTCDay() === 0)
      )
        await publish();
      return reply(200, {});
    }
    if (path === "/internal/stats") {
      const key = base(context.subredditId, dayOf());
      const [a, b] = await counts(key);
      const [copies, returns] = await Promise.all([
        redis.hLen(key + ":copies"),
        redis.hLen(key + ":returns"),
      ]);
      return reply(200, {
        showToast: `${(await redis.get(prefix() + ":active")) === "1" ? ((await preference("cadence")) === "weekly" ? "Sundays at 00:00 UTC" : "Daily at 00:00 UTC") : "Automatic posting off"}. Today: ${a + b} entries · ${copies} challenge copiers · ${returns} returning`,
      });
    }
    reply(404, { error: "Unknown route." });
  } catch (error) {
    console.error(error);
    reply(500, { error: "The room could not update. Please try again." });
  }
}).listen(getServerPort());
