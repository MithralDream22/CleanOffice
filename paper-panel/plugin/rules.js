/*
 * The rules of the "Guideline for Term Papers in Literary & Cultural Studies"
 * (University of Bonn, August 2024) as plain data. To support another department, add a second set.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.RULES = factory();
})(typeof self !== 'undefined' ? self : this, function () {
	'use strict';
	return {
		name: 'Bonn, Literary & Cultural Studies',
		updated: 'August 2024',
		// Lengths in centimetres, sizes in points
		page: { width: 21, height: 29.7, left: 4, right: 2, top: 2, bottom: 2 },
		text: { font: 'Times New Roman', size: 12, line: 1.5, firstLine: 1 },
		quote: { size: 10, left: 1.5, line: 1, moreThanLines: 3 },
		bibliography: { hanging: 1 },
		// Characters include spaces and footnotes, and cover the body only
		papers: {
			'ba-paper': { name: 'Term paper, Bachelor', min: 20000, max: 40000, pages: '10–20 pages; 10–15 for “Issues” courses', sources: 10 },
			'ba-thesis': { name: 'Bachelor thesis', min: 70000, max: 120000, pages: '35–60 pages', sources: 35 },
			'ma-paper': { name: 'Term paper, Master', min: 30000, max: 50000, pages: '15–25 pages', sources: 15 },
			'ma-thesis': { name: 'Master thesis', min: 120000, max: 240000, pages: '60–120 pages', sources: 60 },
			'custom': { name: 'As my lecturer said', min: 0, max: 0, pages: '', sources: 10 }
		},
		university: ['Rheinische Friedrich-Wilhelms-Universität Bonn', 'Institut für Anglistik, Amerikanistik und Keltologie'],
		declaration: {
			title: 'Selbständigkeitserklärung',
			before: 'Ich versichere hiermit, dass die Prüfungsleistung mit dem Thema',
			after: 'von mir selbst und ohne jede unerlaubte Hilfe angefertigt wurde, dass sie weder an einer anderen Hochschule noch an dieser Universität als Prüfung vorgelegen hat und dass sie weder ganz noch in Auszügen veröffentlicht worden ist. Die Stellen der Prüfungsleistung – einschließlich Tabellen, Karten, Abbildungen usw. –, die anderen Werken dem Wortlaut oder dem Sinn nach entnommen sind, habe ich in jedem einzelnen Fall kenntlich gemacht.',
			thesis: 'Falls es sich bei der Prüfungsleistung um eine Bachelor- oder Masterarbeit handelt, bei der neben der dreifachen schriftlichen Ausfertigung die Einreichung einer digitalen Fassung zu erfolgen hat, versichere ich ferner, dass der Inhalt der Textdatei der digitalen Fassung identisch mit der eingereichten schriftlichen Ausfertigung ist.',
			name: 'Vor- und Nachname in Druckbuchstaben',
			sign: 'Ort, Datum, Unterschrift'
		},
		emphasisAdded: ['my emphasis', 'emphasis added', 'my italics', 'italics added'],
		emphasisOriginal: ['emphasis in original', 'original emphasis', 'italics in original', 'original italics']
	};
});
