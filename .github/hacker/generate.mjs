#!/usr/bin/env node
// Gera um SVG animado: um hacker quebrando a "senha" do seu gráfico de contribuições.
// Uso:
//   GITHUB_TOKEN=xxx node generate.mjs <usuario> [saida.svg]
//   node generate.mjs --demo [saida.svg]          (dados aleatórios, sem token)
// Sem dependências — Node 18+.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const demo = args[0] === '--demo';
const user = demo ? 'demo' : args[0];
const out = args[1] ?? 'dist/hacker-contribution-graph.svg';
const PASSWORD = process.env.HACKER_PASSWORD ?? 'c0mm1t_3v3ry_d4y';

if (!user) {
	console.error('uso: node generate.mjs <usuario> [saida.svg]  |  node generate.mjs --demo');
	process.exit(1);
}

// ---------------------------------------------------------------- dados
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

async function fetchWeeks(login) {
	const token = process.env.GITHUB_TOKEN;
	if (!token) throw new Error('defina GITHUB_TOKEN');
	const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
		totalContributions weeks{contributionDays{contributionCount contributionLevel weekday}}}}}}`;
	const res = await fetch('https://api.github.com/graphql', {
		method: 'POST',
		headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'hacker-graph' },
		body: JSON.stringify({ query, variables: { login } }),
	});
	const json = await res.json();
	if (json.errors || !json.data?.user) throw new Error(JSON.stringify(json.errors ?? json));
	const cal = json.data.user.contributionsCollection.contributionCalendar;
	return {
		total: cal.totalContributions,
		weeks: cal.weeks.map((w) =>
			w.contributionDays.map((d) => ({ wd: d.weekday, lvl: LEVEL[d.contributionLevel] ?? 0, n: d.contributionCount })),
		),
	};
}

function demoWeeks() {
	let seed = 7;
	const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
	let total = 0;
	const weeks = Array.from({ length: 53 }, (_, w) =>
		Array.from({ length: w === 52 ? 3 : 7 }, (_, wd) => {
			const r = rnd();
			const lvl = r < 0.45 ? 0 : r < 0.65 ? 1 : r < 0.8 ? 2 : r < 0.92 ? 3 : 4;
			const n = lvl ? lvl * 2 + Math.floor(rnd() * 3) : 0;
			total += n;
			return { wd, lvl, n };
		}),
	);
	return { total, weeks };
}

// ---------------------------------------------------------------- layout
const T = 22; // duração do loop (s)
const pct = (t) => `${((t / T) * 100).toFixed(3)}%`;

const C = {
	bg: '#13141c',
	panel: '#1a1b26',
	border: '#2a2e45',
	fg: '#c0caf5',
	dim: '#565f89',
	blue: '#7aa2f7',
	cyan: '#7dcfff',
	green: '#9ece6a',
	magenta: '#bb9af7',
	red: '#f7768e',
	yellow: '#e0af68',
	lock: ['#1f2335', '#283457', '#34548a', '#4f6fc0', '#7aa2f7'],
	crack: ['#1f2335', '#34502c', '#4f7536', '#76a347', '#9ece6a'],
};

const CELL = 11;
const STEP = 15;
const GX = 30;
const GY = 74;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function build({ total, weeks }) {
	const cols = weeks.length;
	const W = Math.max(GX * 2 + cols * STEP - (STEP - CELL), 700);
	const gridH = 7 * STEP - (STEP - CELL);
	const TY = GY + gridH + 28; // topo do terminal
	const H = TY + 140;

	const S0 = 3.2; // início da varredura
	const S1 = 16; // fim da varredura
	const tCol = (k) => S0 + ((k + 0.5) / cols) * (S1 - S0);
	const OFF = 21; // começa a apagar
	const END = 21.7;

	let css = '';
	let body = '';

	// visível entre tOn e OFF
	const show = (cls, tOn, tOff = OFF, extra = '') => {
		css += `@keyframes ${cls}{0%,${pct(tOn - 0.01)}{opacity:0}${pct(tOn)},${pct(tOff)}{opacity:1}${pct(tOff + 0.6)},100%{opacity:0}}
.${cls}{opacity:0;animation:${cls} ${T}s linear infinite${extra}}\n`;
	};

	// ---------- moldura
	body += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="10" fill="${C.bg}" stroke="${C.border}"/>`;
	body += `<rect x="0.5" y="0.5" width="${W - 1}" height="30" rx="10" fill="${C.panel}"/>
<rect x="0.5" y="20" width="${W - 1}" height="11" fill="${C.panel}"/>
<line x1="0" y1="31" x2="${W}" y2="31" stroke="${C.border}"/>
<circle cx="18" cy="15.5" r="5" fill="${C.red}"/><circle cx="34" cy="15.5" r="5" fill="${C.yellow}"/><circle cx="50" cy="15.5" r="5" fill="${C.green}"/>
<text x="${W / 2}" y="20" class="t dim" text-anchor="middle">crack.sh — ${esc(user)}@github</text>`;

	// ---------- grid (camada criptografada)
	let lock = '';
	let crack = '';
	weeks.forEach((days, k) => {
		let g = '';
		days.forEach((d) => {
			const x = GX + k * STEP;
			const y = GY + d.wd * STEP;
			lock += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill="${C.lock[d.lvl]}"/>`;
			if (d.lvl > 0) g += `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill="${C.crack[d.lvl]}"/>`;
		});
		if (g) {
			const t = tCol(k);
			css += `@keyframes c${k}{0%,${pct(t - 0.01)}{opacity:0;fill-opacity:1}${pct(t)}{opacity:1;filter:brightness(2.2)}${pct(t + 0.35)},${pct(OFF)}{opacity:1;filter:none}${pct(OFF + 0.6)},100%{opacity:0}}
.c${k}{opacity:0;animation:c${k} ${T}s linear infinite}\n`;
			crack += `<g class="c${k}">${g}</g>`;
		}
	});
	body += `<g>${lock}</g><g>${crack}</g>`;

	// cadeados "abrindo": um brilho sobre cada coluna ao ser quebrada é o scanner
	const scanX0 = GX - 3;
	const scanDX = (cols - 1) * STEP;
	css += `@keyframes scan{0%,${pct(S0 - 0.01)}{opacity:0;transform:translateX(0)}${pct(S0)}{opacity:1;transform:translateX(0)}${pct(S1)}{opacity:1;transform:translateX(${scanDX}px)}${pct(S1 + 0.3)},100%{opacity:0;transform:translateX(${scanDX}px)}}
.scan{opacity:0;animation:scan ${T}s linear infinite}\n`;
	body += `<g class="scan"><rect x="${scanX0}" y="${GY - 6}" width="${CELL + 6}" height="${gridH + 12}" rx="3" fill="${C.cyan}" fill-opacity=".18"/>
<rect x="${scanX0 + (CELL + 6) / 2 - 1}" y="${GY - 9}" width="2" height="${gridH + 18}" fill="${C.cyan}"/>
<rect x="${scanX0 - 2}" y="${GY - 12}" width="${CELL + 10}" height="3" rx="1.5" fill="${C.cyan}"/></g>`;

	// moldura verde piscando no final
	css += `@keyframes win{0%,${pct(16.4)}{opacity:0}${pct(16.5)}{opacity:1}${pct(17)}{opacity:.25}${pct(17.5)}{opacity:1}${pct(18)}{opacity:.25}${pct(18.5)},${pct(OFF)}{opacity:1}${pct(OFF + 0.6)},100%{opacity:0}}
.win{opacity:0;animation:win ${T}s linear infinite}\n`;
	body += `<rect class="win" x="${GX - 8}" y="${GY - 8}" width="${cols * STEP - (STEP - CELL) + 16}" height="${gridH + 16}" rx="6" fill="none" stroke="${C.green}" stroke-width="1.5"/>`;

	// ---------- linha de comando no topo do grid (digitando)
	const cmd = `./crack.sh --target github.com/${user} --wordlist rockyou.txt`;
	const cmdY = GY - 24;
	const promptW = 172;
	const cmdX = GX - 8 + promptW;
	body += `<text x="${GX - 8}" y="${cmdY}" class="t"><tspan fill="${C.green}">victor</tspan><tspan fill="${C.dim}">@</tspan><tspan fill="${C.blue}">victorzsec</tspan><tspan fill="${C.dim}">:~$</tspan></text>`;
	body += `<text x="${cmdX}" y="${cmdY}" class="t" fill="${C.fg}">${esc(cmd)}</text>`;
	const cmdChars = cmd.length + 1;
	const coverX = cmdX - 2;
	css += `@keyframes type{0%,${pct(0.4)}{transform:translateX(0);animation-timing-function:steps(${cmdChars})}${pct(2.4)},100%{transform:translateX(${cmdChars * 7.8 + 4}px)}}
.type{animation:type ${T}s linear infinite}\n`;
	body += `<rect class="type" x="${coverX}" y="${cmdY - 13}" width="${W}" height="18" fill="${C.bg}"/>`;

	// ---------- sprite do hacker (pixel art)
	const sprite = [
		'......HHHHHHHH......',
		'....HHHHHHHHHHHH....',
		'...HHHHHHHHHHHHHH...',
		'..HHHHFFFFFFFFHHHH..',
		'..HHHFFFFFFFFFFHHH..',
		'..HHHFFEEFFEEFFHHH..',
		'..HHHFFFFFFFFFFHHH..',
		'..HHHHFFFFFFFFHHHH..',
		'.HHHHHHFFFFFFHHHHHH.',
		'HHHHHHHHHHHHHHHHHHHH',
		'HHHLLLLLLLLLLLLLLHHH',
		'HHHLLLLLLLLLLLLLLHHH',
		'HHHLLLLLLGGLLLLLLHHH',
		'HHHLLLLLGLLGLLLLLHHH',
		'HHHLLLLLLGGLLLLLLHHH',
		'HHHLLLLLLLLLLLLLLHHH',
		'KKKKKKKKKKKKKKKKKKKK',
	];
	const PX = 5;
	const SX = GX - 6;
	const SY = TY + 20;
	const pal = { H: '#2f3549', F: '#0d0e14', E: C.green, L: '#3b4261', G: C.green, K: '#565f89' };
	let spr = '';
	sprite.forEach((row, y) => {
		[...row].forEach((ch, x) => {
			if (pal[ch]) spr += `<rect x="${SX + x * PX}" y="${SY + y * PX}" width="${PX}" height="${PX}" fill="${pal[ch]}"/>`;
		});
	});
	// brilho da tela no rosto + mãos digitando
	const hand = (x, cls) =>
		`<rect class="${cls}" x="${SX + x * PX}" y="${SY + 9 * PX}" width="${PX * 2}" height="${PX + 1}" fill="#a08672"/>`;
	css += `@keyframes ha{0%,49%{transform:translateY(0)}50%,100%{transform:translateY(-3px)}}
@keyframes hb{0%,49%{transform:translateY(-3px)}50%,100%{transform:translateY(0)}}
.ha{animation:ha .28s linear infinite}.hb{animation:hb .28s linear infinite}
@keyframes eye{0%,90%{opacity:1}92%,96%{opacity:.1}100%{opacity:1}}
.eye{animation:eye 3.1s linear infinite}\n`;
	body += `<g>${spr}${hand(4, 'ha')}${hand(14, 'hb')}
<rect class="eye" x="${SX + 7 * PX}" y="${SY + 5 * PX}" width="${PX * 2}" height="${PX}" fill="${C.green}"/>
<rect class="eye" x="${SX + 11 * PX}" y="${SY + 5 * PX}" width="${PX * 2}" height="${PX}" fill="${C.green}"/>
<ellipse cx="${SX + 10 * PX}" cy="${SY + 6 * PX}" rx="${PX * 7}" ry="${PX * 4}" fill="${C.cyan}" opacity=".07"/></g>`;

	// ---------- terminal de saída
	const LX = SX + 20 * PX + 30;
	const ly = (i) => TY + 26 + i * 20;
	body += `<line x1="${GX - 8}" y1="${TY}" x2="${W - GX + 8}" y2="${TY}" stroke="${C.border}" stroke-dasharray="3 4"/>`;

	show('l1', 2.6);
	body += `<text class="t l1" x="${LX}" y="${ly(0)}"><tspan fill="${C.blue}">[*]</tspan> <tspan fill="${C.fg}">wordlist carregada:</tspan> <tspan fill="${C.dim}">rockyou.txt (14.344.391 senhas)</tspan></text>`;
	show('l2', 3.0);
	body += `<text class="t l2" x="${LX}" y="${ly(1)}"><tspan fill="${C.blue}">[*]</tspan> <tspan fill="${C.fg}">${total.toLocaleString('pt-BR')} commits criptografados encontrados</tspan></text>`;

	// barra de progresso + tentativas
	show('l3', 3.2);
	const BW = 180;
	css += `@keyframes bar{0%,${pct(S0)}{transform:scaleX(0)}${pct(S1)},100%{transform:scaleX(1)}}
.bar{transform-box:fill-box;transform-origin:left;transform:scaleX(0);animation:bar ${T}s linear infinite}\n`;
	body += `<g class="l3"><text class="t" x="${LX}" y="${ly(2)}"><tspan fill="${C.yellow}">[~]</tspan> <tspan fill="${C.fg}">brute-force</tspan></text>
<rect x="${LX + 136}" y="${ly(2) - 10}" width="${BW}" height="11" rx="2" fill="none" stroke="${C.border}"/>
<rect class="bar" x="${LX + 138}" y="${ly(2) - 8}" width="${BW - 4}" height="7" rx="1" fill="${C.yellow}"/></g>`;

	// senhas tentadas (troca rápido durante a varredura)
	const guesses = ['admin123', 'P@ssw0rd', 'qwerty!9', 'dr4g0n_77', 'letmein!', 'h4ck3r_0x', 'iloveyou2', 'monkey#42', 'root:toor', 'tr0ub4dor', 'sunshine1', 'b4ckd00r'];
	const gd = 0.12;
	const gT = guesses.length * gd;
	css += `@keyframes gs{0%,${pct(S0 - 0.01)}{opacity:0}${pct(S0)},${pct(S1)}{opacity:1}${pct(S1 + 0.01)},100%{opacity:0}}
.gs{opacity:0;animation:gs ${T}s linear infinite}
@keyframes g{0%{opacity:1}${((1 / guesses.length) * 100).toFixed(2)}%,100%{opacity:0}}
.g{opacity:0;animation:g ${gT.toFixed(2)}s steps(1) infinite}\n`;
	body += `<g class="gs">${guesses
		.map(
			(g, i) =>
				`<text class="t g" style="animation-delay:${(i * gd).toFixed(2)}s" x="${LX + BW + 152}" y="${ly(2)}"><tspan fill="${C.dim}">tentando</tspan> <tspan fill="${C.red}">${esc(g)}</tspan></text>`,
		)
		.join('')}</g>`;
	css += `@keyframes ok{0%,${pct(S1 - 0.01)}{opacity:0}${pct(S1)},${pct(OFF)}{opacity:1}${pct(OFF + 0.6)},100%{opacity:0}}
.ok{opacity:0;animation:ok ${T}s linear infinite}\n`;
	body += `<text class="t ok" x="${LX + BW + 152}" y="${ly(2)}" fill="${C.green}">100%</text>`;

	show('l4', 16.3);
	body += `<text class="t l4" x="${LX}" y="${ly(3)}"><tspan fill="${C.green}">[+]</tspan> <tspan fill="${C.fg}">senha encontrada:</tspan> <tspan fill="${C.green}" font-weight="700">${esc(PASSWORD)}</tspan></text>`;

	css += `@keyframes ag{0%,${pct(16.9)}{opacity:0}${pct(17)},${pct(17.6)}{opacity:1}${pct(17.7)},${pct(18)}{opacity:0}${pct(18.1)},${pct(18.7)}{opacity:1}${pct(18.8)},${pct(19.1)}{opacity:0}${pct(19.2)},${pct(OFF)}{opacity:1}${pct(OFF + 0.6)},100%{opacity:0}}
.ag{opacity:0;animation:ag ${T}s linear infinite}\n`;
	body += `<g class="ag"><rect x="${LX - 6}" y="${ly(4) - 15}" width="186" height="22" rx="3" fill="${C.green}"/>
<text class="t" x="${LX + 87}" y="${ly(4)}" text-anchor="middle" fill="${C.bg}" font-weight="700" letter-spacing="2">ACCESS GRANTED</text></g>`;

	// cursor piscando (antes do ACCESS GRANTED fica no início da linha, depois vai pro fim)
	css += `@keyframes cur{0%,50%{opacity:1}51%,100%{opacity:0}}.cur{animation:cur 1s steps(1) infinite}
@keyframes cw1{0%,${pct(16.95)}{opacity:1}${pct(17)},100%{opacity:0}}.cw1{animation:cw1 ${T}s linear infinite}\n`;
	show('cw2', 17);
	const curY = (i) => ly(i) - 12;
	body += `<g class="cw1"><rect class="cur" x="${LX}" y="${curY(3)}" width="8" height="15" fill="${C.green}"/></g>`;
	body += `<g class="cw2"><rect class="cur" x="${LX + 196}" y="${curY(4)}" width="8" height="15" fill="${C.green}"/></g>`;

	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hacker quebrando a senha do gráfico de contribuições de ${esc(user)}">
<title>crack.sh — ${esc(user)}</title>
<style>
.t{font-family:'JetBrains Mono','Cascadia Code',Consolas,Menlo,'DejaVu Sans Mono',monospace;font-size:13px}
.dim{fill:${C.dim}}
${css}
</style>
${body}
</svg>`;
	return svg;
}

const data = demo ? demoWeeks() : await fetchWeeks(user);
const svg = build(data);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg);
console.log(`ok: ${out} (${(svg.length / 1024).toFixed(1)} KB, ${data.total} contribuições)`);
