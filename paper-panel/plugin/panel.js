/*
 * CleanOffice paper panel: the interface.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
/* global Asc, RULES, MLA, CHECKS, PAPER_EDITOR */
(function () {
	'use strict';
	const PREFIX = 'CLEANOFFICE_CITATION ';
	const LABELS = {
		authors: 'Authors', editors: 'Editors', title: 'Title', container: 'Published in', publisher: 'Publisher', year: 'Year', origYear: 'First published',
		edition: 'Edition', volume: 'Volume', issue: 'Number', pages: 'Pages', date: 'Date', url: 'Web address', accessed: 'Accessed on', director: 'Director',
		performers: 'Performers', role: 'Role of the person named first', creators: 'Created by', season: 'Season', episode: 'Episode', uploader: 'Uploaded by',
		handle: 'Handle', time: 'Time', short: 'Short title for citations'
	};
	const CONTAINER = { chapter: 'Title of the collection', article: 'Journal', web: 'Name of the website', tv: 'Series', dictionary: 'Dictionary' };
	const HINTS = { authors: 'Surname, First name; Surname, First name', editors: 'Surname, First name; Surname, First name', creators: 'Surname, First name', performers: 'Surname, First name; …', director: 'Surname, First name', date: '2024-07-29', accessed: '2024-07-29', pages: '145-185', title: 'Put *stars* around another work’s title' };
	const TITLE_FIELDS = [['title', 'Title of the paper', 'Put *stars* around a work’s title'], ['course', 'Course title'], ['term', 'Term', 'Winter Term 2026/27'], ['lecturer', 'Lecturer', 'Full name with titles'], ['name', 'Your name'], ['student', 'Student ID number'], ['street', 'Street'], ['city', 'Postal code and city'], ['email', 'University email address'], ['date', 'Place, date of submission']];

	const fresh = () => ({ version: 1, sources: [], fields: {}, paper: 'ba-paper', min: 0, max: 0, variety: 'en-GB', german: false, grouped: false, ibid: true });
	let state = fresh(), info = null, tab = 'paper', view = null, cited = [], busy = Promise.resolve(), lastRead = 0;
	const $ = id => document.getElementById(id);
	const main = $('main');

	// ---- small helpers ------------------------------------------------------------------------
	function h(tag, props) {
		const e = document.createElement(tag);
		Object.keys(props || {}).forEach(function (k) {
			if (k === 'on') Object.keys(props.on).forEach(n => e.addEventListener(n, props.on[n]));
			else if (k in e && k !== 'list') e[k] = props[k]; else e.setAttribute(k, props[k]);
		});
		for (let i = 2; i < arguments.length; i++) [].concat(arguments[i]).forEach(c => { if (c || c === 0) e.append(c); });
		return e;
	}
	const rich = parts => parts.map(p => (p[1] ? h('i', {}, p[0]) : document.createTextNode(p[0])));
	const button = (label, click, cls) => h('button', { type: 'button', className: cls || '', on: { click: click } }, label);
	const number = n => Number(n || 0).toLocaleString('en');
	let timer;
	function say(text, warn) {
		$('status').textContent = text; $('status').className = warn ? 'warn' : '';
		clearTimeout(timer);
		if (text) timer = setTimeout(() => say(''), warn ? 9000 : 5000);
	}

	// ---- talking to the document ----------------------------------------------------------------
	/** Runs one command from editor.js. The library is sent along as text because the editor evaluates it. */
	function command(name, args, changes) {
		return new Promise(function (done, fail) {
			Asc.scope = args || {};
			const code = { toString: () => 'function(){ try { var lib = (' + PAPER_EDITOR.toString() + ')(); return JSON.stringify({ ok: lib["' + name + '"](Asc.scope) }); } catch (e) { return JSON.stringify({ error: String(e && e.message || e) }); } }' };
			Asc.plugin.callCommand(code, false, changes !== false, function (r) {
				let x = null;
				try { x = JSON.parse(r); } catch (e) { x = { error: 'The editor did not answer.' }; }
				if (x.error) fail(new Error(x.error)); else done(x.ok);
			});
		});
	}
	const method = (name, args) => new Promise(done => Asc.plugin.executeMethod(name, args || [], done));
	/** One thing at a time: a second click waits for the first */
	function queue(job) {
		const run = busy.then(job);
		busy = run.catch(function (e) { say('That did not work: ' + e.message, true); });
		return busy;
	}
	const base = () => ({ rules: RULES, variety: state.variety, german: state.german, fields: state.fields, state: state });

	async function citationsInText() {
		const all = (await method('GetAllAddinFields')) || [];
		return all.filter(f => f && String(f.Value).trim().indexOf(PREFIX) === 0).map(function (f) {
			let c = {};
			try { c = JSON.parse(String(f.Value).trim().slice(PREFIX.length)); } catch (e) { /* damaged field */ }
			return { field: f, c: c };
		});
	}
	const plainText = parts => parts.map(p => p[0]).join('');
	function italics(parts) {
		const out = []; let at = 0;
		parts.forEach(p => { if (p[1]) out.push([at, at + p[0].length]); at += p[0].length; });
		return out;
	}
	/** Brings every citation and the bibliography up to date and stores the sources in the document */
	async function refresh() {
		const list = await citationsInText();
		const texts = MLA.citations(list.map(x => x.c), state.sources, state.ibid);
		const changed = list.map((x, i) => ({ FieldId: x.field.FieldId, Value: x.field.Value, Content: plainText(texts[i]) })).filter((f, i) => f.Content !== list[i].field.Content);
		if (changed.length) await method('UpdateAddinFields', [changed]);
		cited = state.sources.filter(s => list.some(x => x.c.source === s.id)).map(s => s.id);
		await command('references', Object.assign(base(), {
			cites: texts.map(t => ({ text: plainText(t), italics: italics(t) })),
			groups: MLA.bibliography(state.sources.filter(s => cited.indexOf(s.id) >= 0), state.grouped).filter(g => g.entries.length)
		}));
	}
	const save = () => command('save', { state: state }, false);
	async function read(force) {
		if (!force && Date.now() - lastRead < 1500) return;
		info = await command('read', {}, false);
		lastRead = Date.now();
		state = Object.assign(fresh(), info.state || {});
		if (!info.state) state.fields = remembered();
		const list = await citationsInText();
		cited = state.sources.filter(s => list.some(x => x.c.source === s.id)).map(s => s.id);
	}
	// Name, address and the like are the same for every paper, so a new document starts with them
	const OWN = ['name', 'student', 'street', 'city', 'email'];
	function remembered() { try { return JSON.parse(localStorage.getItem('cleanoffice-paper')) || {}; } catch (e) { return {}; } }
	function remember() { const o = {}; OWN.forEach(k => { if (state.fields[k]) o[k] = state.fields[k]; }); try { localStorage.setItem('cleanoffice-paper', JSON.stringify(o)); } catch (e) { /* no storage */ } }

	// ---- form pieces ------------------------------------------------------------------------------
	function input(label, value, change, opt) {
		opt = opt || {};
		return h('label', {}, h('span', {}, label), h('input', { type: opt.type || 'text', value: value || '', placeholder: opt.hint || '', on: { input: e => change(e.target.value) } }));
	}
	function select(label, value, options, change) {
		return h('label', {}, h('span', {}, label), h('select', { on: { change: e => change(e.target.value) } }, options.map(o => h('option', { value: o[0], selected: o[0] === value }, o[1]))));
	}
	function tick(label, value, change) {
		return h('label', { className: 'tick' }, h('input', { type: 'checkbox', checked: !!value, on: { change: e => change(e.target.checked) } }), h('span', {}, label));
	}
	const target = () => {
		const p = RULES.papers[state.paper] || RULES.papers['ba-paper'];
		return state.paper === 'custom' ? { min: +state.min || 0, max: +state.max || 0 } : p;
	};

	// ---- Paper ----------------------------------------------------------------------------------
	const VIEWS = {};
	VIEWS.paper = function () {
		const out = [h('p', { className: 'soft' }, 'Follows the ' + RULES.name + ' guideline, ' + RULES.updated + '.')];
		out.push(select('Kind of paper', state.paper, Object.keys(RULES.papers).map(k => [k, RULES.papers[k].name]), v => { state.paper = v; queue(save); draw(); }));
		if (state.paper === 'custom') out.push(range());
		out.push(select('English', state.variety, [['en-GB', 'British'], ['en-US', 'American']], v => { state.variety = v; }));
		out.push(h('h2', {}, 'Title page'));
		TITLE_FIELDS.forEach(f => out.push(input(f[1], state.fields[f[0]], v => { state.fields[f[0]] = v; }, { hint: f[2] })));
		out.push(tick('“Hausarbeit für” instead of “Term Paper for”', state.german, v => { state.german = v; }));
		const ready = info && info.hasFront;
		out.push(h('div', { className: 'row' }, button(ready ? 'Update title page' : info && !info.empty ? 'Add front pages and format' : 'Set up the paper', setup, 'primary'), ready || (info && !info.empty) ? button('Apply format only', format) : ''));
		out.push(h('p', { className: 'soft' }, ready ? 'Updates the title page and the declaration. Your text stays as it is.' : info && !info.empty ? 'Puts the title page, declaration and contents in front of your text and gives the text the required format.' : 'Creates the title page, declaration, contents, chapters and bibliography.'));
		out.push(h('h2', {}, 'Format'));
		const r = RULES;
		out.push(h('dl', {}, [['Margins', 'left 4 cm, others 2 cm'], ['Text', r.text.font + ' ' + r.text.size + ' pt, 1.5 lines, justified'], ['Paragraphs', 'first line indented ' + r.text.firstLine + ' cm, except after headings and long quotations'], ['Long quotations', 'indented 1.5 cm, 10 pt, single lines'], ['Page numbers', 'top right, from 1 on the first page of the introduction'], ['Bibliography', 'sorted, hanging indent ' + r.bibliography.hanging + ' cm']].reduce((a, x) => a.concat(h('dt', {}, x[0]), h('dd', {}, x[1])), [])));
		if (ready) out.push(button('Update contents', () => queue(async () => { await command('updateContents'); say('Contents updated.'); })));
		return out;
	};
	function range() {
		return h('div', { className: 'pair' }, input('At least (characters)', state.min || '', v => { state.min = +v; }, { type: 'number' }), input('At most (characters)', state.max || '', v => { state.max = +v; }, { type: 'number' }));
	}
	function setup() {
		remember();
		queue(async function () {
			await command(info && info.hasFront ? 'front' : 'setup', base());
			if (cited.length) await refresh();
			await read(true); draw();
			say('Done.' + (cited.length ? '' : ' Ctrl+Z takes it back.'));
		});
	}
	function format() {
		queue(async function () {
			await command('format', Object.assign({ keepFront: true }, base()));
			if (cited.length) await refresh();
			await read(true); draw();
			say('Format applied. Italics and bold are kept.');
		});
	}

	// ---- Sources --------------------------------------------------------------------------------
	const gaps = s => MLA.missing(s).map(f => (f === 'container' ? CONTAINER[s.type] : LABELS[f]).toLowerCase());
	VIEWS.sources = function () {
		const out = [h('div', { className: 'row' }, button('Add source', () => open({ kind: 'edit', source: { id: newId(), type: 'book' }, isNew: true }), 'primary'), button('Import', () => file.click()))];
		const file = h('input', { type: 'file', accept: '.bib,.ris,.txt', hidden: true, on: { change: e => importFile(e.target) } });
		out.push(file);
		if (!state.sources.length) {
			out.push(h('p', {}, 'No sources yet. Add one, or import a .bib or .ris file from Zotero, Citavi or a library catalogue.'));
		} else {
			const none = state.sources.filter(s => cited.indexOf(s.id) < 0);
			const group = (heading, list) => {
				if (!list.length) return;
				if (heading) out.push(h('h2', {}, heading));
				MLA.bibliography(list, state.grouped).forEach(function (g) {
					if (g.heading && list !== none) out.push(h('p', { className: 'soft' }, g.heading));
					out.push(h('ul', { className: 'list' }, g.entries.map(function (e) {
						const s = state.sources.find(x => x.id === e.id), miss = gaps(s);
						return h('li', { className: 'source' }, rich(e.parts), h('div', { className: 'row' }, button('Cite', () => open({ kind: 'cite', source: s.id }), 'quiet'), button('Edit', () => open({ kind: 'edit', source: Object.assign({}, s) }), 'quiet'), miss.length ? h('span', { className: 'tag warn' }, 'Missing: ' + miss.join(', ')) : ''));
					})));
				});
			};
			group(none.length ? 'In the bibliography' : '', state.sources.filter(s => cited.indexOf(s.id) >= 0));
			group('Not cited yet', none);
		}
		out.push(h('h2', {}, 'Bibliography'));
		out.push(h('p', { className: 'soft' }, 'Sorted by surname, then by title. Only sources you cite are listed.'));
		out.push(tick('Split into primary literature, secondary literature and online sources', state.grouped, v => { state.grouped = v; queue(refresh).then(draw); }));
		out.push(tick('Write ibid. when the same source follows directly', state.ibid, v => { state.ibid = v; queue(refresh); }));
		return out;
	};
	let counter = 0;
	const newId = () => 's' + Date.now().toString(36) + (counter++).toString(36);
	const join = v => (Array.isArray(v) ? v.map(n => (n.given ? n.family + ', ' + n.given : n.family)).join('; ') : v || '');
	function importFile(el) {
		const f = el.files[0]; el.value = '';
		if (!f) return;
		f.text().then(t => queue(async function () {
			const key = s => (join(s.authors) + '|' + s.title + '|' + (s.year || '')).toLowerCase(), have = state.sources.map(key);
			const all = MLA.parseImport(t).filter(s => s.title);
			if (!all.length) { say('No sources found in ' + f.name + '.', true); return; }
			const add = all.filter(s => have.indexOf(key(s)) < 0);
			add.forEach(function (s) {
				['authors', 'editors'].forEach(k => { if (s[k]) s[k] = join(s[k]); });
				s.id = newId(); state.sources.push(s);
			});
			await save(); draw();
			say(add.length + ' imported' + (all.length > add.length ? ', ' + (all.length - add.length) + ' already there' : '') + '.');
		}));
	}
	VIEWS.edit = function () {
		const s = view.source, type = MLA.TYPES[s.type], out = [button('‹ Sources', () => open(null), 'quiet')];
		const preview = h('div', { className: 'preview' });
		const show = () => { preview.replaceChildren.apply(preview, s.title ? rich(MLA.entry(s)) : ['The finished entry appears here.']); };
		out.push(select('Kind', s.type, Object.keys(MLA.TYPES).map(k => [k, MLA.TYPES[k].name]), v => { s.type = v; draw(); }));
		type.fields.forEach(function (f) {
			out.push(input(f === 'container' ? CONTAINER[s.type] : f === 'title' && s.type === 'post' ? 'Text of the post' : f === 'title' && s.type === 'dictionary' ? 'Word' : LABELS[f], join(s[f]), v => { s[f] = v; show(); }, { hint: HINTS[f] }));
		});
		out.push(input(LABELS.short, s.short, v => { s.short = v; }, { hint: s.title ? MLA.shortTitle(s) : '' }));
		out.push(select('Category', MLA.groupOf(s), [['primary', 'Primary literature'], ['secondary', 'Secondary literature'], ['online', 'Online source']], v => { s.group = v; }));
		show();
		out.push(preview, h('div', { className: 'row' }, button('Save', function () {
			if (!String(s.title || '').trim()) { say('A source needs a title.', true); return; }
			const at = state.sources.findIndex(x => x.id === s.id);
			if (at < 0) state.sources.push(s); else state.sources[at] = s;
			queue(refresh).then(() => { say('Saved.'); if (view && view.then) open(Object.assign(view.then, { source: s.id })); else open(null); });
		}, 'primary'), button('Cancel', () => open(null)), h('span', { className: 'grow' }), view.isNew ? '' : button('Remove', function () {
			if (cited.indexOf(s.id) >= 0) { say('This source is still cited. Delete its citations in the text first.', true); return; }
			state.sources = state.sources.filter(x => x.id !== s.id);
			queue(save).then(() => { say('Removed.'); open(null); });
		}, 'quiet')));
		return out;
	};
	VIEWS.cite = function () {
		const out = [button('‹ Sources', () => open(null), 'quiet')];
		if (!state.sources.length) {
			out.push(h('p', {}, 'Add your first source, then cite it.'), button('Add source', () => open({ kind: 'edit', source: { id: newId(), type: 'book' }, isNew: true, then: { kind: 'cite' } }), 'primary'));
			return out;
		}
		const sorted = state.sources.slice().sort(MLA.compare);
		if (!sorted.some(s => s.id === view.source)) view.source = sorted[0].id;
		const c = view.c = view.c || {}; c.source = view.source;
		const preview = h('div', { className: 'preview' });
		const show = function () {
			preview.replaceChildren.apply(preview, rich(MLA.citations(cited.map(id => ({ source: id })).concat([{}, c]), state.sources, false).pop()));
		};
		out.push(select('Source', c.source, sorted.map(s => [s.id, (join(s.authors || s.editors || s.handle).split(';')[0].split(',')[0] || '') + ((s.authors || s.editors || s.handle) ? ', ' : '') + String(s.title).replace(/\*/g, '')]), v => { c.source = view.source = v; show(); }));
		const pages = input('Pages or time', c.pages, v => { c.pages = v; show(); }, { hint: '247 or 01:30:00-01:30:03' });
		out.push(pages);
		out.push(tick('Author is already named in my sentence', c.noName, v => { c.noName = v; show(); }));
		out.push(select('Emphasis', (c.note || '') + (c.noteBrackets ? '|' : ''), [['', 'None']].concat(RULES.emphasisAdded.map(x => [x, 'Mine: ' + x]), RULES.emphasisOriginal.map(x => [x + '|', 'In the original: ' + x])), v => { c.note = v.replace('|', ''); c.noteBrackets = v.slice(-1) === '|'; show(); }));
		out.push(input('Quoted there from another work', c.quotedWork, v => { c.quotedWork = v; show(); }, { hint: 'Title of the work first quoted' }));
		show();
		out.push(preview, button('Insert at the cursor', function () {
			queue(async function () {
				const text = plainText(MLA.citations([c], state.sources, false)[0]);
				// Emphasis phrases have to stay the same throughout the paper
				const other = c.note && (await citationsInText()).map(x => x.c).find(x => x.note && !!x.noteBrackets === !!c.noteBrackets && x.note !== c.note);
				await method('AddAddinField', [{ Value: PREFIX + JSON.stringify(c), Content: text }]);
				await refresh();
				await method('MoveCursorOutsideField', [false]);
				say(other ? 'Inserted. Elsewhere you write “' + other.note + '”. The guideline asks for one phrase throughout.' : 'Citation inserted, bibliography updated.', !!other);
				view = null; tab = 'sources'; draw();
				await method('FocusEditor');
			});
		}, 'primary'));
		setTimeout(() => pages.querySelector('input').focus(), 0);
		return out;
	};

	// ---- Length ---------------------------------------------------------------------------------
	VIEWS.length = function () {
		if (!info) return [h('p', {}, 'Counting…')];
		const L = CHECKS.length(info.blocks, info.notes), t = target(), out = [];
		out.push(h('div', { className: 'big' }, number(L.chars)), h('p', { className: 'soft' }, 'characters with spaces and footnotes, from the introduction to the conclusion'));
		if (t.max) {
			const top = Math.max(t.max * 1.1, L.chars * 1.05), at = n => (100 * n / top).toFixed(1) + '%';
			const bar = h('div', { className: 'bar' }), scale = h('div', { className: 'scale' });
			const fill = h('i'), a = h('b'), b = h('b'), x = h('span', {}, number(t.min)), y = h('span', {}, number(t.max));
			fill.style.width = at(L.chars); a.style.left = x.style.left = at(t.min); b.style.left = y.style.left = at(t.max);
			bar.append(fill, a, b); scale.append(x, y);
			out.push(bar, scale, h('p', {}, L.chars < t.min ? number(t.min - L.chars) + ' characters to go until the minimum.' : L.chars > t.max ? number(L.chars - t.max) + ' characters too many.' : 'Within the range. Room for ' + number(t.max - L.chars) + ' more.'));
		}
		out.push(select('Kind of paper', state.paper, Object.keys(RULES.papers).map(k => [k, RULES.papers[k].name]), v => { state.paper = v; queue(save); draw(); }));
		if (state.paper === 'custom') out.push(range(), button('Use this range', () => { queue(save); draw(); }));
		else out.push(h('p', { className: 'soft' }, RULES.papers[state.paper].pages + '. The characters are what counts. Ask your lecturer for the exact length.'));
		out.push(h('dl', {}, [['Words', number(L.words)], ['Pages', number(L.pages)], ['Characters per page', L.pages ? number(Math.round(L.chars / L.pages)) : '0'], ['In footnotes', number(L.noteChars) + ' characters, ' + number(L.noteWords) + ' words']].reduce((a, x) => a.concat(h('dt', {}, x[0]), h('dd', {}, x[1])), [])));
		if (L.chapters.length) out.push(h('table', {}, h('thead', {}, h('tr', {}, ['Chapter', 'Pages', 'Characters'].map(x => h('th', {}, x)))), h('tbody', {}, L.chapters.map(c => h('tr', {}, h('td', {}, c.name), h('td', {}, String(c.endPage - c.page + 1)), h('td', {}, number(c.chars)))))));
		return out;
	};

	// ---- Check ----------------------------------------------------------------------------------
	VIEWS.check = function () {
		if (!info) return [h('p', {}, 'Reading the paper…')];
		const name = s => (join(s.authors || s.editors).split(';')[0].split(',')[0] || '') + ((s.authors || s.editors) ? ', ' : '') + String(s.title).replace(/\*/g, '');
		const t = target(), p = RULES.papers[state.paper];
		const list = CHECKS.run(info.blocks, info.notes, {
			variety: state.variety, sources: state.sources.filter(s => cited.indexOf(s.id) < 0).map(name), citedCount: cited.length,
			missing: state.sources.filter(s => gaps(s).length).map(s => name(s) + ': ' + gaps(s).join(', ')), minSources: p.sources
		});
		const L = CHECKS.length(info.blocks, info.notes);
		if (t.max && L.chars < t.min) list.push({ title: 'Below the minimum length', why: number(t.min - L.chars) + ' characters to go.', places: [{ text: number(L.chars) + ' of ' + number(t.min) }] });
		if (t.max && L.chars > t.max) list.push({ title: 'Over the maximum length', why: number(L.chars - t.max) + ' characters too many.', places: [{ text: number(L.chars) + ' of ' + number(t.max) }] });
		const out = [h('div', { className: 'row' }, h('span', { className: 'grow' }, list.length ? list.length + (list.length === 1 ? ' point' : ' points') + ' to look at' : 'Nothing found. Well done.'), button('Check again', () => queue(() => read(true)).then(draw)))];
		list.forEach(function (c) {
			out.push(h('details', {}, h('summary', {}, c.title, h('span', { className: 'tag' }, String(c.places.length))), h('p', { className: 'soft' }, c.why), h('ul', {}, c.places.slice(0, 50).map(function (x, k) {
				const where = typeof x.i === 'number' || x.find;
				const nth = c.places.slice(0, k).filter(y => y.i === x.i && y.find === x.find).length;
				return h('li', {}, h('button', { type: 'button', disabled: !where, on: { click: () => queue(async () => { if (!await command('go', { i: x.i, find: x.find, nth: nth }, false)) say('The text has changed since. Press Check again.', true); }) } }, x.text));
			}))));
		});
		out.push(h('p', { className: 'soft' }, 'Not everything can be checked here: argument, style and the choice of sources remain yours.'));
		return out;
	};

	// ---- frame ----------------------------------------------------------------------------------
	function open(v) { view = v; if (v) tab = 'sources'; draw(); main.scrollTop = 0; }
	function draw() {
		document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'));
		main.replaceChildren.apply(main, VIEWS[view ? view.kind : tab]().filter(Boolean));
	}
	document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', function () {
		tab = b.dataset.tab; view = null; draw();
		if (tab !== 'paper') queue(() => read(true)).then(draw);
	}));
	$('cite').addEventListener('click', () => open({ kind: 'cite' }));
	$('note').addEventListener('click', () => queue(() => command('footnote')));
	$('quote').addEventListener('click', () => queue(async function () {
		const r = await command('quote', base());
		say(r.error || (r.undone ? 'Back to normal text.' : 'Set as a long quotation.'), !!r.error);
	}));
	// Figures follow the text whenever the pointer comes back to the panel
	document.addEventListener('mouseenter', () => { if (!view && (tab === 'length' || tab === 'check')) queue(() => read()).then(draw); });

	Asc.plugin.init = function () { queue(() => read(true)).then(draw); };
	Asc.plugin.button = function () { this.executeCommand('close', ''); };
	const base0 = Asc.plugin.onThemeChangedBase;
	Asc.plugin.onThemeChanged = function (theme) {
		if (Asc.plugin.onThemeChangedBase || base0) (Asc.plugin.onThemeChangedBase || base0)(theme);
		document.body.classList.toggle('dark', /dark|night/i.test((theme && (theme.type || theme.Type)) || ''));
	};
	draw();
})();
