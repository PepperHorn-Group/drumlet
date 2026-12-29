import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

/*
 * Playback cost of Endless on 3,072 pads: one app build against another, usually `main`.
 *
 *   PLAYWRIGHT_CORE_PATH=… node scripts/endless-timing.mjs <main's dist> <your dist>
 *   --browser=chromium   WebKit is the default, because it is the slowest here
 *   --seconds=60         a longer run gives a steadier answer
 *
 * WEBKIT_PATH or CHROMIUM_PATH picks the browser. Without them, Playwright picks its own copy.
 *
 * Plays each build in turn for a few seconds: main, yours with the bar marks hidden, yours with them shown,
 * and main again. The two runs of main are the same build, so their difference is the noise. Every window
 * starts from the same place in the groove. A round counts only if all four windows are sound: notes, frames,
 * a moving strip, marks as they should be, and little other work on the CPU meanwhile. CPU time and the
 * check for other work need Linux.
 *
 * Exits with 0 when your build keeps up, 1 when it doesn't, 2 for a wrong command and 3 for no answer.
 */
const WINDOW = 2500;
const WARM_UP = 500;
/** How far the frame rate may drop, and how far main may be from itself, in %. */
const LIMIT = 10;
/** How much later your worst note may be than main's, in ms. */
const LATER = 10;
/** How many more of your notes may be late than of main's, in % of all notes. */
const MORE_LATE = 1;
/** The most CPU that other work may use, in %. */
const BUSY = 15;
const ROUNDS = 3;
/** Where each window starts. The strip is moving by then. */
const FIRST_STEP = 12;
const PADS = 3072;
const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1];
const engine = option('browser') ?? 'webkit';
const seconds = Number(option('seconds') ?? 60);
const [mainDir, ownDir] = process.argv.slice(2).filter(arg => !arg.startsWith('--')).map(dir => resolve(dir));
if (![mainDir, ownDir].every(dir => dir && existsSync(join(dir, 'index.html')))) {
  console.error("Usage: node scripts/endless-timing.mjs <main's dist> <your dist> [--browser=chromium] [--seconds=60]");
  process.exit(2);
}
const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE_PATH ? resolve(process.env.PLAYWRIGHT_CORE_PATH) : 'playwright-core');
const started = Date.now();

const list = (length, item) => Array.from({ length }, (_, index) => item(index));
const names = ['Kick', 'Snare', 'Hi-hat', 'Crash', 'Ride', 'High Tom', 'Floor Tom', 'Open Hat'];
const samples = ['kick', 'snare-on1', 'hh-closed1', 'crash', 'ride', 'hi-tom', 'floor-tom', 'hh-open'];
const groove = {
  pages: list(12, page => ({
    id: `page-${page}`, name: `Page ${page + 1}`, sectionHeadings: [],
    tracks: list(16, track => ({
      id: `track-${track}`, name: names[track % 8], color: '#5BC0EB', sourceType: 'kit', kitId: 'acoustic1',
      kitSample: samples[track % 8], instrument: 'TR-808', group: 'kick', velMode: 3, volume: 80, reverb: 0,
      mute: false, solo: false, _stashedSteps: {},
      steps: list(16, step => (step * (track + 1) + page) % 3 ? 0 : 1 + (step + track) % 3),
    })),
  })),
  currentPageIndex: 0, stepsPerPage: 16, bpm: 140, noteValue: '1/4', beatsPerBar: 4, stepValue: '1/16',
  swing: 0, swingTarget: '8th', humanize: 0, chainMode: false, loopGroove: true, activeCell: null, pendingSplit: null,
};

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
function serve(dir) {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    try {
      const body = readFileSync(join(dir, pathname === '/' ? 'index.html' : decodeURIComponent(pathname)));
      response.writeHead(200, { 'content-type': TYPES[extname(pathname) || '.html'] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise(done => { server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)); });
}

/** Fields of /proc/<pid>/stat from the state on: 1 is the parent, 11 and 12 are CPU time in 10 ms. */
function stat(pid) {
  try {
    return readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ').pop().split(' ').map(Number);
  } catch {
    return null;
  }
}
/** A process and all that it started, directly or not. Other browsers on the machine don't count. */
function family(root) {
  if (!existsSync('/proc/stat')) return [];
  const parents = new Map(readdirSync('/proc').filter(name => /^\d+$/.test(name)).map(pid => [Number(pid), stat(pid)?.[1]]));
  return [...parents.keys()].filter(pid => {
    for (let at = pid; at; at = parents.get(at)) if (at === root) return true;
    return false;
  });
}
const cpuTime = pids => pids.reduce((sum, pid) => {
  const fields = stat(pid);
  return sum + (fields ? (fields[11] + fields[12]) * 10 : 0);
}, 0);
/** CPU time of the whole machine, in ms: busy and in all. */
function machine() {
  if (!existsSync('/proc/stat')) return { busy: NaN, all: NaN };
  const fields = readFileSync('/proc/stat', 'utf8').split('\n')[0].trim().split(/\s+/).slice(1, 9).map(value => value * 10);
  const all = fields.reduce((sum, value) => sum + value);
  return { busy: all - fields[3] - fields[4], all };
}

/** Each build has its own browser. They open one after another, so that no build gets another's processes. */
async function open(dir) {
  const origin = await serve(dir);
  const known = new Set(family(process.pid));
  const browser = await playwright[engine].launch({ executablePath: process.env[`${engine.toUpperCase()}_PATH`] });
  const context = await browser.newContext({ viewport: { width: 900, height: 900 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  // The CPU time so far, read when a window starts.
  const before = {};
  let pids = [];
  await page.exposeFunction('windowStarts', () => Object.assign(before, {
    cpu: cpuTime(pids), own: cpuTime(family(process.pid)), machine: machine(),
  }));
  await context.addInitScript(state => {
    localStorage.setItem('drumlet-state-v2', state);
    localStorage.setItem('drumlet-view-mode', 'endless');
    window.lateness = [];
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
      if (when > 0) window.lateness.push((this.context.currentTime - when) * 1000);
      return start.call(this, when, ...rest);
    };
  }, JSON.stringify(groove));
  page.setDefaultTimeout(60_000);
  await page.goto(origin);
  await page.getByRole('button', { name: /Tap to Start/ }).click();
  await page.locator('.loading-indicator').waitFor({ state: 'detached' });
  await page.locator('.endless-grid').waitFor();
  const pads = await page.locator('.endless-grid .step-cell').count();
  if (pads !== PADS) throw new Error(`${dir} drew ${pads} pads, not ${PADS}`);
  pids = family(process.pid).filter(pid => !known.has(pid));
  return { browser, page, before, pids };
}

/** Plays from the start of the groove, and measures from the same step each time. `faults` says why a window is no use. */
async function measure({ page, pids, before }, marks, ms) {
  const press = name => page.getByRole('button', { name }).locator('visible=true').first().click();
  await page.evaluate(() => { document.querySelector('.endless-grid').scrollLeft = 0; });
  await page.waitForFunction(() => document.querySelector('.endless-grid').scrollLeft === 0);
  await press(/^play$/i);
  const run = await page.evaluate(async ([ms, shown, firstStep]) => {
    const grid = document.querySelector('.endless-grid');
    const frame = () => new Promise(requestAnimationFrame);
    const playhead = () => Number(grid.querySelector('.playhead-active')?.closest('.endless-step').dataset.globalStep ?? -1);
    const marksNow = () => {
      const row = document.querySelector('.bar-marks');
      return row ? row.hasAttribute('data-idle') ? 'hidden' : 'shown' : 'none';
    };
    // The marks ignore a mouse that stays where it was, also since the last window.
    window.mouseX ??= 0;
    const point = () => grid.dispatchEvent(new PointerEvent('pointermove', { clientX: ++window.mouseX, clientY: 5, bubbles: true }));
    // A loaded page can drop the first frames, so give up after a while.
    const wait = performance.now();
    while (playhead() < firstStep && performance.now() - wait < 10_000) await frame();
    await window.windowStarts();
    const timer = shown && setInterval(point, 1000);
    if (shown) point();
    window.lateness.length = 0;
    const seen = new Set();
    const start = { step: playhead(), left: grid.scrollLeft };
    const from = performance.now();
    let frames = 0;
    while (performance.now() - from < ms) {
      await frame();
      frames++;
      seen.add(marksNow());
    }
    const time = performance.now() - from;
    clearInterval(timer);
    return { frames, time, notes: [...window.lateness], marks: [...seen], start, end: { step: playhead(), left: grid.scrollLeft } };
  }, [ms, marks === 'shown', FIRST_STEP]);
  const cpu = cpuTime(pids) - before.cpu;
  const now = machine();
  const own = cpuTime(family(process.pid)) - before.own;
  const other = Math.max(0, 100 * (now.busy - before.machine.busy - own) / (now.all - before.machine.all));
  await press(/^(stop|pause)$/i);
  const steps = run.time / 1000 * groove.bpm / 60 * 4;
  const faults = [
    !run.notes.length && 'no notes',
    run.frames < 3 && `${run.frames} frames`,
    (run.start.step < FIRST_STEP || run.start.step > FIRST_STEP + 4) && `started at step ${run.start.step}`,
    run.end.step - run.start.step < steps * 0.7 && `played ${run.end.step - run.start.step} of ${steps.toFixed(0)} steps`,
    run.end.left <= run.start.left && 'the strip stood still',
    marks && run.marks.join() !== marks && `marks ${run.marks.join(' then ')}, not ${marks}`,
    other > BUSY && `other work used ${other.toFixed(0)}% of the CPU`,
  ].filter(Boolean);
  return { ...run, cpu, faults };
}

const first = await open(mainDir);
const own = await open(ownDir);
const again = await open(mainDir);
const variants = [
  { name: 'main', target: first },
  { name: 'yours, marks hidden', target: own, marks: 'hidden' },
  { name: 'yours, marks shown', target: own, marks: 'shown' },
  { name: 'main again', target: again },
].map(variant => ({ ...variant, runs: [] }));

// The first round warms up and doesn't count. Every second round goes backwards.
const dropped = [];
let rounds = 0;
for (let round = 0; ; round++) {
  const elapsed = Date.now() - started;
  // Another half as long for the rounds that were dropped.
  if (round && elapsed > seconds * 1000 * (rounds < ROUNDS ? 1.5 : 1)) break;
  const runs = new Map();
  for (const variant of round % 2 ? variants.toReversed() : variants) runs.set(variant, await measure(variant.target, variant.marks, round ? WINDOW : WARM_UP));
  const faults = variants.flatMap(variant => runs.get(variant).faults.map(fault => `${variant.name}: ${fault}`));
  if (faults.length) dropped.push(`${round ? `Round ${round} left out` : 'Warm-up'}. ${faults.join('; ')}`);
  if (!round || faults.length) continue;
  rounds++;
  for (const [variant, run] of runs) variant.runs.push(run);
}
await Promise.all([first, own, again].map(({ browser }) => browser.close()));
for (const line of dropped) console.log(line);
if (rounds < ROUNDS) {
  console.log(`No answer: ${rounds} sound rounds, and it takes ${ROUNDS}. Try again on a quiet machine, or longer with --seconds.`);
  process.exit(3);
}

const total = (runs, value) => runs.reduce((sum, run) => sum + value(run), 0);
const summary = variants.map(({ runs }) => {
  const frames = total(runs, run => run.frames);
  const notes = runs.flatMap(run => run.notes);
  return {
    fps: frames / total(runs, run => run.time) * 1000,
    cpu: total(runs, run => run.cpu) / frames,
    late: notes.filter(ms => ms > 0).length,
    notes: notes.length,
    worst: Math.max(0, ...notes),
  };
});
const [main, hidden, shown, control] = summary;
const change = (value, base) => `${value >= base ? '+' : ''}${(100 * (value / base - 1)).toFixed(1)}%`;
const mid = key => (main[key] + control[key]) / 2;
console.log(`${engine}, 3,072 pads at 140 BPM, ${rounds} windows of ${WINDOW / 1000} s each, ${Math.round((Date.now() - started) / 1000)} s in all`);
console.table(Object.fromEntries(summary.map((row, index) => [variants[index].name, {
  'CPU ms per frame': Number(row.cpu.toFixed(1)),
  'frames per second': Number(row.fps.toFixed(1)),
  'late notes': `${row.late} of ${row.notes}`,
  'worst, ms': Math.round(row.worst),
}])));
for (const [name, row] of [['Marks hidden', hidden], ['Marks shown', shown]]) {
  console.log(`${name}, against the mean of both mains: CPU per frame ${change(row.cpu, mid('cpu'))}, frame rate ${change(row.fps, mid('fps'))}`);
}
console.log(`Noise, main again against main: CPU per frame ${change(control.cpu, main.cpu)}, frame rate ${change(control.fps, main.fps)}`);
const drift = Math.max(Math.abs(control.fps / main.fps - 1), Math.abs(control.cpu / main.cpu - 1) || 0) * 100;
if (drift > LIMIT) {
  console.log(`No answer: main differs from itself by ${drift.toFixed(0)}%. Try a longer run with --seconds.`);
  process.exit(3);
}
const rate = row => row.late / row.notes;
const problems = [['hidden', hidden], ['shown', shown]].flatMap(([name, row]) => [
  row.fps < mid('fps') * (1 - LIMIT / 100) && `${name}: the frame rate is more than ${LIMIT}% down`,
  row.cpu > mid('cpu') * (1 + LIMIT / 100) && `${name}: CPU per frame is more than ${LIMIT}% up`,
  rate(row) > Math.max(rate(main), rate(control)) + MORE_LATE / 100 && `${name}: more late notes than either main`,
  row.worst > Math.max(main.worst, control.worst) + LATER && `${name}: the worst note is over ${LATER} ms later than main's`,
].filter(Boolean));
console.log(problems.length ? `Slower than main. Marks ${problems.join('; ')}.` : 'Your build keeps up with main.');
process.exit(problems.length ? 1 : 0);
