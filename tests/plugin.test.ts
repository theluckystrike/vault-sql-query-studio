// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { App, type PluginManifest } from 'obsidian';
import VaultSqlQueryStudioPlugin from '../src/main';
import { executeVaultSql } from '../src/engine';
import { renderSqlResult } from '../src/modal';
import { normalizeSettings } from '../src/settings';
import { MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL, PRO_UI, SPONSORS } from '../src/pro';

const MANIFEST: PluginManifest = {
	id: 'vault-sql-query-studio',
	name: 'Vault SQL Query Studio',
	version: '1.0.0',
	minAppVersion: '1.13.4',
	description: 'Vault SQL Query Studio',
	author: 'Michael Lip',
	isDesktopOnly: false,
};

describe('VaultSqlQueryStudioPlugin', () => {
	it('aligns Pro thresholds and native tier URLs from Day 1', () => {
		expect(SPONSORS.minMonthlyUsd).toBe(9);
		expect(SPONSORS.oneTimeUsd).toBe(29);
		expect(PRO_UI.priceText).toBe('$29 once or $9 a month');
		expect(ONE_TIME_SPONSOR_URL).toContain('tier_id=690565');
		expect(MONTHLY_SPONSOR_URL).toContain('tier_id=690564');
	});

	it('normalizes settings safely', () => {
		const s = normalizeSettings({ defaultQuery: '', exportFolder: ' Exports ' });
		expect(s.defaultQuery).toContain('SELECT');
		expect(s.exportFolder).toBe('Exports');
	});

	it('loads and unloads commands and code block processor cleanly', async () => {
		const app = new App();
		const plugin = new VaultSqlQueryStudioPlugin(app, MANIFEST);
		const cmdSpy = vi.spyOn(plugin, 'addCommand');
		const cbSpy = vi.spyOn(plugin, 'registerMarkdownCodeBlockProcessor');
		await plugin.onload();
		expect(cmdSpy).toHaveBeenCalled();
		expect(cbSpy).toHaveBeenCalledWith('vault-sql-query-studio', expect.any(Function));
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});

	it('renders HTML preview table into the DOM', () => {
		const result = executeVaultSql({
			notes: [
				{ path: 'A.md', name: 'A', properties: { status: 'active' } },
			],
			sql: 'SELECT file.name, status FROM notes',
		});
		const host = document.createElement('div');
		renderSqlResult(host, result);
		expect(host.querySelectorAll('.vsq-table thead th').length).toBe(2);
		expect(host.querySelectorAll('.vsq-table tbody tr').length).toBe(1);
	});

	it('renders error banner on invalid SQL', () => {
		const result = executeVaultSql({ notes: [], sql: 'DROP TABLE notes' });
		const host = document.createElement('div');
		renderSqlResult(host, result);
		expect(host.querySelector('.vsq-error')).not.toBeNull();
	});
});
