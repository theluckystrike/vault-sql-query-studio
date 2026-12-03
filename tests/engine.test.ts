import { describe, expect, it } from 'vitest';
import {
	executeVaultSql,
	FREE_MAX_ROWS,
	parseSqlQuery,
	type VaultSqlNote,
} from '../src/engine';

const NOTES: VaultSqlNote[] = [
	{
		path: 'Projects/API.md',
		name: 'API',
		folder: 'Projects',
		tags: ['project', 'backend'],
		properties: { status: 'active', team: 'Core', budget: 120, rating: 4.8 },
	},
	{
		path: 'Projects/Mobile.md',
		name: 'Mobile',
		folder: 'Projects',
		tags: ['project', 'mobile'],
		properties: { status: 'active', team: 'Core', budget: 80, rating: 4.2 },
	},
	{
		path: 'Projects/Billing.md',
		name: 'Billing',
		folder: 'Projects',
		tags: ['project', 'finance'],
		properties: { status: 'shipped', team: 'Revenue', budget: 200, rating: 4.9 },
	},
	{
		path: 'Archive/Legacy.md',
		name: 'Legacy',
		folder: 'Archive',
		tags: ['archived'],
		properties: { status: 'archived', team: 'Ops', budget: 30 },
	},
];

describe('parseSqlQuery', () => {
	it('parses SELECT, FROM folder, WHERE, ORDER BY, LIMIT, and OFFSET', () => {
		const q = parseSqlQuery(
			'SELECT file.name, budget AS cost FROM "Projects" WHERE budget >= 80 ORDER BY cost DESC LIMIT 10 OFFSET 1;',
		);
		expect(q.selectAll).toBe(false);
		expect(q.selectItems).toHaveLength(2);
		expect(q.selectItems[1]?.alias).toBe('cost');
		expect(q.fromFolder).toBe('Projects');
		expect(q.whereClause).toBe('budget >= 80');
		expect(q.orderBy[0]).toEqual({ column: 'cost', direction: 'DESC' });
		expect(q.limit).toBe(10);
		expect(q.offset).toBe(1);
	});

	it('parses FROM #tag and GROUP BY with aggregates', () => {
		const q = parseSqlQuery(
			'SELECT team, COUNT(*) AS cnt, SUM(budget) AS total FROM #project GROUP BY team',
		);
		expect(q.fromTag).toBe('project');
		expect(q.groupBy).toEqual(['team']);
		expect(q.selectItems[1]?.aggregate).toEqual({ fn: 'COUNT', arg: '*' });
		expect(q.selectItems[2]?.aggregate).toEqual({ fn: 'SUM', arg: 'budget' });
	});

	it('throws friendly error on empty query', () => {
		expect(() => parseSqlQuery('   ')).toThrow(/empty/i);
	});

	it('throws friendly error on invalid LIMIT', () => {
		expect(() => parseSqlQuery('SELECT * FROM notes LIMIT abc')).toThrow(/Invalid LIMIT/i);
	});
});

describe('executeVaultSql', () => {
	it('supports SELECT * across all notes', () => {
		const res = executeVaultSql({ notes: NOTES, sql: 'SELECT * FROM notes' });
		expect(res.ok).toBe(true);
		expect(res.rowCount).toBe(4);
		expect(res.columns).toContain('file.name');
		expect(res.columns).toContain('budget');
	});

	it('scopes by FROM folder', () => {
		const res = executeVaultSql({ notes: NOTES, sql: 'SELECT file.name FROM "Projects"' });
		expect(res.rowCount).toBe(3);
	});

	it('scopes by FROM #tag', () => {
		const res = executeVaultSql({ notes: NOTES, sql: 'SELECT file.name FROM #backend' });
		expect(res.rowCount).toBe(1);
		expect(res.rows[0]?.['file.name']).toBe('API');
	});

	it('evaluates numeric comparisons and AND / OR predicates', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: "SELECT file.name FROM notes WHERE (status = 'active' AND budget > 100) OR team = 'Revenue' ORDER BY file.name ASC",
		});
		expect(res.rows.map((r) => r['file.name'])).toEqual(['API', 'Billing']);
	});

	it('evaluates != and <> operators', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: "SELECT file.name FROM \"Projects\" WHERE status != 'shipped'",
		});
		expect(res.rowCount).toBe(2);
	});

	it('evaluates LIKE wildcards case-insensitively', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: "SELECT file.name FROM notes WHERE file.name LIKE 'bi%'",
		});
		expect(res.rows.map((r) => r['file.name'])).toEqual(['Billing']);
	});

	it('evaluates CONTAINS on file.tags', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: "SELECT file.name FROM notes WHERE file.tags CONTAINS 'finance'",
		});
		expect(res.rows.map((r) => r['file.name'])).toEqual(['Billing']);
	});

	it('evaluates IN list predicate', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: "SELECT file.name FROM notes WHERE team IN ('Core', 'Ops') ORDER BY file.name ASC",
		});
		expect(res.rows.map((r) => r['file.name'])).toEqual(['API', 'Legacy', 'Mobile']);
	});

	it('evaluates IS NULL and IS NOT NULL', () => {
		const resNull = executeVaultSql({
			notes: NOTES,
			sql: 'SELECT file.name FROM notes WHERE rating IS NULL',
		});
		expect(resNull.rows.map((r) => r['file.name'])).toEqual(['Legacy']);

		const resNotNull = executeVaultSql({
			notes: NOTES,
			sql: 'SELECT file.name FROM notes WHERE rating IS NOT NULL',
		});
		expect(resNotNull.rowCount).toBe(3);
	});

	it('computes GROUP BY with COUNT, SUM, AVG, MIN, and MAX', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: 'SELECT team, COUNT(*) AS cnt, SUM(budget) AS total, AVG(budget) AS avg_b, MIN(budget) AS min_b, MAX(budget) AS max_b FROM "Projects" GROUP BY team ORDER BY total DESC',
		});
		expect(res.ok).toBe(true);
		expect(res.rows).toEqual([
			{ team: 'Core', cnt: 2, total: 200, avg_b: 100, min_b: 80, max_b: 120 },
			{ team: 'Revenue', cnt: 1, total: 200, avg_b: 200, min_b: 200, max_b: 200 },
		]);
	});

	it('supports whole-table aggregate without GROUP BY', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: 'SELECT COUNT(*) AS n, SUM(budget) AS total FROM "Projects"',
		});
		expect(res.rows).toEqual([{ n: 3, total: 400 }]);
	});

	it('sorts numerically rather than lexicographically', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: 'SELECT file.name, budget FROM notes ORDER BY budget DESC',
		});
		expect(res.rows.map((r) => r['file.name'])).toEqual(['Billing', 'API', 'Mobile', 'Legacy']);
	});

	it('applies LIMIT and OFFSET', () => {
		const res = executeVaultSql({
			notes: NOTES,
			sql: 'SELECT file.name, budget FROM notes ORDER BY budget DESC LIMIT 2 OFFSET 1',
		});
		expect(res.rows.map((r) => r['file.name'])).toEqual(['API', 'Mobile']);
	});

	it('enforces Free 50-row cap and keeps Pro CSV and JSON exports empty', () => {
		const many: VaultSqlNote[] = Array.from({ length: 65 }, (_, i) => ({
			path: `Items/Item-${i + 1}.md`,
			name: `Item-${i + 1}`,
			folder: 'Items',
			tags: ['item'],
			properties: { idx: i + 1 },
		}));
		const res = executeVaultSql({ notes: many, sql: 'SELECT file.name, idx FROM notes', isPro: false });
		expect(res.totalMatchedRows).toBe(65);
		expect(res.rowCount).toBe(FREE_MAX_ROWS);
		expect(res.truncated).toBe(true);
		expect(res.csvExport).toBe('');
		expect(res.jsonExport).toBe('');
	});

	it('generates RFC-4180 CSV and JSON exports when isPro is true', () => {
		const res = executeVaultSql({
			notes: [
				{
					path: 'Docs/Note.md',
					name: 'Alpha, "Beta"',
					folder: 'Docs',
					tags: [],
					properties: { status: 'active' },
				},
			],
			sql: 'SELECT file.name, status FROM notes',
			isPro: true,
		});
		expect(res.csvExport).toContain('"Alpha, ""Beta""' + '"');
		const parsedJson = JSON.parse(res.jsonExport) as { rowCount: number };
		expect(parsedJson.rowCount).toBe(1);
	});

	it('returns ok=false with readable error on bad syntax', () => {
		const res = executeVaultSql({ notes: NOTES, sql: 'DELETE FROM notes' });
		expect(res.ok).toBe(false);
		expect(res.error).toMatch(/SELECT/i);
	});
});
