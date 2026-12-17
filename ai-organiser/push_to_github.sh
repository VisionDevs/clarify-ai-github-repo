#!/usr/bin/env bash
set -euo pipefail

# Helper script to push Clarify AI to github.com/VisionDevs/ai-organiser
REPO_URL="${1:-https://github.com/VisionDevs/ai-organiser.git}"

if [ ! -d ".git" ]; then
  git init -b main
fi

git add .
git commit -m "feat: initial release of Clarify AI (FastAPI + React + Gemini)" || true

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

echo "Ready to push to $REPO_URL"
echo "Run: git push -u origin main"
