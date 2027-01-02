/*
 * CleanOffice: the Paper tab in the toolbar. It opens the paper sidebar and has a
 * button for each thing the sidebar can do.
 *
 * SPDX-License-Identifier: AGPL-3.0-only
 */
/* global Asc */
(function () {
	'use strict';
	const PANEL = 'asc.{3C1E7F52-6B0A-4D1D-9C57-0A7E5B1D5E57}';
	const BUTTONS = [
		{ id: 'panel', text: 'Sidebar', hint: 'Shows or hides the Paper sidebar on the right' },
		{ id: 'paper', text: 'Set up paper', hint: 'Title page, margins, styles, contents and page numbers', separator: true },
		{ id: 'quotes', text: 'Quotes', hint: 'Quotes imported from TrueScribe', separator: true },
		{ id: 'sources', text: 'Sources', hint: 'Your sources and the bibliography' },
		{ id: 'cite', text: 'Cite', hint: 'Puts a citation at the cursor', separator: true },
		{ id: 'quote', text: 'Long quotation', hint: 'Sets the paragraph or the selected text as a long quotation' },
		{ id: 'note', text: 'Footnote', hint: 'Puts a footnote at the cursor' },
		{ id: 'length', text: 'Length', hint: 'Characters, words and pages', separator: true },
		{ id: 'check', text: 'Check', hint: 'Checks the paper against the guideline' }
	];
	const run = action => Asc.plugin.executeMethod('RunPlugin', [PANEL, action]);

	let started = false;
	Asc.plugin.init = function () {
		if (started) return;
		started = true;
		this.executeMethod('AddToolbarMenuItem', [{
			guid: this.guid,
			tabs: [{
				id: 'cleanoffice-paper',
				text: 'Paper',
				items: BUTTONS.map(b => Object.assign({ type: 'button', icons: 'icons/' + b.id + '_%theme-type%(light|dark).svg', lockInViewMode: true }, b))
			}]
		}]);
	};
	Asc.plugin.button = function () {};
	// Opening the tab opens the sidebar too. "show" leaves it as it is when it is already there.
	Asc.plugin.event_onToolbarTabClick = function () { run('show'); };
	Asc.plugin.event_onToolbarMenuClick = function (id) { run(id === 'panel' ? '' : id); };
})();
