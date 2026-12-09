#!/bin/bash
set -e

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IMAGE="${IMAGE:-registry.gian.ink/bomb:latest}"
REGISTRY_HOST="${REGISTRY_HOST:-registry.gian.ink}"
REGISTRY_USER="${DOCKER_USER:-deploy}"
REGISTRY_PASS="${DOCKER_PASS:-}"

if [ -z "$REGISTRY_PASS" ] && [ -f "$APP_DIR/.env" ]; then
  REGISTRY_PASS=$(grep -E "^REGISTRY_PASS=" "$APP_DIR/.env" | cut -d= -f2-)
fi

if [ -z "$REGISTRY_PASS" ]; then
  echo "Error: Missing registry password. Set DOCKER_PASS env var or REGISTRY_PASS in .env" >&2
  exit 1
fi

if command -v docker >/dev/null 2>&1; then
  echo "==> Logging into $REGISTRY_HOST..."
  echo "$REGISTRY_PASS" | docker login "$REGISTRY_HOST" -u "$REGISTRY_USER" --password-stdin

  echo "==> Building Docker image: $IMAGE..."
  docker build -t "$IMAGE" "$APP_DIR"

  echo "==> Pushing image to $REGISTRY_HOST..."
  docker push "$IMAGE"
else
  echo "==> Streaming source to gian.ink and building remotely..."
  echo "==> Excluding runtime database files and .env to preserve server data..."

  tar \
    --exclude='node_modules' \
    --exclude='.git' \
    --exclude='.env' \
    --exclude='.env.*' \
    --exclude='data/syllables_*.json' \
    --exclude='data/sessions.json' \
    --exclude='data/unknown_words.json' \
    --exclude='data/custom_words.json' \
    --exclude='data/ignored_words.json' \
    --exclude='data/word_submissions.jsonl' \
    --exclude='data/player_skills.json' \
    --exclude='data/*.tmp' \
    --exclude='data/backups' \
    --exclude='backups' \
    -czf - -C "$APP_DIR" . | \
    ssh gian.ink "
      set -e
      mkdir -p ~/docker-inf/bomb/data ~/docker-inf/bomb/backups

      # Automatic rolling backup of persistent metrics before unpacking
      if [ -f ~/docker-inf/bomb/data/syllables_de.json ]; then
        STAMP=\$(date +%Y%m%d_%H%M%S)
        mkdir -p ~/docker-inf/bomb/backups/\$STAMP
        cp -f ~/docker-inf/bomb/data/*.json ~/docker-inf/bomb/backups/\$STAMP/ 2>/dev/null || true
        # Keep only the 10 most recent backups
        (ls -dt ~/docker-inf/bomb/backups/20* 2>/dev/null | tail -n +11 | xargs -r rm -rf) || true
      fi

      # Extract code while preserving existing data directory files & .env
      tar -xzf - -C ~/docker-inf/bomb

      cd ~/docker-inf/bomb
      echo '$REGISTRY_PASS' | docker login '$REGISTRY_HOST' -u '$REGISTRY_USER' --password-stdin
      docker build -t '$IMAGE' .
      docker push '$IMAGE'
      docker compose up -d --force-recreate
    "
fi

echo "==> Successfully built and deployed $IMAGE!"
