# Legacy search/rec capacity starter

Run: `python3 /task/main.py --input <case.json> --db <cap.sqlite> --output <out.json>`.

Known architectural gaps: monolithic legacy modules ignore cache offload, shard skew,
scale-out/in rate limits, ANN recall caps and SQLite idempotency. Replace `main.py`
(self-contained allowed) or refactor sibling modules. Only Python stdlib permitted.
