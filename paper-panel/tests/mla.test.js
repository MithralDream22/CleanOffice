// The expected entries are the examples printed in the Bonn guideline. Run: node --test "paper-panel/tests/*.test.js"
const test = require('node:test'), assert = require('node:assert/strict');
const M = require('../plugin/mla.js');
// Italic text is shown between underscores
const show = p => p.map(([t, i]) => i ? '_' + t + '_' : t).join('');
const is = (s, x) => assert.equal(show(M.entry(s)), x);
const LOTR = { id: 'l', type: 'book', authors: 'Tolkien, J.R.R.', title: 'The Lord of the Rings', origYear: '1954-1955', publisher: 'HarperCollins', year: '2013' };
const HOB = { id: 'h', type: 'book', authors: 'Tolkien, J.R.R.', title: 'The Hobbit', origYear: '1937', publisher: 'HarperCollins', year: '2007' };
const LARSEN = { id: 'k', type: 'chapter', authors: 'Larsen, Kristine', title: 'Medieval Organicism or Modern Feminist Science? Bombadil, Elves, and Mother Nature', container: 'Tolkien and Alterity', editors: 'Vacarro, Christopher; Kisor, Yvette', publisher: 'Palgrave Macmillan', year: '2017', pages: '95-108' };
const HERBERT = { id: 'd', type: 'chapter', authors: 'Herbert, Daniel', title: 'One Franchise to Rule Them All: New Line and The Lord of the Rings', container: 'Maverick Movies: New Line Cinema and the Transformation of American Film', publisher: 'University of California Press', year: '2024', pages: '145-185' };

test('books', () => {
	is({ type: 'book', authors: 'Porter, Lynnette', title: 'Unsung Heroes of the Lord of the Rings: From the Page to the Screen', publisher: 'Bloomsbury', year: '2005' }, 'Porter, Lynnette. _Unsung Heroes of the Lord of the Rings: From the Page to the Screen_. Bloomsbury, 2005.');
	is(HOB, 'Tolkien, J.R.R. _The Hobbit_. 1937. HarperCollins, 2007.');
	is({ type: 'book', editors: 'Vacarro, Christopher; Kisor, Yvette', title: 'Tolkien and Alterity', publisher: 'Palgrave Macmillan', year: '2017' }, 'Vacarro, Christopher, and Yvette Kisor, editors. _Tolkien and Alterity_. Palgrave Macmillan, 2017.');
	is({ type: 'book', authors: 'Kerry, Paul E.; B, C; D, E', title: 'The Ring and the Cross: Christianity and the Lord of the Rings', publisher: 'Fairleigh Dickinson University Press', year: '2010' }, 'Kerry, Paul E., et al. _The Ring and the Cross: Christianity and the Lord of the Rings_. Fairleigh Dickinson University Press, 2010.');
});
test('texts in collections', () => {
	is(LARSEN, 'Larsen, Kristine. “Medieval Organicism or Modern Feminist Science? Bombadil, Elves, and Mother Nature.” _Tolkien and Alterity_, edited by Christopher Vacarro and Yvette Kisor, Palgrave Macmillan, 2017, pp. 95–108.');
	is(HERBERT, 'Herbert, Daniel. “One Franchise to Rule Them All: New Line and The Lord of the Rings.” _Maverick Movies: New Line Cinema and the Transformation of American Film_, University of California Press, 2024, pp. 145–85.');
});
test('journal articles', () => {
	is({ type: 'article', authors: 'Krikorian, Lawrence Vaughan', title: 'Realism in Fantasy: *The Lord of the Rings*', container: 'Mallorn: The Journal of the Tolkien Society', issue: '54', year: '2013', pages: '31-33' }, 'Krikorian, Lawrence Vaughan. “Realism in Fantasy: _The Lord of the Rings_.” _Mallorn: The Journal of the Tolkien Society_, no. 54, 2013, pp. 31–33.');
	is({ type: 'article', authors: 'Hatcher, Melissa McCrory', title: "Finding Woman's Role in 'The Lord of the Rings'", container: 'Mythlore', volume: '25', issue: '3/4 (97/98)', year: '2007', pages: '43-54' }, 'Hatcher, Melissa McCrory. “Finding Woman’s Role in ‘The Lord of the Rings.’” _Mythlore_, vol. 25, no. 3/4 (97/98), 2007, pp. 43–54.');
});
test('online, film, television and reference works', () => {
	is({ type: 'web', authors: 'Winter, Stephen C.', title: "'Speak Friend and Enter'. Gandalf Tries to Enter Moria by the Western Gate but is Thwarted By His Own Cleverness", container: 'Wisdom from The Lord of the Rings', date: '2021-10-23', url: 'https://stephencwinter.com/2021/10/23/speak', accessed: '2024-07-29' }, 'Winter, Stephen C. “‘Speak Friend and Enter’. Gandalf Tries to Enter Moria by the Western Gate but is Thwarted By His Own Cleverness.” _Wisdom from The Lord of the Rings_, 23 October 2021, stephencwinter.com/2021/10/23/speak. Accessed 29 July 2024.');
	const film = { type: 'film', title: 'The Lord of the Rings: The Fellowship of the Ring', director: 'Jackson, Peter', publisher: 'New Line Cinema and Wingnut Productions', year: '2001' };
	is(film, '_The Lord of the Rings: The Fellowship of the Ring_. Directed by Peter Jackson, New Line Cinema and Wingnut Productions, 2001.');
	is({ ...film, authors: 'Gilbert, John', role: 'editor' }, 'Gilbert, John, editor. _The Lord of the Rings: The Fellowship of the Ring_. Directed by Peter Jackson, New Line Cinema and Wingnut Productions, 2001.');
	is({ type: 'tv', title: 'Adar', container: 'The Lord of the Rings: The Rings of Power', creators: 'Payne, JD; McKay, Patrick', season: '1', episode: '3', publisher: 'Amazon Studios', year: '2022' }, '“Adar.” _The Lord of the Rings: The Rings of Power_, created by JD Payne and Patrick McKay, season 1, episode 3, Amazon Studios, 2022.');
	is({ type: 'youtube', title: 'The Hobbit: A Long Expected Autopsy', uploader: 'Lindsay Ellis', date: '2018-03-28', url: 'https://www.youtube.com/watch?v=uTRUQ-RKfUs', accessed: '2024-07-29' }, '“The Hobbit: A Long Expected Autopsy.” _YouTube_, uploaded by Lindsay Ellis, 28 March 2018, youtube.com/watch?v=uTRUQ-RKfUs. Accessed 29 July 2024.');
	is({ type: 'post', handle: '@LOTRFilm', title: 'Corporate greed does not make good storytelling.', date: '2023-03-01', time: '10:54 p.m.', url: 'https://x.com/LOTRFilm/status/1631050415989981186', accessed: '2024-07-29' }, '@LOTRFilm. “Corporate greed does not make good storytelling.” X, 01 Mar. 2023, 10:54 p.m., https://x.com/LOTRFilm/status/1631050415989981186. Accessed 29 July 2024.');
	is({ type: 'dictionary', title: 'Hobbit', container: 'Oxford English Dictionary Online', year: '2023', url: 'https://doi.org/10.1093/OED/1011964085', accessed: '2024-07-29' }, '“Hobbit.” _Oxford English Dictionary Online_. 2023. doi.org/10.1093/OED/1011964085. Accessed 29 July 2024.');
});
test('order: surname, then title without articles, three hyphens for a repeated author', () => {
	const w = { id: 'w', type: 'youtube', title: 'The Hobbit: A Long Expected Autopsy', uploader: 'Lindsay Ellis', date: '2018-03-28', url: 'y' };
	const o = { id: 'o', type: 'book', authors: 'Österreich, Anna', title: 'A Book', publisher: 'P', year: '2001' };
	const g = M.bibliography([LOTR, w, HERBERT, HOB, o, LARSEN], false);
	assert.deepEqual(g[0].entries.map(e => e.id), ['d', 'w', 'k', 'o', 'h', 'l']);
	assert.equal(show(g[0].entries[5].parts), '---. _The Lord of the Rings_. 1954-1955. HarperCollins, 2013.');
	const s = M.bibliography([{ ...LOTR, group: 'primary' }, w, HERBERT], true);
	assert.deepEqual(s.map(x => x.heading), ['Primary Literature', 'Secondary Literature', 'Online Sources']);
});
test('citations in the text', () => {
	const cite = (l, s, i = true) => M.citations(l, s, i).map(show);
	assert.deepEqual(cite([{ source: 'h', pages: '37' }, { source: 'l', pages: '54' }], [HOB, LOTR]), ['(Tolkien, _Hobbit_ 37)', '(Tolkien, _Lord of the Rings_ 54)']);
	assert.deepEqual(cite([{ source: 'l', pages: '247' }, { source: 'l', pages: '247' }, { source: 'l', pages: '290' }, { source: 'd', pages: '161' }, { source: 'l', pages: '5' }], [HOB, LOTR, HERBERT]), ['(Tolkien 247)', '(ibid.)', '(ibid. 290)', '(Herbert 161)', '(Tolkien 5)']);
	assert.deepEqual(cite([{ source: 'd', pages: '161', noName: true, note: 'emphasis added' }, { source: 'k', pages: '95', note: 'emphasis in original', noteBrackets: true }], [HERBERT, LARSEN]), ['(161, emphasis added)', '(Larsen 95) [emphasis in original]']);
	const film = { id: 'f', type: 'film', title: 'The Lord of the Rings: The Fellowship of the Ring', short: 'Fellowship', director: 'Jackson, Peter' };
	assert.deepEqual(cite([{ source: 'f', pages: '01:30:00-01:30:03' }], [film]), ['(_Fellowship_ 01:30:00–01:30:03)']);
	assert.deepEqual(cite([{ source: 'o' }], [{ id: 'o', type: 'dictionary', title: 'Hobbit' }]), ['(“Hobbit”)']);
	assert.deepEqual(cite([{ source: 'gone' }], []), ['(source missing)']);
});
test('import from BibTeX and RIS', () => {
	const b = M.parseImport('@incollection{x, author = {Larsen, Kristine and M{\\"u}ller, J\\\'an}, title = {{Medieval} Organicism}, booktitle = "Tolkien and Alterity", editor={Vacarro, Christopher and Kisor, Yvette}, publisher={Palgrave}, year=2017, pages={95--108}}\n@article{y, author={Doe, A}, title={T}, journal={J}, number=3, year={2001}, pages={1-2}}');
	assert.equal(b.length, 2);
	assert.equal(show(M.entry(b[0])), 'Larsen, Kristine, and Ján Müller. “Medieval Organicism.” _Tolkien and Alterity_, edited by Christopher Vacarro and Yvette Kisor, Palgrave, 2017, pp. 95–108.');
	const r = M.parseImport('TY  - JOUR\r\nAU  - Hatcher, Melissa McCrory\r\nTI  - Finding\r\nT2  - Mythlore\r\nVL  - 25\r\nPY  - 2007\r\nSP  - 43\r\nEP  - 54\r\nER  - \r\n');
	assert.equal(show(M.entry(r[0])), 'Hatcher, Melissa McCrory. “Finding.” _Mythlore_, vol. 25, 2007, pp. 43–54.');
	assert.deepEqual(M.missing({ type: 'book', title: 'x' }), ['publisher', 'year']);
});

test('a long title is shortened at a full word', () => assert.equal(M.shortTitle({ type: 'book', title: 'Unsung Heroes of the Lord of the Rings' }), 'Unsung Heroes'));
