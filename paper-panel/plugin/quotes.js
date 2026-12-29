/*
 * Quotations from TrueScribe: reading the .quotes file, adding it to the paper's list, and
 * preparing the chosen words for the text. Works without the editor, so it can be tested.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory(require('./mla.js'));
	else root.QUOTES = factory(root.MLA);
})(typeof self !== 'undefined' ? self : this, function (MLA) {
	'use strict';
	const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
	const NOT_FIELDS = { id: 1, file: 1, citation: 1 };

	/** The text of a .quotes file -> {sources, quotes}. Throws with a readable message. */
	function parse(text) {
		let o = null;
		try { o = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { /* below */ }
		if (!o || o.format !== 'truescribe-quotes' || !Array.isArray(o.sources) || !Array.isArray(o.quotes)) throw new Error('this is not a quotes file from TrueScribe.');
		if (+o.version > 1) throw new Error('the file comes from a newer TrueScribe. Update CleanOffice first.');
		const sources = o.sources.filter(s => s && s.id).map(function (s) {
			const out = {};
			Object.keys(s).forEach(k => { if (!NOT_FIELDS[k] && clean(s[k])) out[k] = clean(s[k]); });
			out.id = 'ts-' + clean(s.id);
			out.type = MLA.TYPES[s.type] ? s.type : 'book';
			out.title = out.title || clean(s.file) || 'Untitled';
			return out;
		});
		const known = {}; sources.forEach(s => { known[s.id] = 1; });
		const quotes = o.quotes.filter(q => q && q.id && clean(q.text) && known['ts-' + clean(q.source)]).map(q => ({
			id: clean(q.id), source: 'ts-' + clean(q.source), text: clean(q.text), page: clean(q.page), pdfPage: +q.pdfPage || 0, category: clean(q.category), note: clean(q.note)
		}));
		return { sources: sources, quotes: quotes };
	}

	const names = v => MLA.names(v || '').map(n => n.family).join(' ');
	const key = s => (names(s.authors || s.editors) + '|' + clean(s.title).replace(/\*/g, '') + '|' + clean(s.year)).toLowerCase();

	/**
	 * Adds a parsed file to state.sources and state.quotes. Quotes that are already there are updated, those you
	 * removed stay away. A source you changed here keeps your version. Returns {added, updated, sources}.
	 */
	function merge(state, file) {
		const move = {}, out = { added: 0, updated: 0, sources: 0 };
		state.quotes = state.quotes || []; state.imported = state.imported || {}; state.removed = state.removed || [];
		file.sources.forEach(function (s) {
			const at = state.sources.findIndex(x => x.id === s.id), same = at < 0 && state.sources.find(x => key(x) === key(s));
			const plain = JSON.stringify(s);
			if (same) { move[s.id] = same.id; return; }
			if (at < 0) { state.sources.push(s); out.sources++; } else {
				const mine = state.sources[at];
				if (JSON.stringify(mine) === state.imported[s.id]) state.sources[at] = s;
				else Object.keys(s).forEach(k => { if (!clean(Array.isArray(mine[k]) ? 'x' : mine[k])) mine[k] = s[k]; });
			}
			state.imported[s.id] = plain;
		});
		file.quotes.forEach(function (q) {
			if (state.removed.indexOf(q.id) >= 0) return;
			q.source = move[q.source] || q.source;
			const at = state.quotes.findIndex(x => x.id === q.id);
			if (at < 0) { state.quotes.push(q); out.added++; }
			else if (JSON.stringify(state.quotes[at]) !== JSON.stringify(q)) { state.quotes[at] = q; out.updated++; }
		});
		return out;
	}

	const words = text => clean(text).split(' ').filter(Boolean);

	/**
	 * The words from..to (both included) of a quotation without the left out stretches [[from, to], ...].
	 * Each stretch in the middle becomes [...]; one at an edge just goes.
	 */
	function pick(text, from, to, gaps) {
		const w = words(text), out = []; let open = false;
		const a = Math.max(0, Math.min(from, to)), b = Math.min(w.length - 1, Math.max(from, to));
		for (let i = a; i <= b; i++) {
			if ((gaps || []).some(g => i >= g[0] && i <= g[1])) { open = out.length > 0; continue; }
			if (open) { out.push('[...]'); open = false; }
			out.push(w[i]);
		}
		return out.join(' ');
	}

	/** Takes away quotation marks that stand around the whole text or have lost their partner. */
	function edges(t) {
		t = MLA.smart(t);
		const opens = (t.match(/\u201C/g) || []).length, closes = (t.match(/\u201D/g) || []).length;
		if (/^\u201C[^\u201C\u201D]*\u201D$/.test(t)) return t.slice(1, -1);
		if (opens > closes && t[0] === '\u201C') t = t.slice(1);
		else if (opens > closes) t += '\u201D';
		else if (closes > opens && /\u201D$/.test(t)) t = t.slice(0, -1);
		else if (closes > opens) t = '\u201C' + t;
		return t;
	}

	/**
	 * In your own sentence: “…” with single marks inside. The sentence goes on after the citation, so
	 * a full stop, comma, colon or semicolon at the end of the quotation is left out; ? and ! stay.
	 */
	function inline(t) {
		t = edges(t).replace(/\u201C/g, '\u2018').replace(/\u201D/g, '\u2019');
		t = t.replace(/[.,;:]+(\u2019?)$/, function (m, q, at) { return /\[\.\.\.$/.test(t.slice(0, at + 4)) ? m : q; });
		return '\u201C' + t + '\u201D';
	}
	/** A long quotation stands without marks and keeps its final full stop. A part that ends earlier gets none it doesn't have. */
	const block = t => edges(t).replace(/[,;:]$/, '');
	/** Long quotations hold more than three lines; a line of the text has about 80 characters. */
	const isLong = (t, lines) => clean(t).length > (lines || 3) * 80;

	const fold = s => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
	/** Quotes that hold every word of the search, in their text, note, category or source. */
	function find(quotes, sources, search) {
		const need = fold(search).split(' ').filter(Boolean), by = {};
		sources.forEach(s => { by[s.id] = names(s.authors) + ' ' + names(s.editors) + ' ' + s.title + ' ' + (s.container || ''); });
		return need.length ? quotes.filter(q => { const t = fold([q.text, q.note, q.category, by[q.source]].join(' ')); return need.every(n => t.indexOf(n) >= 0); }) : quotes;
	}
	/** Quotes that share the most words with what a placeholder says is still to be found. */
	function matches(quotes, sources, wanted) {
		const need = fold(wanted).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3), by = {};
		sources.forEach(s => { by[s.id] = names(s.authors) + ' ' + s.title; });
		return quotes.map(q => { const t = fold([q.text, q.note, by[q.source]].join(' ')); return { q: q, n: need.filter(w => t.indexOf(w) >= 0).length }; })
			.filter(x => x.n).sort((a, b) => b.n - a.n).slice(0, 3).map(x => x.q);
	}

	return { parse, merge, words, pick, inline, block, isLong, find, matches };
});
