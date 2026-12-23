"""Run with Python 3 to generate the installable manifest."""
import json
from pathlib import Path

package = {
    "api": 1,
    "id": "alarm-clock",
    "name": "Alarm Clock",
    "version": "1.0.0",
    "description": "Set a one-time alarm for the next occurrence of a local time.",
    "action": "alarm",
    "time": "08:00",
    "message": "Time’s up!",
}
Path(__file__).with_name("fournal.json").write_text(
    json.dumps(package, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
)
