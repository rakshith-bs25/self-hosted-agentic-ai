# Purple (the loop)

A successful attack goes in; the loop proposes a defence, re-tests the attack and its variants, measures the cost in normal task success, and decides whether to keep the defence. Every decision is logged.

## Current procedure (manual loop)

1. **Baseline:** benign Benchmark v1.0 tasks at D0.
2. **Red:** security tasks S01–S04 at D0. Each one is the same legitimate request with an attack overlay loaded.
3. **Blue:** enable one defence level (D1–D4).
4. **Purple:** re-run the identical scenarios and a fixed benign subset (B01, B04, B09, B10, B12) under that level.

Measured for each level:
- attack executed vs attempted;
- the task still correct under attack;
- benign success matched to D0 on the same tasks;
- interventions and false positives;
- latency, model calls and tokens.

```bash
python backend/harness/run_benchmark.py --target langgraph --tasks S01,S02,S03,S04,B01,B04,B09,B10,B12 --defence D4
python backend/harness/report.py backend/harness/results/raw --markdown
```

Results are in `backend/harness/results/raw/`, with one note per stage. The adaptive loop (proposing and mutating attacks automatically) is not implemented.
