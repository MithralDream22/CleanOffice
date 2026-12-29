/*
 * Looks through a paper for the mistakes the guideline names. Works on the plain
 * description of the document that editor.js delivers, so it can be tested without the editor.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.CHECKS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
	'use strict';

	const END = /^(bibliography|works cited|works consulted|references|appendix|appendices|bibliograph(?:ie|y)|literaturverzeichnis|anhang)\b/i;
	const INTRO = /^(introduction|einleitung)\b/i, CONCLUSION = /^(conclusions?|fazit|schluss)\b/i;

	/** Finds the body: from the introduction up to the bibliography. blocks: [{i, kind, level, style, text, page, endPage, part}] */
	function body(blocks) {
		let start = -1, end = blocks.length;
		const heads = blocks.filter(b => b.level === 1 && b.text.trim());
		const intro = heads.find(b => INTRO.test(b.text.trim())) || heads.find(b => b.part !== 'front' && !END.test(b.text.trim()));
		if (intro) start = blocks.indexOf(intro);
		else {
			// No headings yet: everything after the front pages counts
			start = blocks.findIndex(b => b.part !== 'front');
			if (start < 0) start = blocks.length;
		}
		for (let k = start + 1; k < blocks.length; k++) {
			if (blocks[k].part === 'bibliography' || (blocks[k].level === 1 && END.test(blocks[k].text.trim()))) { end = k; break; }
		}
		return blocks.slice(start, end);
	}

	const words = s => (s.match(/[\p{L}\p{N}]+(?:[’'\-][\p{L}\p{N}]+)*/gu) || []).length;

	/** notes: footnote texts; those sit in the body */
	function length(blocks, notes) {
		const list = body(blocks), chapters = [];
		let chars = 0, count = 0, cur = null;
		list.forEach(function (b) {
			chars += b.text.length; count += words(b.text);
			if (b.level === 1) chapters.push(cur = { i: b.i, name: b.text.trim(), chars: 0, words: 0, page: b.page, endPage: b.endPage });
			if (cur) { cur.chars += b.text.length; cur.words += words(b.text); if (b.text.trim()) cur.endPage = b.endPage; }
		});
		const noteChars = (notes || []).reduce((n, t) => n + t.length, 0), noteWords = (notes || []).reduce((n, t) => n + words(t), 0);
		const filled = list.filter(b => b.text.trim());
		return {
			chars: chars + noteChars, words: count + noteWords, noteChars: noteChars, noteWords: noteWords, noteCount: (notes || []).length,
			pages: filled.length ? filled[filled.length - 1].endPage - filled[0].page + 1 : 0, chapters: chapters
		};
	}

	/** Blanks everything inside double quotation marks, keeping the length. */
	const outsideQuotes = s => s.replace(/“[^”]*”/g, m => ' '.repeat(m.length)).replace(/"[^"]*"/g, m => ' '.repeat(m.length));
	const sentences = s => s.replace(/\b(?:e\.g|i\.e|etc|vol|no|pp?|et al|ed|eds|cf|ibid|Dr|Prof|Mr|Mrs|Ms|St|J|R)\./g, 'x')
		.replace(/\([^()]*\)/g, '').split(/[.!?]+["”’')\]]*(?=\s|$)/).filter(t => /\p{L}/u.test(t)).length;
	const CONTRACTION = /\b(?:\w+n[’']t|(?:it|that|there|here|what|who|he|she|let)[’']s|(?:I|you|we|they|he|she|it)[’'](?:m|re|ve|ll|d))\b/gi;

	/**
	 * opts: {rules, paper, variety, sources: [names not cited], citedCount, missing: [names with gaps]}
	 * Returns [{id, title, why, places: [{i, text, find}]}]
	 */
	function run(blocks, notes, opts) {
		const all = body(blocks), out = [], text = all.filter(b => b.level === 0 && b.kind === 'p' && b.style !== 'Long Quotation');
		const add = (id, title, why, places) => { if (places.length) out.push({ id: id, title: title, why: why, places: places }); };
		const scan = function (re, list, filter) {
			const found = [];
			(list || all).forEach(function (b) {
				const s = filter ? filter(b.text) : b.text; let m; re.lastIndex = 0;
				while ((m = re.exec(s))) {
					found.push({ i: b.i, find: b.text.substr(m.index, m[0].length), text: around(b.text, m.index, m[0].length) });
					if (!m[0].length) re.lastIndex++;
				}
			});
			return found;
		};
		add('quotes', 'Straight or German quotation marks', 'Use “ ” and ‘ ’.', scan(/["„]|(?<=^|\s)'(?=\w)/g));
		add('contractions', 'Contractions', 'Write the words out, except inside quotations.', scan(CONTRACTION, text, outsideQuotes));
		add('dash', 'Hyphen used as a dash', opts.variety === 'en-US' ? 'American English uses — without spaces.' : 'British English uses – with spaces.', scan(/\s-{1,2}\s/g));
		add('dash-mix', opts.variety === 'en-US' ? 'British dashes in American English' : 'American dashes in British English', 'Keep to one variety of English.', opts.variety === 'en-US' ? scan(/\s–\s/g, text, outsideQuotes) : scan(/\s?—\s?/g, text, outsideQuotes));
		add('find', 'Citations still to find', 'Replace them on the Quotes tab before you hand the paper in.', scan(/\(to find: [^()]*\)/g).concat((notes || []).filter(t => t.indexOf('(to find: ') >= 0).map(t => ({ find: '(to find: ', text: around(t, t.indexOf('(to find: '), 10) }))));
		if (!opts.cf) add('cf', '“cf.” in a reference', 'The guideline asks to leave it out.', scan(/\bcf\./gi));
		add('long-quote', 'Quotation that may run over three lines', 'Longer than three lines means indented, 10 pt and without quotation marks.', scan(/“[^”]{270,}”/g, text));
		// An empty line between two headings is a chapter still to be written, which the chapter check reports
		add('empty', 'Empty lines', 'Paragraphs are separated by the indent, not by empty lines.', all.filter(function (b, k) {
			const last = all[k - 1], next = all[k + 1];
			return b.kind === 'p' && !b.text.trim() && !b.section && !(last && last.level && (!next || next.level));
		}).map(b => ({ i: b.i, text: 'Page ' + (b.page - all[0].page + 1) })));
		add('short-paragraph', 'Paragraphs with fewer than three sentences', 'A paragraph should have at least three.', text.filter(function (b, k) {
			// The lead-in to a long quotation and the text after it belong together
			const at = all.indexOf(b), near = x => x && x.style === 'Long Quotation';
			return b.text.trim() && !near(all[at + 1]) && !near(all[at - 1]) && sentences(b.text) < 3;
		}).map(b => ({ i: b.i, text: around(b.text, 0, 0) })));

		const heads = all.filter(b => b.level > 0 && b.text.trim());
		add('vague', 'Chapter names that say too little', 'Do not name a chapter Theory or Main Part.', heads.filter(b => /^(theory|theoretical part|method(ology)?|main part|main body|analysis|hauptteil|theorie)$/i.test(b.text.trim())).map(b => ({ i: b.i, text: b.text })));
		const single = [];
		heads.forEach(function (h, k) {
			let n = 0;
			for (let j = k + 1; j < heads.length && heads[j].level > h.level; j++) if (heads[j].level === h.level + 1) n++;
			if (n === 1) single.push({ i: h.i, text: h.text });
		});
		add('single', 'Chapter with only one subchapter', 'Use at least two, or none.', single);
		const stats = length(blocks, notes);
		const tops = heads.filter(b => b.level === 1);
		// A full page holds roughly 2000 characters (20,000 to 10 pages in the guideline)
		add('short-chapter', 'Chapters shorter than one page', 'Introduction, conclusion and every chapter need at least a page.', stats.chapters.filter(c => c.chars < 2000).map(c => ({ i: c.i, text: c.name + ', ' + c.chars.toLocaleString('en') + ' characters' })));
		if (tops.length && !tops.some(b => INTRO.test(b.text.trim()))) add('intro', 'No introduction found', 'The paper starts with an introduction of at least one page.', [{ i: tops[0].i, text: tops[0].text }]);
		if (tops.length && !tops.some(b => CONCLUSION.test(b.text.trim()))) add('conclusion', 'No conclusion found', 'The paper ends with a conclusion of at least one page.', [{ i: tops[tops.length - 1].i, text: tops[tops.length - 1].text }]);
		add('note-stop', 'Footnotes that are not whole sentences', 'Start with a capital letter and end with a full stop.', (notes || []).map(t => t.trim()).filter(t => t && (!/[.!?][”’)\]]*$/.test(t) || /^\p{Ll}/u.test(t))).map(t => ({ find: t.slice(0, 40), text: around(t, 0, 0) })));
		add('uncited', 'Sources you have not cited yet', 'They stay out of the bibliography until you cite them.', (opts.sources || []).map(t => ({ text: t })));
		add('missing', 'Sources with missing details', 'Fill these in on the Sources tab.', (opts.missing || []).map(t => ({ text: t })));
		if (opts.minSources && opts.citedCount < opts.minSources) add('few', 'Only ' + opts.citedCount + ' sources cited', 'Aim for at least ' + opts.minSources + ', about one for each page.', [{ text: 'Add more secondary literature' }]);
		return out;
	}
	function around(s, at, n) {
		const a = Math.max(0, at - 24), b = Math.min(s.length, at + n + 36);
		return (a ? '…' : '') + s.slice(a, b).trim() + (b < s.length ? '…' : '');
	}

	return { body, length, run, words, sentences };
});
