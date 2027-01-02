// Renders the PNG files out of the SVG files: node render.js
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
	const b = await chromium.launch(); const p = await b.newPage();
	const shot = async (svg, w, h, out) => {
		await p.setViewportSize({ width: w, height: h });
		await p.setContent('<style>*{margin:0}svg{display:block;width:' + w + 'px;height:' + h + 'px}</style>' + fs.readFileSync(path.join(__dirname, svg), 'utf8'));
		await p.screenshot({ path: path.join(__dirname, 'png', out), omitBackground: true });
	};
	fs.mkdirSync(path.join(__dirname, 'png'), { recursive: true });
	for (const s of [16, 24, 32, 48, 64, 128, 256]) await shot('icon.svg', s, s, 'icon-' + s + '.png');
	for (const [w, h] of [[85, 20], [106, 25], [128, 30], [149, 35]]) for (const on of ['light', 'dark']) await shot('logo-on-' + on + '.svg', w, h, 'logo-on-' + on + '-' + w + '.png');
	await b.close();
})();
