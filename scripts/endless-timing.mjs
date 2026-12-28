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
 * and main again. The two runs of main are the same build, so their difference is the noise. Run it on a
 * quiet machine: it says so when other work took too much of the CPU. CPU time needs Linux.
 */
const WINDOW = 2500;
const LIMIT = 10;
const BUSY = 15;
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
/** The processes started by this one. Other browsers on the machine don't count. */
function children() {
  if (!existsSync('/proc/stat')) return [];
  const parents = new Map(readdirSync('/proc').filter(name => /^\d+$/.test(name)).map(pid => [Number(pid), stat(pid)?.[1]]));
  return [...parents.keys()].filter(pid => {
    for (let parent = parents.get(pid); parent; parent = parents.get(parent)) if (parent === process.pid) return true;
    return false;
  });
}
const cpuTime = pids => pids.reduce((sum, pid) => {
  const fields = stat(pid);
  return sum + (fields ? (fields[11] + fields[12]) * 10 : 0);
}, 0);
/** How busy the machine is for a second while nothing plays here, in %. */
async function otherWork() {
  if (!existsSync('/proc/stat')) return NaN;
  const read = () => readFileSync('/proc/stat', 'utf8').split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number);
  const before = read();
  await new Promise(done => setTimeout(done, 1000));
  const spent = read().map((value, index) => value - before[index]);
  return 100 * (1 - (spent[3] + spent[4]) / spent.reduce((sum, value) => sum + value));
}

/** Each build has its own browser, so that its CPU time can be told apart. */
async function open(dir) {
  const origin = await serve(dir);
  const known = new Set(children());
  const browser = await playwright[engine].launch({ executablePath: process.env[`${engine.toUpperCase()}_PATH`] });
  const context = await browser.newContext({ viewport: { width: 900, height: 900 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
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
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  await page.goto(origin);
  await page.getByRole('button', { name: /Tap to Start/ }).click();
  await page.locator('.loading-indicator').waitFor({ state: 'detached' });
  await page.locator('.endless-grid').waitFor();
  return { browser, page, pids: children().filter(pid => !known.has(pid)) };
}

/** Plays from the start, and measures once the strip is moving. */
async function measure({ page, pids }, marks) {
  const press = name => page.getByRole('button', { name }).locator('visible=true').first().click();
  await press(/^play$/i);
  await page.waitForFunction(() => document.querySelector('.endless-grid').scrollLeft > 50, null, { polling: 100 });
  const before = cpuTime(pids);
  const result = await page.evaluate(async ([ms, shown]) => {
    const grid = document.querySelector('.endless-grid');
    let x = 0;
    const point = () => grid.dispatchEvent(new PointerEvent('pointermove', { clientX: ++x, clientY: 5, bubbles: true }));
    const timer = shown && setInterval(point, 1000);
    if (shown) point();
    window.lateness.length = 0;
    const from = performance.now();
    let frames = -1;
    await new Promise(done => {
      requestAnimationFrame(function frame() {
        frames++;
        if (performance.now() - from < ms) requestAnimationFrame(frame);
        else done();
      });
    });
    const time = performance.now() - from;
    clearInterval(timer);
    const row = document.querySelector('.bar-marks');
    return { frames, time, notes: [...window.lateness], marks: row ? row.hasAttribute('data-idle') ? 'hidden' : 'shown' : 'none' };
  }, [WINDOW, marks === 'shown']);
  const cpu = cpuTime(pids) - before;
  await press(/^(stop|pause)$/i);
  if (marks && result.marks !== marks) throw new Error(`Your build's marks should be ${marks}, but they are: ${result.marks}`);
  return { ...result, cpu };
}

const [first, own, again] = await Promise.all([mainDir, ownDir, mainDir].map(open));
const variants = [
  { name: 'main', target: first },
  { name: 'yours, marks hidden', target: own, marks: 'hidden' },
  { name: 'yours, marks shown', target: own, marks: 'shown' },
  { name: 'main again', target: again },
].map(variant => ({ ...variant, runs: [] }));

const busy = [await otherWork()];
// The first round warms up and doesn't count. Every second round goes backwards.
for (let round = 0; round < 3 || Date.now() - started < seconds * 1000; round++) {
  for (const { target, marks, runs } of round % 2 ? variants.toReversed() : variants) {
    const run = await measure(target, marks);
    if (round) runs.push(run);
  }
}
busy.push(await otherWork());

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
console.log(`${engine}, 3,072 pads at 140 BPM, ${variants[0].runs.length} windows of ${WINDOW / 1000} s each, ${Math.round((Date.now() - started) / 1000)} s in all`);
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
const others = Math.max(...busy);
if (others > BUSY) console.log(`Not a fair run: other work used up to ${others.toFixed(0)}% of the CPU. Try again when the machine is quiet.`);
else if (Math.abs(control.fps / main.fps - 1) * 100 > LIMIT) console.log(`No answer: main differs from itself by more than ${LIMIT}%. Try a longer run with --seconds.`);
else {
  const slow = [hidden, shown].some(row => row.fps < mid('fps') * (1 - LIMIT / 100));
  const late = [hidden, shown].some(row => row.late / row.notes > Math.max(main.late / main.notes, control.late / control.notes));
  console.log(`Frame rate within ${LIMIT}%: ${slow ? 'no' : 'yes'}. No more late notes than main: ${late ? 'no' : 'yes'}.`);
}
await Promise.all([first, own, again].map(({ browser }) => browser.close()));
process.exit(0);
