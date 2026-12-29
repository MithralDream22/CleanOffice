/*
 * CleanOffice paper panel: MLA 9 references as set out in the
 * "Guideline for Term Papers in Literary & Cultural Studies" (Bonn, August 2024).
 *
 * Formatted text is a list of [text, isItalic] pairs. Inside a title, *stars* mark
 * another work's title: italic within quotation marks, upright within an italic title.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.MLA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
	'use strict';

	const TYPES = {
		book:       { name: 'Book', fields: ['authors', 'editors', 'title', 'origYear', 'edition', 'publisher', 'year'], need: ['title', 'publisher', 'year'] },
		chapter:    { name: 'Text in a collection', fields: ['authors', 'title', 'container', 'editors', 'publisher', 'year', 'pages'], need: ['title', 'container', 'publisher', 'year', 'pages'] },
		article:    { name: 'Journal article', fields: ['authors', 'title', 'container', 'volume', 'issue', 'year', 'pages', 'url', 'accessed'], need: ['title', 'container', 'year'] },
		web:        { name: 'Website', fields: ['authors', 'title', 'container', 'date', 'url', 'accessed'], need: ['title', 'container', 'url', 'accessed'] },
		film:       { name: 'Film', fields: ['authors', 'role', 'title', 'director', 'performers', 'publisher', 'year'], need: ['title', 'director', 'publisher', 'year'] },
		tv:         { name: 'TV episode', fields: ['title', 'container', 'creators', 'performers', 'season', 'episode', 'publisher', 'year'], need: ['title', 'container', 'season', 'episode', 'publisher', 'year'] },
		youtube:    { name: 'YouTube video', fields: ['authors', 'title', 'uploader', 'date', 'url', 'accessed'], need: ['title', 'uploader', 'date', 'url'] },
		post:       { name: 'Post on X', fields: ['handle', 'title', 'date', 'time', 'url', 'accessed'], need: ['handle', 'title', 'date', 'url'] },
		dictionary: { name: 'Dictionary entry', fields: ['title', 'container', 'edition', 'year', 'url', 'accessed'], need: ['title', 'container', 'year'] }
	};
	const PART = { chapter: 1, article: 1, web: 1, tv: 1, youtube: 1, post: 1, dictionary: 1 };
	const ONLINE = { web: 1, youtube: 1, post: 1 };
	const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
	const SHORT_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];

	const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

	/** Straight quotation marks and apostrophes become curly ones. */
	function smart(s) {
		return clean(s)
			.replace(/(^|[\s(\[{\u2014\u2013\u201C\u2018*])"/g, '$1\u201C').replace(/"/g, '\u201D')
			.replace(/(^|[\s(\[{\u2014\u2013\u201C*])'(?=\S)/g, '$1\u2018').replace(/'/g, '\u2019');
	}

	/** "Tolkien, J.R.R.; Lee, Alan" or an array of names -> [{family, given}] */
	function names(v) {
		if (Array.isArray(v)) return v;
		return clean(v).split(/\s*;\s*/).filter(Boolean).map(function (n) {
			const i = n.indexOf(',');
			if (i >= 0) return { family: clean(n.slice(0, i)), given: clean(n.slice(i + 1)) };
			const m = n.match(/^(.+)\s+(\S+)$/);
			return m ? { family: m[2], given: m[1] } : { family: n, given: '' };
		});
	}
	const inverted = n => smart(n.given ? n.family + ', ' + n.given : n.family);
	const natural = n => smart(n.given ? n.given + ' ' + n.family : n.family);

	function leadNames(list) {
		if (list.length === 1) return inverted(list[0]);
		if (list.length === 2) return inverted(list[0]) + ', and ' + natural(list[1]);
		return inverted(list[0]) + ', et al.';
	}
	function runNames(list) {
		const n = list.map(natural);
		if (n.length === 1) return n[0];
		if (n.length === 2) return n[0] + ' and ' + n[1];
		return n[0] + ' et al.';
	}

	function parseDate(s) {
		const m = clean(s).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
		return m ? { y: m[1], m: +m[2], d: +m[3] } : null;
	}
	function date(s) {
		const p = parseDate(s);
		return p ? p.d + ' ' + MONTHS[p.m - 1] + ' ' + p.y : clean(s);
	}
	function shortDate(s) {
		const p = parseDate(s);
		return p ? String(p.d).padStart(2, '0') + ' ' + SHORT_MONTHS[p.m - 1] + ' ' + p.y : clean(s);
	}

	/** 145-185 -> 145–85, 95-108 stays 95–108. Times such as 01:30:00-01:30:03 keep every digit. */
	function pages(s) {
		return clean(s).replace(/(\d)\s*(?:--?|\u2013|\u2014)\s*(?=\d)/g, '$1\u2013')
			.replace(/(^|[^\d:])(\d{3,})\u2013(\d{3,})(?![\d:])/g, function (all, pre, a, b) {
				return a.length === b.length && +b > +a && a.slice(0, -2) === b.slice(0, -2) ? pre + a + '\u2013' + b.slice(-2) : all;
			});
	}
	const url = s => clean(s).replace(/^https?:\/\/(www\.)?/i, '');

	function marked(s, italic) {
		return smart(s).split('*').map((t, i) => [t, i % 2 ? !italic : italic]).filter(p => p[0]);
	}
	const plain = parts => parts.map(p => p[0]).join('');

	/** Joins neighbouring pieces of the same kind. */
	function tidy(parts) {
		const out = [];
		parts.forEach(function (p) {
			if (!p[0]) return;
			const last = out[out.length - 1];
			if (last && last[1] === p[1]) last[0] += p[0]; else out.push([p[0], p[1]]);
		});
		return out;
	}
	/** Adds a full stop unless the text already ends with a closing mark. */
	function stop(parts) {
		const t = plain(parts);
		if (!/[.!?](?:[\u201D\u2019]*)$/.test(t)) parts.push(['.', false]);
		return parts;
	}
	/** Italic title followed by a full stop. */
	function wholeTitle(s) {
		return stop(marked(s, true));
	}
	/** “Title.” with the full stop inside every closing quotation mark. */
	function quotedTitle(s, noStop) {
		const parts = marked(s, false), last = parts[parts.length - 1];
		if (last && !noStop && !/[.!?][\u2019\u201D]*$/.test(last[0])) {
			const m = last[0].match(/^([\s\S]*?)(\u2019*)$/);
			// Only a closing quotation mark takes the stop inside, not a plural apostrophe
			const quoted = m[2] && last[0].indexOf('\u2018') >= 0;
			if (last[1]) parts.push(['.', false]);
			else last[0] = quoted ? m[1] + '.' + m[2] : last[0] + '.';
		}
		return [['\u201C', false]].concat(inner(parts), [['\u201D', false]]);
	}
	/** Double quotation marks inside a quoted title become single ones. */
	function inner(parts) {
		return parts.map(p => [p[0].replace(/\u201C/g, '\u2018').replace(/\u201D/g, '\u2019'), p[1]]);
	}

	function lead(s) {
		if (s.type === 'post') return { text: clean(s.handle).replace(/^@?/, '@') + '.', people: [] };
		const a = names(s.authors);
		if (a.length) {
			const role = s.type === 'film' && s.role ? ', ' + clean(s.role) : '';
			return { text: leadNames(a) + role, people: a, role: role };
		}
		const e = names(s.editors);
		if (s.type === 'book' && e.length) return { text: leadNames(e) + (e.length > 1 ? ', editors' : ', editor'), people: e, role: e.length > 1 ? ', editors' : ', editor' };
		return { text: '', people: [] };
	}

	/** One bibliography entry. sameAuthor replaces the name by three hyphens. */
	function entry(s, sameAuthor) {
		// A citation taken over word for word
		if (clean(s.custom)) return tidy(marked(s.custom, false));
		const out = [], add = (t, i) => { if (t) out.push([t, !!i]); }, push = p => p.forEach(x => out.push(x));
		const list = (items) => add(items.filter(Boolean).join(', '));
		const L = lead(s);
		if (L.text) {
			let t = sameAuthor ? '---' + (L.role || '') : L.text;
			add(/\.$/.test(t) ? t + ' ' : t + '. ');
		}
		const pub = smart(s.publisher), year = clean(s.year), pp = pages(s.pages);
		const ppText = pp && ((/[\u2013,]/.test(pp) ? 'pp. ' : 'p. ') + pp);
		const link = s.url && (s.type === 'post' ? clean(s.url) : url(s.url));

		if (s.type === 'book') {
			push(wholeTitle(s.title)); add(' ');
			if (s.origYear) add(clean(s.origYear) + '. ');
			list([smart(s.edition), pub, year]);
		} else if (s.type === 'film') {
			push(wholeTitle(s.title)); add(' ');
			list([names(s.director).length && 'Directed by ' + runNames(names(s.director)), names(s.performers).length && 'performances by ' + runNames(names(s.performers)), pub, year]);
		} else {
			push(quotedTitle(s.title)); add(' ');
			if (s.type === 'youtube' || s.type === 'post') add(s.type === 'post' ? 'X' : 'YouTube', s.type !== 'post');
			else push(marked(s.container, true));
			const e = names(s.editors);
			let rest = [];
			if (s.type === 'chapter') rest = [e.length && 'edited by ' + runNames(e), pub, year, ppText];
			if (s.type === 'article') rest = [s.volume && 'vol. ' + clean(s.volume), s.issue && 'no. ' + clean(s.issue), year, ppText, link];
			if (s.type === 'web') rest = [date(s.date), link];
			if (s.type === 'tv') rest = [names(s.creators).length && 'created by ' + runNames(names(s.creators)), names(s.performers).length && 'performance by ' + runNames(names(s.performers)), s.season && 'season ' + clean(s.season), s.episode && 'episode ' + clean(s.episode), pub, year];
			if (s.type === 'youtube') rest = ['uploaded by ' + smart(s.uploader), date(s.date), link];
			if (s.type === 'post') rest = [shortDate(s.date), clean(s.time), link];
			if (s.type === 'dictionary') {
				add('. ');
				add([smart(s.edition), year, link].filter(Boolean).join('. '));
			} else if (rest.some(Boolean)) { add(', '); list(rest); }
		}
		stop(out);
		if (s.accessed && link) add(' Accessed ' + date(s.accessed) + '.');
		return tidy(out);
	}

	// ---- order ------------------------------------------------------------------------------
	const collator = new Intl.Collator('en', { sensitivity: 'base', ignorePunctuation: true, numeric: true });
	const titleKey = s => clean(s).replace(/[*"\u201C\u201D\u2018\u2019']/g, '').replace(/^(the|an?)\s+/i, '');
	function personKey(s) {
		if (s.type === 'post') return [{ family: clean(s.handle).replace(/^@/, ''), given: '' }];
		return lead(s).people;
	}
	/** Alphabetical by surname, then first name, then title without The, A or An. Works without an author sort by title. */
	function compare(a, b) {
		const pa = personKey(a), pb = personKey(b);
		const la = pa.length ? pa : [{ family: titleKey(a.title), given: '' }];
		const lb = pb.length ? pb : [{ family: titleKey(b.title), given: '' }];
		for (let i = 0; i < Math.max(la.length, lb.length); i++) {
			if (!la[i]) return -1;
			if (!lb[i]) return 1;
			const c = collator.compare(la[i].family, lb[i].family) || collator.compare(la[i].given || '', lb[i].given || '');
			if (c) return c;
		}
		return collator.compare(titleKey(a.title), titleKey(b.title)) || collator.compare(clean(a.year), clean(b.year));
	}
	const samePeople = (a, b) => {
		const x = lead(a), y = lead(b);
		return a.type !== 'post' && x.people.length > 0 && x.people.length === y.people.length &&
			x.people.every((p, i) => clean(p.family) === clean(y.people[i].family) && clean(p.given) === clean(y.people[i].given));
	};
	function groupOf(s) {
		return s.group || (ONLINE[s.type] ? 'online' : 'secondary');
	}
	/** Sorted bibliography: [{heading, entries: [{id, parts}]}]. grouped splits it into the three categories. */
	function bibliography(sources, grouped) {
		const make = function (heading, list) {
			list = list.slice().sort(compare);
			return { heading: heading, entries: list.map((s, i) => ({ id: s.id, parts: entry(s, i > 0 && samePeople(list[i - 1], s)) })) };
		};
		if (!grouped) return [make('', sources)];
		return [['primary', 'Primary Literature'], ['secondary', 'Secondary Literature'], ['online', 'Online Sources']]
			.map(g => make(g[1], sources.filter(s => groupOf(s) === g[0]))).filter(g => g.entries.length);
	}

	// ---- citations in the text ----------------------------------------------------------------
	function shortTitle(s) {
		if (s.short) return smart(s.short);
		let t = smart(s.title).replace(/\*/g, '');
		if (s.type !== 'dictionary') t = t.replace(/^(The|An?)\s+/, '');
		const c = t.search(/[:.?!]/);
		if (c > 2) t = t.slice(0, c);
		const w = t.split(' ');
		if (w.length <= 5) return t;
		const cut = w.slice(0, 4);
		while (cut.length > 1 && /^(the|an?|of|in|on|to|and|or|for|by|with|from|as|at)$/i.test(cut[cut.length - 1])) cut.pop();
		return cut.join(' ');
	}
	function citeLabel(s, sources) {
		const title = PART[s.type] ? [['\u201C' + shortTitle(s) + '\u201D', false]] : [[shortTitle(s), true]];
		if (s.type === 'post') return [[clean(s.handle).replace(/^@?/, '@'), false]];
		const p = lead(s).people;
		if (!p.length) return title;
		const who = smart(p.length === 1 ? p[0].family : p.length === 2 ? p[0].family + ' and ' + p[1].family : p[0].family + ' et al.');
		const key = x => { const q = lead(x).people; return q.length ? q.map(n => n.family).join('|') : null; };
		const clash = sources.some(o => o.id !== s.id && key(o) === key(s));
		return clash ? [[who + ', ', false]].concat(title) : [[who, false]];
	}
	/**
	 * Citations in document order: [{source, pages, noName, note, noteBrackets, quotedWork, cf, full, find}] -> formatted parts.
	 * An immediate repeat of the same source becomes ibid., with the page when it differs. cf puts "cf." in front,
	 * full forbids ibid., and find is a placeholder that says what is still to be found.
	 */
	const citations = (list, sources, useIbid) => explained(list, sources, useIbid).map(x => x.parts);
	/** The same with the reason for each form: [{parts, why}] */
	function explained(list, sources, useIbid) {
		const byId = {}; sources.forEach(s => { byId[s.id] = s; });
		const cited = sources.filter(s => list.some(c => c.source === s.id));
		let prev = null;
		return list.map(function (c) {
			const s = byId[c.source];
			if (c.find !== undefined) { prev = null; return { parts: [['(to find: ' + (smart(c.find) || 'source') + ')', false]], why: 'find' }; }
			if (!s) { prev = null; return { parts: [['(source missing)', false]], why: 'missing' }; }
			const pp = pages(c.pages), out = [['(' + (c.cf ? 'cf. ' : ''), false]];
			const same = prev && prev.source === c.source;
			// Without a page of its own, ibid. would point to the page before
			const repeat = useIbid && same && !c.full && !c.quotedWork && !c.noName && !(prev.pages && !pp);
			const why = repeat ? (pp === prev.pages ? 'same' : 'page') : same && useIbid ? (c.full ? 'full' : c.noName ? 'named' : c.quotedWork ? 'quoted' : 'nopage') : prev ? 'other' : 'first';
			if (c.quotedWork) out.push([smart(c.quotedWork), true], [', qtd. from ', false]);
			if (repeat) out.push([pp && pp !== prev.pages ? 'ibid. ' + pp : 'ibid.', false]);
			else {
				const label = c.noName && pp ? [] : citeLabel(s, cited);
				label.forEach(x => out.push(x));
				if (pp) out.push([(label.length ? ' ' : '') + pp, false]);
			}
			if (c.note && !c.noteBrackets) out.push([', ' + c.note, false]);
			out.push([')', false]);
			if (c.note && c.noteBrackets) out.push([' [' + c.note + ']', false]);
			prev = { source: c.source, pages: pp };
			return { parts: tidy(out), why: why };
		});
	}

	function missing(s) {
		const need = (TYPES[s.type] || TYPES.book).need.filter(f => !clean(Array.isArray(s[f]) ? s[f].length ? 'x' : '' : s[f]));
		if (s.type === 'article' && !clean(s.pages) && !clean(s.url)) need.push('pages');
		if (s.type === 'article' && clean(s.url) && !clean(s.accessed)) need.push('accessed');
		return need;
	}

	// ---- import -------------------------------------------------------------------------------
	const ACCENT = { '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', '=': '\u0304', c: '\u0327', v: '\u030C', r: '\u030A', u: '\u0306', H: '\u030B' };
	function tex(s) {
		return clean(s)
			.replace(/\\(?:emph|textit|mkbibemph)\s*\{([^{}]*)\}/g, '*$1*')
			.replace(/\\(["'`^~=]|[cvruH](?=[\s{]))\s*\{?\\?([a-zA-Z])\}?/g, (a, k, l) => (l + ACCENT[k]).normalize('NFC'))
			.replace(/\\ss\b\s*/g, '\u00DF').replace(/\\ae\b\s*/g, '\u00E6').replace(/\\o\b\s*/g, '\u00F8')
			.replace(/\\([&%$#_])/g, '$1').replace(/---/g, '\u2014').replace(/--/g, '\u2013').replace(/~/g, ' ')
			.replace(/``/g, '\u201C').replace(/''/g, '\u201D').replace(/[{}]/g, '').trim();
	}
	function bibEntries(text) {
		const out = [], re = /@(\w+)\s*\{\s*([^,\s]*)\s*,/g;
		let m;
		while ((m = re.exec(text))) {
			if (/^(comment|string|preamble)$/i.test(m[1])) continue;
			const f = {}; let i = re.lastIndex;
			while (i < text.length) {
				const k = /[\s,]*([\w-]+)\s*=\s*/y; k.lastIndex = i;
				const h = k.exec(text); if (!h) break;
				i = k.lastIndex;
				let v = '', c = text[i];
				if (c === '{' || c === '"') {
					let depth = 0, j = i + 1;
					for (; j < text.length; j++) {
						if (text[j] === '\\') { j++; continue; }
						if (c === '"' && text[j] === '"' && !depth) break;
						if (text[j] === '{') depth++;
						if (text[j] === '}') { if (c === '{' && !depth) break; depth--; }
					}
					v = text.slice(i + 1, j); i = j + 1;
				} else { const e = /[^,}\s]*/y; e.lastIndex = i; v = e.exec(text)[0]; i = e.lastIndex; }
				f[h[1].toLowerCase()] = v;
			}
			re.lastIndex = i;
			out.push({ kind: m[1].toLowerCase(), f: f });
		}
		return out;
	}
	function bibNames(v) {
		return v ? v.split(/\s+and\s+/).map(function (n) {
			if (/^\{.*\}$/.test(n.trim())) return { family: tex(n), given: '' };
			return names(tex(n))[0];
		}).filter(n => n && n.family !== 'others') : [];
	}
	function trimmed(s) {
		Object.keys(s).forEach(k => { if (s[k] === undefined || s[k] === '' || (Array.isArray(s[k]) && !s[k].length)) delete s[k]; });
		return s;
	}
	function parseBib(text) {
		return bibEntries(text).map(function (e) {
			const f = e.f, g = k => f[k] ? tex(f[k]) : '';
			let type = /^(incollection|inbook|inproceedings|suppbook)$/.test(e.kind) ? 'chapter' : /^article/.test(e.kind) ? 'article' :
				/^(online|www|electronic)$/.test(e.kind) || (e.kind === 'misc' && f.url) ? 'web' : e.kind === 'movie' ? 'film' : e.kind === 'inreference' ? 'dictionary' : 'book';
			const d = g('date');
			return trimmed({
				type: type, authors: bibNames(f.author), editors: bibNames(f.editor),
				title: g('title') + (f.subtitle ? ': ' + g('subtitle') : ''),
				container: g('booktitle') || g('journaltitle') || g('journal') || g('eprinttitle') || g('organization') || (type === 'web' ? g('howpublished') : ''),
				publisher: g('publisher') || g('school') || g('institution'), year: g('year') || d.slice(0, 4), origYear: g('origdate').slice(0, 4),
				volume: g('volume'), issue: g('number') || g('issue'), pages: g('pages'), edition: g('edition'),
				date: type === 'web' ? d || g('year') : '', url: f.url ? clean(f.url).replace(/\\/g, '') : f.doi && type === 'article' ? 'doi.org/' + clean(f.doi) : '', accessed: g('urldate')
			});
		});
	}
	function parseRis(text) {
		const out = []; let r = null;
		text.split(/\r?\n/).forEach(function (line) {
			const m = line.match(/^\uFEFF?([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$/); if (!m) return;
			if (m[1] === 'TY') { r = { TY: [m[2].trim()] }; return; }
			if (!r) return;
			if (m[1] === 'ER') { out.push(r); r = null; return; }
			if (m[2].trim()) (r[m[1]] = r[m[1]] || []).push(m[2].trim());
		});
		if (r) out.push(r);
		return out.map(function (x) {
			const g = function () { for (const k of arguments) if (x[k]) return clean(x[k][0]); return ''; };
			const t = g('TY'), type = t === 'CHAP' || t === 'CPAPER' || t === 'CONF' ? 'chapter' : /^(JOUR|MGZN|NEWS|EJOUR|JFULL)$/.test(t) ? 'article' : /^(ELEC|BLOG|WEB)$/.test(t) ? 'web' : /^(MPCT|VIDEO)$/.test(t) ? 'film' : /^(DICT|ENCYC)$/.test(t) ? 'dictionary' : 'book';
			const p = k => (x[k] || []).map(n => names(n)[0]);
			const iso = s => { const m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})/); return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : s.replace(/\/+$/, ''); };
			const sp = g('SP'), ep = g('EP');
			return trimmed({
				type: type, authors: p('AU').concat(p('A1')), editors: p('ED').concat(type === 'chapter' ? p('A2') : []),
				title: g('TI', 'T1', 'CT', 'BT'), container: g('T2', 'JO', 'JF', 'BT', 'JA'), publisher: g('PB'), year: g('PY', 'Y1', 'DA').slice(0, 4),
				volume: g('VL'), issue: g('IS'), pages: type === 'book' ? '' : sp && ep && sp !== ep ? sp + '-' + ep : sp, edition: g('ET'),
				date: type === 'web' ? iso(g('DA', 'PY')) : '', url: g('UR') || (type === 'article' && g('DO') ? 'doi.org/' + g('DO') : ''), accessed: iso(g('Y2'))
			});
		});
	}
	function parseImport(text) {
		return /^\uFEFF?\s*TY\s{1,2}-/m.test(text) ? parseRis(text) : parseBib(text);
	}

	return { TYPES, names, smart, pages, date, entry, plain, compare, bibliography, citations, explained, shortTitle, groupOf, missing, parseBib, parseRis, parseImport };
});
