import { dayOf, offsetDay, type Round, type Entry } from "../shared/game";
import { prompts } from "../shared/prompts";

const preview = import.meta.env.DEV;
const today = dayOf();
const key = (day: string) => "read-the-room:preview:" + day;
function local(): Round {
  const oldest = key(offsetDay(dayOf(), -1));
  for (const stored of Object.keys(localStorage)) {
    if (stored.startsWith("read-the-room:preview:") && stored < oldest)
      localStorage.removeItem(stored);
  }
  const entry: Entry | undefined =
    JSON.parse(localStorage.getItem(key(today)) || "null") ?? undefined;
  const previous: Entry | null = JSON.parse(
    localStorage.getItem(key(offsetDay(today, -1))) || "null",
  );
  const counts: [number, number] = [
    Number(entry?.side === 0),
    Number(entry?.side === 1),
  ];
  const firstDay =
    localStorage.getItem("read-the-room:preview:first-day") || today;
  localStorage.setItem("read-the-room:preview:first-day", firstDay);
  const index =
    Math.max(0, (Date.parse(today) - Date.parse(firstDay)) / 86400000) %
    prompts.length;
  return {
    day: today,
    prompt: prompts[index],
    signedIn: true,
    closed: dayOf() !== today,
    expired: today < offsetDay(dayOf(), -1),
    entry,
    counts: entry || dayOf() !== today ? counts : undefined,
    community: "ReadTheRoom",
    url: location.href.split("?")[0],
    yesterday: previous
      ? { day: offsetDay(today, -1), score: null }
      : undefined,
  };
}
async function request(path: string, body?: unknown) {
  const response = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Please try again.");
  return data;
}
export const loadRound = async (): Promise<Round> =>
  preview ? local() : request("round");
export async function submit(entry: Entry): Promise<Round> {
  if (!preview) return request("vote", entry);
  if (dayOf() !== today) throw new Error("This round has closed.");
  if (!localStorage.getItem(key(today)))
    localStorage.setItem(key(today), JSON.stringify(entry));
  return local();
}
export const recordCopy = async () => {
  if (!preview) await request("copy", {});
};

export async function erase(): Promise<Round> {
  if (!preview) return request("erase", {});
  for (const item of Object.keys(localStorage))
    if (item.startsWith("read-the-room:preview:") && item !== key("first-day"))
      localStorage.removeItem(item);
  return local();
}
