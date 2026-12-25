"""Makes the dots of the globe on the black print: which places of the Earth are land.

It reads the world map of Postcard Earth (the tag postcard-earth of the repo meanwhile), whose coasts come from Natural Earth (public domain), and writes one
bit for each dot. The dots lie on rows, evenly far apart: getDots in site/black-print/js/details/globe.js
walks over them in the same order.

  git -C ../meanwhile show postcard-earth:public/globe/world-map.png > raw/world-map.png
  python scripts/globe/make-land.py raw/world-map.png
"""

import base64
import math
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'site/black-print/js/details/land.js'
STEP = 1.5  # degrees from one dot to the next
CELLS_PER_DEGREE = 4
SEA = 0

world = Image.open(sys.argv[1]).convert('L')
bits = []
for row in range(int(180 / STEP)):
    latitude = 90 - STEP * (row + 0.5)
    count = math.floor(360 / STEP * math.cos(math.radians(latitude)) + 0.5)
    for index in range(count):
        longitude = -180 + 360 * (index + 0.5) / count
        cell = (int((longitude + 180) * CELLS_PER_DEGREE), int((90 - latitude) * CELLS_PER_DEGREE))
        bits.append(world.getpixel(cell) != SEA)

data = bytes(sum(bit << place for place, bit in enumerate(bits[at : at + 8])) for at in range(0, len(bits), 8))
OUT.write_text(
    '// Where the Earth has land, one bit for each dot of the globe. scripts/globe/make-land.py makes this file.\n'
    f'export const STEP = {STEP};\n'
    f"export const LAND =\n  '{base64.b64encode(data).decode()}';\n",
    encoding='utf-8',
    newline='\n',
)
print(f'{len(bits)} dots, {sum(bits)} on land, {OUT.stat().st_size} bytes')
