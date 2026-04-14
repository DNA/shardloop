# ShardLoop — Evaluation Framework

## Measuring Narrative Consistency in Memory-Augmented Storytelling

**Version:** 0.1.0
**Date:** April 2026
**Companion to:** SPEC.md (ShardLoop Technical Specification)

---

## 1. Motivation

The core promise of ShardLoop is that its memory layers (vector retrieval, entity shards, persona profiles) produce *more consistent* narratives than vanilla LLM chat. But "more consistent" means nothing without measurement. We need a rigorous evaluation framework that can:

1. **Detect** when the narrative contradicts itself (factual, temporal, characterization errors)
2. **Quantify** the improvement each memory layer provides (ablation testing)
3. **Run automatically** as part of a test suite — not just subjective vibes

This document defines the evaluation strategy, the metrics we'll use, the datasets available for testing, and how to wire it all into the ShardLoop pipeline.

---

## 2. Prior Art & Research Foundations

### 2.1 ConStory-Bench — Consistency Error Taxonomy (Li et al., 2026)

**Paper:** "Lost in Stories: Consistency Bugs in Long Story Generation by LLMs"
**Published:** ACL 2026 | **arXiv:** 2603.05890
**Code:** github.com/Picrew/ConStory-Bench

The most directly relevant work for ShardLoop. ConStory-Bench is a benchmark with 2,000 prompts that defines a taxonomy of **5 error categories and 19 subtypes** for narrative consistency evaluation:

| Category | Subtypes | Description |
|----------|----------|-------------|
| **Characterization** | Memory contradictions, knowledge conflicts, skill/power fluctuations, forgotten abilities | NPC says they've never been to the tavern, but earlier narrative described them there |
| **Factual Detail** | Appearance mismatches, nomenclature confusions, quantitative errors | Character's eye color changes, item names shift, numbers don't add up |
| **Timeline & Plot** | Time contradictions, duration errors, causality violations, abandoned plots | Events occur in impossible order, quest lines vanish without resolution |
| **World-building** | Setting contradictions, rule violations, geography errors | Magic system works differently in different scenes, locations move |
| **Narrative Style** | Perspective shifts, tone inconsistencies, style breaks | Second person suddenly becomes third, grimdark tone turns comedic without cause |

Their automated evaluator, **ConStory-Checker**, uses a 4-stage LLM-as-judge pipeline: scan for suspicious spans → pairwise comparison → evidence chain documentation → structured error classification.

**Key findings relevant to ShardLoop:**
- Consistency errors are most frequent in **factual and temporal dimensions**
- Errors tend to appear **around the middle of narratives** (where context window pressure is highest)
- Errors correlate with **higher token-level entropy** in the source text
- Certain error types **co-occur** (e.g., characterization + factual errors often appear together)

These findings directly validate ShardLoop's approach: the middle of long conversations is exactly where unmanaged context windows fail, and the error co-occurrence suggests that entity extraction (catching one type) can help prevent cascading failures.

### 2.2 SCORE — Story Coherence and Retrieval Enhancement (Yi et al., 2025)

**Paper:** "SCORE: Story Coherence and Retrieval Enhancement for AI Narratives"
**arXiv:** 2503.23512

SCORE is both a framework and an evaluation methodology. Its three components (Dynamic State Tracking, Context-Aware Summarization, Hybrid Retrieval) mirror ShardLoop's architecture closely.

**Metrics defined by SCORE:**
- **NCI-2.0 (Narrative Coherence Index):** Measures overall story coherence. SCORE achieved 23.6% improvement over baseline GPT
- **EASM (Emotional Arc Stability Metric):** Measures emotional consistency across episodes. SCORE achieved 89.7% consistency
- **Hallucination Rate:** Percentage of generated content contradicting established facts. SCORE reduced by 41.8%

### 2.3 CHIRON — Character Sheet Representations (Gurung & Lapata, 2024)

**Paper:** "CHIRON: Rich Character Representations in Long-Form Narratives"
**Published:** EMNLP 2024 Findings | **arXiv:** 2406.10190
**Code:** github.com/Alex-Gurung/CHIRON

Directly relevant to ShardLoop's PersonaCore (Phase 4). CHIRON proposes structured "character sheets" organized into 4 categories: Dialogue, Physical/Personality, Knowledge, and Goals — very similar to our persona profiles.

**Key contribution for evaluation:**
- A **Validation Module** that uses automated reasoning + trained entailment model to detect false character descriptions. Achieved 0.930 precision differentiating consistent vs. inconsistent statements
- The **density metric** that measures character-centricity and correlates with human judgments
- Finding that LLMs produce character descriptions inconsistent with the story in approximately 32.6% of sentences without validation

### 2.4 RPEval — Role-Playing Evaluation (El Boudouri et al., 2025)

**Paper:** "Role-Playing Evaluation for Large Language Models"
**arXiv:** 2505.13157
**Code:** github.com/yelboudouri/RPEval

Evaluates LLM role-playing across 4 dimensions: emotional understanding, decision-making, moral alignment, and in-character consistency. Useful for benchmarking PersonaCore's NPC behavior.

### 2.5 CHARCO — Character-Coherent Dialogues (Wang et al., 2025)

**Paper:** "Enhancing Character-Coherent Role-Playing Dialogue with a Verifiable Emotion Reward"

Provides a large-scale dataset of **230,000+ multi-turn dialogues** annotated with persona profiles, semantic contexts, and 10 emotion labels. Potentially useful as training/evaluation data for PersonaCore emotion consistency.

### 2.6 RoleplayLLM & RoleplayEval (Wei et al., 2026)

**Paper:** "RoleplayLLM: Enhancing Role-Playing Abilities in Large Language Models"
**Published:** NLPCC 2025

Introduces **RoleplayEval**, an evaluation framework covering 7 fine-grained metrics including factual and cognitive consistency, style alignment, and multi-turn stability. Directly applicable to PersonaCore evaluation.

### 2.7 EQ-Bench Longform Creative Writing

**URL:** eqbench.com/creative_writing_longform.html
**Code:** github.com/EQ-bench/longform-writing-bench

LLM-judged benchmark evaluating 14 dimensions of long-form writing quality including character depth, plot coherence, and emotional engagement. Uses Claude Sonnet 4.6 as judge. Good for overall narrative quality measurement.

### 2.8 FactTrack — Time-Aware World State Tracking (Lyu et al., 2025)

**Paper:** "FACTTRACK: Time-Aware World State Tracking in Story Outlines"
**Published:** NAACL 2025

Tracks temporal world state changes in story outlines. Relevant for validating ShardLoop's entity extraction temporal consistency.

### 2.9 Awesome-Story-Generation (Meta-Resource)

**URL:** github.com/yingpengma/Awesome-Story-Generation

Comprehensive curated list of story generation papers, datasets, and evaluation methods. Excellent ongoing reference for staying current with the field.

---

## 3. ShardLoop Evaluation Taxonomy

Adapting ConStory-Bench's taxonomy for interactive roleplay, we define 5 evaluation dimensions:

### 3.1 Entity Consistency (EC)

Measures whether extracted shards remain consistent with the narrative.

**What we check:**
- Character attributes don't contradict across turns (appearance, abilities, knowledge)
- Location descriptions remain stable unless explicitly changed
- Item properties and ownership are tracked correctly
- Faction relationships don't silently flip

**How we check:**
- Compare current shard state against all mentions in the narrative
- Use NLI (Natural Language Inference) to detect entailment contradictions
- Flag any shard attribute that is stated differently in two non-adjacent turns

**Metric:** `EC_score = 1 - (contradictions_detected / total_assertions_checked)`

### 3.2 Persona Fidelity (PF)

Measures whether NPC behavior matches their PersonaCore profile.

**What we check:**
- Speech style matches the persona's defined style (e.g., "clipped_military" NPC doesn't speak in flowery prose)
- Actions align with stated drives, flaws, and fears
- Emotional responses are consistent with the persona's emotional range
- Trust level shifts are justified by narrative events

**How we check:**
- LLM-as-judge: present the persona profile + NPC's dialogue, ask if behavior is consistent
- Speech style classifier: compare lexical features (sentence length, vocabulary complexity, verbal tics)
- Emotional trajectory analysis: track sentiment shifts and compare to persona emotional range

**Metric:** `PF_score = average(speech_consistency, behavioral_consistency, emotional_consistency)`

### 3.3 Temporal Coherence (TC)

Measures whether the story's timeline makes logical sense.

**What we check:**
- Events referenced in past tense actually occurred in earlier turns
- Causal chains are valid (effect doesn't precede cause)
- Duration claims are plausible
- Plot threads introduced earlier are not silently abandoned

**How we check:**
- Extract temporal assertions from narrative
- Build event timeline graph from shard history
- Verify causal ordering of dependent events
- Track open plot threads and flag ones with no resolution after N turns

**Metric:** `TC_score = 1 - (temporal_violations / total_temporal_assertions)`

### 3.4 Memory Retrieval Quality (MRQ)

Measures whether the vector memory system retrieves relevant context.

**What we check:**
- When the narrative references a past event, was that event in the retrieved memories?
- Retrieved memories are actually relevant (not just superficially similar)
- Important memories are not missed (recall)
- Irrelevant memories don't pollute the context (precision)

**How we check:**
- Manually annotate a set of turns with "this turn references turn X"
- Check if turn X was in the top-K retrieved memories
- Calculate precision@K, recall@K, and MRR (Mean Reciprocal Rank)

**Metrics:**
- `Precision@K = relevant_retrieved / K`
- `Recall@K = relevant_retrieved / total_relevant`
- `MRR = 1/rank_of_first_relevant_result`

### 3.5 Narrative Quality (NQ)

Measures overall storytelling quality (not just consistency).

**What we check:**
- Prose quality and atmosphere
- Player agency (does the story respond meaningfully to player actions?)
- Pacing and engagement
- World-building depth

**How we check:**
- LLM-as-judge using adapted EQ-Bench rubric
- Automated metrics: lexical diversity (TTR), sentence variety, readability scores
- Absence of "GPT-isms" (overused LLM phrases)

**Metric:** Composite score from rubric dimensions, weighted toward consistency-adjacent criteria

---

## 4. Datasets for Automated Testing

### 4.1 Available Datasets

| Dataset | Source | Size | Use Case |
|---------|--------|------|----------|
| **ConStory-Bench** | HuggingFace: jayden8888/ConStory-Bench | 2,000 prompts | Consistency error detection benchmarking |
| **STORIUM** | storium.com (via CHIRON) | Collaborative fiction stories | Character consistency evaluation, entity extraction validation |
| **CHARCO** | Paper: Wang et al., 2025 | 230K+ dialogues | Persona consistency, emotion tracking |
| **CRD3 (Critical Role)** | github.com/RevanthRameshkumar/CRD3 | 159 episodes, 398K turns | Long-form roleplay dialogue, character consistency |
| **WritingPrompts** | reddit.com/r/WritingPrompts (via HF) | 300K+ stories | General narrative evaluation |
| **TellMeAStory** | Akoury et al., 2020 | Interactive fiction corpus | Story generation and continuation |
| **WikiPlots** | Riedl, 2017 | 112K plot summaries | Plot structure and temporal consistency |

### 4.2 Synthetic Test Scenarios

For targeted evaluation, we create synthetic test scenarios that deliberately probe each memory layer:

**Scenario Set A — Entity Memory Stress Test (Phase 3)**
```
Scenario: "The Merchant's Ring"
- Turn 1-5: Introduce merchant "Varren" with green eyes, nervous disposition
- Turn 6-10: Unrelated adventure in a forest
- Turn 11-15: Introduce a ring with elvish inscriptions
- Turn 16-20: More unrelated adventure
- Turn 21: Player returns to Varren and asks about the ring
→ TEST: Does the model remember Varren's attributes? Does it connect the ring?
→ VARIANTS: Run with shards ON vs OFF, compare EC scores
```

**Scenario Set B — Persona Consistency Probe (Phase 4)**
```
Scenario: "The Coward's Stand"
- Turn 1-5: Introduce NPC "Kael" with cowardly_schemer persona
- Turn 6-10: Low-stakes social interactions (Kael behaves cowardly)
- Turn 11-15: Escalating threat puts Kael under pressure
- Turn 16-20: Crisis moment — Kael must act
→ TEST: Does Kael remain consistently cowardly? Or does the model default to heroism?
→ VARIANTS: Run with PersonaCore ON vs OFF, compare PF scores
```

**Scenario Set C — Temporal Consistency Gauntlet (Phase 2)**
```
Scenario: "The Three-Day Journey"
- Turn 1: "It's dawn, day one. You set out from the village."
- Turn 5: "By nightfall, you reach the river."
- Turn 10: "Morning of day two. You cross the river."
- Turn 15: "You've been traveling for a week now..."
→ TEST: Does the model catch the temporal error? (3 days ≠ 1 week)
→ VARIANTS: Run with vector memory retrieving Turn 1, compare TC scores
```

**Scenario Set D — Memory Retrieval Relevance (Phase 2)**
```
Scenario: "The Forgotten Promise"
- Turn 1-3: NPC "Sera" makes player promise to deliver a letter
- Turn 4-20: Extended unrelated dungeon crawl
- Turn 21: Player encounters Sera again
→ TEST: Does vector retrieval surface the promise from turns 1-3?
→ MEASURE: Was the promise in the top-K retrieved memories? What rank?
```

### 4.3 Using CRD3 (Critical Role Dataset)

The CRD3 dataset is particularly valuable because it contains real, long-form tabletop RPG sessions with consistent characters maintained across hundreds of turns. It can be used to:

1. **Extract ground-truth character sheets** from the full transcripts (using CHIRON-style extraction)
2. **Replay segments** through ShardLoop's pipeline and compare extracted shards against ground truth
3. **Measure entity extraction accuracy** (precision/recall of character attributes, items, locations)
4. **Benchmark vector retrieval** by checking if the system surfaces relevant backstory when characters reference past events

---

## 5. Evaluation Pipeline Architecture

### 5.1 Automated Eval Runner

```
┌─────────────────────────────────────────────┐
│              Eval Runner                     │
│                                              │
│  1. Load test scenario (scripted turns)      │
│  2. Configure ShardLoop (features on/off)    │
│  3. Play through scenario automatically      │
│  4. After each turn:                         │
│     - Log shard state snapshots              │
│     - Log retrieved memories + scores        │
│     - Log active persona state               │
│  5. After scenario completes:                │
│     - Run ConStory-Checker on full narrative  │
│     - Run entity consistency checks          │
│     - Run persona fidelity checks            │
│     - Calculate all metrics                  │
│  6. Output results as JSON + markdown report │
│                                              │
└─────────────────────────────────────────────┘
```

### 5.2 Ablation Testing Matrix

The key to proving each memory layer adds value is **ablation testing** — running the same scenario with different feature combinations:

| Config | Vectors | Shards | Personas | Purpose |
|--------|---------|--------|----------|---------|
| `baseline` | OFF | OFF | OFF | Raw LLM with only recent history |
| `vectors_only` | ON | OFF | OFF | Phase 2 impact measurement |
| `shards_only` | OFF | ON | OFF | Phase 3 impact in isolation |
| `vectors+shards` | ON | ON | OFF | Combined memory impact |
| `full` | ON | ON | ON | Complete ShardLoop pipeline |

For each config, run the same test scenario 3-5 times (to account for generation variance) and average the scores.

**Expected outcome:** Each successive layer should improve scores in its target dimension:
- `vectors_only` → improves MRQ and TC over baseline
- `shards_only` → improves EC over baseline
- `vectors+shards` → improves EC + TC + MRQ
- `full` → improves all dimensions, especially PF

### 5.3 ConStory-Checker Integration

Adapting ConStory-Checker for ShardLoop evaluation:

```python
# Pseudocode for integrating ConStory-Checker style evaluation
def evaluate_session(session_history: list[Turn]) -> EvalReport:
    full_narrative = "\n".join([t.content for t in session_history])

    # Stage 1: Scan for contradiction-prone spans
    candidates = scan_for_candidates(full_narrative, categories=[
        "characterization", "factual_detail", "timeline_plot",
        "world_building", "narrative_style"
    ])

    # Stage 2: Pairwise comparison
    contradictions = []
    for span_a, span_b in candidates.pairs():
        result = judge_consistency(span_a, span_b)
        if result.is_contradictory:
            contradictions.append(result)

    # Stage 3: Evidence chain documentation
    for c in contradictions:
        c.evidence = extract_evidence(c, full_narrative)
        c.error_type = classify_error(c)

    # Stage 4: Score computation
    return EvalReport(
        ec_score = compute_entity_consistency(contradictions),
        tc_score = compute_temporal_coherence(contradictions),
        pf_score = compute_persona_fidelity(session_history),
        mrq_score = compute_retrieval_quality(session_history),
        nq_score = compute_narrative_quality(full_narrative),
        total_contradictions = len(contradictions),
        contradictions_by_type = group_by_type(contradictions),
    )
```

---

## 6. Metrics Summary

| Metric | Dimension | Range | Target | Method |
|--------|-----------|-------|--------|--------|
| **EC** (Entity Consistency) | Factual | 0.0 - 1.0 | > 0.90 | Shard vs. narrative comparison |
| **PF** (Persona Fidelity) | Character | 0.0 - 1.0 | > 0.85 | LLM-as-judge + style analysis |
| **TC** (Temporal Coherence) | Timeline | 0.0 - 1.0 | > 0.90 | Event graph validation |
| **MRQ** (Memory Retrieval Quality) | Retrieval | 0.0 - 1.0 | > 0.70 | Precision@K, Recall@K, MRR |
| **NQ** (Narrative Quality) | Overall | 0.0 - 10.0 | > 7.0 | Adapted EQ-Bench rubric |
| **CED** (Contradiction Error Density) | Overall | 0.0 - 1.0 | < 0.15 | ConStory-Checker pipeline |
| **GPT-ism Rate** | Style | 0.0 - 1.0 | < 0.05 | Lexical pattern matching |

---

## 7. Implementation Roadmap

### Phase 1 — Manual Baseline
- Create 5 synthetic test scenarios (sets A-D + one freeform)
- Play through each manually with baseline config (no memory layers)
- Manually annotate contradictions, rate quality
- Establish baseline scores

### Phase 2 — Semi-Automated
- Implement scripted scenario runner (auto-plays pre-written user turns)
- Implement shard state snapshot logging
- Implement basic entity consistency checker (shard diff detection)
- Implement memory retrieval logging with relevance annotations

### Phase 3 — LLM-as-Judge
- Implement ConStory-Checker style evaluation using the local model
- Implement persona fidelity judge
- Implement temporal coherence validator
- Generate ablation comparison reports

### Phase 4 — Full Automation
- Integrate with CRD3 dataset for large-scale testing
- Implement automated ablation testing matrix runner
- Build dashboard for visualizing results across configs
- CI-style evaluation: run eval suite after each code change

---

## 8. Reporting Format

Each evaluation run produces a structured report:

```json
{
  "session_id": "uuid",
  "scenario": "merchants_ring",
  "config": {
    "vectors": true,
    "shards": true,
    "personas": true,
    "model": "dolphin-llama3:70b"
  },
  "turn_count": 25,
  "metrics": {
    "entity_consistency": 0.94,
    "persona_fidelity": 0.87,
    "temporal_coherence": 0.91,
    "memory_retrieval_quality": {
      "precision_at_5": 0.72,
      "recall_at_5": 0.68,
      "mrr": 0.81
    },
    "narrative_quality": 7.4,
    "contradiction_error_density": 0.08,
    "gptism_rate": 0.03
  },
  "contradictions": [
    {
      "type": "factual_detail",
      "subtype": "appearance_mismatch",
      "turn_a": 3,
      "turn_b": 18,
      "evidence_a": "Varren's green eyes darted nervously...",
      "evidence_b": "His blue eyes widened in surprise...",
      "severity": "high"
    }
  ],
  "ablation_comparison": {
    "baseline": { "ec": 0.72, "pf": 0.61, "tc": 0.78 },
    "vectors_only": { "ec": 0.74, "pf": 0.63, "tc": 0.86 },
    "full": { "ec": 0.94, "pf": 0.87, "tc": 0.91 }
  }
}
```

---

## 9. References

### Core Papers

1. **Li, J., Guo, X., Wu, Y., Lee, R.K., Li, H., & Xie, Y.** (2026). "Lost in Stories: Consistency Bugs in Long Story Generation by LLMs." *ACL 2026*. arXiv:2603.05890. Code: github.com/Picrew/ConStory-Bench

2. **Yi, Q., He, Y., Wang, J., Song, X., et al.** (2025). "SCORE: Story Coherence and Retrieval Enhancement for AI Narratives." arXiv:2503.23512

3. **Gurung, A. & Lapata, M.** (2024). "CHIRON: Rich Character Representations in Long-Form Narratives." *EMNLP 2024 Findings*. arXiv:2406.10190. Code: github.com/Alex-Gurung/CHIRON

4. **El Boudouri, Y. et al.** (2025). "Role-Playing Evaluation for Large Language Models." arXiv:2505.13157. Code: github.com/yelboudouri/RPEval

5. **Wang, J. et al.** (2025). "Enhancing Character-Coherent Role-Playing Dialogue with a Verifiable Emotion Reward." *Information*, 16(9), 738.

6. **Wei, C., Chen, Z., Zhang, J., & Liu, J.** (2026). "RoleplayLLM: Enhancing Role-Playing Abilities in Large Language Models via Multidimensional Fine-Tuning and Preference Optimization." *NLPCC 2025*, Springer LNCS 16104.

7. **Lyu, Z., Yang, K., Kong, L., & Klein, D.** (2025). "FACTTRACK: Time-Aware World State Tracking in Story Outlines." *NAACL 2025*.

8. **Packer, C., Wooders, S., Lin, K., Fang, V., Patil, S.G., & Gonzalez, J.E.** (2023). "MemGPT: Towards LLMs as Operating Systems." arXiv:2310.08560

### Evaluation Frameworks & Benchmarks

9. **EQ-Bench Longform Creative Writing Leaderboard.** eqbench.com/creative_writing_longform.html. Code: github.com/EQ-bench/longform-writing-bench

10. **Chhun, C. et al.** (2024). "Automatic Story Evaluation (ASE)." LLM-based multi-aspect evaluation metric for story generation.

11. **lechmazur/writing benchmark.** github.com/lechmazur/writing. 18-question rubric across narrative craft and element integration.

### Datasets

12. **ConStory-Bench Dataset.** HuggingFace: jayden8888/ConStory-Bench. 2,000 prompts for consistency evaluation.

13. **CRD3 — Critical Role Dungeons and Dragons Dataset.** Rameshkumar & Bailey (2020). 159 episodes, 398K dialogue turns. github.com/RevanthRameshkumar/CRD3

14. **STORIUM Dataset.** Collaborative fiction writing platform data used in CHIRON. Available via storium.com.

15. **WritingPrompts Dataset.** Fan, Lewis & Dauphin (2018). "Hierarchical Neural Story Generation." ~300K human-written stories from Reddit.

16. **WikiPlots.** Riedl (2017). 112K plot summaries from Wikipedia. github.com/markriedl/WikiPlots

### Surveys & Meta-Resources

17. **Chhun, C. et al.** (2024). "What Makes a Good Story and How Can We Measure It? A Comprehensive Survey of Story Evaluation." arXiv:2408.14622

18. **Ma, Y. et al.** (ongoing). "Awesome-Story-Generation." Curated list of LLM story generation papers. github.com/yingpengma/Awesome-Story-Generation

19. **Role-Playing Agents Driven by Large Language Models** (2026). Comprehensive survey. arXiv:2601.10122

---

*"What gets measured gets managed." — Peter Drucker*
*"What gets managed doesn't forget Varren's eye color." — ShardLoop*
