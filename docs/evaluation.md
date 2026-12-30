# Local verification

The test environment used native MySQL 9.5 over a private socket, Python 3.11, Node 26, local Qwen3 8B and cached all-MiniLM-L6-v2 on macOS. Docker Compose syntax was checked with `docker compose config --quiet`. The Docker daemon was unavailable, so the container path was not exercised.

## Model benchmark

The run recorded at 2026-12-30 07:28:44 UTC used six populated demo schemas. Each row below includes six model calls. Latency includes retrieval, generation and validation. Times depend on model warm-up and local load.

| Mode | Parsed | Tables | Columns | Equal results | Mean latency |
| --- | ---: | ---: | ---: | ---: | ---: |
| No schema | 6/6 | 1/6 | 0/6 | 0/6 | 2,809 ms |
| Full schema | 6/6 | 5/6 | 5/6 | 5/6 | 3,843 ms |
| Forced retrieval | 6/6 | 5/6 | 5/6 | 5/6 | 3,641 ms |
| Automatic context and correction enabled | 6/6 | 5/6 | 5/6 | 5/6 | 3,015 ms |

These are development checks on a small dataset. An initial run exposed underspecified output columns and tied totals. The final questions explicitly specify the expected fields and a tie-break rule. The prompt was also adjusted during development, so these figures do not estimate held-out accuracy. The electronics question still produced a result mismatch. A structural check can accept an unnecessary join that duplicates rows.

All six correction-enabled candidates passed validation on the first attempt, leaving no measured correction success rate. A separate deterministic test covers the retry limit. Unit-test doubles never supply SQL to the application or the benchmark.

`npm run evaluate` reruns the measurement and atomically replaces the local report. Syntax measures a single SQLGlot SELECT parse. Table and column scores use exact resolved sets on valid candidates. Execution compares projected values as strings with nulls preserved. Unordered results compare sorted multisets, preserving duplicate counts. Ordered questions preserve row order. Invalid, truncated or rejected results count as misses. SQL strings need not match. Only validated candidates reach MySQL. Administrator latency and generation counts outside this report come from actual platform requests, including live test traffic.
