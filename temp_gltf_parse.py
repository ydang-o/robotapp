# -*- coding: utf-8 -*-
import json
from pathlib import Path

data = json.loads(Path(r'frontend/dist/assets/holder.gltf').read_text(encoding='utf-8'))

nodes = data.get('nodes', [])

keywords = [
    '\u87ba',           # 铻?    '\u87ba\u4e1d',    # 铻轰笣
    'screw',
    'Screw',
    'SCREW',
    'bolt',
    'Bolt',
    'BOLT',
    '\u0432\u0438\u043d\u0442',  # 胁懈薪褌
    '\u0412\u0438\u043d\u0442',  # 袙懈薪褌
    'M3',
    'M4',
    'M5'
]

def node_position(node):
    if 'matrix' in node:
        m = node['matrix']
        return m[12], m[13], m[14]
    translation = node.get('translation')
    if translation is not None:
        return tuple(translation)
    return None

print(f'Total nodes: {len(nodes)}')
print('Index | Name                                   | Position (x, y, z)')
print('-' * 80)

for idx, node in enumerate(nodes):
    name = node.get('name', f'node_{idx}')
    pos = node_position(node)
    if any(k in name for k in keywords):
        print(f"{idx:5d} | {name:40s} | {pos}")
