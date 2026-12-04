import { Modal, Notice, Plugin, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	executeVaultSql,
	type SqlQueryResult,
	type VaultSqlNote,
} from './engine';
import { renderSqlResult, VaultSqlQueryStudioModal } from './modal';
import {
	bindPro,
	bindWhatPro,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	RESULT_EXPORT_PRO_LEAD,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	DEFAULT_SETTINGS,
	normalizeSettings,
	VaultSqlQueryStudioSettingTab,
	type VaultSqlQueryStudioSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class VaultSqlQueryStudioPlugin extends Plugin {
	settings: VaultSqlQueryStudioSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: VaultSqlQueryStudioSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new VaultSqlQueryStudioSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('database', 'Open SQL query studio', () => {
			this.openStudioModal();
		});

		this.addCommand({
			id: 'open-sql-query-studio',
			name: 'Open SQL query studio',
			callback: () => {
				this.openStudioModal();
			},
		});

		this.addCommand({
			id: 'copy-sql-markdown-table',
			name: 'Copy default SQL query Markdown table',
			callback: () => {
				void this.copyQueryMarkdownTable(this.settings.defaultQuery);
			},
		});

		this.addCommand({
			id: 'export-sql-results',
			name: 'Export SQL query CSV and JSON to vault',
			callback: () => {
				void this.exportQueryToVault(this.settings.defaultQuery);
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('vault-sql-query-studio', async (source, el) => {
			const sql = source.trim() || this.settings.defaultQuery;
			const result = await this.runSqlQuery(sql);
			renderSqlResult(el, result);
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
	}

	openStudioModal(): void {
		const modal = new VaultSqlQueryStudioModal(this.app, this);
		modal.open();
	}

	collectVaultNotes(): VaultSqlNote[] {
		const files = this.app.vault.getMarkdownFiles();
		const notes: VaultSqlNote[] = [];
		for (const file of files) {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			const inlineTags = (cache?.tags ?? []).map((t) => t.tag.replace(/^#/, ''));
			const folder = file.path.includes('/')
				? file.path.slice(0, file.path.lastIndexOf('/'))
				: '';

			notes.push({
				path: file.path,
				name: file.basename,
				folder,
				tags: [...new Set([...fmTags, ...inlineTags])],
				properties: fm,
			});
		}
		return notes;
	}

	async runSqlQuery(sql: string): Promise<SqlQueryResult> {
		const notes = this.collectVaultNotes();
		return Promise.resolve(
			executeVaultSql({
				notes,
				sql,
				isPro: isPro(),
			}),
		);
	}

	async copyQueryMarkdownTable(sql: string): Promise<void> {
		const result = await this.runSqlQuery(sql);
		if (!result.ok) {
			new Notice(`SQL error: ${result.error}`);
			return;
		}
		await navigator.clipboard.writeText(result.markdownTable);
		new Notice(`Copied Markdown table with ${result.rowCount} rows.`);
	}

	async exportQueryToVault(sql: string): Promise<void> {
		if (!isPro()) { proNotice(RESULT_EXPORT_PRO_LEAD); return; }
		const result = await this.runSqlQuery(sql);
		if (!result.ok) {
			new Notice(`SQL error: ${result.error}`);
			return;
		}
		const folder = normalizePath(this.settings.exportFolder || DEFAULT_SETTINGS.exportFolder);
		const adapter = this.app.vault.adapter;
		if (!(await adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const stamp = new Date().toISOString().slice(0, 10);
		await adapter.write(normalizePath(`${folder}/sql-result-${stamp}.csv`), result.csvExport);
		await adapter.write(normalizePath(`${folder}/sql-result-${stamp}.json`), result.jsonExport);
		new Notice(`Exported SQL CSV and JSON results to ${folder}.`);
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<VaultSqlQueryStudioSettings> | null;
		this.settings = normalizeSettings(loaded);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
