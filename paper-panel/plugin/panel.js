/*
 * CleanOffice paper panel: the interface.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
/* global Asc, RULES, MLA, QUOTES, CHECKS, PAPER_EDITOR */
(function () {
	'use strict';
	const PREFIX = 'CLEANOFFICE_CITATION ';
	const LABELS = {
		authors: 'Authors', editors: 'Editors', title: 'Title', container: 'Published in', publisher: 'Publisher', year: 'Year', origYear: 'First published',
		edition: 'Edition', volume: 'Volume', issue: 'Number', pages: 'Pages', date: 'Date', url: 'Web address', accessed: 'Accessed on', director: 'Director',
		performers: 'Performers', role: 'Role of the person named first', creators: 'Created by', season: 'Season', episode: 'Episode', uploader: 'Uploaded by',
		handle: 'Handle', time: 'Time', short: 'Short title for citations', custom: 'Citation word for word'
	};
	const CONTAINER = { chapter: 'Title of the collection', article: 'Journal', web: 'Name of the website', tv: 'Series', dictionary: 'Dictionary' };
	const HINTS = { authors: 'Surname, First name; Surname, First name', editors: 'Surname, First name; Surname, First name', creators: 'Surname, First name', performers: 'Surname, First name; …', director: 'Surname, First name', date: '2024-07-29', accessed: '2024-07-29', pages: '145-185', title: 'Put *stars* around another work’s title' };
	const TITLE_FIELDS = [['title', 'Title of the paper', 'Put *stars* around a work’s title'], ['course', 'Course title'], ['term', 'Term', 'Winter Term 2026/27'], ['lecturer', 'Lecturer', 'Full name with titles'], ['name', 'Your name'], ['student', 'Student ID number'], ['street', 'Street'], ['city', 'Postal code and city'], ['email', 'University email address'], ['date', 'Place, date of submission']];

	const fresh = () => ({ version: 1, sources: [], fields: {}, paper: 'ba-paper', min: 0, max: 0, variety: 'en-GB', german: false, grouped: false, ibid: true, cf: false, quotes: [], imported: {}, removed: [] });
	let state = fresh(), info = null, tab = 'paper', view = null, cited = [], cites = [], busy = Promise.resolve(), lastRead = 0;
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
		const run = busy.then(() => job());
		busy = run.catch(function (e) { say('That did not work: ' + e.message, true); });
		return busy;
	}
	const base = () => ({ rules: RULES, variety: state.variety, german: state.german, fields: state.fields, state: state });

	async function citationsInText() {
		const all = (await method('GetAllAddinFields')) || [];
		return all.filter(ours).map(f => ({ field: f, c: citationOf(f) }));
	}
	const ours = f => !!f && String(f.Value).trim().indexOf(PREFIX) === 0;
	function citationOf(f) { try { return JSON.parse(String(f.Value).trim().slice(PREFIX.length)); } catch (e) { return {}; } }
	function remind() {
		cited = state.sources.filter(s => cites.some(x => x.c.source === s.id)).map(s => s.id);
		const n = cites.filter(x => x.c.find !== undefined).length;
		$('open').hidden = !n; $('open').textContent = n === 1 ? '1 citation still to find' : n + ' citations still to find';
	}
	const plainText = parts => parts.map(p => p[0]).join('');
	function italics(parts) {
		const out = []; let at = 0;
		parts.forEach(p => { if (p[1]) out.push([at, at + p[0].length]); at += p[0].length; });
		return out;
	}
	/** Brings every citation and the bibliography up to date and stores the sources in the document */
	async function refresh(change) {
		const list = await citationsInText();
		// change: {id, c} gives one citation a new meaning
		list.forEach(function (x) { x.old = x.field.Value; if (change && x.field.FieldId === change.id) { x.c = change.c; x.field.Value = PREFIX + JSON.stringify(change.c); } });
		const texts = MLA.citations(list.map(x => x.c), state.sources, state.ibid);
		const changed = list.map((x, i) => ({ FieldId: x.field.FieldId, Value: x.field.Value, Content: plainText(texts[i]) })).filter((f, i) => f.Content !== list[i].field.Content || f.Value !== list[i].old);
		if (changed.length) await method('UpdateAddinFields', [changed]);
		list.forEach((x, i) => { x.field.Content = plainText(texts[i]); });
		cites = list; remind();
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
		cites = await citationsInText(); remind();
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
			if (cites.length) await refresh();
			await read(true); draw();
			say('Done.' + (cited.length ? '' : ' Ctrl+Z takes it back.'));
		});
	}
	function format() {
		queue(async function () {
			await command('format', Object.assign({ keepFront: true }, base()));
			if (cites.length) await refresh();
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
		if (s.custom) out.push(h('label', {}, h('span', {}, LABELS.custom), h('textarea', { rows: 3, value: s.custom, on: { input: e => { s.custom = e.target.value; show(); } } })));
		out.push(select('Category', MLA.groupOf(s), [['primary', 'Primary literature'], ['secondary', 'Secondary literature'], ['online', 'Online source']], v => { s.group = v; }));
		show();
		out.push(preview, h('div', { className: 'row' }, button('Save', function () {
			if (!String(s.title || '').trim()) { say('A source needs a title.', true); return; }
			const at = state.sources.findIndex(x => x.id === s.id);
			if (at < 0) state.sources.push(s); else state.sources[at] = s;
			queue(refresh).then(() => { say('Saved.'); if (view && view.then) open(Object.assign(view.then, { source: s.id })); else open(null); });
		}, 'primary'), button('Cancel', () => open(null)), h('span', { className: 'grow' }), view.isNew ? '' : button('Remove', function () {
			if (cited.indexOf(s.id) >= 0) { say('This source is still cited. Delete its citations in the text first.', true); return; }
			if (state.quotes.some(q => q.source === s.id)) { say('This source still has quotes. Remove them on the Quotes tab first.', true); return; }
			state.sources = state.sources.filter(x => x.id !== s.id);
			queue(save).then(() => { say('Removed.'); open(null); });
		}, 'quiet')));
		return out;
	};
	const nameOf = s => (join(s.authors || s.editors || s.handle).split(';')[0].split(',')[0] || '') + ((s.authors || s.editors || s.handle) ? ', ' : '') + String(s.title).replace(/\*/g, '');
	const chips = (list, value, click) => h('div', { className: 'chips' }, list.map(x => { const b = button(x[1], () => click(x[0])); b.setAttribute('aria-pressed', x[0] === value ? 'true' : 'false'); return b; }));
	const WHY = {
		first: 'Written in full: no citation stands before it.', other: 'Written in full: another source stands before it.', same: 'ibid.: same source and page as the citation before.',
		page: 'ibid. and page: same source as the citation before, another page.', full: 'Always written in full, as you chose.', named: 'Without ibid., because your sentence names the author.',
		quoted: 'Without ibid., because it is quoted from another work.', nopage: 'Written in full: it has no page, so ibid. would point to the page before.', find: 'Placeholder. It is never shortened, and the citation after it is written in full.', missing: 'Its source is no longer in the list.'
	};
	/** A new citation, or with view.id one that stands in the text */
	VIEWS.cite = function () {
		const editing = !!view.id, c = view.c = view.c || { cf: state.cf };
		const back = () => { const b = view.back; view = null; if (b) tab = b.tab; draw(); };
		const out = [button(editing || view.back ? '‹ Back' : '‹ Sources', editing || view.back ? back : () => open(null), 'quiet')];
		const touch = () => { view.touched = true; };
		if (editing) out.push(h('h2', {}, 'Citation in the text'));
		out.push(chips([[0, 'From a source'], [1, 'Placeholder']], c.find === undefined ? 0 : 1, function (v) { touch(); if (v) c.find = c.find || ''; else delete c.find; draw(); }));
		if (editing) {
			const at = cites.findIndex(x => x.field.FieldId === view.id), e = at < 0 ? null : MLA.explained(cites.map(x => x.c), state.sources, state.ibid)[at];
			if (e) out.push(h('p', { className: 'soft' }, WHY[e.why]));
		}
		const done = async function (value) {
			if (editing) await refresh({ id: view.id, c: value });
			else if (!await insert(value)) return;
			const b = view && view.back;
			await read(true);
			view = null; if (b) tab = b.tab; draw();
			if (editing) say('Citation changed.');
			else if (value.find !== undefined) say('Placeholder inserted. It waits under “still to find”.');
			else warnEmphasis(value);
			await method('FocusEditor');
		};
		const buttons = value => h('div', { className: 'row' }, button(editing ? 'Save' : 'Insert at the cursor', () => { const v = value(); if (v) queue(() => done(v)); }, 'primary'),
			editing ? button('Show in the text', () => method('SelectAddinField', [view.id])) : '', h('span', { className: 'grow' }), editing ? button('Remove', () => queue(() => remove(view.id)).then(back), 'quiet') : '');
		if (c.find !== undefined) {
			const box = input('What still has to be found?', c.find, v => { c.find = v; touch(); }, { hint: 'Muir on glaciers, around p. 40' });
			out.push(box, h('p', { className: 'soft' }, 'Shown in the text as (to find: …). Replace it later under “still to find”.'), buttons(() => ({ find: String(c.find).replace(/[()]/g, '').trim() })));
			setTimeout(() => box.querySelector('input').focus(), 0);
			return out;
		}
		if (!state.sources.length) {
			out.push(h('p', {}, 'Add your first source, then cite it.'), h('div', { className: 'row' }, button('Add source', () => open({ kind: 'edit', source: { id: newId(), type: 'book' }, isNew: true, then: { kind: 'cite' } }), 'primary'), button('Import quotes', pickQuotes)));
			return out;
		}
		const sorted = state.sources.slice().sort(MLA.compare);
		c.source = view.source || c.source;
		if (!sorted.some(s => s.id === c.source)) c.source = sorted[0].id;
		view.source = c.source;
		const preview = h('div', { className: 'preview' });
		const show = function () {
			preview.replaceChildren.apply(preview, rich(MLA.citations(cited.map(id => ({ source: id })).concat([{}, c]), state.sources, false).pop()));
		};
		out.push(select('Source', c.source, sorted.map(s => [s.id, nameOf(s)]), v => { c.source = view.source = v; delete c.quote; touch(); show(); }));
		const pages = input('Pages or time', c.pages, v => { c.pages = v; touch(); show(); }, { hint: '247 or 01:30:00-01:30:03' });
		out.push(pages);
		out.push(tick('Start with cf. (nothing is quoted)', c.cf, v => { c.cf = v; if (!editing) state.cf = v; touch(); show(); }));
		if (c.cf) out.push(h('p', { className: 'soft' }, 'The Bonn guideline leaves cf. out.'));
		out.push(tick('Author is already named in my sentence', c.noName, v => { c.noName = v; touch(); show(); }));
		out.push(tick('Always write in full, never ibid.', c.full, v => { c.full = v; touch(); }));
		out.push(select('Emphasis', (c.note || '') + (c.noteBrackets ? '|' : ''), [['', 'None']].concat(RULES.emphasisAdded.map(x => [x, 'Mine: ' + x]), RULES.emphasisOriginal.map(x => [x + '|', 'In the original: ' + x])), v => { c.note = v.replace('|', ''); c.noteBrackets = v.slice(-1) === '|'; touch(); show(); }));
		out.push(input('Quoted there from another work', c.quotedWork, v => { c.quotedWork = v; touch(); show(); }, { hint: 'Title of the work first quoted' }));
		show();
		out.push(preview, buttons(() => c));
		if (!editing) setTimeout(() => pages.querySelector('input').focus(), 0);
		return out;
	};
	/** Emphasis phrases have to stay the same throughout the paper */
	function warnEmphasis(c) {
		const other = c.note && cites.map(x => x.c).find(x => x.note && !!x.noteBrackets === !!c.noteBrackets && x.note !== c.note);
		say(other ? 'Inserted. Elsewhere you write “' + other.note + '”. The guideline asks for one phrase throughout.' : 'Citation inserted, bibliography updated.', !!other);
	}

	// ---- into the text ----------------------------------------------------------------------------
	/** Whatever is inserted must not land inside a citation: it would vanish when the citation is rewritten */
	async function stepOut() {
		const f = await method('GetCurrentAddinField');
		if (ours(f)) await method('MoveCursorOutsideField', [f.FieldId, false]);
	}
	/** The citation c at the cursor, after the quoted text if there is one. Returns whether it worked. */
	async function insert(c, text, block) {
		await stepOut();
		const r = await command(block ? 'blockQuote' : 'lead', Object.assign(base(), { text: text || '' }));
		if (r.error) { say(r.error, true); return false; }
		const f = await method('AddAddinField', [{ Value: PREFIX + JSON.stringify(c), Content: plainText(MLA.citations([c], state.sources, false)[0]) }]);
		if (f) await method('MoveCursorOutsideField', [f.FieldId, false]);
		if (r.space) await command('space');
		await refresh();
		return true;
	}
	async function remove(id) {
		await method('RemoveAddinField', [id]);
		await command('closeUp');
		await refresh(); await read(true);
		say('Citation removed.');
	}
	function insertQuote(q, text, opt) {
		queue(async function () {
			const c = { source: q.source, pages: opt.pages === undefined ? q.page : opt.pages, quote: q.id };
			if (!await insert(c, opt.block ? QUOTES.block(text) : QUOTES.inline(text), opt.block)) return;
			await read(true);
			view = null; tab = 'quotes'; draw();
			say(opt.block ? 'Inserted as a long quotation.' : 'Quotation and citation inserted.');
			await method('FocusEditor');
		});
	}
	/** Page of the paper for every citation, found by its text in reading order. 0 for footnotes. */
	function places() {
		if (!info) return cites.map(() => 0);
		const body = CHECKS.body(info.blocks), first = body.length ? body[0].page : 1;
		let b = 0, at = 0;
		return cites.map(function (x) {
			for (let k = b, from = at; k < info.blocks.length; k++, from = 0) {
				const i = info.blocks[k].text.indexOf(x.field.Content, from);
				if (i >= 0) { b = k; at = i + x.field.Content.length; return Math.max(1, info.blocks[k].page - first + 1); }
			}
			return 0;
		});
	}

	// ---- Quotes -----------------------------------------------------------------------------------
	let search = '', sort = 'source';
	const shut = {}, long = {};
	const quoteFile = h('input', { type: 'file', accept: '.quotes,.json,.bin,application/json,application/octet-stream', hidden: true, on: { change: e => importQuotes(e.target) } });
	document.body.append(quoteFile);
	const pickQuotes = () => quoteFile.click();
	function importQuotes(el) {
		const f = el.files[0]; el.value = '';
		if (f) f.text().then(t => queue(async function () {
			const r = QUOTES.merge(state, QUOTES.parse(t));
			if (r.sources || r.updated || cites.length) await refresh(); else await save();
			await read(true);
			if (!view || view.kind !== 'find') { view = null; tab = 'quotes'; }
			draw();
			say(r.added || r.updated ? [r.added && r.added + (r.added === 1 ? ' new quote' : ' new quotes'), r.updated && r.updated + ' updated', r.sources && r.sources + (r.sources === 1 ? ' new source' : ' new sources')].filter(Boolean).join(', ') + '.' : 'Nothing new in ' + f.name + '.');
		}));
	}
	function quoteItem(q, used) {
		const at = used[q.id], text = h('p', { className: 'quote' + (long[q.id] ? '' : ' short'), title: 'Show the whole quote', on: { click: () => { long[q.id] = !long[q.id]; text.classList.toggle('short'); } } }, '“' + q.text + '”');
		return h('li', {}, text,
			h('div', { className: 'meta' }, h('b', {}, q.page ? 'p. ' + MLA.pages(q.page) : 'no page'), q.category ? h('span', { className: 'tag' }, q.category) : '', h('span', {}, at ? at.map(n => (n ? 'Used on page ' + n : 'Used in a footnote')).filter((x, i, l) => l.indexOf(x) === i).join(', ') : 'Not used yet')),
			q.note ? h('p', { className: 'soft' }, q.note) : '',
			h('div', { className: 'row' }, button('Choose words', () => open({ kind: 'part', q: q, tab: 'quotes' }), 'quiet'), button('Insert whole', () => insertQuote(q, q.text, { block: QUOTES.isLong(q.text, RULES.quote.moreThanLines) }), 'quiet'),
				button('Cite only', () => open({ kind: 'cite', tab: 'quotes', back: { tab: 'quotes' }, c: { source: q.source, pages: q.page, cf: state.cf, quote: q.id } }), 'quiet'),
				h('span', { className: 'grow' }), h('button', { type: 'button', className: 'quiet', title: 'Remove this quote from the list', 'aria-label': 'Remove this quote from the list', on: { click: () => dropQuote(q) } }, '×')));
	}
	function dropQuote(q) {
		state.quotes = state.quotes.filter(x => x.id !== q.id); state.removed.push(q.id);
		queue(save).then(function () {
			draw(); say('Removed from the list. ');
			$('status').append(button('Undo', function () { state.removed = state.removed.filter(x => x !== q.id); state.quotes.push(q); queue(save).then(() => { draw(); say('The quote is back.'); }); }, 'quiet'));
		});
	}
	VIEWS.quotes = function () {
		const out = [h('div', { className: 'row' }, button('Import quotes', pickQuotes, state.quotes.length ? '' : 'primary'), cites.length ? button('Citations in the text · ' + cites.length, () => open({ kind: 'all', tab: 'quotes' })) : '')];
		if (!state.quotes.length) {
			out.push(h('p', {}, 'No quotes yet. In TrueScribe, export the notes of a PDF for CleanOffice, then import the .quotes file here.'));
			return out;
		}
		const list = h('div', {});
		const fill = function () {
			const used = {}, page = places();
			cites.forEach((x, i) => { if (x.c.quote) (used[x.c.quote] = used[x.c.quote] || []).push(page[i]); });
			let found = QUOTES.find(state.quotes, state.sources, search);
			if (sort === 'open') found = found.filter(q => !used[q.id]);
			const groups = [];
			if (sort === 'category') {
				const names = found.map(q => q.category).filter((x, i, l) => l.indexOf(x) === i).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b));
				names.forEach(n => groups.push(['c' + n, n || 'Without a category', '', found.filter(q => q.category === n)]));
			} else state.sources.slice().sort(MLA.compare).forEach(function (s) { const l = found.filter(q => q.source === s.id); if (l.length) groups.push([s.id, nameOf(s), s, l]); });
			list.replaceChildren.apply(list, groups.length ? groups.map(function (g) {
				const byPage = g[3].slice().sort((a, b) => (parseInt(a.page, 10) || 0) - (parseInt(b.page, 10) || 0) || a.pdfPage - b.pdfPage);
				return h('details', { open: !shut[g[0]] || !!search, on: { toggle: e => { if (!search) shut[g[0]] = !e.target.open; } } }, h('summary', {}, h('strong', {}, g[1]), h('span', { className: 'tag' }, String(g[3].length))),
					g[2] ? h('p', { className: 'soft source' }, rich(MLA.entry(g[2])), ' ', button('Edit', () => open({ kind: 'edit', source: Object.assign({}, g[2]) }), 'quiet')) : '',
					h('ul', { className: 'list' }, byPage.map(q => quoteItem(q, used))));
			}) : [h('p', {}, search ? 'Nothing found.' : 'Every quote is used in the text.')]);
		};
		out.push(h('label', {}, h('span', {}, 'Search'), h('input', { type: 'text', value: search, placeholder: 'Words, author, note or category', on: { input: e => { search = e.target.value; fill(); } } })));
		out.push(chips([['source', 'By source'], ['open', 'Not used'], ['category', 'By category']], sort, v => { sort = v; draw(); }), list);
		fill();
		return out;
	};
	/** Part of a quote: click the first and the last word, leave stretches out */
	VIEWS.part = function () {
		const q = view.q, w = QUOTES.words(q.text), v = view, s = state.sources.find(x => x.id === q.source);
		if (v.from === undefined) { v.from = 0; v.to = w.length - 1; v.gaps = []; v.mode = 'range'; v.start = -1; v.pages = q.page; v.block = false; }
		const chosen = () => QUOTES.pick(q.text, v.from, v.to, v.gaps);
		const box = h('div', { className: 'words' }), preview = h('div', { className: 'preview' }), hint = h('p', { className: 'soft' });
		const spans = w.map((t, i) => h('button', { type: 'button', on: { click: () => click(i) } }, t));
		spans.forEach(b => box.append(b, ' '));
		const click = function (i) {
			if (v.mode === 'gap') {
				if (v.start < 0 && v.gaps.some(g => i >= g[0] && i <= g[1])) v.gaps = v.gaps.filter(g => i < g[0] || i > g[1]);
				else if (v.start < 0) v.start = i;
				else { v.gaps.push([Math.min(v.start, i), Math.max(v.start, i)]); v.start = -1; }
			} else if (v.start < 0) { v.start = i; v.from = v.to = i; v.gaps = []; }
			else { v.from = Math.min(v.start, i); v.to = Math.max(v.start, i); v.start = -1; }
			show();
		};
		const show = function () {
			spans.forEach(function (b, i) {
				const inside = i >= v.from && i <= v.to, gone = v.gaps.some(g => i >= g[0] && i <= g[1]);
				b.className = i === v.start ? 'edge' : !inside ? '' : gone ? 'off' : 'on';
			});
			hint.textContent = v.mode === 'gap' ? (v.start < 0 ? 'Click the first word to leave out. Click a struck word to take it back.' : 'Now click the last word to leave out.') : v.start < 0 ? 'Click the first word you want.' : 'Now click the last word.';
			const t = chosen(), cite = MLA.citations([{ source: q.source, pages: v.pages }], state.sources, false)[0];
			preview.replaceChildren.apply(preview, t ? (v.block ? [QUOTES.block(t) + ' '] : ['… ' + QUOTES.inline(t) + ' ']).concat(rich(cite), v.block ? [] : [' …']) : ['Nothing is left of the quote.']);
		};
		const out = [button('‹ Quotes', () => { view = null; draw(); }, 'quiet'), s ? h('p', { className: 'soft' }, nameOf(s)) : '',
			chips([['range', 'Choose words'], ['gap', 'Leave words out'], ['whole', 'Whole']], v.mode, function (m) { v.start = -1; if (m === 'whole') { v.from = 0; v.to = w.length - 1; v.gaps = []; m = 'range'; } v.mode = m; draw(); }), hint, box,
			chips([[0, 'In my sentence'], [1, 'Long quotation']], v.block ? 1 : 0, b => { v.block = !!b; draw(); }),
			input('Page', v.pages, p => { v.pages = p; show(); }), preview,
			h('p', { className: 'soft' }, 'If the same source stands right before it, the citation becomes ibid. by itself.'),
			h('div', { className: 'row' }, button('Insert at the cursor', () => { const t = chosen(); if (t) insertQuote(q, t, { block: v.block, pages: v.pages }); }, 'primary'))];
		show();
		return out;
	};
	const goTo = id => queue(() => method('SelectAddinField', [id]));
	VIEWS.all = function () {
		const e = MLA.explained(cites.map(x => x.c), state.sources, state.ibid), page = places();
		return [button('‹ Quotes', () => { view = null; draw(); }, 'quiet'), h('h2', {}, 'Citations in the text'), cites.length ? h('ul', { className: 'list' }, cites.map((x, i) => h('li', {}, h('div', { className: 'quote' }, rich(e[i].parts)),
			h('div', { className: 'meta' }, h('b', {}, page[i] ? 'Page ' + page[i] : 'Footnote'), h('span', {}, WHY[e[i].why])),
			h('div', { className: 'row' }, button('Show', () => goTo(x.field.FieldId), 'quiet'), button('Change', () => open({ kind: 'cite', id: x.field.FieldId, c: Object.assign({}, x.c), tab: 'quotes', back: { tab: 'quotes' } }), 'quiet'))))) : h('p', {}, 'No citations yet.')];
	};
	VIEWS.find = function () {
		const open1 = cites.filter(x => x.c.find !== undefined), page = places();
		const use = (x, q) => queue(async function () { await refresh({ id: x.field.FieldId, c: { source: q.source, pages: q.page, quote: q.id } }); await read(true); draw(); say('Placeholder replaced.'); });
		return [button('‹ Quotes', () => { view = null; draw(); }, 'quiet'), h('h2', {}, 'Citations to find'), open1.length ? h('ul', { className: 'list' }, open1.map(function (x) {
			const n = page[cites.indexOf(x)], fit = QUOTES.matches(state.quotes, state.sources, x.c.find);
			return h('li', {}, h('strong', {}, x.c.find || 'Source'), h('div', { className: 'meta' }, n ? 'Page ' + n : 'Footnote'),
				fit.map(q => h('div', { className: 'meta' }, h('span', { className: 'quote short' }, '“' + q.text + '” ', rich(MLA.citations([{ source: q.source, pages: q.page }], state.sources, false)[0])), button('Use', () => use(x, q)))),
				h('div', { className: 'row' }, button('Choose a source', () => open({ kind: 'cite', id: x.field.FieldId, c: { cf: false }, touched: true, tab: 'quotes', back: { tab: 'quotes' } }), 'quiet'), button('Show', () => goTo(x.field.FieldId), 'quiet'), button('Remove', () => queue(() => remove(x.field.FieldId)).then(draw), 'quiet')));
		})) : h('p', {}, 'Nothing left to find.'), h('div', { className: 'row' }, button('Import quotes', pickQuotes))];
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
			variety: state.variety, cf: state.cf, sources: state.sources.filter(s => cited.indexOf(s.id) < 0).map(name), citedCount: cited.length,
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
	function open(v) { view = v; if (v) tab = v.tab || 'sources'; draw(); main.scrollTop = 0; }
	function draw() {
		document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'));
		main.replaceChildren.apply(main, VIEWS[view ? view.kind : tab]().filter(Boolean));
	}
	function show(name) {
		tab = name; view = null; draw();
		if (tab !== 'paper') queue(() => read(true)).then(draw);
	}
	document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
	$('cite').addEventListener('click', () => open({ kind: 'cite', tab: tab, back: { tab: tab } }));
	$('open').addEventListener('click', () => open({ kind: 'find', tab: 'quotes' }));
	// A click on a citation in the text opens it here, a click beside it closes it again
	Asc.plugin.event_onClick = function () {
		const editing = view && view.id && !view.touched;
		if (view && !editing) return;
		queue(async function () {
			const f = await method('GetCurrentAddinField');
			if (view && !(view.id && !view.touched)) return;
			if (ours(f)) { if (!view || view.id !== f.FieldId) open({ kind: 'cite', id: f.FieldId, c: citationOf(f), tab: tab, back: view ? view.back : { tab: tab } }); }
			else if (view) { const b = view.back || {}; view = null; tab = b.tab || tab; draw(); }
		});
	};
	$('note').addEventListener('click', () => queue(async function () {
		await stepOut();
		const r = await command('footnote');
		if (r.error) say(r.error, true);
		await method('FocusEditor');
	}));
	$('quote').addEventListener('click', () => queue(async function () {
		const r = await command('quote', base());
		say(r.error || (r.undone ? 'Back to normal text.' : 'Set as a long quotation.'), !!r.error);
		await method('FocusEditor');
	}));
	// Figures follow the text whenever the pointer comes back to the panel
	document.addEventListener('mouseenter', () => { if (!view && (tab === 'length' || tab === 'check')) queue(() => read()).then(draw); });

	Asc.plugin.init = function () { queue(() => read(true)).then(draw); };
	// The Paper tab in the toolbar, see ../tab/tab.js
	Asc.plugin.event_onPluginAction = function (action) {
		if (['cite', 'quote', 'note'].indexOf(action) >= 0) $(action).click();
		else if (VIEWS[action]) show(action);
	};
	Asc.plugin.button = function () { this.executeCommand('close', ''); };
	const base0 = Asc.plugin.onThemeChangedBase;
	Asc.plugin.onThemeChanged = function (theme) {
		if (Asc.plugin.onThemeChangedBase || base0) (Asc.plugin.onThemeChangedBase || base0)(theme);
		document.body.classList.toggle('dark', /dark|night/i.test((theme && (theme.type || theme.Type)) || ''));
	};
	draw();
})();
