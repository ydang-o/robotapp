# -*- coding: utf-8 -*-
import json
from pathlib import Path

path = Path(r'frontend/dist/assets/holder.gltf')
data = json.loads(path.read_text(encoding='utf-8'))

for idx, node in enumerate(data.get('nodes', [])):
    name = node.get('name', f'node_{idx}')
    if 'matrix' in node:
        m = node['matrix']
        pos = (m[12], m[13], m[14])
    else:
        pos = tuple(node.get('translation', [0.0, 0.0, 0.0]))
    print(f'{idx:3d}: {name} pos={pos}')
