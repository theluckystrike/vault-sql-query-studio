import { Modal, Notice, type App } from 'obsidian';
import { FREE_MAX_SAVED_QUERIES, type SqlQueryResult } from './engine';
import type VaultSqlQueryStudioPlugin from './main';
import {
	isPro,
	proNotice,
	ROW_LIMIT_PRO_LEAD,
	SAVED_QUERIES_PRO_LEAD,
} from './pro';

export function renderSqlResult(container: HTMLElement, result: SqlQueryResult): void {
	container.empty();
	const root = container.createDiv({ cls: 'vsq-root' });

	const header = root.createDiv({ cls: 'vsq-header' });
	header.createEl('h3', { text: 'Vault SQL Query Studio', cls: 'vsq-title' });
	header.createSpan({
		text: `${result.rowCount} rows (${result.totalNotesScanned} notes scanned)`,
		cls: 'vsq-subtitle',
	});

	if (!result.ok) {
		root.createDiv({ cls: 'vsq-error', text: result.error });
		return;
	}

	if (result.truncated && result.truncatedReason) {
		root.createDiv({ cls: 'vsq-banner', text: result.truncatedReason });
	}

	if (result.rows.length === 0) {
		root.createDiv({ cls: 'vsq-empty', text: 'Query returned 0 rows.' });
		return;
	}

	const wrap = root.createDiv({ cls: 'vsq-table-wrap' });
	const table = wrap.createEl('table', { cls: 'vsq-table' });
	const thead = table.createEl('thead');
	const headRow = thead.createEl('tr');
	for (const col of result.columns) {
		headRow.createEl('th', { text: col });
	}

	const tbody = table.createEl('tbody');
	for (const row of result.rows) {
		const tr = tbody.createEl('tr');
		for (const col of result.columns) {
			const val = row[col];
			tr.createEl('td', { text: val === null || val === undefined ? '' : String(val) });
		}
	}
}

export class VaultSqlQueryStudioModal extends Modal {
	private plugin: VaultSqlQueryStudioPlugin;
	private currentSql: string;

	constructor(app: App, plugin: VaultSqlQueryStudioPlugin) {
		super(app);
		this.plugin = plugin;
		this.currentSql = plugin.settings.defaultQuery;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		void this.render();
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}

	private async render(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();

		const editor = contentEl.createDiv({ cls: 'vsq-editor' });
		const textarea = editor.createEl('textarea', {
			cls: 'vsq-textarea',
			attr: { rows: '4', 'aria-label': 'SQL query' },
		});
		textarea.value = this.currentSql;
		textarea.addEventListener('input', () => {
			this.currentSql = textarea.value;
		});

		const toolbar = contentEl.createDiv({ cls: 'vsq-toolbar' });
		const runBtn = toolbar.createEl('button', { text: 'Run query' });
		const saveBtn = toolbar.createEl('button', { text: 'Save preset' });
		const copyBtn = toolbar.createEl('button', { text: 'Copy Markdown table' });
		const exportBtn = toolbar.createEl('button', { text: 'Export CSV and JSON (Pro)' });

		const outputHost = contentEl.createDiv();

		const executeAndRender = async (): Promise<void> => {
			const result = await this.plugin.runSqlQuery(this.currentSql);
			if (result.truncated && !isPro()) { proNotice(ROW_LIMIT_PRO_LEAD); }
			renderSqlResult(outputHost, result);
		};

		runBtn.addEventListener('click', () => {
			void executeAndRender();
		});

		saveBtn.addEventListener('click', () => {
			if (this.plugin.settings.savedQueries.length >= FREE_MAX_SAVED_QUERIES && !isPro()) { proNotice(SAVED_QUERIES_PRO_LEAD); return; }
			const name = `Query ${this.plugin.settings.savedQueries.length + 1}`;
			this.plugin.settings.savedQueries.push({ name, sql: this.currentSql.trim() });
			void this.plugin.saveSettings();
			new Notice(`Saved SQL preset "${name}".`);
		});

		copyBtn.addEventListener('click', () => {
			void this.plugin.copyQueryMarkdownTable(this.currentSql);
		});

		exportBtn.addEventListener('click', () => {
			void this.plugin.exportQueryToVault(this.currentSql);
		});

		await executeAndRender();
	}
}
