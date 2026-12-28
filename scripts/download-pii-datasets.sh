#!/usr/bin/env bash
set -euo pipefail

# Download public PII / log redaction datasets into ./data (gitignored).
# Gated datasets require manual access/authentication (see bottom of script).

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${1:-$ROOT_DIR/data}"
mkdir -p "$DATA_DIR"

echo "==> Target directory: $DATA_DIR"

download_gh() {
  local repo="$1"
  local name="${repo##*/}"
  local dest="$DATA_DIR/$name"
  if [ -d "$dest" ]; then
    echo "[skip] $name (already exists)"
    return
  fi
  echo "[gh]   Cloning $repo -> $dest"
  git clone --depth 1 "https://github.com/$repo.git" "$dest"
}

download_hf() {
  local repo="$1"
  local name="${repo##*/}"
  local dest="$DATA_DIR/$name"
  echo "[hf]   Downloading $repo -> $dest"
  python3 - "$repo" "$dest" <<'EOF'
import sys
from huggingface_hub import snapshot_download

repo, dest = sys.argv[1], sys.argv[2]
snapshot_download(repo_id=repo, repo_type="dataset", local_dir=dest)
EOF
}

# GitHub (2)
download_gh "logpai/loghub-2.0"
download_gh "guneeshvats/REDACT-PII-Benchmark"

# Hugging Face public datasets (7)
download_hf "Project-Bastion/log-pii-synthetic"
download_hf "nvidia/Nemotron-PII"
download_hf "CobuildX-AI/CredDetX"
download_hf "ai4privacy/pii-masking-openpii-1.5m"
download_hf "gretelai/gretel-pii-masking-en-v1"
download_hf "auren-research/pii-shield"
download_hf "shenhao/PII-Bench"

echo ""
echo "==> Done downloading public datasets into $DATA_DIR"
du -sh "$DATA_DIR"/* 2>/dev/null || true
echo ""
echo "==> Gated datasets (manual steps required):"
echo "  1. Protegrity/pii-scope (HF gated=auto):"
echo "     Accept terms at https://huggingface.co/datasets/Protegrity/pii-scope"
echo "     Then run: hf auth login && hf download Protegrity/pii-scope --repo-type dataset --local-dir $DATA_DIR/pii-scope"
echo "  2. Harvard DBMI n2c2:"
echo "     Register & sign DUA at https://n2c2.dbmi.hms.harvard.edu/data-sets"
echo "     Then copy downloaded archives into $DATA_DIR/n2c2/"
