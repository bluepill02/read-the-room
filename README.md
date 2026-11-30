# Read the Room

A Reddit custom post where players answer a dilemma and predict how many people in their subreddit will pick the same side. Each community chooses when to post, which questions to play, and whether to run another round. Results belong to that community.

## For community moderators

This free game is for communities that want an occasional or recurring conversation starter. Installation is quiet. A moderator decides when posting begins. Players can read the dilemma in the feed and open the game to play. One person can participate in a quiet community, and scoring starts with two entries. Points have no cash value.

Once Reddit approves the public listing, a moderator with **Everything** permissions can select **Install** on the app’s directory page, choose an eligible community they moderate, and review the requested permissions. The app uses the Reddit API to publish rounds and Redis to keep this community’s rounds separate. It uses curated prompts and bundled assets. It requires no external account, API key or payment.

- If your community uses post flair, set **Daily post flair** in the installation settings to an existing flair name or template ID. Leave it blank to omit flair. Use the ID for duplicate flair names.
- For a trial, choose **Post one round**. The app posts as its own account and opens the game. This leaves the schedule as it was. Repeating either publishing action on the same UTC day opens the existing post.
- Set **Question deck** to General conversation (60 dilemmas), Gaming, Books or Outdoors (12 each). The next new round uses the selected deck. Each deck resumes its own shuffled rotation.
- For recurring play, set **Posting frequency** to Every day or Sundays only, then choose **Start scheduled rounds**. This opens today’s round immediately. Future posts follow the selected schedule at 00:00 UTC. Existing daily installations keep their cadence.
- **Read the Room stats** shows how many players entered, copied a challenge, or returned after playing yesterday. **Pause scheduled rounds** stops future rounds. You can remove the app through the community’s installed apps.
- A player signs in to choose either side and predict a percentage. Only the player’s own prediction and community totals are shown. Copying a challenge puts a link on the clipboard. The player chooses whether and where to share it. Access to a private community follows Reddit’s normal rules.

## Decide whether the game fits your community

Try one round on a day your members normally visit. In a busy community, compare its participation and discussion with a typical conversation thread. In a small community, ask whether the two choices sparked a conversation people want to repeat. The stats menu gives same-day counts. Copies measure use of the share button, and the returning-player count only covers consecutive days.

Ask players whether the reveal was worth opening and ask moderators whether the topic and posting frequency fit their feed. A moderator choosing to run another round after the trial is a stronger sign of demand than an installation alone. A one-off event can also be enough. The current prompts and interface are in English.

## Privacy, deletion and support

The game derives a daily, installation-specific player code from the signed-in account ID. Votes, predictions, participation markers and totals for a round expire at the second midnight UTC after it starts. Post IDs, dates, publishing settings and the installation key support scheduling. The game sends no player data to third parties. Players can erase both retained days of game data in **How to play → Privacy, support and game terms → Delete my game data here**. Deletion also removes their votes from the tally. A post deletion event removes that round’s stored game records.

Use the Reddit post’s **Report** action for a content issue. Contact your moderators for a problem with the community’s game. For an app bug or a privacy request, contact the developer identified on the app’s directory page and include the post link. Platform policy violations can be reported to [r/Devvit modmail](https://www.reddit.com/message/compose?to=r/Devvit).

## Public release

Before submission, establish a dedicated non-test home subreddit for the game and a monitored developer contact. Complete the playtest below on Reddit desktop, iOS and Android with developer, moderator and regular-player accounts. Verify the launch button, sign-in flow, copying or manual-copy fallback, flair, data erasure, post deletion and pause. Keep a working example post for reviewers. Check that the developer listed on the app details page can receive support requests.

From the authenticated developer account, run `npx devvit publish --public` to request a public listing. Track the version in the Developer Portal’s **Review Status** tab. Each public version needs approval. Eligible moderators choose whether to install it. [Launch guide](https://developers.reddit.com/docs/guides/launch/launch-guide) · [Devvit Rules](https://developers.reddit.com/docs/devvit_rules) · [Moderator installation requirements](https://support.reddithelp.com/hc/en-us/articles/27688734657300)

## Run locally

Use Node.js 24 and npm. From the project directory run:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. The preview starts with the airplane-seat dilemma, uses one local player, and saves that browser’s predictions in local storage. The reveal reflects actual preview votes. The production build uses the Reddit server API and Devvit Redis.

```sh
npm test
npm run build
```

The tests exercise scoring, input bounds, concurrent submissions, and two consecutive days through the HTTP handlers using simulated Reddit and Redis services. The build checks TypeScript for both the browser and server and produces the Devvit bundles under `dist/`.

## Playtest on Reddit

1. Use a Reddit developer account and a test subreddit where you are a moderator. Run `npx devvit login`. The configured app slug is `read-the-room`. If Reddit has assigned your project another slug, set `name` in `devvit.json` to that slug.
2. Run `npm run build`, then `npm run playtest -- YOUR_TEST_SUBREDDIT`. Use the subreddit name without the `r/` prefix. After changing source code, rerun the build so the CLI can upload the updated bundles.
3. In the subreddit moderator menu, select **Start scheduled rounds**. Confirm a second invocation opens the same post. Check that a signed-out reader sees the dilemma and receives a login prompt when choosing a side.
4. Use two signed-in accounts to pick opposite sides and submit guesses of 65% and 50%. Each account should see the split only after submitting. Refresh and confirm the original entry remains locked. Copy a challenge and open the link using the other account.
5. After midnight UTC, the old post should show a final 50/50 split. The new post should display yesterday’s scores of 85 and 100 for those accounts. A round with one player shows “Just you today” and awards no score.
6. Select **Pause scheduled rounds** and verify the next scheduled run creates no post. **Start scheduled rounds** resumes publication. **Read the Room stats** reports today’s entries, unique signed-in challenge copiers, and returning players who entered yesterday and opened today’s round.

The scheduler runs at midnight UTC and checks whether scheduled posting is active and the day matches the selected frequency. A moderator can use Start to recover a missed daily run. If Reddit times out during publication, retry Start to reconcile a matching post among the latest 100 subreddit posts. An unresolved publication claim suppresses another attempt for that day, preventing duplicate posts after ambiguous failures. Subsequent days use independent claims.

## Game rules

A submitted side and percentage are final. The server accepts votes only for the current UTC day and ties each entry to its Reddit user and subreddit. A Redis transaction writes the entry and increments its side’s tally together. Players can view closed results without an entry. Final scores are 100 minus the absolute error against the exact final percentage, rounded to the nearest point.
