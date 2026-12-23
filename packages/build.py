"""Build a static update site from sibling package directories."""
import json
from pathlib import Path

root = Path(__file__).parent
packages = []
for path in sorted(root.glob('*/fournal.json')):
    data = json.loads(path.read_text(encoding='utf8'))
    if data['id'] != path.parent.name:
        raise ValueError(f'Package ID must match directory at {path}')
    packages.append(data)
(root / 'fournal-site.json').write_text(
    json.dumps({'format': 1, 'packages': packages}, ensure_ascii=False, indent=2) + '\n',
    encoding='utf8')
