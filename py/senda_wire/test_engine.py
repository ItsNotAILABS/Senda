import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_rank_keeps_a_live_title_and_drops_a_copy():
    payload = {
        "rows": [
            {"title": "Solana fees fell overnight", "source": "Decrypt", "url": "https://decrypt.co/a", "desk": "crypto", "at": 1797200000000, "blurb": "Fees fell.", "image": "", "copy": ""},
            {"title": "Solana fees fell overnight", "source": "Decrypt", "url": "https://decrypt.co/b", "desk": "crypto", "at": 1797200000000, "blurb": "", "image": "", "copy": ""},
            {"title": "no", "source": "x", "url": "https://x.test/no", "desk": "crypto", "at": 1, "blurb": "", "image": "", "copy": ""},
        ]
    }
    proc = subprocess.run(
        [sys.executable, "-m", "senda_wire.engine"],
        cwd=ROOT,
        input=json.dumps(payload),
        text=True,
        capture_output=True,
        check=False,
    )
    body = json.loads(proc.stdout)
    assert proc.returncode == 0
    assert body["ok"] is True
    assert len(body["rows"]) == 1
    assert body["rows"][0]["title"].startswith("Solana")
