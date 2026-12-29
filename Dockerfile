# Offline-capable verification image for the WeChat Mini-Program API integration benchmark.
# Zero npm dependencies are required at build time or runtime.
FROM node:20-alpine

WORKDIR /app
COPY . /app

ENV NODE_ENV=production

# Default command runs the full verifier against the initial workspace (expected to FAIL until patched).
# To verify a candidate solution inside Docker:
#   docker build -t clawhunt-20718-verify .
#   docker run --rm --network none -e WORKSPACE_DIR=/app/workspace clawhunt-20718-verify
# Or run the built-in end-to-end check script (tests baseline fail + both patches pass + mutants):
CMD ["node", "verifier/run_all.js"]
