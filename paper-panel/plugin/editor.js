/*
 * Everything that touches the document. PAPER_EDITOR is turned into text and run inside the
 * editor, so it may only use Api and its own arguments.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
/* exported PAPER_EDITOR */
/* global Api */
function PAPER_EDITOR() {
	const NS = 'urn:cleanoffice:paper:1';
	const TAG = { title: 'cleanoffice-title', declaration: 'cleanoffice-declaration', bibliography: 'cleanoffice-bibliography' };
	const doc = Api.GetDocument();
	const cm = n => Math.round(n * 1440 / 2.54);
	const className = o => (o && o.GetClassType ? o.GetClassType() : '');
	const styleName = p => { const s = p.GetStyle(); return s ? s.GetName() : 'Normal'; };
	const LEVELS = { 'heading 1': 1, 'heading 2': 2, 'heading 3': 3, 'heading 4': 4, 'heading 5': 5, 'heading 6': 6, 'chapter without number': 1 };
	const level = p => LEVELS[styleName(p).toLowerCase()] || 0;
	const text = p => p.GetText({ Numbering: false }).replace(/[\r\n]+$/, '');

	// ---- styles -----------------------------------------------------------------------------
	function style(name, base) {
		const s = doc.GetStyle(name) || doc.CreateStyle(name, 'paragraph');
		if (base) s.SetBasedOn(base);
		return s;
	}
	function look(s, o) {
		const p = s.GetParaPr(), t = s.GetTextPr();
		p.SetJc(o.jc || 'both');
		p.SetIndLeft(cm(o.left || 0)); p.SetIndRight(0); p.SetIndFirstLine(cm(o.first || 0));
		p.SetSpacingLine(Math.round(240 * (o.line || 1.5)), 'auto');
		p.SetSpacingBefore(20 * (o.before || 0), false); p.SetSpacingAfter(20 * (o.after || 0), false);
		p.SetContextualSpacing(false);
		p.SetKeepNext(!!o.keepNext); p.SetWidowControl(true);
		t.SetFontFamily(o.font); t.SetFontSize(o.size * 2);
		t.SetBold(!!o.bold); t.SetItalic(false); t.SetColor(0, 0, 0, false); t.SetCaps(false); t.SetSpacing(0);
		return s;
	}
	function next(s, n) { if (s.SetNextStyle) s.SetNextStyle(n); }

	function styles(a) {
		const r = a.rules, f = r.text.font, size = r.text.size, line = r.text.line;
		const S = {};
		S.normal = look(doc.GetDefaultStyle('paragraph'), { font: f, size: size, line: line });
		S.normal.GetTextPr().SetLanguage(a.variety || 'en-GB');
		S.first = look(style('First Paragraph', S.normal), { font: f, size: size, line: line });
		S.body = look(style('Body Text', S.normal), { font: f, size: size, line: line, first: r.text.firstLine });
		S.quote = look(style('Long Quotation', S.normal), { font: f, size: r.quote.size, line: r.quote.line, left: r.quote.left });
		S.bib = look(style('Bibliography', S.normal), { font: f, size: size, line: line, jc: 'left', left: r.bibliography.hanging, first: -r.bibliography.hanging });
		S.h = [1, 2, 3].map(n => look(style('Heading ' + n, S.normal), { font: f, size: n === 1 ? 14 : 12, line: line, bold: true, jc: 'left', keepNext: true, before: 12, after: 6 }));
		S.h.forEach((s, i) => s.GetParaPr().SetOutlineLvl(i));
		S.plainHead = look(style('Chapter without number', S.normal), { font: f, size: 14, line: line, bold: true, jc: 'left', keepNext: true, before: 12, after: 6 });
		S.plainHead.GetParaPr().SetOutlineLvl(0);
		// Not in the table of contents
		S.front = look(style('Front Heading', S.normal), { font: f, size: 14, line: line, bold: true, jc: 'left', keepNext: true, after: 12 });
		S.group = look(style('Bibliography Group', S.normal), { font: f, size: 12, line: line, bold: true, jc: 'left', keepNext: true, before: 6 });
		S.titleTop = look(style('Title Page', S.normal), { font: f, size: 12, line: line, jc: 'center' });
		S.titleInfo = look(style('Title Page Details', S.normal), { font: f, size: 12, line: line, jc: 'left' });
		look(style('footnote text', S.normal), { font: f, size: 10, line: 1 });
		[1, 2, 3].forEach(n => look(style('toc ' + n, S.normal), { font: f, size: size, line: line, jc: 'left', left: (n - 1) * 0.75 }));

		// Enter leads from a heading or long quotation to a paragraph without indent, and from there to an indented one
		S.h.concat([S.plainHead, S.quote]).forEach(s => next(s, S.first));
		next(S.first, S.body); next(S.body, S.body); next(S.bib, S.bib);
		return S;
	}
	function numberHeadings(S) {
		const has = S.h[0].GetParaPr().GetNumPr && S.h[0].GetParaPr().GetNumPr();
		if (has) return;
		const num = doc.CreateNumbering('numbered');
		['%1.', '%1.%2.', '%1.%2.%3.'].forEach(function (t, i) {
			const l = num.GetLevel(i);
			l.SetCustomType('decimal', t, 'left');
			l.SetSuff('space');
			l.GetParaPr().SetIndLeft(0); l.GetParaPr().SetIndFirstLine(0);
			l.LinkWithStyle(S.h[i]);
		});
	}
	function margins(r) {
		doc.GetSections().forEach(function (s) {
			s.SetPageSize(cm(r.page.width), cm(r.page.height));
			s.SetPageMargins(cm(r.page.left), cm(r.page.top), cm(r.page.right), cm(r.page.bottom));
			s.SetHeaderDistance(cm(1)); s.SetFooterDistance(cm(1));
		});
	}

	// ---- blocks the panel owns ----------------------------------------------------------------
	function owned(tag) {
		return doc.GetContentControlsByTag(tag).filter(c => className(c) === 'blockLvlSdt')[0] || null;
	}
	function para(s, parts, set) {
		const p = Api.CreateParagraph();
		if (s) p.SetStyle(s);
		(typeof parts === 'string' ? [[parts, false]] : parts || []).forEach(function (x) {
			if (!x[0]) return;
			const run = Api.CreateRun();
			run.AddText(x[0]);
			if (x[1]) run.SetItalic(true);
			p.AddElement(run);
		});
		if (set) set(p);
		return p;
	}
	function fill(control, paragraphs) {
		const c = control.GetContent();
		c.RemoveAllElements();
		paragraphs.forEach((p, i) => c.AddElement(i, p));
		while (c.GetElementsCount() > paragraphs.length) if (c.RemoveElement(c.GetElementsCount() - 1) === false) break;
	}
	/** *stars* in the title of the paper mark the title of a work */
	const starred = t => t.split('*').map((x, i) => [x, i % 2 === 1]);
	function control(tag, alias) {
		const c = Api.CreateBlockLvlSdt();
		c.SetTag(tag); c.SetAlias(alias);
		if (c.SetAppearance) c.SetAppearance('hidden');
		return c;
	}

	// ---- title page and declaration -------------------------------------------------------------
	function titlePage(a, S) {
		const r = a.rules, f = a.fields, out = [];
		const big = p => { p.SetFontSize(28); eachRun(p, x => x.SetLanguage('de-DE')); };
		r.university.forEach(t => out.push(para(S.titleTop, t, big)));
		out.push(para(S.titleTop, starred(f.title || '[Title]'), p => { p.SetFontSize(28); p.SetBold(true); p.SetSpacingBefore(20 * 110); }));
		[a.german ? 'Hausarbeit für' : 'Term Paper for', f.course || '[Course title]', f.term || '[Summer Term/Winter Term 20**]', f.lecturer || '[Lecturer, full name with titles]']
			.forEach(t => out.push(para(S.titleTop, t)));
		// The details stand at the bottom of the page. One line of 14 pt bold holds about 48 characters.
		const lines = Math.max(1, Math.ceil((f.title || '').length / 48));
		const free = (r.page.height - r.page.top - r.page.bottom) / 2.54 * 72 - 110 - (2 + lines) * 24.2 - 10 * 20.7;
		[f.name || '[Name Surname]', f.student || '[Student ID number]', f.street || '[Street]', f.city || '[Postal code and city]', f.email || '[University email address]', f.date || '[Place, date of submission]']
			.forEach((t, i) => out.push(para(S.titleInfo, t, p => { if (!i) p.SetSpacingBefore(20 * Math.max(12, Math.floor(free - 14))); })));
		return out;
	}
	function declaration(a, S) {
		const d = a.rules.declaration, german = p => eachRun(p, x => x.SetLanguage('de-DE'));
		const gap = n => p => { german(p); p.SetSpacingBefore(20 * n); };
		return [
			para(S.front, d.title, p => { german(p); p.SetPageBreakBefore(true); }),
			para(S.first, d.before, german),
			para(S.first, starred(a.fields.title || '[Title]'), p => { p.SetJc('center'); p.SetSpacingBefore(240); p.SetSpacingAfter(240); }),
			para(S.first, d.after, german),
			para(S.first, d.thesis, gap(12)),
			para(S.first, a.fields.name || '', p => { p.SetSpacingBefore(20 * 48); p.SetJc('left'); }),
			para(S.first, d.name, p => { german(p); p.SetJc('left'); }),
			para(S.first, d.sign, p => { german(p); p.SetJc('left'); p.SetSpacingBefore(20 * 60); })
		];
	}
	function eachRun(p, fn) {
		for (let i = 0; i < p.GetElementsCount(); i++) { const e = p.GetElement(i); if (className(e) === 'run') fn(e); }
	}

	/** Every paragraph of the main text, tables and content controls included */
	function everyParagraph(fn) {
		for (let i = 0; i < doc.GetElementsCount(); i++) {
			const e = doc.GetElement(i), c = className(e);
			if (c === 'paragraph') fn(e);
			else if (e.GetAllParagraphs) e.GetAllParagraphs().forEach(fn);
		}
	}
	/** One list of paragraphs for each footnote */
	function footnotes() {
		return doc.GetFootnotesFirstParagraphs().map(function (p) {
			const list = [];
			for (let n = p; n && className(n) === 'paragraph'; n = n.GetNext()) list.push(n);
			return list;
		});
	}

	// ---- commands -------------------------------------------------------------------------------
	const C = {};

	C.isEmpty = () => {
		for (let i = 0; i < doc.GetElementsCount(); i++) {
			const e = doc.GetElement(i);
			if (className(e) !== 'paragraph' || text(e).trim()) return false;
		}
		return true;
	};

	/** Margins and styles for a document that already has text */
	C.format = function (a) {
		if (a.state) C.save(a);
		const S = styles(a);
		numberHeadings(S); margins(a.rules);
		const byName = { 'Normal': 1, 'Body Text': 1, 'First Paragraph': 1, 'No Spacing': 1, 'List Paragraph': 0 };
		let before = 'heading', changed = 0, list = false;
		for (let i = 0; i < doc.GetElementsCount(); i++) {
			const p = doc.GetElement(i);
			if (className(p) !== 'paragraph') { before = 'other'; continue; }
			const n = styleName(p), has = text(p).trim();
			if (level(p)) {
				const back = /^(\d+\.?\s+)?(bibliography|works cited|works consulted|references)\s*$/i.test(has);
				list = back || (list && level(p) > 1);
				p.ClearDirectFormatting();
				if (back) p.SetStyle(S.plainHead);
				// Numbers typed by hand would stand next to the automatic ones
				const typed = text(p).match(/^\s*\d+(\.\d+)*\.?\s+(?=\S)/);
				if (typed) cut(p, 0, typed[0].length);
				before = 'heading'; continue;
			}
			if (n === 'Long Quotation' || n === 'Quote' || n === 'Intense Quote') {
				p.ClearDirectFormatting();
				p.SetStyle(S.quote); before = 'quote'; continue;
			}
			if (!byName[n] || (p.GetNumbering && p.GetNumbering())) { before = 'other'; continue; }
			// Text above the first heading may be an own title page: leave its look alone
			if (!has || (a.keepFront && !C.seenHeading(i))) continue;
			p.ClearDirectFormatting();
			p.SetStyle(list ? S.bib : before === 'heading' || before === 'quote' ? S.first : S.body);
			before = 'text'; changed++;
		}
		return changed;
	};
	C.seenHeading = function (i) {
		for (let k = 0; k < i; k++) { const e = doc.GetElement(k); if (className(e) === 'paragraph' && level(e)) return true; }
		return false;
	};

	/** Title page, declaration, contents and numbered pages; a skeleton of chapters when the document is empty */
	C.setup = function (a) {
		if (a.state) C.save(a);
		const empty = C.isEmpty(), S = styles(a);
		numberHeadings(S);
		if (owned(TAG.title) || owned(TAG.declaration)) return C.front(Object.assign({}, a, { state: null }), S);
		if (!empty) C.format(Object.assign({}, a, { keepFront: true, state: null }));

		const title = control(TAG.title, 'Title page'), decl = control(TAG.declaration, 'Declaration');
		doc.AddElement(0, title); doc.AddElement(1, decl);
		fill(title, titlePage(a, S)); fill(decl, declaration(a, S));
		const contents = para(S.front, 'Contents', p => p.SetPageBreakBefore(true)), toc = para(S.first, ''), last = para(S.first, '');
		doc.AddElement(2, contents); doc.AddElement(3, toc); doc.AddElement(4, last);
		if (empty) {
			const items = [
				para(S.h[0], 'Introduction'), para(S.first, ''),
				para(S.h[0], '[Name of the theory chapter]'), para(S.first, ''),
				para(S.h[0], '[Name of the analysis chapter]'), para(S.first, ''),
				para(S.h[0], 'Conclusion'), para(S.first, ''),
				para(S.plainHead, 'Bibliography', p => p.SetPageBreakBefore(true))
			];
			items.forEach((p, i) => doc.AddElement(5 + i, p));
			const bib = control(TAG.bibliography, 'Bibliography');
			doc.AddElement(5 + items.length, bib);
			fill(bib, [para(S.bib, 'Sources you cite appear here, sorted.')]);
		}
		// The section break puts the introduction on a new page with the number 1
		const front = doc.CreateSection(last), main = doc.GetFinalSection();
		margins(a.rules);
		main.SetType('nextPage'); main.SetStartPageNumber(1); main.SetTitlePage(false); front.SetTitlePage(false);
		front.GetHeader('default', true).RemoveAllElements();
		pageNumber(main, S);
		toc.GetRange().AddField('TOC \\o "1-3" \\h \\z \\t "Chapter without number,1"');
		doc.UpdateAllTOC(false);
		// Ready to write: the cursor waits below "Introduction"
		for (let i = 0; empty && i < doc.GetElementsCount(); i++) {
			const e = doc.GetElement(i);
			if (className(e) === 'paragraph' && level(e)) { doc.GetElement(i + 1).MoveCursorToChar(0); break; }
		}
		return { empty: empty };
	};
	function pageNumber(section, S) {
		const h = section.GetHeader('default', true);
		h.RemoveAllElements();
		const p = h.GetElement(0);
		p.SetStyle(S.first); p.SetJc('right'); p.AddPageNumber();
	}
	/** Rewrites title page and declaration after the details changed */
	C.front = function (a, S) {
		if (a.state) C.save(a);
		S = S || styles(a);
		const t = owned(TAG.title), d = owned(TAG.declaration);
		if (t) fill(t, titlePage(a, S));
		if (d) fill(d, declaration(a, S));
		return { updated: !!(t || d) };
	};
	C.updateContents = () => { doc.UpdateAllTOC(false); return true; };

	/** The plain description of the document that checks.js works on */
	C.read = function () {
		const blocks = [];
		let front = false;
		const sections = doc.GetSections().length;
		const page = (p, end) => { const r = p.GetRange(); const n = r ? (end ? r.GetEndPage() : r.GetStartPage()) : 0; return (typeof n === 'number' ? n : 0) + 1; };
		const tagged = owned(TAG.title);
		const frontSection = tagged && sections > 1;
		for (let i = 0; i < doc.GetElementsCount(); i++) {
			const e = doc.GetElement(i), c = className(e);
			if (c === 'paragraph') {
				const s = !!e.GetSection && sections > 1 && isSectionEnd(e, doc.GetElement(i + 1));
				blocks.push({ i: i, kind: 'p', level: level(e), style: styleName(e), text: text(e), page: page(e), endPage: page(e, true), section: s, part: '' });
				if (s && frontSection && !front) { front = true; blocks.forEach(b => { b.part = 'front'; }); }
			} else if (c === 'blockLvlSdt') {
				const tag = e.GetTag(), part = tag === TAG.bibliography ? 'bibliography' : tag === TAG.title || tag === TAG.declaration ? 'front' : isContents(e) ? 'front' : '';
				e.GetAllParagraphs().forEach(p => blocks.push({ i: i, kind: 'sdt', level: part ? 0 : level(p), style: styleName(p), text: text(p), page: page(p), endPage: page(p, true), part: part }));
			} else if (c === 'table') {
				for (let r = 0; r < e.GetRowsCount(); r++) {
					const row = e.GetRow(r);
					for (let k = 0; k < row.GetCellsCount(); k++) row.GetCell(k).GetContent().GetAllParagraphs().forEach(p => blocks.push({ i: i, kind: 'table', level: 0, style: styleName(p), text: text(p), page: page(p), endPage: page(p, true), part: '' }));
				}
			}
		}
		const notes = footnotes().map(list => list.map(p => text(p).trim()).join(' '));
		return { blocks: blocks, notes: notes, state: C.load(), hasFront: !!tagged, empty: C.isEmpty() };
	};
	function isSectionEnd(a, b) {
		if (!b) return false;
		const x = a.GetSection(), y = b.GetSection ? b.GetSection() : className(b) === 'blockLvlSdt' && b.GetAllParagraphs()[0] ? b.GetAllParagraphs()[0].GetSection() : null;
		return !!(x && y && JSON.stringify(x.ToJSON()) !== JSON.stringify(y.ToJSON()));
	}
	function isContents(e) {
		const p = e.GetAllParagraphs()[0], q = e.GetAllParagraphs()[1];
		return !!((p && /^toc/i.test(styleName(p))) || (q && /^toc/i.test(styleName(q))));
	}

	/** Selects the place a check points to */
	C.go = function (a) {
		const hit = function (p) {
			let at = -1;
			for (let n = 0; n <= (a.nth || 0); n++) at = text(p).indexOf(a.find, at + 1);
			if (at < 0) at = text(p).indexOf(a.find);
			const r = at < 0 ? null : p.GetCharRange(at, at + a.find.length);
			if (r) r.Select();
			return !!r;
		};
		if (typeof a.i !== 'number') return footnotes().some(list => list.some(hit));
		const e = doc.GetElement(a.i);
		if (!e) return false;
		const list = className(e) === 'paragraph' ? [e] : e.GetAllParagraphs ? e.GetAllParagraphs() : [];
		if (a.find) return list.some(hit);
		if (list[0]) list[0].Select();
		return !!list[0];
	};
	C.footnote = function () {
		if (doc.GetCurrentFootEndnote()) return { error: 'The cursor is already in a footnote.' };
		doc.AddFootnote();
		return {};
	};

	// ---- long quotation -------------------------------------------------------------------------
	C.quote = function (a) {
		if (doc.GetCurrentFootEndnote()) return { error: 'A long quotation belongs in the text, not in a footnote.' };
		const S = { quote: doc.GetStyle('Long Quotation'), first: doc.GetStyle('First Paragraph') };
		if (!S.quote || !S.first) { const all = styles(a); S.quote = all.quote; S.first = all.first; }
		const r = doc.GetRangeBySelect(), chosen = r ? r.GetAllParagraphs() : [], list = chosen.length ? chosen : [doc.GetCurrentParagraph()];
		if (!list[0]) return { error: 'Put the cursor into the quotation first.' };
		if (list.every(p => styleName(p) === 'Long Quotation')) {
			list.forEach(p => p.SetStyle(S.first));
			return { undone: true };
		}
		if (list.some(p => level(p))) return { error: 'A heading cannot be a long quotation.' };
		let target = list;
		const p = list[0], all = text(p), sel = list.length === 1 && p.GetSelectedChars();
		if (sel && all.slice(sel.Start, sel.End).trim() && all.slice(sel.Start, sel.End).trim() !== all.trim()) {
			// Part of a paragraph: split it off, the end first
			if (all.slice(sel.End).trim()) { split(p, sel.End); const rest = p.GetNext(); trimStart(rest); rest.SetStyle(S.first); }
			if (all.slice(0, sel.Start).trim()) { split(p, sel.Start); target = [p.GetNext()]; trimEnd(p); }
			trimStart(target[0]); trimEnd(target[0]);
		}
		target.forEach(function (p) { p.ClearDirectFormatting(); p.SetStyle(S.quote); });
		stripQuotes(target);
		const after = target[target.length - 1].GetNext();
		if (after && className(after) === 'paragraph' && /^(Body Text|Normal)$/.test(styleName(after))) after.SetStyle(S.first);
		target[target.length - 1].MoveCursorToChar(text(target[target.length - 1]).length);
		return { done: true };
	};
	function cut(p, a, b) { const r = p.GetCharRange(a, b); if (r) r.Delete(); }
	function split(p, pos) { p.MoveCursorToChar(pos); doc.InsertParagraphBreak(); }
	function trimStart(p) { const n = text(p).search(/\S/); if (n > 0) cut(p, 0, n); }
	function trimEnd(p) { const t = text(p), n = t.trimEnd().length; if (n && n < t.length) cut(p, n, t.length); }
	/** The outer double marks go. Marks around speech inside stay single. */
	function stripQuotes(list) {
		const first = list[0], last = list[list.length - 1], end = text(last);
		if (!/^\s*[“"„]/.test(text(first))) return;
		const close = Math.max(end.lastIndexOf('”'), end.lastIndexOf('"'));
		if (close > 0) cut(last, close, close + 1);
		cut(first, text(first).search(/[“"„]/), text(first).search(/[“"„]/) + 1);
	}

	// ---- quotations with their citation -------------------------------------------------------------
	/** The character next to the cursor; '' at the edge of a paragraph */
	function near(left) {
		let t = '';
		// The marks of a citation field are steps without a character
		for (let n = 0; n < 4 && !t; n++) {
			if (left) doc.MoveCursorLeft(1, true); else doc.MoveCursorRight(1, true);
			const r = doc.GetRangeBySelect();
			t = r ? r.GetText({ Numbering: false }) || '' : '';
		}
		if (left) doc.MoveCursorRight(1, false); else doc.MoveCursorLeft(1, false);
		return /^[\r\n]/.test(t) || (left && /[\r\n]$/.test(t)) ? '' : left ? t.slice(-1) : t.slice(0, 2);
	}
	/** Where nothing may be inserted: headings and the parts the panel writes itself */
	function refuse(p) {
		if (!p) return 'Put the cursor into your text first.';
		if (level(p)) return 'The cursor is in a heading. Put it into your text.';
		const c = p.GetParentContentControl && p.GetParentContentControl();
		if (c && c.GetTag && String(c.GetTag()).indexOf('cleanoffice-') === 0) return 'The panel writes this part itself. Put the cursor into your text.';
		return '';
	}
	/** Text at the cursor, with a space before it where one is missing. Returns whether a space has to follow the citation. */
	C.lead = function (a) {
		const p = doc.GetCurrentParagraph(), no = refuse(p);
		if (no) return { error: no };
		const sel = doc.GetRangeBySelect();
		if (sel && (sel.GetText() || '').length) doc.MoveCursorRight(1, false);
		const before = near(true), after = near(false);
		const put = (before && !/[\s(\[\u201C\u2018\u2014]$/.test(before) ? ' ' : '') + (a.text ? a.text + ' ' : '');
		if (put) doc.EnterText(put);
		return { space: /^[\p{L}\p{N}\u201C(\[]/u.test(after) };
	};
	C.space = () => { doc.EnterText(' '); doc.MoveCursorLeft(1, false); return true; };
	/** A long quotation in a paragraph of its own at the cursor. The text around it closes up without empty lines. */
	C.blockQuote = function (a) {
		const p = doc.GetCurrentParagraph(), no = refuse(p);
		if (no) return { error: no };
		const S = { quote: doc.GetStyle('Long Quotation'), first: doc.GetStyle('First Paragraph') };
		if (!S.quote || !S.first) { const all = styles(a); S.quote = all.quote; S.first = all.first; }
		const sel = doc.GetRangeBySelect();
		if (sel && (sel.GetText() || '').length) doc.MoveCursorRight(1, false);
		let q = p;
		if (text(p).trim()) {
			doc.InsertParagraphBreak();
			const n = p.GetNext();
			if (!text(n).trim()) q = n;
			else {
				if (text(p).trim()) q = p.InsertParagraph(Api.CreateParagraph(), 'after', true);
				trimStart(n); n.SetStyle(S.first);
			}
			if (q !== p) trimEnd(p);
		}
		q.ClearDirectFormatting(); q.SetStyle(S.quote);
		q.MoveCursorToChar(text(q).length);
		doc.EnterText(a.text + ' ');
		return { done: true };
	};
	/** After a citation was taken out: the space before it goes too */
	C.closeUp = function () {
		if (near(true) !== ' ') return true;
		const after = near(false);
		if (after && !/^[\s.,;:!?)\]]/.test(after)) return true;
		doc.MoveCursorLeft(1, true);
		const r = doc.GetRangeBySelect(); if (r) r.Delete();
		return true;
	};

	// ---- sources ----------------------------------------------------------------------------------
	const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
	/** The sources live inside the document, so they travel with the file */
	C.load = function () {
		const parts = doc.GetCustomXmlParts().GetByNamespace(NS);
		if (!parts || !parts.length) return null;
		const m = parts[0].GetXml().match(/<paper[^>]*>([\s\S]*)<\/paper>/);
		try { return m ? JSON.parse(decodeURIComponent(unesc(m[1]).trim())) : null; } catch (e) { return null; }
	};
	C.save = function (a) {
		const all = doc.GetCustomXmlParts();
		(all.GetByNamespace(NS) || []).forEach(p => p.Delete());
		all.Add('<?xml version="1.0" encoding="UTF-8"?><paper xmlns="' + NS + '">' + esc(encodeURIComponent(JSON.stringify(a.state))) + '</paper>');
		return true;
	};

	/** Titles in citations are italic. A field only takes plain text, so this comes afterwards. */
	function italicTitles(cites) {
		const seen = {}, wanted = cites.filter(c => !seen[c.text] && (seen[c.text] = 1));
		if (!wanted.length) return;
		const visit = function (p) {
			const t = text(p);
			wanted.forEach(function (c) {
				for (let at = t.indexOf(c.text); at >= 0; at = t.indexOf(c.text, at + 1)) {
					const all = p.GetCharRange(at, at + c.text.length);
					if (all) all.SetItalic(false);
					c.italics.forEach(x => { const r = p.GetCharRange(at + x[0], at + x[1]); if (r) r.SetItalic(true); });
				}
			});
		};
		everyParagraph(visit);
		footnotes().forEach(list => list.forEach(visit));
	}

	/** a.cites: [{text, italics: [[from, to]]}], a.groups: [{heading, entries: [{parts}]}], a.state */
	C.references = function (a) {
		C.save(a);
		italicTitles(a.cites || []);
		doc.RemoveSelection();
		const S = { bib: doc.GetStyle('Bibliography'), group: doc.GetStyle('Bibliography Group'), head: doc.GetStyle('Chapter without number') };
		if (!S.bib || !S.group || !S.head) { const all = styles(a); S.bib = all.bib; S.group = all.group; S.head = all.plainHead; }
		let box = owned(TAG.bibliography);
		const items = [];
		(a.groups || []).forEach(function (g) {
			if (g.heading) items.push(para(S.group, g.heading));
			g.entries.forEach(e => items.push(para(S.bib, e.parts)));
		});
		if (!box) {
			if (!items.length) return true;
			let at = -1;
			for (let i = 0; i < doc.GetElementsCount(); i++) {
				const e = doc.GetElement(i);
				if (className(e) === 'paragraph' && level(e) === 1 && /^(bibliography|works cited)/i.test(text(e).trim())) at = i;
			}
			if (at < 0) { doc.Push(para(S.head, 'Bibliography', p => p.SetPageBreakBefore(true))); at = doc.GetElementsCount() - 1; }
			box = control(TAG.bibliography, 'Bibliography');
			doc.AddElement(at + 1, box);
		}
		fill(box, items.length ? items : [para(S.bib, 'Sources you cite appear here, sorted.')]);
		return true;
	};
	return C;
}
if (typeof module === 'object' && module.exports) module.exports = PAPER_EDITOR;
