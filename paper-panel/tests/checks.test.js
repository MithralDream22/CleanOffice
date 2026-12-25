const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../plugin/checks.js'), R = require('../plugin/rules.js');
let n = 0;
const p = (text, o) => ({ i: n++, kind: 'p', level: 0, style: 'Body Text', text, page: 4, endPage: 4, part: '', section: false, ...o });
const h = (text, level = 1) => p(text, { level, style: 'Heading ' + level });
const front = text => p(text, { part: 'front' });
const ids = (blocks, notes, o) => C.run(blocks, notes || [], { variety: 'en-GB', ...o }).map(x => x.id);
const full = 'A sentence. '.repeat(200);
const paper = (...middle) => [h('Introduction'), p(full), ...middle, h('Conclusion'), p(full)];

test('length covers the body and the footnotes, not front pages and bibliography', () => {
	const L = C.length([front('Title'), front('Declaration'), h('Introduction'), p('Ten chars.'), h('Bibliography'), p('Tolkien, J.R.R.')], ['A note.']);
	assert.equal(L.chars, 'Introduction'.length + 10 + 7);
	assert.equal(L.noteChars, 7);
	assert.equal(L.words, 1 + 2 + 2);
	assert.equal(L.chapters.length, 1);
	assert.equal(L.pages, 1);
});
test('a paper without headings counts from the first line', () => assert.equal(C.length([p('One two')], []).chars, 7));
test('the appendix and works consulted stay out', () => assert.equal(C.length([h('Introduction'), h('Works Consulted'), p('x'), h('Appendix'), p('y')], []).chars, 12));
test('words with apostrophes and hyphens count once', () => assert.equal(C.words('Tolkien’s well-known ring'), 3));

test('a clean paper has no findings', () => assert.deepEqual(ids(paper(h('Exploration of Masculinity'), p(full))), []));
test('quotation marks', () => assert.deepEqual(ids(paper(p('He says "no" here. It is so. It ends.'))), ['quotes']));
test('contractions count outside quotations only', () => {
	assert.deepEqual(ids(paper(p('It doesn’t end. It is so. It ends.'))), ['contractions']);
	assert.deepEqual(ids(paper(p('He says “It doesn’t end” here. It is so. Tolkien’s ring ends.'))), []);
});
test('dashes follow the variety of English', () => {
	assert.deepEqual(ids(paper(p('The ring - a burden - ends. It is so. It ends.'))), ['dash']);
	assert.deepEqual(ids(paper(p('The ring—a burden—ends. It is so. It ends.'))), ['dash-mix']);
	assert.deepEqual(ids(paper(p('The ring—a burden—ends. It is so. It ends.')), [], { variety: 'en-US' }), []);
});
test('structure', () => {
	assert.deepEqual(ids(paper(h('Theory'), p(full))), ['vague']);
	assert.deepEqual(ids(paper(h('Rings of Power'), p(full), h('One ring', 2), p(full))), ['single']);
	assert.deepEqual(ids(paper(h('Rings of Power'), p(full), h('One', 2), p(full), h('Two', 2), p(full))), []);
	assert.deepEqual(ids(paper(h('Rings of Power'), p('Short. Very short. Too short.'))), ['short-chapter']);
	assert.deepEqual(ids([h('Rings of Power'), p(full)]), ['intro', 'conclusion']);
});
test('paragraphs', () => {
	assert.deepEqual(ids(paper(p('Only one sentence, by J.R.R. Tolkien, e.g. this.'))), ['short-paragraph']);
	assert.deepEqual(ids(paper(p(''))), ['empty']);
	assert.deepEqual(ids(paper(p('He lies:'), p('A long text.', { style: 'Long Quotation' }), p('So he does.'))), []);
	assert.deepEqual(ids(paper(p('He says “' + 'word '.repeat(60) + '” so. It is long. It ends.'))), ['long-quote']);
});
test('footnotes are whole sentences', () => assert.deepEqual(ids(paper(), ['see above', 'This is fine.']), ['note-stop']));
test('sources', () => assert.deepEqual(ids(paper(), [], { sources: ['Larsen'], missing: ['Porter: year'], citedCount: 2, minSources: 10 }), ['uncited', 'missing', 'few']));
test('ranges of the guideline', () => {
	assert.deepEqual(Object.values(R.papers).slice(0, 4).map(x => [x.min, x.max]), [[20000, 40000], [70000, 120000], [30000, 50000], [120000, 240000]]);
	assert.deepEqual([R.page.left, R.page.right, R.page.top, R.page.bottom], [4, 2, 2, 2]);
});
