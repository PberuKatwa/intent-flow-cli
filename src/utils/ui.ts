import chalk from "chalk";
import { BestIntent, ReadOnlyIntentDefinition } from "../types/intent.types";

const accent = chalk.hex("#A78BFA");
const muted = chalk.hex("#7C8496");
const faint = chalk.hex("#4B5263");
const text = chalk.hex("#E5E7EB");
const success = chalk.hex("#34D399");
const warning = chalk.hex("#FBBF24");
const danger = chalk.hex("#F87171");

const ENTITY_COLORS: Record<string, typeof chalk> = {
  Products: chalk.hex("#22D3EE"),
  Orders: chalk.hex("#60A5FA"),
  Payments: chalk.hex("#34D399"),
  CustomerCare: chalk.hex("#F472B6"),
};

const MAX_SCORE = 10;
const BAR_WIDTH = 20;
const MAX_MATCHES = 4;
const LABEL_WIDTH = 10;

export const COMMANDS: Record<string, string> = {
  "/intents": "List the loaded intents",
  "/json": "Toggle raw JSON output",
  "/clear": "Clear the screen",
  "/help": "Show the commands",
  "/exit": "Quit",
};

export const PROMPT = `${accent.bold("❯")} `;

const width = () => Math.max(40, Math.min(process.stdout.columns || 80, 88));
const entityColor = (entity: string | null) => ENTITY_COLORS[entity ?? ""] ?? muted;
const rule = () => faint("─".repeat(width() - 4));

function wrap(value: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of value.split(/\s+/)) {
    if (line && line.length + word.length + 1 > max) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  return [...lines, line];
}

function shorten(description: string): string {
  const short = description.replace(/^Intent triggered when (an? )?/i, "");
  return short.charAt(0).toUpperCase() + short.slice(1);
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function renderHeader(name: string, intentCount: number): string {
  return [
    "",
    `  ${accent("◆")} ${text.bold(name)}  ${muted("local intent classifier")}`,
    `  ${rule()}`,
    `  ${success("●")} ${muted(`${intentCount} intents ready`)}   ${accent("/help")} ${muted("for commands")}`,
    "",
  ].join("\n");
}

export function renderHelp(): string {
  const rows = Object.entries(COMMANDS).map(
    ([command, description]) => `  ${accent(command.padEnd(LABEL_WIDTH))} ${muted(description)}`
  );
  return ["", ...rows, "", `  ${muted("Anything else you type is classified.")}`, ""].join("\n");
}

export function renderIntents(intents: ReadOnlyIntentDefinition[]): string {
  const nameWidth = Math.max(...intents.map(intent => intent.name.length));
  const room = width() - nameWidth - 10;
  const rows = intents.map(intent =>
    `  ${muted(String(intent.id).padStart(2))}  ${entityColor(intent.entity)(intent.name.padEnd(nameWidth))}  ${muted(truncate(shorten(intent.description), room))}`
  );
  return ["", ...rows, ""].join("\n");
}

export function renderResult(result: BestIntent, elapsedMs: number): string {
  const matches = [...(result.organisation_tokens ?? []), ...(result.phrase_tokens ?? [])];
  const known = result.name !== "UNKNOWN";
  const exact = matches.length === 1 && result.score === MAX_SCORE;
  const color = known ? entityColor(result.entity) : warning;
  const edge = `  ${color("│")} `;
  const row = (label: string, value: string) => `${edge}${muted(label.padEnd(LABEL_WIDTH))}${value}`;
  const time = `${elapsedMs.toFixed(1)}ms`;

  if (!known) {
    return [
      "",
      `${edge}${color.bold("No match")}  ${faint(time)}`,
      `${edge}${muted("No intent scored high enough. Try rephrasing.")}`,
      "",
    ].join("\n");
  }

  const filled = Math.round((Math.min(result.score, MAX_SCORE) / MAX_SCORE) * BAR_WIDTH);
  const bar = color("━".repeat(filled)) + faint("━".repeat(BAR_WIDTH - filled));
  const quality = exact ? success("full phrase") : warning("partial");
  const lines = wrap(shorten(result.description), width() - 6);

  const shown = matches.slice(0, MAX_MATCHES);
  const matchRows = shown.map((match, index) =>
    row(index === 0 ? "Matched" : "", text(truncate(match, width() - LABEL_WIDTH - 6)))
  );
  if (matches.length > shown.length) {
    matchRows.push(row("", faint(`+${matches.length - shown.length} more`)));
  }

  return [
    "",
    `${edge}${color.bold(result.name)}  ${faint(`#${result.id} · ${time}`)}`,
    ...lines.map(line => `${edge}${muted(line)}`),
    edge,
    row("Entity", text(result.entity)),
    row("Score", `${bar} ${text.bold(String(Number(result.score.toFixed(1))))}  ${quality}`),
    ...matchRows,
    "",
  ].join("\n");
}

export function renderJson(result: BestIntent): string {
  const body = JSON.stringify(result, null, 2)
    .split("\n")
    .map(line => `  ${line.replace(/^(\s*)("[^"]+")(:)/, (_, pad, key, colon) => `${pad}${accent(key)}${faint(colon)}`)}`);
  return ["", ...body, ""].join("\n");
}

export const renderNotice = (message: string) => `\n  ${muted(message)}\n`;
export const renderError = (message: string) => `\n  ${danger("✕")} ${text(message)}\n`;
export const renderGoodbye = () => `\n  ${accent("◆")} ${muted("Goodbye")}\n`;
