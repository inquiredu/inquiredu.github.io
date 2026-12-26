// Opens the real pages in a browser, at phone and laptop size, and uses them as a visitor would.
// Outside services are blocked or replaced by stand-ins, so only this site's own work is checked.
// Content changes in the Studio must not break this: look for "at least one", never for a title or a count.
import test, {after, before} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const {chromium} = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png'};
const sizes = {phone: {width: 390, height: 844}, laptop: {width: 1280, height: 800}};
let server, browser, origin;

before(async () => {
  server = createServer(async (request, response) => {
    let path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (path.endsWith('/')) path += 'index.html';
    try {
      const body = await readFile(join(root, path));
      response.writeHead(200, {'Content-Type': types[extname(path)] || 'application/octet-stream'}).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  origin = `http://127.0.0.1:${server.address().port}`;
  // GitHub's machines already have Chrome. Elsewhere, use the browser Playwright installed.
  browser = await chromium.launch(process.env.CI ? {channel: 'chrome'} : {});
});
after(async () => { await browser?.close(); server?.closeAllConnections(); server?.close(); });

// Stand-ins for the two music players. They answer like the real ones and count every order to play.
const players = `window.plays = 0; window.playersReady = 0;
  const events = {READY: 'ready', PLAY: 'play', PAUSE: 'pause', FINISH: 'finish', PLAY_PROGRESS: 'progress'};
  window.SC = {Widget: Object.assign(() => ({
    bind(event, run) { if (event === 'ready') setTimeout(() => { run(); playersReady++; }); },
    unbind() {}, pause() {}, seekTo() {}, play() { plays++; },
    getDuration(run) { run(1000); }, getCurrentSound(run) { run(null); }, getSounds(run) { run([]); }
  }), {Events: events})};
  window.onSpotifyIframeApiReady?.({createController(mount, options, run) { run({
    addListener(event, ready) { if (event === 'ready') setTimeout(() => { ready(); playersReady++; }); },
    destroy() {}, pause() {}, seek() {}, resume() { plays++; }, play() { plays++; }
  }); }});`;

async function visit(path, viewport, ready) {
  const context = await browser.newContext({viewport});
  await context.route(url => url.origin !== origin, route =>
    /soundcloud\.com\/player\/api\.js|spotify\.com\/embed\/iframe-api/.test(route.request().url())
      ? route.fulfill({contentType: 'text/javascript', body: players}) : route.abort());
  const page = await context.newPage(), problems = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => problems.push(error.message));
  page.on('response', response => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`); });
  await page.goto(origin + path);
  try { await page.locator(ready).first().waitFor(); }
  catch (error) { assert.fail(`${ready} never appeared. ${problems.join('; ') || error.message}`); }
  return {page, problems, close: () => context.close()};
}
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const [size, viewport] of Object.entries(sizes)) {
  test(`${size}: the collection appears, fits the screen and stays quiet`, async () => {
    const {page, problems, close} = await visit('/', viewport, '.tube-power');
    for (const part of ['#photographs img', '.rec', '.case-spine', '.tube-programme'])
      await page.locator(part).first().waitFor();
    assert.ok(await fits(page), 'the page scrolls sideways');
    assert.equal(await page.locator('iframe').count(), 0, 'a player loaded before anyone asked for it');
    assert.deepEqual(problems, []);
    await close();
  });

  test(`${size}: the television switches on and off by keyboard`, async () => {
    const {page, problems, close} = await visit('/', viewport, '.tube-power');
    const power = page.locator('.tube-power'), player = page.locator('.tube-screen iframe');
    await power.press('Enter');
    await player.waitFor({state: 'attached'});
    await power.press('Enter');
    await player.waitFor({state: 'detached'});
    assert.deepEqual(problems, []);
    await close();
  });

  test(`${size}: a cassette case opens quietly, and Play plays it`, async () => {
    const {page, problems, close} = await visit('/', viewport, '.case-spine');
    const latch = page.locator('.case-latch');
    if (!await latch.isVisible()) await page.locator('.case-spine').first().press('Enter');
    await latch.press('Enter');
    await page.locator('.case-latch[aria-expanded="true"]').waitFor();
    await page.waitForFunction(() => window.playersReady > 0);
    assert.equal(await page.evaluate(() => window.plays), 0, 'opening a case started the music');
    await page.getByRole('button', {name: 'Play', exact: true}).press('Enter');
    await page.waitForFunction(() => window.plays === 1);
    assert.ok(await fits(page), 'the open case makes the page scroll sideways');
    assert.deepEqual(problems, []);
    await close();
  });

  test(`${size}: a chord in Chord Listener can be strummed`, async () => {
    const {page, problems, close} = await visit('/chord-listener/', viewport, '#go');
    assert.equal(await page.locator('.how').isVisible(), false, 'it explains strumming before there is a chord');
    await page.evaluate(() => {
      localStorage.setItem('chord-listener-v1', JSON.stringify({songs: [{id: 'test', title: 'Test song', elapsed: 8, t0: null,
        segs: [{t0: 0, t1: 4, root: 9, q: 'min'}, {t0: 4, t1: 8, root: 7, q: 'maj'}]}], shift: 0, mode: 'rock', split: true, count: 1}));
    });
    await page.addInitScript(() => {
      window.plucks = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...when) { window.plucks++; return start.apply(this, when); };
    });
    await page.reload();
    const chord = page.locator('.play').first();
    await chord.waitFor();
    assert.equal(await page.evaluate(() => window.plucks), 0, 'a chord sounded before anyone touched it');
    await chord.press('Enter');
    await page.waitForFunction(() => window.plucks === 5); // A minor leaves the low string out
    const box = await chord.boundingBox();
    await page.mouse.move(box.x + 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2, {steps: 12});
    await page.mouse.up();
    await page.waitForFunction(() => window.plucks === 11); // a drag crosses all six, and the unused one thuds
    assert.ok(await fits(page), 'the chords make the page scroll sideways');
    assert.deepEqual(problems, []);
    await close();
  });

  test(`${size}: the Studio preview opens`, async () => {
    const {page, problems, close} = await visit('/admin/?preview=1', viewport, '.item');
    assert.ok(await fits(page), 'the Studio scrolls sideways');
    assert.deepEqual(problems, []);
    await close();
  });
}
