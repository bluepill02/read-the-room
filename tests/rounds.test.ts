import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";

// Exercise the actual HTTP handlers with isolated Reddit and Redis test doubles.
test("two days of play, simultaneous retries, isolation, sharing and moderator pause", async () => {
  const values = new Map(),
    hashes = new Map(),
    days = new Map();
  const hash = (k: string) => {
    if (!hashes.has(k)) hashes.set(k, new Map());
    return hashes.get(k);
  };
  const versions = new Map<string, number>(),
    ttl = new Map<string, number>();
  const bump = (k: string) => versions.set(k, (versions.get(k) || 0) + 1);
  const redis = {
    get: async (k: string) => values.get(k),
    set: async (k: string, v: string, opts?: { nx: boolean }) => {
      if (opts?.nx && values.has(k)) return;
      values.set(k, v);
      bump(k);
    },
    del: async (...keys: string[]) => {
      for (const k of keys) {
        hashes.delete(k);
        values.delete(k);
        bump(k);
      }
    },
    hSetNX: async (k: string, f: string, v: string) => {
      if (hash(k).has(f)) return 0;
      hash(k).set(f, v);
      bump(k);
      return 1;
    },
    hGet: async (k: string, f: string) => hash(k).get(f),
    hLen: async (k: string) => hash(k).size,
    hMGet: async (k: string, fields: string[]) =>
      fields.map((f) => hash(k).get(f) ?? null),
    zAdd: async (k: string, { member }: { member: string }) => {
      if (!days.has(k)) days.set(k, new Set());
      days.get(k).add(member);
    },
    zRank: async (k: string, member: string) =>
      [...days.get(k)].sort().indexOf(member),
    watch: async (...keys: string[]) => {
      const before = keys.map((k) => versions.get(k)),
        queue: Function[] = [];
      return {
        unwatch: async () => {},
        multi: async () => {},
        hSet: async (k: string, fields: Record<string, string>) =>
          queue.push(() => {
            for (const [f, v] of Object.entries(fields)) hash(k).set(f, v);
            bump(k);
          }),
        hDel: async (k: string, fields: string[]) =>
          queue.push(() => {
            for (const f of fields) hash(k).delete(f);
            bump(k);
          }),
        hIncrBy: async (k: string, f: string, n: number) =>
          queue.push(() => {
            hash(k).set(f, (Number(hash(k).get(f)) || 0) + n);
            bump(k);
          }),
        expire: async (k: string, seconds: number) =>
          queue.push(() => ttl.set(k, seconds)),
        hSetNX: async (k: string, f: string, v: string) =>
          queue.push(() => redis.hSetNX(k, f, v)),
        exec: async () =>
          keys.some((k, i) => versions.get(k) !== before[i])
            ? []
            : queue.map((fn) => fn()),
      };
    },
  };
  const context = {
    subredditId: "t5_a",
    subredditName: "RoomTest",
    userId: "t2_a" as string | undefined,
    postData: undefined as unknown,
    postId: "",
  };
  const posts: any[] = [];
  let cadence = "daily",
    theme = "general";
  let configuredFlair = "Missing";
  const reddit = {
    getPostFlairTemplates: async () => [{ id: "flair-id", text: "Daily game" }],
    submitCustomPost: async (opts: any) => {
      const post = {
        ...opts,
        id: "t3_" + posts.length,
        getPostData: async () => opts.postData,
      };
      posts.push(post);
      return post;
    },
    getNewPosts: () => ({ all: async () => posts }),
  };
  let handler: Function;
  mock.module("@devvit/web/server", {
    namedExports: {
      context,
      redis,
      reddit,
      settings: {
        get: async (key: string) =>
          key === "theme"
            ? [theme]
            : key === "cadence"
              ? [cadence]
              : configuredFlair,
      },
      getServerPort: () => 0,
      createServer: (fn: Function) => {
        handler = fn;
        return { listen() {} };
      },
    },
  });
  const clock = mock.method(Date, "now", () =>
    Date.parse("2026-12-31T23:59:00Z"),
  );
  await import("../src/server/index.ts");
  async function call(method: string, url: string, input?: unknown) {
    const req = Object.assign(
      Readable.from(input ? [JSON.stringify(input)] : []),
      { method, url },
    );
    let status = 0,
      body: any;
    await handler(req, {
      writeHead: (s: number) => {
        status = s;
      },
      end: (b: string) => {
        body = JSON.parse(b);
      },
    });
    return { status, body };
  }
  const usePost = (i: number) => {
    context.postData = posts[i].postData;
    context.postId = posts[i].id;
  };
  assert.match(
    (await call("POST", "/internal/start")).body.showToast,
    /current, unique flair/,
  );
  await call("POST", "/internal/daily");
  assert.equal(posts.length, 0);
  configuredFlair = "Daily game";
  await call("POST", "/internal/start");
  assert.equal(posts[0].flairId, "flair-id");
  configuredFlair = "";
  await call("POST", "/internal/daily");
  assert.equal(posts.length, 1);
  usePost(0);
  assert.equal((await call("GET", "/api/round")).body.counts, undefined);
  context.userId = undefined;
  assert.equal(
    (await call("POST", "/api/vote", { side: 0, guess: 65 })).status,
    401,
  );
  context.userId = "t2_a";
  const attempts = await Promise.all([
    call("POST", "/api/vote", { side: 0, guess: 65 }),
    call("POST", "/api/vote", { side: 1, guess: 0 }),
  ]);
  assert.ok(attempts.every((x) => x.status === 200));
  assert.deepEqual(attempts[0].body.counts, [1, 0]);
  context.userId = "t2_b";
  assert.deepEqual(
    (await call("POST", "/api/vote", { side: 1, guess: 100 })).body.counts,
    [1, 1],
  );
  await call("POST", "/api/copy");
  await call("POST", "/api/copy");
  assert.match(
    (await call("POST", "/internal/stats")).body.showToast,
    /2 entries · 1 challenge copiers/,
  );
  clock.mock.mockImplementation(() => Date.parse("2027-01-01T00:00:00Z"));
  assert.equal(
    (await call("POST", "/api/vote", { side: 1, guess: 99 })).status,
    409,
  );
  assert.ok((await call("GET", "/api/round")).body.closed);
  await call("POST", "/internal/daily");
  usePost(1);
  const next = (await call("GET", "/api/round")).body;
  assert.equal(next.yesterday.score, 50);
  assert.equal(next.counts, undefined);
  assert.equal(next.url, "https://www.reddit.com/comments/1");
  assert.match(
    (await call("POST", "/internal/stats")).body.showToast,
    /1 returning/,
  );
  await call("POST", "/internal/pause");
  clock.mock.mockImplementation(() => Date.parse("2027-01-02T00:00:00Z"));
  await call("POST", "/internal/daily");
  assert.equal(posts.length, 2);
  context.subredditId = "t5_b";
  await call("POST", "/internal/start");
  usePost(2);
  assert.equal((await call("GET", "/api/round")).body.yesterday, undefined);
  assert.deepEqual(
    (await call("POST", "/api/vote", { side: 0, guess: 0 })).body.counts,
    [1, 0],
  );
  assert.ok(
    [...ttl.values()].every((seconds) => seconds > 0 && seconds <= 172800),
  );
  assert.ok([...ttl.keys()].some((k) => k.includes(":players:")));
  assert.ok(
    ![...hashes.values()].some((h) =>
      [...h.keys()].some((key) => key.startsWith("t2_")),
    ),
  );
  assert.equal((await call("POST", "/api/erase")).body.entry, undefined);
  assert.match(
    (await call("POST", "/internal/stats")).body.showToast,
    /0 entries/,
  );
  await call("POST", "/api/vote", { side: 1, guess: 60 });
  await call("POST", "/internal/post-delete", { postId: "t3_unrelated" });
  assert.deepEqual((await call("GET", "/api/round")).body.counts, [0, 1]);
  await call("POST", "/internal/post-delete", { postId: posts[2].id });
  assert.ok(!hashes.has("room:t5_b:2027-01-02:counts"));
  assert.ok(
    ![...hashes.entries()].some(
      ([k, v]) => k.startsWith("room:t5_b:2027-01-02:players:") && v.size,
    ),
  );
  context.subredditId = "t5_a";
  usePost(0);
  assert.ok((await call("GET", "/api/round")).body.expired);
  context.subredditId = "t5_pilot";
  theme = "books";
  cadence = "weekly";
  await call("POST", "/internal/once");
  usePost(3);
  const original = (await call("GET", "/api/round")).body.prompt;
  assert.equal(posts[3].postData.theme, "books");
  assert.match(
    (await call("POST", "/internal/stats")).body.showToast,
    /Automatic posting off/,
  );
  theme = "outdoors";
  await call("POST", "/internal/once");
  assert.deepEqual((await call("GET", "/api/round")).body.prompt, original);
  clock.mock.mockImplementation(() => Date.parse("2027-01-03T00:00:00Z")); // Sunday while paused
  await call("POST", "/internal/daily");
  assert.equal(posts.length, 4);
  await call("POST", "/internal/start");
  assert.equal(posts[4].postData.theme, "outdoors");
  clock.mock.mockImplementation(() => Date.parse("2027-01-04T00:00:00Z"));
  await call("POST", "/internal/daily");
  assert.equal(posts.length, 5);
  clock.mock.mockImplementation(() => Date.parse("2027-01-10T00:00:00Z"));
  await call("POST", "/internal/daily");
  await call("POST", "/internal/daily");
  assert.equal(posts.length, 6);
  assert.equal(posts[5].postData.ordinal, 1);
  assert.match(
    (await call("POST", "/internal/stats")).body.showToast,
    /Sundays/,
  );
  clock.mock.restore();
});
