import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { executeVaultSql, type VaultSqlNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_NOTES: VaultSqlNote[] = [
	{
		path: 'Projects/API-v2.md',
		name: 'API-v2',
		folder: 'Projects',
		tags: ['project'],
		properties: { status: 'active', team: 'Core', budget: 120000 },
	},
	{
		path: 'Projects/Mobile.md',
		name: 'Mobile',
		folder: 'Projects',
		tags: ['project'],
		properties: { status: 'active', team: 'Core', budget: 80000 },
	},
	{
		path: 'Projects/Billing.md',
		name: 'Billing',
		folder: 'Projects',
		tags: ['project'],
		properties: { status: 'shipped', team: 'Revenue', budget: 95000 },
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'row-limit-scale': (el) => {
		demoText(
			el,
			'Query large vaults without hitting the 50-row free preview cap.',
			'Free cap: 50 rows | Pro cap: 5,000 rows per query',
		);
	},
	'saved-queries': (el) => {
		demoText(
			el,
			'Keep up to 100 reusable SQL presets in your vault settings.',
			'SELECT team, COUNT(*) AS projects, SUM(budget) AS total_budget FROM "Projects" GROUP BY team',
		);
	},
	'csv-json-export': (el) => {
		const res = executeVaultSql({
			notes: SAMPLE_NOTES,
			sql: 'SELECT team, COUNT(*) AS projects, SUM(budget) AS total_budget FROM "Projects" GROUP BY team ORDER BY total_budget DESC',
			isPro: true,
		});
		demoText(el, 'RFC-4180 CSV and JSON written straight into your vault.', res.csvExport);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
