import * as readline from 'readline';
import { ReadOnlyIntentDefinition } from "../types/intent.types.js"
import { IntentDetectorService } from './intent/intent.matcher.js';
import {
  COMMANDS,
  PROMPT,
  renderError,
  renderGoodbye,
  renderHeader,
  renderHelp,
  renderIntents,
  renderJson,
  renderNotice,
  renderResult
} from '../utils/ui.js';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
  'could', 'should', 'may', 'might', 'can', 'i', 'you', 'it','for',
  'my','order'
]);

class CLiClient {
    private readonly rl: readline.Interface;
    private readonly cliName: string;
    private readonly intents: ReadOnlyIntentDefinition[];
    private readonly intentDetector: IntentDetectorService;
    private showJson = false;

    constructor(cliName: string, intents: ReadOnlyIntentDefinition[]) {

      this.rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        prompt: PROMPT,
        completer: (line: string) => [
          line.startsWith("/") ? Object.keys(COMMANDS).filter(command => command.startsWith(line)) : [],
          line
        ]
      });

      this.cliName = cliName;
      this.intents = intents;
      this.intentDetector = new IntentDetectorService(intents, STOP_WORDS);

      this.registerListeners();
    }

    private registerListeners(): void {

      this.rl.on("line", (input: string) => {
        this.handleLine(input.trim());
        this.rl.prompt();
      });

      this.rl.on("SIGINT", () => this.close());
      this.rl.on("close", () => this.close());
    }

    private close(): void {
      console.log(renderGoodbye());
      process.exit(0);
    }

    private handleLine(input: string): void {
      if (!input) return;
      if (input === "exit") return this.close();
      if (input.startsWith("/")) return this.handleCommand(input.toLowerCase());

      this.classify(input);
    }

    private handleCommand(command: string): void {
      switch (command) {
        case "/exit":
          return this.close();
        case "/help":
          return console.log(renderHelp());
        case "/intents":
          return console.log(renderIntents(this.intents));
        case "/clear":
          return this.displayWelcome();
        case "/json":
          this.showJson = !this.showJson;
          return console.log(renderNotice(`JSON output ${this.showJson ? "on" : "off"}`));
        default:
          return console.log(renderError(`Unknown command ${command}. Type /help to see them all.`));
      }
    }

    private classify(message: string): void {
      const start = performance.now();
      const result = this.intentDetector.processIntent(message);
      const elapsedMs = performance.now() - start;

      console.log(this.showJson ? renderJson(result) : renderResult(result, elapsedMs));
    }

    private displayWelcome(): void {
      console.clear();
      console.log(renderHeader(this.cliName, this.intents.length));
    }

    public start(): void {
      this.displayWelcome();
      this.rl.prompt();
    }
}

export default CLiClient;
