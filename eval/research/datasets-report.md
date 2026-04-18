# Datasets Research Report

**Date:** 2026-04-16
**Purpose:** Verify availability and assess utility of datasets for ShardLoop evaluation

---

## 1. Verified Available Datasets

### ConStory-Bench — AVAILABLE ✅ (P0)

- **Source:** HuggingFace `jayden8888/ConStory-Bench` + GitHub `github.com/Picrew/ConStory-Bench`
- **Format:** 2,000 prompts in JSON. ConStory-Checker outputs JSON reports with character-level offsets, quotation pairings, error categories (5 categories, 19 subtypes), and explanations.
- **Task types:** Generation, Continuation, Expansion, Completion
- **Size:** 2,000 prompts — very manageable for local eval
- **Use for:** EC, TC, CED — core consistency evaluation
- **Multi-turn adaptation:** Concatenate turn history into single narrative text, run ConStory-Checker on it. The checker is format-agnostic.

### CRD3 (Critical Role) — AVAILABLE ✅ (P0)

- **Source:** GitHub `github.com/RevanthRameshkumar/CRD3` (`/data` folder)
- **Format:** Aligned JSON files. Each turn has `NAMES` (speaker), `UTTERANCES` (text), `NUMBER` (position), `CHUNK` (summary), `ALIGNMENT` (with score).
- **Size:** 159 episodes, 398K turns. Recommend selecting Campaign 1 Episodes 1-10 (~25K turns) for initial testing.
- **Use for:** EC, PF, TC — real roleplay ground truth
- **Character consistency:** Fixed cast plays same characters for hundreds of episodes. Can extract per-character dialogue corpora and behavioral profiles as ground truth.

### WritingPrompts — AVAILABLE ✅ (P1)

- **Source:** HuggingFace `euclaise/writingprompts` (~100K prompts, ~300MB JSONL)
- **Alternative:** `margsli/merlin_writingprompts` (~128K entries)
- **Format:** JSONL with `prompt` and `story` fields
- **Use for:** NQ — narrative quality baseline

### WikiPlots — AVAILABLE ✅ (P1)

- **Source:** GitHub `github.com/markriedl/WikiPlots`
- **Format:** JSONL with `title`, `plot`, `plain_text`, `genres`
- **Size:** ~112K-150K plot summaries, ~100MB compressed
- **Use for:** TC — temporal structure ground truth

---

## 2. Partially Available / Gated Datasets

### STORIUM — GATED ⚠️ (P2)

- **Source:** HuggingFace `storium/storium` (gated, requires approval 1-3 days)
- **Alternative:** Allen AI subset at `github.com/allenai/storium-arc` (~5K samples) — likely available
- **Format:** JSON/Parquet with story_id, scene_text, characters (with traits), choices, ratings
- **Use for:** EC, PF — collaborative fiction
- **Recommendation:** Use Allen AI subset, supplement with CRD3

---

## 3. Unavailable / Unverified Datasets

### CHARCO — UNVERIFIED ⚠️

- No confirmed public download link. Referenced in Wang et al. 2025 paper but not independently verified.
- **Action:** Demote to paper reference only. Check paper supplementary materials if needed later.

### TellMeAStory — ABSORBED

- No standalone download. Already incorporated into ConStory-Bench's source corpora.
- **Action:** Remove as separate entry. Covered by ConStory-Bench.

### CharacterEval — COULD NOT VERIFY ⚠️

- References to `huggingface.co/datasets/character-eval/chareval` could not be independently verified.
- **Action:** Do not cite until manually verified. May be a search model hallucination.

---

## 4. New Datasets (2025-2026)

### ConsistentChat (NeurIPS 2025) — HIGH RELEVANCE 🔥

- **What:** 1,000 multi-turn dialogues (avg 7.73 turns) for evaluating persona and dialogue consistency
- **Metrics:** prompt-to-line consistency, line-to-line consistency, Q&A consistency
- **Why it matters:** Directly measures what PersonaCore solves — character consistency across multi-turn conversations
- **Availability:** Presented at NeurIPS 2025. Check proceedings for download links.
- **Use for:** PF primarily, EC secondarily

### CollabStory (NAACL 2025 Findings) — MODERATE RELEVANCE

- **What:** 32,000+ stories generated collaboratively by up to 5 open-source LLMs
- **Relevance:** Tests multi-author consistency — analogous to ShardLoop's multi-layer contributions
- **Use for:** NQ, entity tracking across "author" transitions

### RealReasoning (2026) — MODERATE RELEVANCE

- **What:** 500 multi-turn task-oriented dialogues (2,398 total turns) with manual annotations
- **Source:** arXiv:2602.23610
- **Use for:** TC, entity tracking validation

---

## 5. Actionable Download Priority

| Priority | Dataset | Source | Dimensions |
|----------|---------|--------|------------|
| **P0** | ConStory-Bench | HuggingFace + GitHub | EC, TC, CED |
| **P0** | CRD3 | GitHub | EC, PF, TC |
| **P1** | WritingPrompts | HuggingFace | NQ |
| **P1** | WikiPlots | GitHub | TC |
| **P2** | STORIUM (Allen AI) | GitHub | EC, PF |
| **P2** | ConsistentChat | NeurIPS 2025 proceedings | PF |
| **Skip** | CHARCO | Unverified | — |
| **Skip** | TellMeAStory | Absorbed into ConStory-Bench | — |
