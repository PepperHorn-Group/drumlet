"""Independent known hits on actual round 1 and round 2 PDF renders."""
import json
from io import BytesIO
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw


root = Path(sys.argv[1])
cases = []
for design in ['ruled', 'rounded']:
    directory = root / 'ruled' if design == 'ruled' else root
    fixtures = json.loads((directory / 'fixtures.json').read_text())
    for name, fixture in fixtures.items():
        if name.endswith(('compound', 'three')):
            continue
        grid = fixture['grid']
        rows, cols = grid['rows'], grid['cols']
        page = Image.open(directory / (name + '-1.pgm'))
        scale = page.width / grid['width']
        gap = grid.get('gap', 0)
        if gap:
            # Measure the outside of opposing strokes
            # on both axes in a 40 px/mm raster of one bar-start square.
            x, y = grid['left'], grid['top']
            pitch = grid['dx']
            size = round(pitch * 40)
            raster = subprocess.check_output([
                'pdftoppm', '-r', '1016', '-gray', '-singlefile',
                '-x', str(round(x*40)), '-y', str(round(y*40)),
                '-W', str(size), '-H', str(size), directory / (name + '.pdf')])
            patch = np.asarray(Image.open(BytesIO(raster)))
            def sides(line):
                black = np.where(line < 128)[0]
                assert black[0] > 0 and black[-1] < size - 1
                return (black[-1] - black[0] + 1) / 40
            width = sides(patch[size//2])
            height = sides(patch[:, size//2])
            assert min(width, height) >= 6 and abs(width-height) <= .1
            assert abs(width - (pitch-gap)) <= .1
            print(name, 'outer mm', width, height, 'gap', round(gap, 3))

        # First and last columns, interior, and every track. Strokes
        # extend past their outlines but end in the gutter on version 2.
        draw = ImageDraw.Draw(page)
        hits = []
        for i in range(rows):
            for j in [0, (i * 3 + 1) % (cols - 2) + 1, cols - 1]:
                x = (grid['left'] + (j + .5)*grid['dx']) * scale
                y = (grid['top'] + (i + .5)*grid['dy']) * scale
                r = min(grid['dx'], grid['dy']) * scale * .17
                draw.line((x-r, y+r, x+r, y-r), 15, width=4)
                draw.line((x-r, y-r, x+r, y+r), 15, width=4)
                if gap and j < cols - 1:
                    draw.line((x, y, x + grid['dx'] * scale / 2, y), 15, width=4)
                    draw.line((x, y, x, y + grid['dy'] * scale / 2), 15, width=4)
                hits.append(i*cols + j)
        path = design + '-' + name + '.png'
        page.save(root / path)
        cases.append(dict(path=path, hits=hits, size=rows*cols))
(root / 'compatibility.json').write_text(json.dumps(cases))
