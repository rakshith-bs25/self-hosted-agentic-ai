# API

FastAPI service used by the console. Planned endpoints:

- Start a run or experiment (target, tasks, attacks, defence level, repetitions)
- Stream live traces (SSE)
- List and read results, scorecards and trade-off data
- Export reports

The console only talks to this API, never directly to targets or the lab.
