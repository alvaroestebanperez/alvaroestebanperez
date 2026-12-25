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
const [{ plumaMark }, { compileMechanism }, { parseMechanism }, { buildSvgScene, exportSvg }] = await Promise.all([
  load('src/lib/brand/pluma.mjs'),
  load('node_modules/@molecular-motion/core/dist/index.js'),
  load('node_modules/@molecular-motion/core/dist/yaml.js'),
  load('node_modules/@molecular-motion/svg/dist/index.js'),
]);

// The site's tokens. `panel` keeps an edge against GitHub's own page colour.
const themes = {
  dark: { panel: '#030407', title: '#ffffff', text: '#e9eefb', muted: '#a9b4cf', rule: '#1d2740', mark: '#1f6bec', ink: '#e9eefb', sites: ['#1f6bec', '#e9eefb', '#d4ff24'] },
  light: { panel: '#eef3fc', title: '#030407', text: '#10131c', muted: '#525b70', rule: '#cfdcf3', mark: '#1558c9', ink: '#10131c', sites: ['#1558c9', '#030407', '#7f9fd8'] },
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

// What a liquid biopsy looks for: a tumour cell, vesicles and DNA fragments among
// the red cells of a vessel. Lime marks one fragment, as it does in the banner.
// A schematic: the review is still in progress, so it shows no results.
const review = async (c, theme) => {
  const { membrane, nucleus } = await import(url('src/components/figures/cell-geometry.ts'));
  const dark = theme === 'dark';
  const k = dark
    ? { wall: '#34457a', wallEdge: '#7f9ef0', cell: '#4b61a3', lumen: ['#1c0b16', '#2c0f1c'], red: ['#ef7078', '#b5303f', '#7c1f30'], redLine: '#f0959a', dna: ['#7f9ef0', '#4b61a3'], lime: ['#d4ff24', '#9cc400'], ves: ['#f6d08a', '#d9982f'], vesLine: '#ffe2ab' }
    : { wall: '#a9b9e4', wallEdge: '#3f63c4', cell: '#6f8ad6', lumen: ['#fdeef0', '#fbdfe3'], red: ['#f39aa0', '#d9535f', '#b13a4a'], redLine: '#a32f40', dna: ['#3f63c4', '#8ea3dc'], lime: ['#a6d800', '#6f9200'], ves: ['#f3c878', '#d4902a'], vesLine: '#96610f' };
  const top = (x) => 52 + 9 * Math.sin(x / 105);
  const bottom = (x) => 270 + 9 * Math.sin(x / 105);
  const xs = Array.from({ length: 70 }, (_, i) => -10 + i * 10);
  const line = (f, dy = 0) => xs.map((x, i) => `${i ? 'L' : 'M'}${x} ${(f(x) + dy).toFixed(1)}`).join('');
  const lining = (f) => Array.from({ length: 9 }, (_, i) => 5 + i * 82).map((x) => `<ellipse cx="${x}" cy="${f(x)}" rx="17" ry="4.6" transform="rotate(${(Math.cos(x / 105) * 4.9).toFixed(1)} ${x} ${f(x)})" fill="${k.cell}"/>`).join('');
  const red = (x, y, r, angle, squash = 0.8) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(1 ${squash})"><circle r="${r}" fill="url(#red)" stroke="${k.redLine}" stroke-width="1.6"/><circle r="${r * 0.5}" fill="url(#dimple)"/><path d="M${-r * 0.72} ${-r * 0.2}A${r * 0.76} ${r * 0.76} 0 0 1 ${-r * 0.05} ${-r * 0.75}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/></g>`;
  const dna = (x, y, angle, turns, [front, back]) => {
    const length = turns * 34;
    const wave = (phase) => Array.from({ length: 41 }, (_, i) => `${i ? 'L' : 'M'}${((i / 40) * length - length / 2).toFixed(1)} ${(Math.sin((i / 40) * turns * Math.PI * 2 + phase) * 9).toFixed(1)}`).join('');
    const rungs = Array.from({ length: turns * 6 }, (_, i) => { const t = (i + 0.5) / (turns * 6); const h = Math.sin(t * turns * Math.PI * 2) * 9; return `M${(t * length - length / 2).toFixed(1)} ${h.toFixed(1)}V${(-h).toFixed(1)}`; }).join('');
    return `<g transform="translate(${x} ${y}) rotate(${angle})" fill="none" stroke-linecap="round"><path d="${rungs}" stroke="${back}" stroke-width="2.4"/><path d="${wave(Math.PI)}" stroke="${back}" stroke-width="5"/><path d="${wave(0)}" stroke="${front}" stroke-width="5.4"/></g>`;
  };
  const vesicle = (x, y, r) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="url(#vesicle)" stroke="${k.vesLine}" stroke-width="1.6"/><circle r="${r - 4.5}" fill="none" stroke="${k.vesLine}" stroke-opacity=".55" stroke-width="1.6" stroke-dasharray="1.5 3.2" stroke-linecap="round"/><circle cx="${-r * 0.32}" cy="${-r * 0.36}" r="${r * 0.2}" fill="#fff" opacity=".5"/></g>`;
  return [FIGURE, `
    <defs>
      <linearGradient id="lumen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${k.lumen[0]}"/><stop offset=".5" stop-color="${k.lumen[1]}"/><stop offset="1" stop-color="${k.lumen[0]}"/></linearGradient>
      <radialGradient id="red" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="${k.red[0]}"/><stop offset=".6" stop-color="${k.red[1]}"/><stop offset="1" stop-color="${k.red[2]}"/></radialGradient>
      <radialGradient id="dimple" cx="55%" cy="60%"><stop offset="0" stop-color="${k.red[2]}" stop-opacity=".85"/><stop offset="1" stop-color="${k.red[2]}" stop-opacity=".1"/></radialGradient>
      <radialGradient id="vesicle" cx="35%" cy="30%"><stop offset="0" stop-color="${k.ves[0]}"/><stop offset="1" stop-color="${k.ves[1]}"/></radialGradient>
      <radialGradient id="cell" cx="36%" cy="28%" r="80%"><stop offset="0" stop-color="#c3b5fb"/><stop offset=".6" stop-color="#9a85e6"/><stop offset="1" stop-color="#6f5ac0"/></radialGradient>
      <radialGradient id="nucleus" cx="36%" cy="30%" r="80%"><stop offset="0" stop-color="#7a66cf"/><stop offset="1" stop-color="#3f2f8c"/></radialGradient>
      <radialGradient id="halo"><stop offset="0" stop-color="${k.lime[0]}" stop-opacity="${dark ? 0.38 : 0.5}"/><stop offset="1" stop-color="${k.lime[0]}" stop-opacity="0"/></radialGradient>
    </defs>
    <path d="${line(top)}L690 ${bottom(690)}${[...xs].reverse().map((x) => `L${x} ${bottom(x).toFixed(1)}`).join('')}Z" fill="url(#lumen)"/>
    ${[[42, 108, 31, -18], [128, 226, 33, 14], [36, 214, 25, 38, 0.55], [168, 112, 26, 24, 0.5], [424, 98, 28, -12], [402, 230, 32, -22], [520, 222, 30, 18, 0.62], [628, 112, 33, 10], [634, 226, 28, -30, 0.7]].map((cell) => red(...cell)).join('')}
    ${dna(96, 163, -14, 2, k.dna)}${dna(478, 160, 20, 2, k.dna)}${dna(566, 172, -58, 1, k.dna)}${dna(208, 238, 30, 1, k.dna)}
    ${vesicle(214, 172, 14)}${vesicle(386, 158, 17)}${vesicle(578, 226, 15)}${vesicle(472, 112, 10)}${vesicle(78, 256, 9)}${vesicle(350, 92, 10)}
    <g transform="translate(296 166) rotate(-8) scale(.74) translate(-110 -112)"><path d="${membrane}" fill="url(#cell)" stroke="${dark ? '#d7ccff' : '#4d3a9c'}" stroke-width="3"/><path d="${nucleus}" fill="url(#nucleus)" stroke="#4a389c" stroke-width="2"/><ellipse cx="94" cy="104" rx="11" ry="8" transform="rotate(-18 94 104)" fill="#b9a9f7" opacity=".6"/><ellipse cx="127" cy="124" rx="8" ry="6" fill="#b9a9f7" opacity=".45"/><path d="M45 74Q56 46 86 36" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="6" stroke-linecap="round"/></g>
    <circle cx="545" cy="108" r="62" fill="url(#halo)"/>${dna(545, 108, -16, 2, k.lime)}
    ${[[top, -1], [bottom, 1]].map(([f, sign]) => `<path d="${line(f)}" fill="none" stroke="${k.wall}" stroke-width="17"/><path d="${line(f, -8.5 * sign)}" fill="none" stroke="${k.wallEdge}" stroke-width="2.4"/><path d="${line(f, 8.5 * sign)}" fill="none" stroke="${k.wallEdge}" stroke-opacity=".5" stroke-width="1.6"/>${lining(f)}`).join('')}`];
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
