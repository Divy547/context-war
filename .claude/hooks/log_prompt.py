#!/usr/bin/env python3
"""UserPromptSubmit hook: append each prompt to .prompt-log/raw.md (gitignored).

Prints nothing and always exits 0, so it can never block or alter a prompt.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

IST = timezone(timedelta(hours=5, minutes=30))

try:
    event = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    prompt = (event.get("prompt") or "").strip()
    if prompt:
        root = os.environ.get("CLAUDE_PROJECT_DIR")
        root = Path(root) if root else Path(__file__).resolve().parents[2]
        log = root / ".prompt-log" / "raw.md"
        log.parent.mkdir(exist_ok=True)
        stamp = datetime.now(IST).strftime("%d %b %Y, %I:%M:%S %p IST")
        with log.open("a", encoding="utf-8") as f:
            f.write(f"## {stamp}\n\n{prompt}\n\n---\n\n")
except Exception as e:
    try:
        log_dir = Path(__file__).resolve().parents[2] / ".prompt-log"
        log_dir.mkdir(exist_ok=True)
        with (log_dir / "errors.log").open("a", encoding="utf-8") as f:
            f.write(f"{datetime.now(IST).isoformat()} {e!r}\n")
    except Exception:
        pass
sys.exit(0)
