import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { loadRound, submit, recordCopy, erase } from "./api";
import { percentage, score, type Side, type Round } from "../shared/game";
import "./style.css";

function Faces({ mini = false }: { mini?: boolean }) {
  return (
    <span aria-hidden="true" className={"faces " + (mini ? "mini" : "")}>
      <i className="face violet">
        <b />
        <em />
      </i>
      <i className="face orange">
        <b />
        <em />
      </i>
      {!mini && (
        <>
          <span className="spark s1">✦</span>
          <span className="spark s2">✧</span>
          <span className="spark s3">✦</span>
        </>
      )}
    </span>
  );
}
function App() {
  const [r, setRound] = useState<Round>(),
    [side, setSide] = useState<Side>(),
    [guess, setGuess] = useState(50);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false),
    [manual, setManual] = useState("");
  const [deleting, setDeleting] = useState(false),
    [privacyStatus, setPrivacyStatus] = useState("");
  const [now, setNow] = useState(Date.now());
  const dialog = useRef<HTMLDialogElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    focusStep = useRef(false);
  const refresh = async () => {
    try {
      setRound(await loadRound());
      setError("");
    } catch {
      setError("Couldn’t load the room. Try again.");
    }
  };
  useEffect(() => {
    void refresh();
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const ended = !!r && (r.closed || now >= Date.parse(r.day) + 86400000);
  useEffect(() => {
    if (!r || r.closed || (!ended && !r.entry)) return;
    if (ended) void refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15000);
    return () => clearInterval(id);
  }, [ended, r?.closed, !!r?.entry]);
  const reveal = !!r && (ended || !!r.entry);
  useEffect(() => {
    if (focusStep.current) {
      heading.current?.focus();
      focusStep.current = false;
    }
  }, [side, reveal]);
  async function pick(value: Side) {
    if (!r?.signedIn) {
      const { showLoginPrompt } = await import("@devvit/web/client");
      showLoginPrompt();
      return;
    }
    focusStep.current = true;
    setSide(value);
    setError("");
  }
  async function lock() {
    if (side === undefined || busy) return;
    setPrivacyStatus("");
    setBusy(true);
    setError("");
    try {
      const result = await submit({ side, guess });
      focusStep.current = true;
      setRound(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    if (!r) return;
    const text =
      "Can you read the room? " +
      r.prompt[0] +
      (ended ? " See the final split: " : " Make your prediction: ") +
      r.url;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      void recordCopy().catch(() => {});
    } catch {
      setManual(text);
    }
  }
  const remain = r
    ? Math.max(0, Math.ceil((Date.parse(r.day) + 86400000 - now) / 1000))
    : 0;
  const timer = [
    Math.floor(remain / 3600),
    Math.floor(remain / 60) % 60,
    remain % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const counts = r?.counts,
    total = counts ? counts[0] + counts[1] : 0;
  const points = counts && r?.entry ? score(r.entry, counts) : null;
  return (
    <>
      <header>
        <div className="nav">
          <div className="brand">
            <Faces mini />
            Read the Room
          </div>
          <button className="help" onClick={() => dialog.current?.showModal()}>
            <span aria-hidden="true">?</span> How to play
          </button>
        </div>
      </header>
      <main>
        <section className="mast">
          <div className="mastcopy">
            <span className="edition">
              <i /> COMMUNITY PREDICTION GAME
            </span>
            <h1>
              Read the Room<span>.</span>
            </h1>
            <p>
              Pick a side. Guess the split. See how well you know your
              subreddit.
            </p>
          </div>
          <Faces />
        </section>
        {r ? (
          <article>
            <div className="roundtop">
              <span className="kicker">
                <i /> COMMUNITY DILEMMA
              </span>
              <span className="clock">
                <b aria-hidden="true">◷</b>{" "}
                {ended ? "Round closed" : "Closes in " + timer}
              </span>
            </div>
            <div className="cardbody">
              <div className="date">
                {new Date(r.day + "T12:00:00Z").toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                  timeZone: "UTC",
                })}{" "}
                <span> / </span> r/{r.community}
              </div>
              <h2 tabIndex={-1} ref={heading}>
                {!reveal && side !== undefined
                  ? "How many picked your side?"
                  : r.prompt[0]}
              </h2>
              {!reveal && side === undefined && (
                <>
                  <p className="instruction">Pick the one you’d choose.</p>
                  <div className="choices">
                    {([0, 1] as const).map((i) => (
                      <button
                        key={i}
                        className={"choice c" + i}
                        onClick={() => pick(i)}
                      >
                        <strong>{i ? "B" : "A"}</strong>
                        {r.prompt[i + 1]}
                        <span className="arrow" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </>
              )}
              {!reveal && side !== undefined && (
                <div className="prediction">
                  <label htmlFor="guess">
                    What percentage of r/{r.community} will choose{" "}
                    <b>{r.prompt[side + 1]}</b>?
                  </label>
                  <div className="guess">
                    <output htmlFor="guess">{guess}%</output>
                    <input
                      id="guess"
                      type="range"
                      min="0"
                      max="100"
                      value={guess}
                      onChange={(e) => setGuess(Number(e.target.value))}
                    />
                  </div>
                  <p className="disclosure">
                    Locking saves your choice and guess for this community
                    through tomorrow UTC.{" "}
                    <a
                      href="#privacy"
                      onClick={(e) => {
                        e.preventDefault();
                        dialog.current?.showModal();
                        const details =
                          dialog.current?.querySelector("details");
                        if (details) details.open = true;
                        document.querySelector("#privacy")?.scrollIntoView();
                      }}
                    >
                      Privacy policy
                    </a>{" "}
                    ·{" "}
                    <a
                      href="#terms"
                      onClick={(e) => {
                        e.preventDefault();
                        dialog.current?.showModal();
                        const details =
                          dialog.current?.querySelector("details");
                        if (details) details.open = true;
                        document.querySelector("#terms")?.scrollIntoView();
                      }}
                    >
                      Terms of play
                    </a>
                    .
                  </p>
                  <div className="actions">
                    <button disabled={busy} className="primary" onClick={lock}>
                      {busy ? "Locking…" : "Lock prediction"}
                    </button>
                    <button
                      disabled={busy}
                      className="link"
                      onClick={() => {
                        focusStep.current = true;
                        setSide(undefined);
                      }}
                    >
                      Change side
                    </button>
                  </div>
                </div>
              )}
              {r.expired && (
                <p>
                  Results have expired. Check your community for its latest
                  round.
                </p>
              )}
              {reveal && !r.expired && (
                <section className="result">
                  <h3>
                    {ended ? "Final split" : "Live split"}{" "}
                    <small>
                      · {total} {total === 1 ? "vote" : "votes"}
                    </small>
                  </h3>
                  {counts &&
                    ([0, 1] as const).map((i) => (
                      <div className="resultrow" key={i}>
                        <div>
                          <b>
                            {r.prompt[i + 1]}
                            {r.entry?.side === i ? " · Your pick" : ""}
                          </b>
                          <strong>{percentage(counts[i], total)}%</strong>
                        </div>
                        <div className="track">
                          <i
                            className={"c" + i}
                            style={{
                              width: percentage(counts[i], total) + "%",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  {r.entry && (
                    <p>
                      You predicted <b>{r.entry.guess}%</b>.{" "}
                      {ended
                        ? points === null
                          ? "Just you today."
                          : `You scored ${points}/100.`
                        : points === null
                          ? "You’re the first player. A second vote unlocks scoring."
                          : `With the current split, you’d score ${points}/100.`}
                    </p>
                  )}
                  {r.entry && !ended && (
                    <p>Reopen this post tomorrow for your final score.</p>
                  )}
                  <button className="primary" onClick={copy}>
                    {copied
                      ? ended
                        ? "Results link copied"
                        : "✓ Challenge copied"
                      : ended
                        ? "Copy results link"
                        : "Copy challenge"}
                  </button>
                  {manual && (
                    <label>
                      Copy this challenge
                      <textarea
                        readOnly
                        onFocus={(e) => e.target.select()}
                        value={manual}
                      />
                    </label>
                  )}
                </section>
              )}
              {error && (
                <p role="alert">
                  {error}{" "}
                  <button className="link" onClick={refresh}>
                    Retry
                  </button>
                </p>
              )}
            </div>
            <div className="stepfoot">
              <div className="dots">
                <i />
                <i className={side !== undefined || reveal ? "on" : ""} />
                <i className={reveal ? "on" : ""} />
              </div>
              <span>
                {reveal
                  ? "The reveal"
                  : side === undefined
                    ? "1 of 3 · Pick a side"
                    : "2 of 3 · Predict the split"}
              </span>
            </div>
          </article>
        ) : (
          <section className="loading" role="status">
            {error || "Opening the room…"}{" "}
            {error && <button onClick={refresh}>Retry</button>}
          </section>
        )}
        {r?.yesterday && (
          <div className="yesterday">
            <b>Yesterday’s result</b>{" "}
            {r.yesterday.score === null
              ? "Just you yesterday."
              : r.yesterday.score + "/100 points"}
          </div>
        )}
        <footer>
          <span className="tinyface" aria-hidden="true">
            ☻
          </span>{" "}
          Rounds close at 00:00 UTC.
        </footer>
      </main>
      <dialog
        aria-label="How to play"
        ref={dialog}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="dialoghead">
          <h2>How to play</h2>
          <button
            aria-label="Close instructions"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        <ol>
          <li>
            <b>Pick a side.</b> Answer the community’s dilemma.
          </li>
          <li>
            <b>Predict the split.</b> Guess what percentage of your subreddit
            will agree with you.
          </li>
          <li>
            <b>See the reveal.</b> Get 100 points for a perfect guess, minus one
            for each percentage point off. Scores settle at midnight UTC when at
            least two people play.
          </li>
        </ol>
        <details>
          <summary>Privacy, support and game terms</summary>
          <h3 id="privacy">Privacy policy</h3>
          <p>
            In this community, the game uses your Reddit account ID to generate
            a separate player code each day. Reddit-hosted storage holds that
            code, your choice and prediction, and whether you copied a challenge
            or returned the next day. Players see the community split.
            Moderators see totals. These records expire at the second midnight
            UTC after the round starts. You can erase your records sooner. We do
            not sell data or send it to external services.
          </p>
          <h3 id="terms">Terms of play</h3>
          <p>
            Play is optional and free. Follow Reddit’s rules and the community’s
            rules. Points have no cash value. Deleting entries can change the
            community split.
          </p>
          <p>
            To report a problem, use Report on the Reddit post or message the
            moderators. For app support, contact the developer listed on the
            app’s directory page.
          </p>
          <p>
            <a
              href="https://www.reddit.com/message/compose?to=r/Devvit"
              onClick={async (e) => {
                if (!import.meta.env.DEV) {
                  e.preventDefault();
                  (await import("@devvit/web/client")).navigateTo(
                    "https://www.reddit.com/message/compose?to=r/Devvit",
                  );
                }
              }}
            >
              Report a platform policy issue
            </a>
          </p>
          {r?.signedIn && (
            <button
              className="link"
              disabled={busy}
              onClick={async () => {
                if (!deleting) {
                  setDeleting(true);
                  return;
                }
                setBusy(true);
                try {
                  setRound(await erase());
                  setSide(undefined);
                  setGuess(50);
                  setManual("");
                  setCopied(false);
                  setPrivacyStatus(
                    "Your game data for this community was deleted.",
                  );
                } catch {
                  setPrivacyStatus("Deletion failed. Please try again.");
                } finally {
                  setBusy(false);
                  setDeleting(false);
                }
              }}
            >
              {deleting
                ? "Confirm deletion from this community"
                : "Delete my game data here"}
            </button>
          )}
          {deleting && (
            <button className="link" onClick={() => setDeleting(false)}>
              Cancel
            </button>
          )}
          <p role="status">{privacyStatus}</p>
        </details>
        <button className="primary" onClick={() => dialog.current?.close()}>
          Got it
        </button>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
