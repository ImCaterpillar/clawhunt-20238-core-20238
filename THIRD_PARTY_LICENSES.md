# Third-Party Licenses Notice (Order #17088)

This package's own source code, task instructions, tests, milestones, documentation and synthetic datasets are original works licensed under MIT with explicit AI-training, evaluation and modification rights (see `LICENSE` and `docs/source_license.md`).

Third-party components referenced or used at runtime:
1. **CPython / `python:3.12-slim` container base image** — licensed under the **Python Software Foundation License (PSF-2.0)**. See `licenses/PSF-LICENSE.txt`.
2. **SQLite** — embedded via Python's standard library `sqlite3` module; licensed in the **Public Domain**.
3. **Harbor evaluation harness** — external evaluation runner (Apache-2.0). Its source code is **not** vendored in this repository. See `licenses/HARBOR-LICENSE-NOTICE.txt`.

No third-party Python packages are installed or required by the starter, reference solution or verifier (`environment/requirements.lock` is empty of runtime packages).
