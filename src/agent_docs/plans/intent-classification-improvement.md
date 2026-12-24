# IntentFlow CLI: intent classification improvement plan

**Status:** Proposed. The baseline below was measured against the CLI matcher. All new commands, interfaces and model choices are proposals, not shipped features.

## Goal

Use IntentFlow CLI to answer three questions after every matcher change: **What did it predict? Why did it win? Which other messages did the change fix or break?** Keep the feedback loop local and fast enough to use while editing phrases, preprocessing rules and scoring. Promote a change to Sauti only after replaying the same examples in both engines.

Start with the decision rule, not a new model. The current matcher routes zero of its 99 predefined `GET_PAYMENT` phrases to `GET_PAYMENT`. Fixing that is more urgent than improving semantic recall.

## 1. Current behavior and baseline

| File | Current responsibility | Planned change |
|---|---|---|
| `src/cli.ts` | Loads the registry at startup and starts the client | Keep the registry path available for explicit reloads |
| `src/services/cli.client.ts` | Owns stopwords, command dispatch, timing and one detector | Share matcher configuration with evaluation; add inspection and feedback commands |
| `src/utils/ui.ts` | Command definitions and presentation | Render candidates, differences and feedback without implementing scoring |
| `src/services/intent/intent.loader.ts` | Reads, validates, lowercases, trims and deduplicates examples | Report collisions and build a versioned snapshot |
| `src/validators/intent.schema.ts` | Validates registry shape | Enforce unique intent identifiers and validate new external inputs |
| `src/files/intent.json` | Nine intent definitions and their examples | Remain the approved registry, not a scratchpad for predictions |
| `src/services/intent/intent.matcher.ts` | Tokenization, stemming, token matching, scoring and selection | Separate phrase compilation, candidate ranking and decision policy |
| `src/types/intent.types.ts` | Intent definitions and `BestIntent` | Retain the existing result while adding structured diagnostics |

The CLI loads once, unlike the reviewed Sauti handler, which reloads the JSON file for each message reaching classification. The CLI still tokenizes stored phrases and rebuilds a message index repeatedly during classification. It does **not** currently call an LLM, update the registry from predictions or execute business actions. Keep the default development loop offline.

### Reproduced self-consistency check

Using the CLI's `IntentDetectorService`, current `STOP_WORDS` and loader-equivalent normalization, classify every original entry in `phrase_tokens` and `organisation_tokens` separately. Count a match when the predicted name equals the owning intent name. Keep the original row counts even if the loader deduplicates examples. No external model is involved.

| ID | Intent | Phrase matches | Phrase rate | Organization matches |
|---:|---|---:|---:|---:|
| 1 | GET_ALL_PRODUCTS | 109/109 | 100.0% | 16/16 |
| 2 | GET_ALL_ORDERS | 94/103 | 91.3% | 3/5 |
| 3 | GET_ORDER | 64/96 | 66.7% | 2/4 |
| 4 | GET_ORDER_STATUS | 56/99 | 56.6% | 1/4 |
| 5 | CREATE_PAYMENT | 103/122 | 84.4% | 1/5 |
| 6 | GET_ALL_PAYMENTS | 15/96 | 15.6% | 0/3 |
| 7 | GET_PAYMENT | 0/99 | 0.0% | 0/4 |
| 8 | GREETING | 86/96 | 89.6% | 2/5 |
| 9 | HELP | 67/121 | 55.4% | 0/3 |
| | **Total** | **594/941** | **63.1%** | **25/49** |

These are retrieval checks against examples already available to the matcher, **not production accuracy**. They reveal 347 phrase misses and 24 organization-example misses. Some examples may be ambiguous or mislabeled. Audit disagreements before treating every owner as the correct label. Do not optimize for memorizing the registry.

### Why it fails

1. **Domain information disappears.** Removing `order`, `is` and `my` reduces `where is my order` to `where`. Removing `my` and `order` reduces `show my order` to `show`. A generic verb can now decide the domain.
2. **Containment is called exact.** The matcher asks whether every surviving phrase token occurs anywhere in the input. It ignores extra words, ordering and negation. `I do not want to pay now` can receive the maximum exact score for a payment action.
3. **The first match wins.** `GET_ORDER` is checked before `GET_PAYMENT`. A weak early hit prevents later, more specific candidates from competing. Reordering the file can change a prediction without changing its evidence.
4. **Partial scores depend on traversal order.** Each partial match adds `10 × matched fraction × 0.5` and consumes message positions across examples. Unrelated fragments can accumulate beyond 10. A score of 5 is not a calibrated confidence threshold.
5. **Preprocessing discards useful structure.** ASCII filtering loses Unicode text. Deduplication before matching removes repetition and makes later phrase sequence features unreliable. English Porter stemming is applied indiscriminately.
6. **Diagnostics hide misses.** The unknown result replaces the original message with `UNKNOWN` and discards losing candidates. That makes investigation harder and conceals which rule almost won.

## 2. First milestone: make changes observable

Build the evaluation runner before changing matching behavior. Keep the current matcher selectable as `baseline` while testing a `candidate` configuration. Both must see the same messages, registry and expected labels unless the registry itself is the variable under test.

### Proposed CLI workflow

Start with `npm run dev`. Existing commands are `/help`, `/intents`, `/json`, `/clear` and `/exit`. Preserve those commands, plain-message input, timing and tab completion. Add these incrementally:

| Proposed command | Behavior |
|---|---|
| `/explain` | Explain the last prediction, including features, strongest matching phrase, alternatives and reason for accepting or abstaining |
| `/top 3` | Show the best three distinct intents, not three examples from one intent |
| `/correct GET_PAYMENT` | Record a proposed label for the last message after validating the intent and previewing redacted text |
| `/correct UNKNOWN` | Mark an unsupported message; distinguish this from needing clarification |
| `/clarify` | Record that the message needs more context rather than forcing a label |
| `/review` | Inspect pending examples, duplicates, label conflicts and their original predictions |
| `/reload` | Revalidate the registry and matcher settings, rebuild indexes and replay the last message; retain the last good snapshot on failure |
| `/eval known` | Run the two registry checks above and print per-intent counts |
| `/eval regression` | Replay reviewed edge cases and display failures |
| `/compare` | Compare baseline and candidate on identical development cases; report fixes, regressions, unchanged errors and timing |

For example, this is the **desired interaction**, not measured output:

```text
> show my payment
Baseline: GET_ORDER
> /explain
Matched: show my order → show
Discarded: my, order
Decision: early token containment; later intents were not evaluated
> /correct GET_PAYMENT
Pending review: show my payment → GET_PAYMENT
> /reload
Candidate registry loaded. Replaying last input.
Candidate: GET_PAYMENT
> /compare
Fixed: show my payment        GET_ORDER → GET_PAYMENT
Regressed: show all payments  GET_ALL_PAYMENTS → GET_PAYMENT
```

A regression is a reason to inspect the change, even when the total score improves. `/reload` should reload data and supported configuration, not pretend to reload TypeScript code. Restart after source edits and replay saved fixtures. Parse the command name separately from its arguments: the current client lowercases the entire command. Reject feedback without a preceding message, invalid labels, invalid counts and stale feedback after a snapshot change. Never modify the registry on classification or correction.

### Diagnostic result contract

Keep `processIntent(message)` compatible with existing consumers. Add a detailed result used by the CLI, evaluator and later Sauti adapter. Render human and JSON views from the same result. Keep explanations opt-in so ordinary use remains concise.

| Field | Meaning |
|---|---|
| Original and normalized message | Preserve original text in memory even for `UNKNOWN`; redact before persistence |
| Ordered tokens, optional stems, n-grams, ignored terms | Show how preprocessing changed the input |
| Registry version and configuration fingerprint | Identify exactly what produced the prediction |
| Ranked candidates | Intent ID/name, strongest example, example source, matched and unmatched terms, feature scores and final score |
| Source | Exact, rule, lexical, semantic, context, LLM or unknown |
| Decision and reason | Accept, clarify or abstain; include collision, low score, low margin, negation or unsupported input |
| Score, runner-up and margin | Show comparable ranking evidence; reserve `confidence` for calibrated estimates |
| Domain, slots and confirmation requirement | Separate routing from extracted values and permission to act |
| Timing | Total and per-stage duration, excluding terminal rendering |

Use precise types and Zod validation for registry data, settings, feedback and fixtures. Keep matcher logic independent of readline and presentation. Use the same configuration and preprocessing functions in interactive and batch modes.

**Exit criteria:** `/eval known` reproduces both baseline totals; `/explain` identifies why `show my payment` loses; the evaluator can replay a correction without adding it to the registry; a malformed reload does not break the current session.

## 3. Correctness before optimization

### Preserve meaning during normalization

- Keep raw text separate. Extract structured references such as `ORD-2391` before stripping punctuation. Never spell-correct IDs, amounts or payment references.
- Normalize Unicode with NFKC, lowercase consistently, normalize apostrophes, preserve meaningful letters, marks and numbers, then collapse whitespace. Handle contractions such as `don't` before punctuation splitting.
- Maintain ordered tokens with repetition. Derive a separate set for overlap, not for sequence matching. Generate n-grams before deduplication.
- Start with **no stopword removal**. Compare a small optional politeness/article list such as `please`, `kindly`, `the`, `a`, `an` against that baseline. Protect `order`, `payment`, `all`, `latest`, `previous`, `not`, `never`, `cancel`, `where` and other terms that change the action or scope.
- Retain unstemmed text for equality. Evaluate English stemming as a secondary feature. Compare it with lemmatization, which maps inflections to dictionary forms such as `bought → buy`, and with character n-grams. Do not force English stemming on Swahili or Sheng.

### Separate matching from deciding

| Evidence | Definition | Example |
|---|---|---|
| Normalized equality | Same complete ordered sequence after conservative normalization | `track my order` equals `Track my order!` |
| Contiguous phrase | A sequence appears inside a longer message | `please track my order` |
| Token containment | Phrase words occur, possibly separated or reordered | `track this particular order` |
| Partial overlap | Some terms agree, others differ | `order location` versus `track order` |
| Semantic similarity | Different wording expresses related meaning | `has my package arrived yet?` versus `where is my order?` |

1. Check for negation, conflicting actions and insufficient context before any shortcut. A mention of payment is not authorization to initiate one. Distinguish `do not pay` from `I paid but the order has not arrived`; the latter negates arrival, not payment.
2. Accept a full normalized match only if it identifies one unambiguous intent and passes the policy checks. Report cross-intent collisions. An empty sequence is never an exact match.
3. Otherwise score eligible phrases from both example sources consistently. Start with the **best phrase per intent** rather than summing unrelated partial matches. Compare top-k aggregation later if evidence warrants it. Extra duplicate examples must not increase the winner's score.
4. Rank distinct intents. Stable sorting is useful for display, but ties must not be resolved by registry order. Compute `margin = best score − second-best score`. With no candidates, abstain. With only one candidate, still require sufficient evidence.
5. Accept only when the score and margin meet thresholds selected on development data. Clarify when supported alternatives are close. Return `UNKNOWN` for insufficient or out-of-scope evidence. Preserve the input and alternatives in both cases.

Start with a transparent overlap baseline. **Jaccard** is `intersection size / union size`; **Dice** is `2 × intersection size / (size A + size B)`. Return zero for no evidence. For `show payment` versus `show order`, Jaccard is `1/3`, not an exact match. A score of `0.92` against `0.89` gives a margin of `0.03`; against `0.34` it gives `0.58`. These examples illustrate ambiguity, not proposed production cutoffs. A bounded similarity is not a probability.

### Minimum regression suite

| Input | Expected behavior |
|---|---|
| `track my order`, `where is my order` | GET_ORDER_STATUS |
| `show all my orders` | GET_ALL_ORDERS |
| `get my order` | GET_ORDER; ask for a reference if needed |
| `show my payment`, `get my payment`, `show me my receipt` | GET_PAYMENT |
| `show all my payments` | GET_ALL_PAYMENTS |
| `where is my payment` | Payment inquiry or clarification; never order tracking on `where` alone |
| `where is your store` | UNKNOWN under the current registry |
| `I do not want to pay now`, `don't pay` | Never accept CREATE_PAYMENT |
| `I want to pay now` | CREATE_PAYMENT candidate; confirmation remains separate |
| `order` | Clarify rather than infer a specific action |
| `hi, help me track my order` | Prefer the specific tracking request over a greeting or generic help |
| `I paid but my order hasn't arrived` | Handle delivery concern or clarify; never create another payment |
| `what is the weather today?`, punctuation only | UNKNOWN, no action |

Add invariance tests: shuffle intent and phrase order, duplicate an example, vary casing and punctuation, include repeated words, and reverse the order of two conflicting requests. Keep expected labels, permitted alternatives and forbidden actions separate in the fixture schema.

**Exit criteria:** all reviewed safety and routing cases pass, order permutations do not change the decision, collisions are visible, and known-example differences have been inspected. Do not accept a change solely because it raises aggregate accuracy.

## 4. Make repeated classification cheap

Compile once at startup or successful reload. Keep the previous immutable snapshot until validation and compilation complete. Record cold load time separately from warm message latency.

1. Store each phrase's stable ID, intent ID, source, normalized text, ordered tokens, optional stems and n-grams.
2. Build an exact lookup from normalized text to a **set** of intent IDs. Report cross-label conflicts instead of overwriting them.
3. Build an inverted index from token to stored phrase IDs. The current implementation indexes the incoming message repeatedly and scans the phrase library. Reverse that lookup so only relevant stored phrases need scoring.
4. Process an incoming message once. Retrieve candidate phrases from informative tokens, then rank them. Preserve a fallback for spelling errors or paraphrases with no shared words.
5. Compare indexed results against exhaustive scoring. If pruning hides a legitimate runner-up, the margin will look falsely large. Measure candidate recall before enabling pruning.
6. Benchmark warm p50/p95 latency, startup, memory, phrases scored and throughput on the same machine and corpus. Exclude rendering and model download time from warm latency. Keep exhaustive matching if indexing adds complexity without a measured benefit.

**Exit criteria:** no per-message registry reads or stored-phrase tokenization, successful reloads invalidate stale features, and ranking differences versus exhaustive scoring are either eliminated or explicitly justified.

## 5. NLP experiments, in order

Change one variable at a time. Save the configuration, corpus version, error breakdown and latency for each experiment. Stop at the simplest approach that meets the quality and cost goals. Get approval before adding dependencies.

| Experiment | What it contributes | What to watch |
|---|---|---|
| Word unigrams and bigrams | `payment history`, `make payment` and `order status` carry more meaning than their words alone | Compare trigrams only if enough examples support them |
| TF-IDF + cosine similarity | Downweight generic verbs such as `show`; reward distinctive words such as `receipt` | Fit vocabulary and weights only on approved training examples |
| BM25 | Alternative lexical ranking for short queries and varied phrase lengths | Raw scores are not on the cosine scale; retune the decision policy |
| Character TF-IDF, 3–5 grams | Recover informal spellings, `paymnt`, `orderr`, `reciept`, `trck my oder` | Watch short words, product codes and identifiers |
| Edit distance | Suggest likely spelling variants using normalized Levenshtein distance | Limit to appropriate vocabulary; `pay`, `day` and `may` are dangerously close |
| Supervised text classification | Learn which features distinguish labels instead of hand-tuning every weight | Template duplicates and sparse customer language can inflate results |
| Sentence embeddings | Retrieve paraphrases with little literal overlap | Similar topics can express opposite actions; retain decision checks |

### Lexical baseline

Treat each approved example as a document. A smoothed inverse document frequency is `IDF(t) = log((N + 1) / (DF(t) + 1)) + 1`, where `N` is the number of documents and `DF` counts documents containing the term. Multiply by term frequency, then compare vectors using `cosine(A, B) = dot(A, B) / (norm(A) × norm(B))`. Abstain on zero vectors. Compare phrase-level document frequency with intent-level frequency if templates dominate the corpus. The existing `natural` dependency is a starting point for TF-IDF and edit distance.

### Supervised baseline

Benchmark multinomial Naive Bayes, then logistic regression and a linear SVM using word 1–2 grams plus character 3–5 grams. Keep related paraphrases in the same split. Evaluate probability calibration for models that emit probabilities; a raw SVM margin is not a probability. Compare against nearest-example retrieval on the same held-out messages. Do not fine-tune a transformer just because the registry has hundreds of rows.

### Semantic retrieval and multilingual coverage

Start with a local multilingual candidate such as `multilingual-e5-small`, following its required query and passage formatting. Compare `paraphrase-multilingual-MiniLM-L12-v2` and an English control such as `all-MiniLM-L6-v2` if useful. Consider `multilingual-e5-base`, `bge-m3` or a hosted embedding service only if documented failures justify more cost. Evaluate compatible Node runtimes such as Transformers.js or ONNX Runtime before adoption.

Precompute approved example embeddings, cache by model and registry version, embed each query once and compare in memory. A vector database is not a prerequisite at this scale. Compare lexical-only, semantic-only and combined retrieval. Use validated fusion or reranking rather than adding arbitrary scores from unrelated models. Keep network access opt-in and measure cold starts separately.

Collect reviewed English, Swahili, Sheng and code-switched cases. Report each slice separately. Treat aliases such as `malipo/payment`, `viatu/shoes`, `bei/price` and `risiti/receipt` as matching evidence, not unconditional substitutions.

| Example | Expected interpretation |
|---|---|
| `Order yangu iko wapi?` | Order tracking |
| `Nataka kulipa na M-Pesa` | Payment request, method M-Pesa |
| `Nionyeshe viatu` | Product browsing |
| `Bei ni ngapi?` | Price inquiry; ask which product without context |
| `Mko na size 42?` | Availability inquiry with a size slot |
| `Naweza track order yangu?` | Code-switched tracking request |
| `Nimeshalipa lakini order haijafika` | Already paid; delivery concern, not a new payment |

**Exit criteria:** select an approach based on held-out macro F1, payment precision, coverage, language slices and measured latency. Document which errors remain and why additional layers are or are not justified.

## 6. From intent labels to conversation handling

Keep the nine flat labels initially. Add structured extraction alongside them before deciding whether a hierarchical classifier is warranted. The existing `entity` is a routing domain such as `Orders`, not an extracted order ID.

| Message | Domain / action / scope | Slots |
|---|---|---|
| `Show all my payments from last month` | Payments / list / all | date range: last month |
| `Where is order ORD-2391?` | Orders / track / single | order ID: ORD-2391 |
| `Do you have black Nike Air Force size 42?` | Products / search | brand: Nike, model: Air Force, color: black, size: 42 |
| `Two pairs delivered to Westlands` | Depends on prior selection | quantity: 2, location: Westlands |

Use validated formats for order and payment references, amounts and quantities; catalog matching for products and brands; domain dictionaries for colors, sizes and payment methods; date parsing for ranges; and location extraction where appropriate. Preserve the distinction between extracting a value and verifying that it is valid for a customer.

Test dialogue state with scripted turns: `Show me Nike shoes` → `In black?` → `Size 42?` → `I'll take two`. Track active domain, selected product, filled slots and expected next values. Resolve pronouns and short replies against that state. Ask a targeted question when a reference is ambiguous. Allow topic changes, cancellation and reset; never carry stale context into a new session. Add multi-intent tests rather than letting the first matching action win.

The CLI should simulate the proposed route, clarification or confirmation. It must not execute orders or payments. Context and slot extraction are later milestones, not prerequisites for fixing lexical ranking.

## 7. Feedback, active learning and Sauti integration

### Reviewed feedback, not automatic training

A correction is a candidate label, not an approved rule. Store only reviewed, redacted examples intended for persistence. Capture the proposed label or clarification, original prediction, source, registry/configuration version, review status and reason. Remove personal data and replace references with typed placeholders. Keep sensitive raw messages out of fixtures, logs and shared reports.

1. Collect failures, uncertain predictions and a sample of apparently confident successes.
2. Preview redaction and confirm the suggested label. Validate against the current registry.
3. Deduplicate near-identical paraphrases and flag conflicts with approved examples.
4. Decide whether the cause is missing vocabulary, an ambiguous label, a scoring defect, missing context or unsupported functionality.
5. Assign a reviewed example to training **or** evaluation, never both. Do not move held-out failures into training and continue reporting the same test score.
6. Replay the regression suite, review the difference and publish a versioned registry only after approval. Retain the previous snapshot for rollback.

### Production blocker: inconsistent registry IDs

The reviewed Sauti `src/utils/intent.prompt.ts` says 12 intents but lists 10. Its mapping differs from the nine local definitions. This is a Sauti integration issue, not an existing CLI fallback.

| ID | CLI / local registry | Reviewed Sauti prompt |
|---:|---|---|
| 1 | GET_ALL_PRODUCTS | GET_ALL_PRODUCTS |
| 2 | GET_ALL_ORDERS | GET_PRODUCT |
| 3 | GET_ORDER | GET_ALL_ORDERS |
| 4 | GET_ORDER_STATUS | GET_ORDER |
| 5 | CREATE_PAYMENT | Not listed |
| 6 | GET_ALL_PAYMENTS | GET_ORDER_STATUS |
| 7 | GET_PAYMENT | Not listed |
| 8 | GREETING | GET_ALL_PAYMENTS |
| 9 | HELP | GET_PAYMENT |
| 10 | Not defined | GREETING |
| 11 | Not defined | HELP |
| 12 | Not defined | COMPLAINT |

In Sauti, `addOrganisationToken(intent.id, intent.userMessage)` can place an LLM tracking prediction with ID 6 under payment history. Stop automatic promotion before relying on fallback labels. Audit existing organization examples for mismatches without assuming all errors came from this mechanism.

Generate the prompt catalog from the validated registry. Request a known ID or `UNKNOWN` and any required extracted values. Resolve name, domain and description locally; reject invalid combinations and unsupported IDs. Keep original input separate from any proposed spelling correction. Never treat a model's self-reported confidence as equivalent to a local similarity score.

### Target production flow

```text
Conversation state and raw reference extraction
  → normalization and action checks
  → unambiguous normalized equality
  → lexical ranking and decision policy
  → optional semantic retrieval for unresolved messages
  → optional validated LLM fallback or clarification
  → slot validation and confirmation where required
  → Sauti handler or safe fallback
  → reviewed feedback
```

Only add stages that address measured failures. Keep CLI evaluations deterministic and offline by default. For Sauti, load the registry once per approved version, not once per message. Before rollout, run shared fixtures through both implementations with external calls disabled. Compare accepted labels, abstentions, extracted slots and decisions. Investigate any difference before enabling the new matcher for customer traffic.

## 8. Evaluation and release checklist

Proposed evaluation layout under `src/services/intent/evaluation/`: a runner, metric calculations, a confusion matrix and validated fixtures for regression, unseen messages, spelling, ambiguity, negation, multilingual input, unsupported requests and multi-turn context. Generate the known-example check from the registry rather than maintaining a second copy. Use stable case IDs so changes can be compared message by message.

| Measure | Decision it supports |
|---|---|
| Known phrase and organization checks | Did registry retrieval change? Keep these separate from generalization. |
| Per-intent precision, recall, F1 and support | Which labels improved, and are counts large enough to interpret? |
| Macro F1 and overall accuracy | Are gains broad or dominated by frequent intents? |
| Confusion matrix with UNKNOWN and clarify outcomes | Are payments still confused with orders? Are more cases simply being rejected? |
| Top-3 accuracy and candidate recall | Is the right intent retrieved but ranked poorly, or missing altogether? |
| Local coverage and selective accuracy | What fraction is accepted locally, and how often are those decisions correct? |
| Out-of-scope rejection and false action acceptance | Does the system reject unsupported messages and avoid negated actions? |
| Calibration and score-margin distributions | Where should acceptance and clarification thresholds sit? |
| Warm p50/p95 latency, throughput, cold load and memory | Is the added complexity affordable? |
| Sauti fallback rate and cost per message | Does the production cascade reduce external work without hiding errors? |

Use a development split for thresholds and model selection. Reserve an untouched test split for release decisions. Group template families, near-duplicates and related conversation turns together. Report raw counts alongside percentages, especially for small language slices. Freeze acceptance criteria before examining final test results. A matcher that rejects everything can appear precise while being useless; always report coverage beside selective accuracy.

### Delivery order

- [ ] **A. Measure:** reproduce 594/941 and 25/49, save reviewed regression cases and expose explanations and comparisons.
- [ ] **B. Correct:** preserve domain and negation terms, distinguish equality from containment, rank competing intents and support clarification. Verify permutation and safety tests.
- [ ] **C. Accelerate:** compile snapshots and indexes, support safe reloads, compare against exhaustive scoring and record warm latency.
- [ ] **D. Experiment:** compare TF-IDF, character features, supervised baselines and optional multilingual embeddings one at a time.
- [ ] **E. Extend:** add slots, conversational state and reviewed feedback with redaction, conflict detection and rollback.
- [ ] **F. Integrate:** reconcile Sauti IDs, remove automatic production writes, verify CLI/Sauti parity and monitor accepted errors, coverage, latency and fallback cost.

For each implementation increment, run `npx tsc --noEmit` and the relevant evaluation cases. The current `npm test` script is a failing placeholder; add a real repeatable evaluation command before relying on it. Record the baseline, candidate configuration, fixes, regressions, remaining unknowns and decision to keep or revert the change.

**First implementation task:** build the baseline runner and `/explain` for `show my payment`. Do not change the stopword list or score weights until the CLI can demonstrate the failure and replay it after a fix.
