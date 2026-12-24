# Intent Flow CLI

A command-line tool that classifies natural language messages into predefined intents. It runs locally, using tokenization, Porter stemming, and phrase matching.

## Contents

- [Quick Start](#quick-start)
- [Commands](#commands)
- [How It Works](#how-it-works)
- [Intent Definitions](#intent-definitions)
- [Configuration](#configuration)
- [API](#api)
- [Project Structure](#project-structure)
- [Development](#development)
- [Links](#links)

## Quick Start

```bash
git clone https://github.com/PberuKatwa/intent-flow-cli.git
cd intent-flow-cli
npm install
npm start
```

Then type a message, for example:

```
show me your products
where is my order?
hello
```

## Commands

| Command | Action |
|---|---|
| `/intents` | List the loaded intents |
| `/json` | Toggle raw JSON output |
| `/clear` | Clear the screen |
| `/help` | Show the commands |
| `/exit` or `exit` | Quit |

Anything else you type is classified.

## How It Works

1. **Load**: `intent.loader.ts` reads `src/files/intent.json`, validates it with Zod, then trims, lowercases, and deduplicates the phrases.
2. **Tokenize**: the message and each phrase are lowercased, stripped of punctuation, deduplicated, filtered for stop words, and stemmed.
3. **Match**: `intent.matcher.ts` goes through the intents in file order, checking `organisation_tokens` and then `phrase_tokens`.

### Scoring

- **Full match**: if every stemmed word of a phrase is in the message, in any order, that intent is returned immediately with a score of 10.
- **Partial match**: if only some words are present, the phrase adds `10 × (matched words / phrase words) × 0.5`. Each message word counts towards only one partial match per intent.
- **Result**: with no full match, the highest-scoring intent wins. A best score below 5 returns `UNKNOWN`.

For an intent with the phrases `cancel delivery` and `stop shipment`:

| Message | Calculation | Result |
|---|---|---|
| `please cancel delivery` | full match | 10, matched |
| `cancel shipment` | 2.5 + 2.5 | 5, matched |
| `cancel please` | 2.5 | `UNKNOWN` |

Because the first full match wins, intent order matters, and a one-word phrase matches any message containing that word. Stop words are ignored in phrases too, so `track my order` is matched as just `track`.

## Intent Definitions

Intents live in `src/files/intent.json`, an array with at least one entry:

```json
[
  {
    "id": 1,
    "organization_type": "SALES",
    "name": "CANCEL_DELIVERY",
    "description": "Intent triggered when a user wants to cancel a delivery.",
    "entity": "Orders",
    "category": "General",
    "organisation_tokens": ["call off the courier"],
    "phrase_tokens": ["cancel delivery", "stop shipment"]
  }
]
```

| Field | Type | Notes |
|---|---|---|
| `id` | positive integer | `0` is returned for `UNKNOWN` |
| `organization_type` | string or `null` | |
| `name` | non-empty string | |
| `description` | non-empty string | |
| `entity` | string or `null` | `null` is reported as `UNKNOWN` |
| `category` | non-empty string | |
| `organisation_tokens` | non-empty array of strings | Phrases specific to the organisation, checked first |
| `phrase_tokens` | non-empty array of strings | General phrases |

### Built-in Intents

| Name | Entity | Purpose |
|---|---|---|
| `GET_ALL_PRODUCTS` | Products | Browse the catalogue |
| `GET_ALL_ORDERS` | Orders | List orders or invoices |
| `GET_ORDER` | Orders | View a specific order or invoice |
| `GET_ORDER_STATUS` | Orders | Track an order |
| `CREATE_PAYMENT` | Payments | Make a payment |
| `GET_ALL_PAYMENTS` | Payments | List payments |
| `GET_PAYMENT` | Payments | View a specific payment |
| `GREETING` | CustomerCare | Start a conversation |
| `HELP` | CustomerCare | Ask for assistance |

## Configuration

| Setting | Location |
|---|---|
| Intents | `src/files/intent.json` |
| Scores and threshold | `SCORES` in `src/services/intent/intent.matcher.ts` |
| Stop words | `STOP_WORDS` in `src/services/cli.client.ts` |
| Logging | `src/utils/logger.ts` |

Logs go to the console and `combined.log`. Errors also go to `error.log`.

## API

This example is a file inside `src/`:

```typescript
import { loadIntentsFromFile } from "./services/intent/intent.loader";
import { IntentDetectorService } from "./services/intent/intent.matcher";

const intents = loadIntentsFromFile("./path/to/intents.json");
const detector = new IntentDetectorService(intents, new Set(["the", "my"]));

const result = detector.processIntent("please cancel delivery");
```

With the definition above, `result` is:

```json
{
  "id": 1,
  "name": "CANCEL_DELIVERY",
  "userMessage": "please cancel delivery",
  "entity": "Orders",
  "description": "Intent triggered when a user wants to cancel a delivery.",
  "score": 10,
  "organisation_tokens": [],
  "phrase_tokens": ["cancel delivery"]
}
```

- `loadIntentsFromFile(filePath: string): IntentDefinition[]` throws if the file is missing or invalid.
- `new IntentDetectorService(intents: IntentDefinition[], stopWords: Set<string>)` creates a matcher.
- `processIntent(message: string): BestIntent` returns the best match. In an `UNKNOWN` result, `userMessage` is also `"UNKNOWN"`.

The types are in `src/types/intent.types.ts`.

## Project Structure

```
src/
├── cli.ts                     # Entry point
├── files/
│   └── intent.json            # Intent definitions
├── services/
│   ├── cli.client.ts          # Interactive prompt and commands
│   └── intent/
│       ├── intent.loader.ts   # Loads and validates intents
│       └── intent.matcher.ts  # Tokenizes and scores messages
├── types/
│   └── intent.types.ts        # Shared types
├── utils/
│   ├── logger.ts              # Winston logger
│   └── ui.ts                  # Terminal rendering
└── validators/
    └── intent.schema.ts       # Zod schemas
```

## Development

```bash
npm start          # Run from source with ts-node (npm run dev is the same)
npx tsc --noEmit   # Typecheck
npm run build      # Compile to dist/
```

There are no automated tests yet, so `npm test` always fails.

The compiled `dist/cli.js` doesn't run in Node yet: some imports lack the `.js` extension, and the build doesn't copy `intent.json`. Use `npm start` instead.

## Links

- [Repository](https://github.com/PberuKatwa/intent-flow-cli)
- [Issues](https://github.com/PberuKatwa/intent-flow-cli/issues)
- [Natural](https://github.com/NaturalNode/natural)
