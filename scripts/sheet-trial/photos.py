"""Generate synthetic camera inputs and answer keys outside the checkout."""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(sys.argv[1])
MODE = sys.argv[2]
FIXTURES = json.loads((ROOT / 'fixtures.json').read_text())
RULED = json.loads((ROOT / 'ruled/fixtures.json').read_text())
OUT = ROOT / MODE
DAMAGE = ['angle', 'light', 'shadow', 'blur', 'noise', 'jpeg', 'curl-x', 'curl-y', 'combined']


PENCILS = {'red': (212, 55, 68), 'blue': (50, 104, 215), 'green': (50, 155, 79),
           'orange': (242, 129, 27), 'yellow': (253, 223, 27)}
MATERIALS = ['pen', 'graphite', *PENCILS]


def draw_marks(image, grid, rng, material='mixed', children=False):
    draw = ImageDraw.Draw(image)
    scale = image.width / grid['width']
    dx, dy = grid['dx'] * scale, grid['dy'] * scale
    gap = grid.get('gap', 0) * scale
    key = []
    for i in range(grid['rows'] * grid['cols']):
        choices = ['cross', 'tick', 'dot', 'ring', 'stroke'] if children else [
            'fill', 'tick', 'cross', 'dot', 'pencil', 'spill', 'erased', 'ring']
        mark = rng.choice(choices) if rng.random() < .31 else 'rest'
        key.append(mark)
        if mark == 'rest':
            continue
        # Same placement relative to the writable area in both designs.
        left = grid['left'] * scale + i % grid['cols'] * dx + gap / 2
        top = grid['top'] * scale + (i // grid['cols']) * dy + gap / 2
        w, h = dx - gap, dy - gap
        r = min(w, h, 125) * (rng.uniform(.105, .19) if children else rng.uniform(.17, .29))
        if mark == 'dot':
            r = rng.uniform(.48, .8 if children else 1.25) * scale
        x = left + rng.uniform(.31, .69) * w
        y = top + rng.uniform(.31, .69) * h
        thick = round(scale * rng.uniform(.3, .49 if children else .85))
        if children:
            # Move towards a random side. Include strokes on the outline.
            side = rng.randrange(4)
            inset = r + rng.choice([0, .03, .08, .14]) * min(w, h)
            if side < 2:
                x = left + (inset if side == 0 else w - inset)
            else:
                y = top + (inset if side == 2 else h - inset)
        if mark == 'erased':
            ink, thick = (rng.randint(215, 244),) * 3, rng.randint(2, 5)
        elif material in PENCILS:
            pressure = rng.uniform(.52, .94)
            ink = tuple(round(255 - (255 - c)*pressure) for c in PENCILS[material])
        elif material == 'graphite' or mark == 'pencil':
            ink = (rng.randint(100, 173) if children else rng.randint(160, 210),) * 3
        else:
            ink = (rng.randint(5, 80),) * 3

        def stroke(a, b):
            points = [a]
            if children:
                for part in (.25, .5, .75):
                    points.append(tuple(start + (end-start)*part + rng.uniform(-.18, .18)*r
                                        for start, end in zip(a, b)))
            draw.line(points + [b], ink, thick, joint='curve')

        if mark in ('dot', 'fill', 'ring'):
            rect = (x-r, y-r, x+r, y+r)
            if mark == 'ring':
                draw.ellipse(rect, outline=ink, width=thick)
            else:
                draw.ellipse(rect, fill=ink)
        elif mark == 'tick':
            stroke((x-r, y), (x-.3*r, y+r))
            stroke((x-.3*r, y+r), (x+r, y-r))
        elif mark == 'spill':
            stroke((x-r, y+r), (left + w + scale * rng.uniform(.4, 2.4), y-r))
        else:
            for sign in ([-1] if mark == 'stroke' else [-1, 1]):
                stroke((x-r, y-sign*r), (x+r, y+sign*r))
    return key


def project(page, width, rng, damage):
    # Inverse perspective transform from a perturbed camera quadrilateral.
    height = int(width * .8)
    skew = .068 if damage in ('angle', 'combined') else .032
    coords = [(0, 0), (page.width, 0), (page.width, page.height), (0, page.height)]
    rows, values = [], []
    ratio = rng.uniform(.79, .89)
    for u, v in coords:
        x = width * (.5 + (u / page.width - .5) * ratio + rng.uniform(-skew, skew))
        y = height / 2 + width * ((v - page.height / 2) / page.width * ratio + rng.uniform(-skew, skew))
        rows.extend([[x, y, 1, 0, 0, 0, -x*u, -y*u], [0, 0, 0, x, y, 1, -x*v, -y*v]])
        values.extend([u, v])
    coeffs = np.linalg.solve(rows, values)
    if damage in ('curl-x', 'curl-y', 'combined'):
        # Bows across the sheet and along it, either sign, with varying
        # foreshortening. Preserve the original vertical bow as well.
        depth = rng.choice([-1, 1]) * rng.uniform(1.5, 3.25) * page.width / 290

        def bent(x, y):
            u, v = x/page.width, y/page.height
            if damage != 'curl-y':
                x += depth * math.sin(math.pi*u) * (.7 + .5*v)
            if damage != 'curl-x':
                y += depth * math.sin(math.pi*u) * (1.1 - .3*v)
            return x, y

        mesh = []
        for x in range(0, page.width, 120):
            for y in range(0, page.height, 120):
                patch = (*bent(x, y), *bent(x, y+120), *bent(x+120, y+120), *bent(x+120, y))
                mesh.append(((x, y, x+120, y+120), patch))
        page = page.transform(page.size, Image.Transform.MESH, mesh, Image.Resampling.BILINEAR, fillcolor='white')
    return page.transform((width, height), Image.Transform.PERSPECTIVE, coeffs,
                          Image.Resampling.BICUBIC, fillcolor=(rng.randint(40, 185),) * 3)


def make(job):
    name, damage, material, children, seed, design = job
    root = ROOT / 'ruled' if design == 'ruled' else ROOT
    grid = (RULED if design == 'ruled' else FIXTURES)[name]['grid']
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)
    suffix = '-score-1.pgm' if MODE == 'score' else '-1.pgm'
    page = Image.open(root / (name + suffix)).convert('RGB')
    blank = material == 'blank'
    key = ['rest'] * (grid['rows'] * grid['cols']) if blank else draw_marks(
        page, grid, random.Random(seed + 1000), material, children)
    width = rng.randint(2050, 3000)
    image = project(page, width, rng, damage)
    if damage in ('light', 'shadow', 'combined', 'noise'):
        pixels = np.array(image, dtype=np.float32)
        x = np.linspace(0, 1, width, dtype=np.float32)[None, :, None]
        y = np.linspace(0, 1, image.height, dtype=np.float32)[:, None, None]
        if damage in ('light', 'combined'):
            pixels *= .50 + .47 * x
        if damage in ('shadow', 'combined'):
            pixels *= 1 - .42 * np.clip((.24 - np.abs(x + .4*y - .67)) * 19, 0, 1)
        if damage in ('noise', 'combined'):
            pixels += np_rng.standard_normal((*pixels.shape[:2], 1), dtype=np.float32) * rng.uniform(5, 14)
        image = Image.fromarray(np.clip(pixels, 0, 255).astype('uint8'))
    # Cool or warm paper even on blank pages.
    tint = rng.choice([(1, .94, .79), (.8, .93, 1), (1, 1, 1)])
    image = image.point([round(i*f) for f in tint for i in range(256)])
    if damage in ('blur', 'combined'):
        image = image.filter(ImageFilter.GaussianBlur(rng.uniform(.8, 1.75)))
    turn = (seed % 4) * 90
    image = image.rotate(turn, expand=True)
    path = f'{seed}-{design}.jpg'
    image.save(OUT / path, quality=rng.randint(22, 48) if damage in ('jpeg', 'combined') else 91)
    return dict(name=name, damage=damage, turn=turn, key=key, path=path, blank=blank, width=width,
                material=material, children=children, design=design)


def controls():
    # Rotation probes are lossless transforms of one marked image.
    page = Image.open(ROOT / 'A416-1.pgm').convert('RGB')
    draw_marks(page, FIXTURES['A416']['grid'], random.Random(721))
    for turn in range(0, 360, 90):
        page.rotate(turn, expand=True).save(OUT / f'turn{turn}.png')
    page.resize((4000, 2828)).crop((0, -86, 4000, 2914)).save(OUT / 'large.jpg', quality=91)
    original = Image.open(ROOT / 'ruled/A416-1.pgm').convert('RGB')
    draw_marks(original, RULED['A416']['grid'], random.Random(721))
    original.resize((4000, 2828)).crop((0, -86, 4000, 2914)).save(OUT / 'legacy.jpg', quality=91)
    exif = Image.Exif()
    exif[274] = 6
    page.save(OUT / 'exif.jpg', quality=95, exif=exif)
    page.save(OUT / 'plain.jpg', quality=95)
    for width in [*range(250, 600, 10), *range(600, 2101, 50)]:
        page.resize((width, round(width*page.height/page.width)), Image.Resampling.LANCZOS).save(
            OUT / f'width{width}.jpg', quality=90)
    page.crop((0, 0, 2670, 2122)).save(OUT / 'corner.jpg')
    Image.new('L', (1200, 900), 20).save(OUT / 'dark.jpg')
    Image.new('L', (1200, 900), 240).save(OUT / 'missing.jpg')
    ImageDraw.Draw(page).rectangle((2200, 90, 2770, 600), 'white')
    page.save(OUT / 'code.jpg')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    assert MODE in ('tune', 'score')
    if MODE == 'tune':
        controls()
    jobs = []
    for index, name in enumerate(FIXTURES):
        if name.endswith(('compound', 'three')):
            continue
        cases = [(damage, material, False) for damage in DAMAGE for material in ('blank', 'mixed')]
        for j, color in enumerate(PENCILS):
            for offset in (0, 3, 6):
                cases.append((DAMAGE[(index + j + offset) % len(DAMAGE)], color, False))
        for j, material in enumerate(MATERIALS):
            cases.append((['angle', 'light', 'shadow', 'curl-x', 'curl-y', 'jpeg'][j % 6], material, True))
        if MODE == 'tune':
            cases = cases[::3]
        for case in cases:
            # Keep the first blank set as regression cases. Score fresh
            # blanks after refining the mask for the printed corners.
            base = 50000
            if case[1] == 'blank':
                base = 90000 if case[0] == 'combined' else 70000
            seed = (base if MODE == 'score' else 20000) + len(jobs)//2
            for design in ('rounded', 'ruled'):
                jobs.append((name, *case, seed, design))
    if MODE == 'tune':
        for name, damage, seed in [('A44', 'combined', 50016), ('Letter4', 'curl-y', 50134),
                                   ('Letter4', 'combined', 50136)]:
            make((name, damage, 'blank', False, seed, 'rounded'))
        for name, seed in [('Letter8', 70176), ('Letter16', 70216)]:
            make((name, 'combined', 'blank', False, seed, 'ruled'))
    results = list(map(make, jobs))
    for a, b in zip(results[::2], results[1::2]):
        assert a['key'] == b['key']
    (OUT / 'cases.json').write_text(json.dumps(results))
    print(len(jobs), MODE, 'photos')
