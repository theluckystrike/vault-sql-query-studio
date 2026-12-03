import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'row-limit-scale',
		line: 'Return up to 5,000 query rows instead of the 50-row free preview cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (result.truncated && !isPro()) { proNotice(ROW_LIMIT_PRO_LEAD); }',
		},
	},
	{
		id: 'saved-queries',
		line: 'Store up to 100 named SQL query presets instead of the 3-query free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.plugin.settings.savedQueries.length >= FREE_MAX_SAVED_QUERIES && !isPro()) { proNotice(SAVED_QUERIES_PRO_LEAD); return; }',
		},
	},
	{
		id: 'csv-json-export',
		line: 'Write RFC-4180 CSV and structured JSON query results straight into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(RESULT_EXPORT_PRO_LEAD); return; }',
		},
	},
];
