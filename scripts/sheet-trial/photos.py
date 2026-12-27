"""Generate synthetic camera inputs and answer keys outside the checkout."""
import json
import math
import random
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(sys.argv[1])
MODE = sys.argv[2]
FIXTURES = json.loads((ROOT / 'fixtures.json').read_text())
OUT = ROOT / MODE
DAMAGE = ['angle', 'light', 'shadow', 'blur', 'noise', 'jpeg', 'curl', 'combined']


def draw_marks(image, grid, rng):
    draw = ImageDraw.Draw(image)
    scale = image.width / grid['width']
    dx, dy = grid['dx'] * scale, grid['dy'] * scale
    key = []
    for i in range(grid['rows'] * grid['cols']):
        mark = rng.choice(['fill', 'tick', 'cross', 'dot', 'pencil', 'spill', 'erased']) if rng.random() < .31 else 'rest'
        key.append(mark)
        if mark == 'rest':
            continue
        x = grid['left'] * scale + (i % grid['cols'] + rng.uniform(.31, .69)) * dx
        y = grid['top'] * scale + (i // grid['cols'] + rng.uniform(.31, .69)) * dy
        r = min(dx, dy, 125) * rng.uniform(.17, .29)
        ink = rng.randint(5, 80)
        thick = round(scale * rng.uniform(.34, .85))
        if mark in ('dot', 'fill'):
            if mark == 'dot':
                r = rng.uniform(.45, 1.25) * scale
            draw.ellipse((x-r, y-r, x+r, y+r), fill=ink)
        elif mark == 'tick':
            draw.line([(x-r, y), (x-.3*r, y+r), (x+r, y-r)], ink, thick)
        elif mark == 'spill':
            edge = grid['left'] * scale + (i % grid['cols'] + 1) * dx
            draw.line([(x-r, y+r), (edge + scale * rng.uniform(.4, 2.4), y-r)], ink, thick)
        else:
            if mark == 'pencil':
                ink, thick = rng.randint(160, 210), rng.randint(3, 6)
            if mark == 'erased':
                ink, thick = rng.randint(215, 244), rng.randint(2, 5)
            for sign in (-1, 1):
                draw.line([(x-r, y-sign*r), (x+r, y+sign*r)], ink, thick)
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
    if damage in ('curl', 'combined'):
        strips = []
        depth = rng.uniform(.7, 1.65) * page.width / 290
        for x in range(0, page.width, 50):
            a = depth * math.sin(math.pi*x/page.width)
            b = depth * math.sin(math.pi*(x+50)/page.width)
            strips.append(((x, 0, x+50, page.height),
                           (x, a, x, page.height+a, x+50, page.height+b, x+50, b)))
        page = page.transform(page.size, Image.Transform.MESH, strips, Image.Resampling.BILINEAR, fillcolor=255)
    return page.transform((width, height), Image.Transform.PERSPECTIVE, coeffs,
                          Image.Resampling.BICUBIC, fillcolor=rng.randint(40, 185))


def make(job):
    name, damage, run, seed = job
    grid = FIXTURES[name]['grid']
    rng = random.Random(seed)
    np_rng = np.random.default_rng(seed)
    suffix = '-score-1.pgm' if MODE == 'score' else '-1.pgm'
    page = Image.open(ROOT / (name + suffix))
    key = draw_marks(page, grid, rng) if run else ['rest'] * (grid['rows'] * grid['cols'])
    width = rng.randint(2050, 3000)
    image = project(page, width, rng, damage)
    if damage in ('light', 'shadow', 'combined', 'noise'):
        pixels = np.array(image, dtype=np.float32)
        x = np.linspace(0, 1, width, dtype=np.float32)
        y = np.linspace(0, 1, image.height, dtype=np.float32)[:, None]
        if damage in ('light', 'combined'):
            pixels *= .50 + .47 * x
        if damage in ('shadow', 'combined'):
            pixels *= 1 - .42 * np.clip((.24 - np.abs(x + .4*y - .67)) * 19, 0, 1)
        if damage in ('noise', 'combined'):
            pixels += np_rng.standard_normal(pixels.shape, dtype=np.float32) * rng.uniform(5, 14)
        image = Image.fromarray(np.clip(pixels, 0, 255).astype('uint8'))
    if damage in ('blur', 'combined'):
        image = image.filter(ImageFilter.GaussianBlur(rng.uniform(.8, 1.75)))
    turn = (seed % 4) * 90
    image = image.rotate(turn, expand=True)
    path = f'{seed}.jpg'
    image.save(OUT / path, quality=rng.randint(22, 48) if damage in ('jpeg', 'combined') else 91)
    return dict(name=name, damage=damage, turn=turn, key=key, path=path, blank=not run, width=width)


def controls():
    # Rotation probes are lossless transforms of one marked image.
    page = Image.open(ROOT / 'A416-1.pgm')
    draw_marks(page, FIXTURES['A416']['grid'], random.Random(721))
    for turn in range(0, 360, 90):
        page.rotate(turn, expand=True).save(OUT / f'turn{turn}.png')
    page.resize((4000, 2828)).crop((0, -86, 4000, 2914)).save(OUT / 'large.jpg', quality=91)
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
    ImageDraw.Draw(page).rectangle((2200, 90, 2770, 600), 255)
    page.save(OUT / 'code.jpg')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    assert MODE in ('tune', 'score')
    if MODE == 'tune':
        controls()
    jobs = []
    for name in FIXTURES:
        if name.endswith(('compound', 'three')):
            continue
        for damage in DAMAGE:
            for run in range(2 if MODE == 'tune' else 6):
                seed = (30000 if MODE == 'score' else 10000) + len(jobs)
                jobs.append((name, damage, run, seed))
    with ProcessPoolExecutor(4) as pool:
        results = list(pool.map(make, jobs))
    (OUT / 'cases.json').write_text(json.dumps(results))
    print(len(jobs), MODE, 'photos')
