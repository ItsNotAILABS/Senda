"""Print the manual before a file is touched. A plan file is required."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANUALS = ("AGENTS.md", "AGENTS.project.md", "PROTOCOL.md")


def plan_path() -> Path:
    if "--plan" not in sys.argv:
        raise SystemExit("Write the plan first, then pass --plan <file>.")
    path = Path(sys.argv[sys.argv.index("--plan") + 1])
    if not path.is_file() or len(path.read_text().strip()) < 40:
        raise SystemExit("The plan is missing or empty.")
    return path


def main() -> None:
    plan = plan_path()
    print(f"PLAN {plan}")
    for name in MANUALS:
        file = ROOT / name
        print(f"\n===== {name} =====\n")
        print(file.read_text() if file.is_file() else f"MISSING {name}")


if __name__ == "__main__":
    main()
