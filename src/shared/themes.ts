// Each themed deck is opt-in. Keep the general deck and its original shuffle intact.
import { prompts } from "./prompts.ts";

type Dilemma = readonly [string, string, string];
const gaming: Dilemma[] = [
  ["A new game lands. Where do you start?", "Story mode", "Multiplayer"],
  ["The party has one slot left. Who joins?", "A healer", "A damage dealer"],
  [
    "You found the final boss door. What's next?",
    "Go straight in",
    "Finish side quests",
  ],
  ["Which map would you explore?", "One dense city", "A sprawling wilderness"],
  [
    "A puzzle has you stuck. What do you do?",
    "Ask for a hint",
    "Try one more idea",
  ],
  ["Pick tonight’s co-op game.", "Build a base", "Solve a mystery"],
  ["Your character gets an upgrade. Choose one.", "Double jump", "Dash"],
  [
    "You can replay one game. Which save do you load?",
    "A fresh start",
    "My old character",
  ],
  ["What makes a better final level?", "A tough boss", "One last puzzle"],
  [
    "A friend visits your game world. What do you show first?",
    "What I built",
    "What I discovered",
  ],
  [
    "Which challenge would you queue for?",
    "Beat the clock",
    "Find every secret",
  ],
  [
    "Who picks the next game on game night?",
    "Last round’s winner",
    "Last round’s runner-up",
  ],
];
const books: Dilemma[] = [
  [
    "Book club gets one more meeting. What goes on the agenda?",
    "Debate the ending",
    "Pick the next read",
  ],
  [
    "Which book would you open first?",
    "A locked-room mystery",
    "A far-future adventure",
  ],
  [
    "Where should a story drop you?",
    "Right into the action",
    "A quiet introduction",
  ],
  [
    "Which narrator draws you in?",
    "One trusted voice",
    "Several conflicting voices",
  ],
  [
    "You loved the novel. What's next?",
    "Read the sequel",
    "Try another author",
  ],
  [
    "Pick an edition for your shelf.",
    "Illustrated paperback",
    "Plain hardback",
  ],
  [
    "A book has a map inside. When do you look?",
    "Before chapter one",
    "When I get lost",
  ],
  [
    "Which would you ask an author about?",
    "A character’s choice",
    "A scene they cut",
  ],
  [
    "How should book club choose its next title?",
    "Group vote",
    "Members take turns",
  ],
  ["Pick a reading spot for an hour.", "A sunny bench", "A quiet library"],
  [
    "The movie adaptation is out. Which comes first?",
    "Read the book",
    "Watch the movie",
  ],
  [
    "Which book gift would you open first?",
    "An old favorite",
    "A complete surprise",
  ],
];
const outdoors: Dilemma[] = [
  [
    "One trail before heading home. Which route?",
    "Forest loop",
    "Lakeside path",
  ],
  [
    "Pick a view worth getting up for.",
    "Sunrise over water",
    "Dawn in the mountains",
  ],
  ["Which would you pack for a nature walk?", "Binoculars", "Sketchbook"],
  [
    "Two paths reach the same spot. Which wins?",
    "Shady switchbacks",
    "Open meadow",
  ],
  [
    "Your group takes a break. Pick the spot.",
    "A smooth boulder",
    "A grassy clearing",
  ],
  ["What would you rather learn to identify?", "Bird calls", "Tree leaves"],
  ["Choose a picnic backdrop.", "Waves on a beach", "A stream in the woods"],
  [
    "A cloudless evening outside. Where do you look?",
    "The sunset",
    "The first stars",
  ],
  [
    "Which outdoor photo would you frame?",
    "A sweeping landscape",
    "A tiny detail",
  ],
  ["Choose a weekend walk.", "A familiar favorite", "A new marked trail"],
  ["How do you remember a good walk?", "Write a trail note", "Save a photo"],
  [
    "Your local park adds one feature. Pick one.",
    "A bird hide",
    "A wildflower garden",
  ],
];
export const decks = { general: prompts, gaming, books, outdoors };
export type Theme = keyof typeof decks;
export function selectedTheme(value: unknown): Theme {
  return value === "gaming" || value === "books" || value === "outdoors"
    ? value
    : "general";
}
