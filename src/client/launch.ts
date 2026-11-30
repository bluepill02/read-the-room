import { context, requestExpandedMode } from "@devvit/web/client";
import { promptFor } from "../shared/game";
import { selectedTheme } from "../shared/themes";
import "./style.css";
import "./launch.css";

if (
  !import.meta.env.DEV &&
  context?.subredditId &&
  typeof context.postData?.ordinal === "number"
) {
  document.querySelector("#prompt")!.textContent = promptFor(
    context.subredditId,
    context.postData.ordinal,
    selectedTheme(context.postData.theme),
  )[0];
}
document.querySelector<HTMLButtonElement>("#play")!.onclick = (event) => {
  if (import.meta.env.DEV) location.assign("./index.html");
  else requestExpandedMode(event, "game", { title: "Read the Room" });
};
