FROM node:20-alpine
WORKDIR /app
COPY . /app
# Default checks the shipped workspace (fails on buggy starter unless patched).
# Override WORKSPACE_DIR or copy a patched workspace to test candidate solutions.
CMD ["node", "verifier/run_all.js"]
