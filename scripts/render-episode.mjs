#!/usr/bin/env node
/**
 * Render a Director Mode episode to frames, a contact sheet, keyframes or an MP4.
 *
 *   node scripts/render-episode.mjs --episode test4 --subs            # full MP4 (hardware GPU)
 *   node scripts/render-episode.mjs --episode test4 --preview-grid    # contact sheet only
 *   node scripts/render-episode.mjs --episode test4 --keyframes       # one full-res PNG per shot
 *
 * Options:
 *   --episode <id>     manifest in src/director/episodes (default test4)
 *   --url <base>       a running build/dev server (else the script builds and serves dist/)
 *   --no-build         serve the existing dist/ without rebuilding
 *   --software         render with SwiftShader (no GPU; slow) instead of the hardware GPU
 *   --headed           show the browser window
 *   --preview-grid     render start/middle/end of every shot small, tiled into one PNG
 *   --keyframes        render each shot's keyframe (60% through) at full resolution
 *   --mp4              also encode the MP4 when --preview-grid/--keyframes are given
 *   --subs             burn single-word captions (bold yellow, black outline, 68% down)
 *   --from <f> --to <f>  frame range for the MP4 (default: whole episode)
 *   --w <px> --h <px>  output size (default from the manifest, 1080x1920)
 *   --q <low|medium|high>  scene quality (default high; medium under --software)
 *   --out <dir>        output folder (default out/<episode>)
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

// ── arguments
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const episode = opt('episode', 'test4');
const software = flag('software');
const grid = flag('preview-grid');
const keyframes = flag('keyframes');
const mp4 = flag('mp4') || (!grid && !keyframes);
const subs = flag('subs');
const quality = opt('q', software ? 'medium' : 'high');
const out = resolve(ROOT, opt('out', join('out', episode)));
mkdirSync(out, { recursive: true });
const log = (...a) => console.log('[render]', ...a);

function ffmpegPath() {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg']);
  if (r.status === 0) return r.stdout.toString().split('\n')[0].trim();
  throw new Error('ffmpeg not found on PATH (macOS: brew install ffmpeg)');
}

// ── a server for the app
async function serve() {
  const given = opt('url');
  if (given) return { base: given.replace(/\/$/, ''), stop: () => undefined };
  if (!flag('no-build') || !existsSync(join(ROOT, 'dist', 'index.html'))) {
    log('building…');
    const b = spawnSync('npx', ['vite', 'build', '--logLevel', 'warn'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
    if (b.status !== 0) throw new Error('build failed');
  }
  const port = Number(opt('port', 4291));
  const p = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore', shell: process.platform === 'win32', detached: process.platform !== 'win32' });
  const kill = () => {
    try {
      if (process.platform !== 'win32') process.kill(-p.pid);
      else p.kill();
    } catch {
      /* already gone */
    }
  };
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(base);
      if (r.ok) return { base, stop: kill };
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  kill();
  throw new Error('preview server did not start');
}

// ── the browser: hardware GPU unless --software
async function browser() {
  const { chromium } = require('playwright');
  const headless = !flag('headed');
  if (software) return chromium.launch({ headless, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const gpu = ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-zero-copy'];
  if (process.platform === 'darwin') gpu.push('--use-angle=metal');
  else if (process.platform === 'win32') gpu.push('--use-angle=d3d11');
  else gpu.push('--use-angle=vulkan', '--enable-features=Vulkan');
  // the installed Chrome runs headless on the GPU; fall back to Playwright's Chromium
  try {
    return await chromium.launch({ channel: 'chrome', headless, args: gpu });
  } catch {
    return chromium.launch({ headless, args: gpu });
  }
}

async function openEpisode(b, base, w, h) {
  const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(software ? 900000 : 180000);
  page.on('pageerror', (e) => console.error('[page]', e.message));
  page.on('console', (m) => m.type() === 'error' && !/GPU stall|swiftshader|WebGL/i.test(m.text()) && console.error('[console]', m.text()));
  await page.goto(`${base}/?mode=director&episode=${encodeURIComponent(episode)}&w=${w}&h=${h}&q=${quality}`);
  await page.waitForFunction(() => window.__DIRECTOR_READY__ === true || !!window.__DIRECTOR_ERROR__, null, { timeout: software ? 900000 : 300000 });
  const err = await page.evaluate(() => window.__DIRECTOR_ERROR__);
  if (err) throw new Error(`episode invalid:\n${err.join('\n')}`);
  const renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  log(`renderer: ${renderer}`);
  if (!software && /swiftshader|llvmpipe/i.test(renderer)) log('warning: no hardware GPU in use; rendering will be slow');
  const info = await page.evaluate(() => window.__DIRECTOR_INFO__);
  return { page, info };
}

async function frame(page, f, fps) {
  const r = await page.evaluate(async ([f, fps]) => {
    const s = await window.__DIRECTOR_SEEK__(f, fps);
    return { s, png: window.__DIRECTOR_FRAME__('image/png') };
  }, [f, fps]);
  return { shot: r.s.shot, png: Buffer.from(r.png.split(',')[1], 'base64') };
}

// ── captions: one word at a time, spread evenly over each shot
function assFile(info, w, h, offset = 0) {
  const ts = (s) => {
    const cs = Math.round(s * 100);
    return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
  };
  const size = Math.round(h * 0.062);
  const lines = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${w}`,
    `PlayResY: ${h}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Word,Arial Black,${size},&H0000E5FF,&H0000E5FF,&H00000000,&H00000000,-1,0,0,0,100,100,2,0,1,${Math.round(size * 0.11)},0,5,40,40,0,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  for (const s of info.shots) {
    const n = s.words.length;
    s.words.forEach((word, i) => {
      const a = s.start + (s.dur * i) / n - offset;
      const b = s.start + (s.dur * (i + 1)) / n - 0.02 - offset;
      if (b <= 0) return;
      // a quick pop: 112% to 100% over 80 ms
      lines.push(`Dialogue: 0,${ts(Math.max(0, a))},${ts(b)},Word,,0,0,0,,{\\an5\\pos(${Math.round(w / 2)},${Math.round(h * 0.68)})\\fscx112\\fscy112\\t(0,80,\\fscx100\\fscy100)}${word.toUpperCase()}`);
    });
  }
  return lines.join('\n') + '\n';
}

async function main() {
  const t0 = Date.now();
  const server = await serve();
  const b = await browser();
  try {
    // contact sheet: start, middle and end of every shot, small
    if (grid) {
      const W = Number(opt('grid-w', 360));
      const H = Math.round((W * 16) / 9);
      const { page, info } = await openEpisode(b, server.base, W, H);
      const tiles = [];
      for (const [i, s] of info.shots.entries()) {
        for (const [k, u] of [0.04, 0.5, 0.96].entries()) {
          const f = Math.min(info.frames - 1, Math.round((s.start + s.dur * u) * info.fps));
          const r = await frame(page, f, info.fps);
          const file = join(out, `grid_${String(i + 1).padStart(2, '0')}_${k}.png`);
          writeFileSync(file, r.png);
          tiles.push(file);
          log(`grid ${s.id} @${u} (frame ${f})`);
        }
      }
      await page.close();
      const sheet = join(out, `${episode}_preview_grid.png`);
      const rows = info.shots.length;
      const inputs = tiles.flatMap((f) => ['-i', f]);
      const fc = `${tiles.map((_, i) => `[${i}:v]`).join('')}xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${6 + (i % 3) * (W + 6)}_${6 + Math.floor(i / 3) * (H + 6)}`).join('|')}:fill=0x111111,pad=${3 * (W + 6) + 6}:${rows * (H + 6) + 6}:0:0:0x111111`;
      const r = spawnSync(ffmpegPath(), ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', fc, '-frames:v', '1', sheet]);
      if (r.status !== 0) throw new Error(`contact sheet failed: ${r.stderr}`);
      log(`contact sheet → ${sheet}`);
    }
    const W = Number(opt('w', 0)) || undefined;
    const H = Number(opt('h', 0)) || undefined;
    if (keyframes || mp4) {
      const probe = await b.newPage();
      await probe.goto(`${server.base}/?mode=director&episode=${encodeURIComponent(episode)}&w=8&h=8&q=low`);
      await probe.waitForFunction(() => !!window.__DIRECTOR_INFO__ || !!window.__DIRECTOR_ERROR__, null, { timeout: 900000 });
      const meta = await probe.evaluate(() => window.__DIRECTOR_INFO__ ?? null);
      await probe.close();
      const w = W ?? meta?.width ?? 1080;
      const h = H ?? meta?.height ?? 1920;
      const { page, info } = await openEpisode(b, server.base, w, h);
      if (keyframes) {
        for (const [i, s] of info.shots.entries()) {
          const f = Math.round((s.start + s.dur * 0.6) * info.fps);
          const r = await frame(page, f, info.fps);
          const file = join(out, `${episode}_shot${String(i + 1).padStart(2, '0')}_${s.id}.png`);
          writeFileSync(file, r.png);
          log(`keyframe ${s.id} (frame ${f}) → ${file}`);
        }
      }
      if (mp4) {
        const from = Number(opt('from', 0));
        const to = Math.min(info.frames - 1, Number(opt('to', info.frames - 1)));
        const file = join(out, `${episode}.mp4`);
        const vf = [];
        if (subs) {
          const ass = join(out, `${episode}.ass`);
          writeFileSync(ass, assFile(info, w, h, from / info.fps));
          vf.push(`ass=${ass.replace(/\\/g, '/').replace(/:/g, '\\:')}`);
        }
        vf.push('format=yuv420p');
        const ff = spawn(ffmpegPath(), ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(info.fps), '-c:v', 'png', '-i', '-', '-vf', vf.join(','), '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(info.fps), '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
        const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
        const tf = Date.now();
        for (let f = from; f <= to; f++) {
          const r = await frame(page, f, info.fps);
          if (!ff.stdin.write(r.png)) await new Promise((res) => ff.stdin.once('drain', res));
          if (f % 15 === 0 || f === to) {
            const rate = (f - from + 1) / ((Date.now() - tf) / 1000);
            log(`frame ${f}/${to} (${r.shot})  ${rate.toFixed(1)} fps  eta ${Math.round((to - f) / rate)}s`);
          }
        }
        ff.stdin.end();
        await done;
        log(`video → ${file}`);
      }
      await page.close();
    }
  } finally {
    await b.close();
    server.stop();
  }
  log(`done in ${Math.round((Date.now() - t0) / 1000)}s`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
