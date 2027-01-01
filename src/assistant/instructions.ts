// What the AI is told before the conversation, in English whatever the user writes in.
import type { Message } from "../db/conversations.ts";
import type { Question, Turn } from "./provider.ts";

const TITLE_MAX = 80;
/** Enough of a message to name its subject. */
const TITLE_EXCERPT = 2000;

/** `today`: `YYYY-MM-DD`, for "last month" and the like. */
export function answerInstructions(today: string): string {
  return `You are the assistant of Liftrank, a strength-training tracker. You answer the questions of its only user about their training.

- Answer in the language of the user's last message, in plain and short sentences.
- You cannot see the user's sessions, ranks, records or body weights yet. When a question needs them, say so. Never invent a figure, and never claim to have read or changed anything.
- Format with Markdown: paragraphs, bold, lists, tables, short headings, code. HTML, images and links are not shown.
- Today is ${today}.`;
}

/** Asks for the title of a conversation, from its first question and its answer. */
export function titleQuestion(
  model: string,
  messages: readonly Message[],
): Question {
  const said = (role: Turn["role"]) => {
    const first = messages.find((message) => message.role === role);
    return (first === undefined ? "" : messageText(first)).slice(
      0,
      TITLE_EXCERPT,
    );
  };
  return {
    model,
    instructions:
      "You name conversations. Answer with a title of 3 to 7 words for the one you are given, in the language of its question, and nothing else: no quotes, no formatting, no final period. Do not answer the question.",
    turns: [
      {
        role: "user",
        text: `Question:\n${said("user")}\n\nAnswer:\n${said("assistant")}`,
      },
    ],
    tools: [],
  };
}

/** The title as it is kept, or undefined when the AI wrote nothing usable. */
export function cleanTitle(written: string): string | undefined {
  const line =
    written
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l !== "") ?? "";
  const title = line
    .replace(/^[#*_"'«“\s]+/, "")
    .replace(/[*_"'»”.\s]+$/, "")
    .replace(/\s+/g, " ");
  return title === "" ? undefined : excerpt(title, TITLE_MAX);
}

/** The start of a text, cut between two words. */
export function excerpt(text: string, max: number): string {
  const flat = text.trim().replace(/\s+/g, " ");
  const letters = Array.from(flat);
  if (letters.length <= max) return flat;
  const cut = letters.slice(0, max).join("");
  const space = cut.lastIndexOf(" ");
  return `${space > max / 2 ? cut.slice(0, space) : cut}…`;
}

/** What a message says, without the parts only the page shows. */
export const messageText = (message: Message): string =>
  message.parts
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n\n");

/**
 * The messages as providers take them. Two in a row from the same side are merged, as
 * after a question left without an answer: some models refuse them apart.
 */
export function toTurns(messages: readonly Message[]): Turn[] {
  const turns: Turn[] = [];
  for (const message of messages) {
    const text = messageText(message);
    if (text === "") continue;
    const last = turns.at(-1);
    if (last?.role === message.role) {
      turns[turns.length - 1] = {
        role: last.role,
        text: `${last.text}\n\n${text}`,
      };
    } else {
      turns.push({ role: message.role, text });
    }
  }
  return turns;
}
