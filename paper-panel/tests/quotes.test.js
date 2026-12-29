// Run: node --test "paper-panel/tests/*.test.js"
const test = require('node:test'), assert = require('node:assert/strict');
const Q = require('../plugin/quotes.js'), M = require('../plugin/mla.js'), C = require('../plugin/checks.js');
const show = p => p.map(([t, i]) => i ? '_' + t + '_' : t).join('');
const FILE = { format: 'truescribe-quotes', version: 1, style: 'mla',
	sources: [{ id: 'b1', type: 'article', file: 'x.pdf', authors: 'Thoreau, Henry David', title: 'Walking', container: 'The Atlantic Monthly', volume: '9', issue: '56', year: '1862', pages: '657-674', citation: 'x' }, { id: 'b2', type: 'book', file: 'Scan 12', title: '' }],
	quotes: [{ id: 'q1', source: 'b1', text: 'in Wildness is the  preservation of the World', page: '665', pdfPage: 9, note: 'Use in chapter 2', category: 'Key idea' }, { id: 'q2', source: 'b2', text: 'Other', page: '3', pdfPage: 3 }, { id: 'q3', source: 'nowhere', text: 'lost' }] };
const file = (o) => Q.parse(JSON.stringify({ ...FILE, ...o }));

test('reads a quotes file', () => {
	const f = file();
	assert.equal(f.quotes.length, 2);
	assert.equal(f.quotes[0].text, 'in Wildness is the preservation of the World');
	assert.equal(f.sources[1].title, 'Scan 12');
	assert.equal(show(M.entry(f.sources[0])), 'Thoreau, Henry David. “Walking.” _The Atlantic Monthly_, vol. 9, no. 56, 1862, pp. 657–74.');
	assert.throws(() => Q.parse('@book{x}'), /not a quotes file/);
	assert.throws(() => file({ version: 2 }), /newer/);
});
test('importing again adds only what is new and keeps your changes', () => {
	const st = { sources: [] };
	assert.deepEqual(Q.merge(st, file()), { added: 2, updated: 0, sources: 2 });
	assert.deepEqual(Q.merge(st, file()), { added: 0, updated: 0, sources: 0 });
	st.quotes = st.quotes.filter(q => q.id !== 'q2'); st.removed.push('q2');
	const more = { quotes: [...FILE.quotes, { id: 'q4', source: 'b1', text: 'New', page: '660' }], sources: [{ ...FILE.sources[0], year: '1863' }, { ...FILE.sources[1], title: 'Named now' }] };
	assert.deepEqual(Q.merge(st, file(more)), { added: 1, updated: 0, sources: 0 });
	assert.equal(st.sources[0].year, '1863'); assert.equal(st.sources[1].title, 'Named now');
	st.sources[0].title = 'Walking, mine';
	Q.merge(st, file());
	assert.equal(st.sources[0].title, 'Walking, mine');
});
test('a source that is already in the paper is used, not doubled', () => {
	const st = { sources: [{ id: 's1', type: 'article', authors: 'Thoreau, Henry D.', title: 'Walking', year: '1862' }] };
	Q.merge(st, file());
	assert.equal(st.sources.length, 2); assert.equal(st.quotes[0].source, 's1');
});
test('part of a quotation', () => {
	const t = 'one two three four five six.';
	assert.equal(Q.pick(t, 1, 3), 'two three four');
	assert.equal(Q.pick(t, 3, 1), 'two three four');
	assert.equal(Q.pick(t, 0, 5, [[2, 3]]), 'one two [...] five six.');
	assert.equal(Q.pick(t, 0, 5, [[0, 1], [5, 5]]), 'three four five');
	assert.equal(Q.pick(t, 0, 5, [[1, 1], [2, 2], [4, 4]]), 'one [...] four [...] six.');
});
test('marks around and inside', () => {
	assert.equal(Q.inline('Nature is wild.'), '“Nature is wild”');
	assert.equal(Q.inline('He said "go" at once'), '“He said ‘go’ at once”');
	assert.equal(Q.inline('"All of it."'), '“All of it”');
	assert.equal(Q.inline('Is it?'), '“Is it?”');
	assert.equal(Q.inline('said “go'), '“said ‘go’”');
	assert.equal(Q.inline('one [...]'), '“one [...]”');
	assert.equal(Q.inline("Thoreau's walk,"), '“Thoreau’s walk”');
	assert.equal(Q.block('He said "go" at once,'), 'He said “go” at once');
	assert.equal(Q.block('Is it?'), 'Is it?');
});
test('search and suggestions', () => {
	const f = file();
	assert.equal(Q.find(f.quotes, f.sources, 'thoreau wildness').length, 1);
	assert.equal(Q.find(f.quotes, f.sources, 'chapter 2')[0].id, 'q1');
	assert.equal(Q.find(f.quotes, f.sources, '').length, 2);
	assert.equal(Q.matches(f.quotes, f.sources, 'Thoreau on wildness')[0].id, 'q1');
	assert.equal(Q.matches(f.quotes, f.sources, 'Muir').length, 0);
});
test('cf., always in full and placeholders', () => {
	const s = file().sources, a = { source: 'ts-b1', pages: '657' }, cite = l => M.explained(l, s, true).map(x => show(x.parts) + ' ' + x.why);
	assert.deepEqual(cite([a, a, { ...a, pages: '660' }, { ...a, cf: true, pages: '660' }, { ...a, full: true }, { source: 'ts-b1' }]),
		['(Thoreau 657) first', '(ibid.) same', '(ibid. 660) page', '(cf. ibid.) same', '(Thoreau 657) full', '(Thoreau) nopage']);
	assert.deepEqual(cite([a, { find: 'Muir on glaciers' }, a, { find: '' }]), ['(Thoreau 657) first', '(to find: Muir on glaciers) find', '(Thoreau 657) first', '(to find: source) find']);
	assert.deepEqual(cite([{ ...a, cf: true }]), ['(cf. Thoreau 657) first']);
	assert.equal(show(M.entry({ type: 'book', title: 'x', custom: 'My *own* entry' })), 'My _own_ entry');
});
test('the check finds open placeholders, and cf. only where it is not wanted', () => {
	const b = [{ i: 0, kind: 'p', level: 0, style: 'Body Text', text: 'It is so (to find: Muir). It is (cf. Lee 3). It ends.', page: 1, endPage: 1, part: '' }];
	const ids = o => C.run(b, [], o).map(x => x.id).filter(x => x === 'cf' || x === 'find');
	assert.deepEqual(ids({}), ['find', 'cf']); assert.deepEqual(ids({ cf: true }), ['find']);
});
