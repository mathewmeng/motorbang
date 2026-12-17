import json
from pathlib import Path
from regional import build

cached = json.loads(Path('motorbang/parking.json').read_text(encoding='utf8'))['regional']
assert build(None, None, cached) == cached
for args in [(None, None, cached[:-1]), ([], None, cached), (None, [], cached)]:
    try:
        build(*args)
    except ValueError:
        continue
    raise AssertionError('Incomplete source accepted')

