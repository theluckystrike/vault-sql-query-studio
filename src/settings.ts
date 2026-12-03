import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import type VaultSqlQueryStudioPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface SavedSqlQuery {
	name: string;
	sql: string;
}

export interface VaultSqlQueryStudioSettings {
	defaultQuery: string;
	exportFolder: string;
	savedQueries: SavedSqlQuery[];
}

export const DEFAULT_SETTINGS: VaultSqlQueryStudioSettings = {
	defaultQuery: 'SELECT file.name, status, priority FROM notes ORDER BY file.name ASC LIMIT 25',
	exportFolder: 'SQL-Exports',
	savedQueries: [
		{
			name: 'Status summary',
			sql: 'SELECT status, COUNT(*) AS total FROM notes GROUP BY status ORDER BY total DESC',
		},
	],
};

export function normalizeSettings(
	raw: Partial<VaultSqlQueryStudioSettings> | null | undefined,
): VaultSqlQueryStudioSettings {
	const saved = Array.isArray(raw?.savedQueries)
		? raw.savedQueries
				.filter(
					(q): q is SavedSqlQuery =>
						Boolean(q) && typeof q.name === 'string' && typeof q.sql === 'string',
				)
				.map((q) => ({ name: q.name.trim(), sql: q.sql.trim() }))
				.filter((q) => q.name && q.sql)
		: DEFAULT_SETTINGS.savedQueries;

	return {
		defaultQuery:
			typeof raw?.defaultQuery === 'string' && raw.defaultQuery.trim()
				? raw.defaultQuery.trim()
				: DEFAULT_SETTINGS.defaultQuery,
		exportFolder:
			typeof raw?.exportFolder === 'string' && raw.exportFolder.trim()
				? raw.exportFolder.trim()
				: DEFAULT_SETTINGS.exportFolder,
		savedQueries: saved,
	};
}

export class VaultSqlQueryStudioSettingTab extends PluginSettingTab {
	private plugin: VaultSqlQueryStudioPlugin;

	constructor(app: App, plugin: VaultSqlQueryStudioPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Query Studio defaults',
				items: [
					{
						name: 'Default SQL query',
						desc: 'Initial SQL query loaded when you open Vault SQL Query Studio.',
						control: {
							type: 'text',
							key: 'defaultQuery',
							placeholder: 'SELECT file.name, status FROM notes LIMIT 25',
						},
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes RFC-4180 CSV and JSON query results.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'SQL-Exports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const next: Record<string, unknown> = { ...this.plugin.settings, [key]: value };
		this.plugin.settings = normalizeSettings(next);
		await this.plugin.saveSettings();
	}
}
