# Evaluation Tools Research Report

**Date:** 2026-04-16
**Purpose:** Identify practical tools for ShardLoop's automated evaluation pipeline

---

## 1. LLM-as-Judge Frameworks

### Promptfoo — TOP PICK

- **What:** Open-source LLM evaluation framework with native TypeScript/JavaScript support
- **Ollama support:** First-class. Configure `ollama:chat:gemma4:26b` as both provider and judge
- **Key features:**
  - `llm-rubric` assertion type — define custom scoring rubrics and have the local model score against them
  - Multi-turn conversation eval via chained test vars in YAML
  - Embedding-based similarity assertions via `ollama:embeddings:nomic-embed-text`
  - TypeScript API (`@promptfoo/api`) for programmatic eval runs
  - `--max-concurrency 1` flag for single-GPU setups
- **Install:** `bun add -d promptfoo`
- **Docs:** promptfoo.dev/docs/providers/ollama/

Example config shape:
```yaml
providers:
  - id: ollama:chat:gemma4:26b
    config:
      baseUrl: http://localhost:11434
defaultTest:
  options:
    provider:
      text: ollama:chat:gemma4:26b
      embedding: ollama:embeddings:nomic-embed-text
tests:
  - vars:
      scenario: "merchants_ring"
    assert:
      - type: llm-rubric
        value: "Score 0-10 on entity consistency: do character attributes remain stable?"
        threshold: 8
```

### DeepEval (Backup — Python)

- Python-based LLM eval framework (pytest-style). 14.7k GitHub stars
- Ollama support: Yes, native integration for judge models
- Key features: `ConversationalTestCase` for multi-turn eval, `KnowledgeRetentionMetric`, `RoleAdherenceMetric`
- Limitation: Python-only, would need subprocess or sidecar
- Verdict: Good reference for metric formulas, but Promptfoo covers our needs in-stack

### RAGAS (Reference — Python)

- RAG evaluation framework. 13.3k stars
- Key features: Context precision/recall, faithfulness — maps to our MRQ dimension
- Verdict: Useful reference for MRQ metric formulas. We can implement P@K/Recall@K/MRR in TypeScript

### LangSmith / Langfuse — SKIP

- Cloud-focused, no clear local-first Ollama support. Skip for fully-local pipeline.

---

## 2. NLI (Natural Language Inference) for Contradiction Detection

### Option A: Transformers.js + DeBERTa (RECOMMENDED)

- `@huggingface/transformers` runs transformer models directly in JS/TS
- Model: `Xenova/nli-deberta-v3-xsmall` — purpose-built for NLI, ~50MB, runs on CPU
- Uses ONNX Runtime (WASM backend — no native addons)
- Far more accurate at contradiction detection than general chat models

```typescript
import { pipeline } from '@huggingface/transformers';
const classifier = await pipeline('zero-shot-classification', 'Xenova/nli-deberta-v3-xsmall');
const result = await classifier(
  'Varren has blue eyes',
  ['Varren has green eyes'],
  { hypothesis_template: '{}' }
);
// Returns: entailment / contradiction / neutral with scores
```

**Concern:** Need to verify Bun compatibility with ONNX WASM backend. Also need to confirm this doesn't count as a "native addon" under our rules (WASM should be fine).

### Option B: Ollama as NLI Judge (Simpler, less precise)

- Prompt-based: send pairs of text spans, ask "Do these contradict?"
- Pros: No extra deps, uses existing Ollama
- Cons: Less reliable than purpose-trained NLI model
- Verdict: Start here (Promptfoo's `llm-rubric` does this), upgrade to Transformers.js if accuracy is insufficient

---

## 3. Automated Story Evaluation

### Industry Consensus

No off-the-shelf "plug-and-play story consistency checker" exists. The consensus is **LLM-as-Judge with domain-specific rubrics** — exactly what EVAL.md Section 5.3 proposes.

### EvolvR (Academic Reference)

- Self-evolving story evaluation framework with multi-persona strategies
- Top scores on StoryER, HANNA, OpenMEVA benchmarks
- Python, academic — useful for concepts, not direct integration

### StoryER, HANNA, OpenMEVA (Benchmark References)

- Existing story evaluation benchmarks with rubric dimensions
- Useful as reference for what dimensions to score, not as tools

---

## 4. Test Scenario Runners

### Promptfoo (covers this too)

- Native multi-turn conversation support via YAML test vars
- Chain user/assistant turns, evaluate full conversation
- TypeScript API for programmatic scenario execution
- JSON output for structured results

### Custom Runner (what we'll build)

Given our specific needs (ablation testing, shard snapshots, memory retrieval logging), we need a custom TypeScript runner that:
1. Loads scenario definitions (scripted user turns)
2. Configures ShardLoop feature flags (vectors/shards/personas on/off)
3. Plays turns through the API programmatically
4. After each turn: snapshots shard state, logs retrieved memories
5. After scenario: feeds full narrative to Promptfoo evaluators / NLI checks
6. Outputs structured JSON report

---

## Recommended Tool Stack

| Layer | Tool | Role | Local? | TS/JS? |
|-------|------|------|--------|--------|
| **Scenario Runner** | Custom TypeScript | Orchestrate multi-turn scenarios, ablation matrix | Yes | Yes |
| **LLM Judge** | Promptfoo + Ollama | Score on custom rubrics (EC, PF, TC, NQ) | Yes | Yes |
| **NLI Contradiction** | Transformers.js + DeBERTa | Precise entailment/contradiction classification | Yes | Yes |
| **Embedding Similarity** | Ollama + nomic-embed-text | MRQ evaluation (retrieval relevance scoring) | Yes | Yes |
| **Metrics Collection** | Custom JSON output | Structured eval results per EVAL.md §8 format | Yes | Yes |
| **Heavy Eval (optional)** | DeepEval (Python sidecar) | ConversationalTestCase for complex multi-turn | Yes | Python |
