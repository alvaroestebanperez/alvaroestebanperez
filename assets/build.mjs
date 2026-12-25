// Draws the profile images from the website's own fonts, mark and figures.
// Run: node assets/build.mjs /path/to/alvaroesteban.dev   (CHROME= overrides the browser)
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const site = resolve(process.argv[2] ?? '../alvaroesteban-dev');
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const url = (path) => pathToFileURL(join(site, path)).href;
const read = (path) => readFile(join(site, path), 'utf8');
const load = (path) => import(url(path));

const sharp = createRequire(join(site, 'package.json'))('sharp');
const [{ plumaMark }, { RECORDS, dotRows }, { compileMechanism }, { parseMechanism }, { buildSvgScene, exportSvg }] = await Promise.all([
  load('src/lib/brand/pluma.mjs'),
  load('src/lib/review-records.mjs'),
  load('node_modules/@molecular-motion/core/dist/index.js'),
  load('node_modules/@molecular-motion/core/dist/yaml.js'),
  load('node_modules/@molecular-motion/svg/dist/index.js'),
]);

// The site's tokens. `panel` keeps an edge against GitHub's own page colour.
const themes = {
  dark: { panel: '#030407', title: '#ffffff', text: '#e9eefb', muted: '#a9b4cf', rule: '#1d2740', mark: '#1f6bec', ink: '#e9eefb', dots: '#174690', signal: '#d4ff24', sites: ['#1f6bec', '#e9eefb', '#d4ff24'] },
  light: { panel: '#eef3fc', title: '#030407', text: '#10131c', muted: '#525b70', rule: '#cfdcf3', mark: '#1558c9', ink: '#10131c', dots: '#9db9e8', signal: '#030407', sites: ['#1558c9', '#030407', '#7f9fd8'] },
};
const FIGURE = [660, 322];

const banner = (c, theme) => [[1200, 480], `
  <image href="${url(`public/images/helix-${theme}.webp`)}" x="-300" y="172" width="1800" height="300"/>
  <g transform="translate(1058 42) scale(2.8)">${plumaMark().replaceAll('#1f6bec', c.mark).replaceAll('#e9eefb', c.ink)}</g>
  <text x="52" y="118" font-family="Apfel Grotezk" font-size="80" font-weight="700" letter-spacing="-1.6" fill="${c.title}">Álvaro Esteban Pérez</text>
  <text x="56" y="172" font-family="Ronzino" font-size="31" fill="${c.text}">Liquid biopsy and computational methods <tspan fill="${c.muted}">for ovarian cancer</tspan></text>`];

const motion = async (c, theme) => [FIGURE, (await read('src/assets/figures/parp1-parylation.svg')).replace('<svg ', `<svg width="${FIGURE[0]}" height="${FIGURE[1]}" `)];

// Every sample keeps the position it has in the note's published figure.
const pca = async (c) => {
  const source = (await read('public/media/pca/fig4-pca-site-patient-dark.svg')).split('id="legend_1"')[0];
  const groups = [1, 2, 3].map((n) => [...source.split(`id="PathCollection_${n}"`)[1].split('id="PathCollection_')[0].matchAll(/<use [^>]*x="([\d.]+)" y="([\d.]+)" style="fill: #/g)].map(([, x, y]) => [+x, +y]));
  if (groups.some((g) => g.length !== 10)) throw new Error(`Expected 10 samples per site, got ${groups.map((g) => g.length)}`);
  const all = groups.flat();
  const [x0, x1, y0, y1] = [0, 1].flatMap((axis) => [Math.min(...all.map((p) => p[axis])), Math.max(...all.map((p) => p[axis]))]);
  const X = (x) => 70 + ((x - x0) / (x1 - x0)) * 540;
  const Y = (y) => 78 + ((y - y0) / (y1 - y0)) * 176;
  const legend = [['Primary ovary', 40], ['Omental met.', 200], ['Non-omental met.', 352]];
  return [FIGURE, `
    <path d="M40 58V280H630" fill="none" stroke="${c.rule}" stroke-width="2"/>
    ${groups.map((g, i) => g.map(([x, y]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="7.5" fill="${c.sites[i]}" stroke="${c.panel}" stroke-width="2"/>`).join('')).join('')}
    <g font-family="Ronzino" font-size="18" fill="${c.muted}">
      ${legend.map(([label, x], i) => `<circle cx="${x + 6}" cy="30" r="6" fill="${c.sites[i]}"/><text x="${x + 20}" y="36">${label}</text>`).join('')}
      <text x="630" y="306" text-anchor="end">PC1 · 20.0% of variance</text>
      <text transform="translate(26 280) rotate(-90)">PC2 · 10.0%</text>
    </g>`];
};

const review = (c) => {
  const rows = (count) => dotRows(count, 80).map((dots, row) => `M0 ${row * 10}h${(dots - 1) * 10 + 0.01}`).join('');
  return [FIGURE, `<svg width="660" height="322" viewBox="-45 -35 880 430" fill="none" stroke-linecap="round" stroke-dasharray="0 10">
    <path d="${rows(RECORDS.identified)}" stroke="${c.dots}" stroke-width="6"/><path d="${rows(RECORDS.fullTextConfirmed)}" stroke="${c.signal}" stroke-width="8"/></svg>`];
};

const hrd = async (c, theme) => {
  const mechanism = compileMechanism(parseMechanism(await read('src/data/mechanisms/homologous-recombination/mechanism.yaml')));
  const svg = exportSvg(buildSvgScene(mechanism.at('filament')), { theme, idPrefix: 'hrd', background: false }).replace(/<\?xml[^>]*\?>/, '')
    .replace('width="960" height="540"', `width="${FIGURE[0]}" height="${FIGURE[1]}"`).replace('viewBox="0 0 960 540"', 'viewBox="205 110 560 273"')
    .replace('</style>', '.mm-label,.mm-dna__polarity{display:none}</style>');
  return [FIGURE, svg];
};

const face = (family, weight, file) => `@font-face{font-family:'${family}';font-weight:${weight};src:url('${url(`public/fonts/${file}.woff2`)}')}`;
const fonts = face('Apfel Grotezk', 700, 'ApfelGrotezk-Fett') + face('Ronzino', '400 700', 'Ronzino-Regular');
const dir = await mkdtemp(join(tmpdir(), 'profile-'));
try {
  await Promise.all(Object.entries({ banner, 'molecular-motion': motion, pca, review, hrd }).flatMap(([name, draw]) => Object.entries(themes).map(async ([theme, c]) => {
    const [[width, height], body] = await draw(c, theme);
    const file = join(dir, `${name}-${theme}`);
    const radius = name === 'banner' ? 20 : 14;
    await writeFile(`${file}.html`, `<!doctype html><html data-theme="${theme}"><meta charset="utf-8"><style>${fonts}body{margin:0;font-family:Ronzino}#card{width:${width}px;height:${height}px;overflow:hidden;border-radius:${radius}px;background:${c.panel}}#card>svg{display:block}*{animation:none!important}</style>
      <div id="card">${body.trimStart().startsWith('<svg') ? body : `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`}</div>`);
    // Chrome keeps some of the window for itself, so it opens taller and the image is cropped.
    await promisify(execFile)(chrome, ['--headless=new', `--user-data-dir=${file}-profile`, '--allow-file-access-from-files', '--hide-scrollbars', '--force-device-scale-factor=2',
      '--default-background-color=00000000', `--window-size=${width},${height + 200}`, '--virtual-time-budget=3000', `--screenshot=${file}.png`, `file://${file}.html`], { timeout: 60000 });
    await sharp(`${file}.png`).extract({ left: 0, top: 0, width: width * 2, height: height * 2 }).webp({ quality: 90 }).toFile(fileURLToPath(new URL(`${name}-${theme}.webp`, import.meta.url)));
  })));
} finally {
  await rm(dir, { recursive: true, force: true });
}
