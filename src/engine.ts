export type SqlScalar = string | number | boolean | null;
export type AggregateFn = 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX';

export interface VaultSqlNote {
	path: string;
	name: string;
	folder?: string;
	tags?: string[];
	properties: Record<string, unknown>;
}

export interface SelectItem {
	raw: string;
	expr: string;
	alias: string;
	aggregate?: {
		fn: AggregateFn;
		arg: string;
	};
}

export interface OrderByItem {
	column: string;
	direction: 'ASC' | 'DESC';
}

export interface ParsedSqlQuery {
	selectAll: boolean;
	selectItems: SelectItem[];
	fromFolder: string;
	fromTag: string;
	whereClause: string;
	groupBy: string[];
	orderBy: OrderByItem[];
	limit: number | null;
	offset: number;
}

export interface SqlQueryInput {
	notes: VaultSqlNote[];
	sql: string;
	isPro?: boolean;
}

export interface SqlQueryResult {
	ok: boolean;
	error: string;
	sql: string;
	isPro: boolean;
	truncated: boolean;
	truncatedReason: string;
	totalNotesScanned: number;
	totalMatchedRows: number;
	rowCount: number;
	columns: string[];
	rows: Record<string, SqlScalar>[];
	markdownTable: string;
	csvExport: string;
	jsonExport: string;
}

export const FREE_MAX_ROWS = 50;
export const PRO_MAX_ROWS = 5000;
export const FREE_MAX_SAVED_QUERIES = 3;
export const PRO_MAX_SAVED_QUERIES = 100;

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

function normalizeTag(tag: string): string {
	return tag.trim().replace(/^#/, '').toLowerCase();
}

function csvCell(value: SqlScalar): string {
	const text = value === null ? '' : String(value);
	if (/[",\r\n]/.test(text)) {
		return `"${text.replace(/"/g, '""')}"`;
	}
	return text;
}

function toScalar(v: unknown): SqlScalar {
	if (v === null || v === undefined) return null;
	if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
	if (Array.isArray(v)) return v.map((x) => String(x)).join(', ');
	return JSON.stringify(v);
}

function toNumber(v: SqlScalar): number | null {
	if (typeof v === 'number' && Number.isFinite(v)) return v;
	if (typeof v === 'boolean') return v ? 1 : 0;
	if (typeof v === 'string') {
		const trimmed = v.trim();
		if (!trimmed) return null;
		const parsed = Number(trimmed);
		if (Number.isFinite(parsed)) return parsed;
	}
	return null;
}

function splitTopLevelCommas(input: string): string[] {
	const parts: string[] = [];
	let current = '';
	let depth = 0;
	let quote: string | null = null;
	for (let i = 0; i < input.length; i++) {
		const ch = input[i] ?? '';
		if (quote) {
			current += ch;
			if (ch === quote && input[i - 1] !== '\\') quote = null;
			continue;
		}
		if (ch === '"' || ch === "'") {
			quote = ch;
			current += ch;
		} else if (ch === '(') {
			depth++;
			current += ch;
		} else if (ch === ')') {
			depth = Math.max(0, depth - 1);
			current += ch;
		} else if (ch === ',' && depth === 0) {
			if (current.trim()) parts.push(current.trim());
			current = '';
		} else {
			current += ch;
		}
	}
	if (current.trim()) parts.push(current.trim());
	return parts;
}

function stripQuotes(s: string): string {
	const t = s.trim();
	if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
		return t.slice(1, -1);
	}
	return t;
}

export function parseSqlQuery(rawSql: string): ParsedSqlQuery {
	const sql = rawSql.trim().replace(/;+\s*$/, '');
	if (!sql) {
		throw new Error('SQL query is empty. Start with SELECT.');
	}

	const selectMatch = sql.match(/^SELECT\s+([\s\S]+?)(?:\s+FROM\s+([\s\S]+))?$/i);
	if (!selectMatch) {
		throw new Error('Query must start with SELECT <columns> [FROM <source>].');
	}

	const selectRaw = (selectMatch[1] ?? '').trim();
	let tail = (selectMatch[2] ?? '').trim();

	let fromFolder = '';
	let fromTag = '';
	let whereClause = '';
	let groupBy: string[] = [];
	let orderBy: OrderByItem[] = [];
	let limit: number | null = null;
	let offset = 0;

	if (tail) {
		const clauseRegex = /\b(WHERE|GROUP\s+BY|ORDER\s+BY|LIMIT|OFFSET)\b/gi;
		const positions: Array<{ key: string; index: number; len: number }> = [];
		let m: RegExpExecArray | null;
		let depth = 0;
		let quote: string | null = null;
		// Scan positions outside quotes/parens
		const safeMask = Array<boolean>(tail.length).fill(true);
		for (let i = 0; i < tail.length; i++) {
			const ch = tail[i] ?? '';
			if (quote) {
				safeMask[i] = false;
				if (ch === quote && tail[i - 1] !== '\\') quote = null;
				continue;
			}
			if (ch === "'" || ch === '"') {
				quote = ch;
				safeMask[i] = false;
			} else if (ch === '(') {
				depth++;
				safeMask[i] = false;
			} else if (ch === ')') {
				depth = Math.max(0, depth - 1);
				safeMask[i] = false;
			} else if (depth > 0) {
				safeMask[i] = false;
			}
		}

		while ((m = clauseRegex.exec(tail)) !== null) {
			if (safeMask[m.index]) {
				positions.push({
					key: m[0].replace(/\s+/g, ' ').toUpperCase(),
					index: m.index,
					len: m[0].length,
				});
			}
		}

		const firstPos = positions[0]?.index ?? tail.length;
		const fromTarget = tail.slice(0, firstPos).trim();
		if (fromTarget && fromTarget.toLowerCase() !== 'notes' && fromTarget.toLowerCase() !== 'vault') {
			if (fromTarget.startsWith('#')) {
				fromTag = normalizeTag(fromTarget);
			} else {
				fromFolder = stripQuotes(fromTarget).replace(/^\/+|\/+$/g, '');
			}
		}

		for (let i = 0; i < positions.length; i++) {
			const cur = positions[i];
			if (!cur) continue;
			const nextIdx = positions[i + 1]?.index ?? tail.length;
			const body = tail.slice(cur.index + cur.len, nextIdx).trim();
			if (cur.key === 'WHERE') {
				whereClause = body;
			} else if (cur.key === 'GROUP BY') {
				groupBy = splitTopLevelCommas(body).map((c) => stripQuotes(c));
			} else if (cur.key === 'ORDER BY') {
				orderBy = splitTopLevelCommas(body).map((part) => {
					const om = part.match(/^(.+?)(?:\s+(ASC|DESC))?$/i);
					const col = stripQuotes((om?.[1] ?? part).trim());
					const dir = (om?.[2] ?? 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
					return { column: col, direction: dir };
				});
			} else if (cur.key === 'LIMIT') {
				const n = Number(body);
				if (!Number.isInteger(n) || n < 0) {
					throw new Error(`Invalid LIMIT value "${body}". Expected a non-negative integer.`);
				}
				limit = n;
			} else if (cur.key === 'OFFSET') {
				const n = Number(body);
				if (!Number.isInteger(n) || n < 0) {
					throw new Error(`Invalid OFFSET value "${body}". Expected a non-negative integer.`);
				}
				offset = n;
			}
		}
	}

	const selectAll = selectRaw === '*';
	const selectItems: SelectItem[] = selectAll
		? []
		: splitTopLevelCommas(selectRaw).map((raw) => {
				const aliasMatch = raw.match(/^(.+?)\s+AS\s+([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')$/i);
				const expr = (aliasMatch?.[1] ?? raw).trim();
				const alias = stripQuotes((aliasMatch?.[2] ?? expr).trim());
				const aggMatch = expr.match(/^(COUNT|SUM|AVG|MIN|MAX)\(\s*([^)]+)\s*\)$/i);
				if (aggMatch?.[1] && aggMatch[2]) {
					return {
						raw,
						expr,
						alias,
						aggregate: {
							fn: aggMatch[1].toUpperCase() as AggregateFn,
							arg: aggMatch[2].trim(),
						},
					};
				}
				return { raw, expr: stripQuotes(expr), alias };
			});

	return {
		selectAll,
		selectItems,
		fromFolder,
		fromTag,
		whereClause,
		groupBy,
		orderBy,
		limit,
		offset,
	};
}

function readNoteColumn(note: VaultSqlNote, col: string): SqlScalar {
	const key = col.trim();
	const lower = key.toLowerCase();
	if (lower === 'file.name' || lower === 'name') return note.name;
	if (lower === 'file.path' || lower === 'path') return note.path;
	if (lower === 'file.folder' || lower === 'folder') {
		return (
			note.folder ??
			(note.path.includes('/') ? note.path.slice(0, note.path.lastIndexOf('/')) : '')
		);
	}
	if (lower === 'file.tags' || lower === 'tags') {
		return (note.tags ?? []).map(normalizeTag).join(', ');
	}
	if (key in note.properties) {
		return toScalar(note.properties[key]);
	}
	// Case-insensitive fallback on frontmatter keys
	for (const [k, v] of Object.entries(note.properties)) {
		if (k.toLowerCase() === lower) return toScalar(v);
	}
	return null;
}

function parseLiteral(raw: string): SqlScalar {
	const t = raw.trim();
	if (/^null$/i.test(t)) return null;
	if (/^true$/i.test(t)) return true;
	if (/^false$/i.test(t)) return false;
	if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
		return t.slice(1, -1);
	}
	const num = Number(t);
	if (Number.isFinite(num) && t !== '') return num;
	return t;
}

function likeToRegex(pattern: string): RegExp {
	const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const regexStr = '^' + escaped.replace(/%/g, '.*').replace(/_/g, '.') + '$';
	return new RegExp(regexStr, 'i');
}

function splitLogical(expr: string, op: 'AND' | 'OR'): string[] {
	const parts: string[] = [];
	let current = '';
	let depth = 0;
	let quote: string | null = null;
	const upper = expr.toUpperCase();
	const token = ` ${op} `;
	for (let i = 0; i < expr.length; i++) {
		const ch = expr[i] ?? '';
		if (quote) {
			current += ch;
			if (ch === quote && expr[i - 1] !== '\\') quote = null;
			continue;
		}
		if (ch === "'" || ch === '"') {
			quote = ch;
			current += ch;
		} else if (ch === '(') {
			depth++;
			current += ch;
		} else if (ch === ')') {
			depth = Math.max(0, depth - 1);
			current += ch;
		} else if (depth === 0 && upper.startsWith(token, i)) {
			parts.push(current.trim());
			current = '';
			i += token.length - 1;
		} else {
			current += ch;
		}
	}
	if (current.trim()) parts.push(current.trim());
	return parts;
}

function unwrapOuterParens(expr: string): string {
	let s = expr.trim();
	while (s.startsWith('(') && s.endsWith(')')) {
		let depth = 0;
		let quote: string | null = null;
		let wrapsAll = true;
		for (let i = 0; i < s.length; i++) {
			const ch = s[i] ?? '';
			if (quote) {
				if (ch === quote && s[i - 1] !== '\\') quote = null;
				continue;
			}
			if (ch === "'" || ch === '"') quote = ch;
			else if (ch === '(') depth++;
			else if (ch === ')') {
				depth--;
				if (depth === 0 && i < s.length - 1) {
					wrapsAll = false;
					break;
				}
			}
		}
		if (!wrapsAll) break;
		s = s.slice(1, -1).trim();
	}
	return s;
}

function evalWhere(note: VaultSqlNote, rawExpr: string): boolean {
	const expr = unwrapOuterParens(rawExpr);
	if (!expr) return true;

	const orParts = splitLogical(expr, 'OR');
	if (orParts.length > 1) {
		return orParts.some((part) => evalWhere(note, part));
	}

	const andParts = splitLogical(expr, 'AND');
	if (andParts.length > 1) {
		return andParts.every((part) => evalWhere(note, part));
	}

	const isNullM = expr.match(/^([A-Za-z0-9_.-]+)\s+IS\s+(NOT\s+)?NULL$/i);
	if (isNullM?.[1]) {
		const val = readNoteColumn(note, isNullM[1]);
		const isEmpty = val === null || val === '';
		return isNullM[2] ? !isEmpty : isEmpty;
	}

	const inM = expr.match(/^([A-Za-z0-9_.-]+)\s+IN\s*\(([^)]+)\)$/i);
	if (inM?.[1] && inM[2]) {
		const left = readNoteColumn(note, inM[1]);
		const list = splitTopLevelCommas(inM[2]).map(parseLiteral);
		return list.some((item) => compareScalars(left, item) === 0);
	}

	const containsM = expr.match(/^([A-Za-z0-9_.-]+)\s+CONTAINS\s+(.+)$/i);
	if (containsM?.[1] && containsM[2]) {
		const left = readNoteColumn(note, containsM[1]);
		const right = parseLiteral(containsM[2]);
		if (left === null || right === null) return false;
		return String(left).toLowerCase().includes(String(right).toLowerCase());
	}

	const likeM = expr.match(/^([A-Za-z0-9_.-]+)\s+LIKE\s+(.+)$/i);
	if (likeM?.[1] && likeM[2]) {
		const left = readNoteColumn(note, likeM[1]);
		const right = parseLiteral(likeM[2]);
		if (left === null || right === null) return false;
		return likeToRegex(String(right)).test(String(left));
	}

	const cmpM = expr.match(/^([A-Za-z0-9_.-]+)\s*(=|!=|<>|>=|<=|>|<)\s*(.+)$/);
	if (cmpM?.[1] && cmpM[2] && cmpM[3]) {
		const left = readNoteColumn(note, cmpM[1]);
		const op = cmpM[2];
		const right = parseLiteral(cmpM[3]);
		if (op === '=') return compareScalars(left, right) === 0;
		if (op === '!=' || op === '<>') return compareScalars(left, right) !== 0;
		if (left === null || right === null) return false;
		const diff = compareScalars(left, right);
		if (op === '>') return diff > 0;
		if (op === '>=') return diff >= 0;
		if (op === '<') return diff < 0;
		if (op === '<=') return diff <= 0;
	}

	throw new Error(`Unsupported WHERE expression: "${expr}".`);
}

function compareScalars(a: SqlScalar, b: SqlScalar): number {
	if (a === b) return 0;
	if (a === null) return -1;
	if (b === null) return 1;
	const na = toNumber(a);
	const nb = toNumber(b);
	if (na !== null && nb !== null) return na - nb;
	return String(a).toLowerCase().localeCompare(String(b).toLowerCase());
}

function computeAggregate(notes: VaultSqlNote[], fn: AggregateFn, arg: string): SqlScalar {
	if (fn === 'COUNT') {
		if (arg === '*') return notes.length;
		return notes.filter((n) => readNoteColumn(n, arg) !== null).length;
	}
	const nums = notes
		.map((n) => toNumber(readNoteColumn(n, arg)))
		.filter((v): v is number => v !== null);
	if (nums.length === 0) return null;
	if (fn === 'SUM') return round2(nums.reduce((s, v) => s + v, 0));
	if (fn === 'AVG') return round2(nums.reduce((s, v) => s + v, 0) / nums.length);
	if (fn === 'MIN') return round2(Math.min(...nums));
	return round2(Math.max(...nums));
}

export function executeVaultSql(input: SqlQueryInput): SqlQueryResult {
	const isProUser = Boolean(input.isPro);
	const sql = input.sql.trim();

	let parsed: ParsedSqlQuery;
	try {
		parsed = parseSqlQuery(sql);
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : String(err),
			sql,
			isPro: isProUser,
			truncated: false,
			truncatedReason: '',
			totalNotesScanned: input.notes.length,
			totalMatchedRows: 0,
			rowCount: 0,
			columns: [],
			rows: [],
			markdownTable: '',
			csvExport: '',
			jsonExport: '',
		};
	}

	const scoped = input.notes.filter((note) => {
		if (parsed.fromFolder) {
			const folder = (
				note.folder ??
				(note.path.includes('/') ? note.path.slice(0, note.path.lastIndexOf('/')) : '')
			).replace(/^\/+|\/+$/g, '');
			if (folder !== parsed.fromFolder && !folder.startsWith(`${parsed.fromFolder}/`)) {
				return false;
			}
		}
		if (parsed.fromTag) {
			const tags = (note.tags ?? []).map(normalizeTag);
			if (!tags.includes(parsed.fromTag)) return false;
		}
		return true;
	});

	let filtered: VaultSqlNote[];
	try {
		filtered = parsed.whereClause
			? scoped.filter((n) => evalWhere(n, parsed.whereClause))
			: scoped;
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : String(err),
			sql,
			isPro: isProUser,
			truncated: false,
			truncatedReason: '',
			totalNotesScanned: input.notes.length,
			totalMatchedRows: 0,
			rowCount: 0,
			columns: [],
			rows: [],
			markdownTable: '',
			csvExport: '',
			jsonExport: '',
		};
	}

	const hasAggregates =
		parsed.groupBy.length > 0 || parsed.selectItems.some((item) => Boolean(item.aggregate));

	let columns: string[] = [];
	let allRows: Record<string, SqlScalar>[] = [];

	if (hasAggregates) {
		const groups = new Map<string, VaultSqlNote[]>();
		if (parsed.groupBy.length === 0) {
			groups.set('__all__', filtered);
		} else {
			for (const note of filtered) {
				const key = parsed.groupBy.map((c) => String(readNoteColumn(note, c) ?? '')).join('\u0000');
				const bucket = groups.get(key) ?? [];
				bucket.push(note);
				groups.set(key, bucket);
			}
		}

		const items: SelectItem[] =
			parsed.selectAll
				? parsed.groupBy.map((c) => ({ raw: c, expr: c, alias: c }))
				: parsed.selectItems;
		columns = items.map((item) => item.alias);

		for (const bucket of groups.values()) {
			const row: Record<string, SqlScalar> = {};
			const sample = bucket[0];
			for (const item of items) {
				if (item.aggregate) {
					row[item.alias] = computeAggregate(bucket, item.aggregate.fn, item.aggregate.arg);
				} else {
					row[item.alias] = sample ? readNoteColumn(sample, item.expr) : null;
				}
			}
			allRows.push(row);
		}
	} else {
		if (parsed.selectAll) {
			const propKeys = new Set<string>();
			for (const note of filtered) {
				for (const k of Object.keys(note.properties)) propKeys.add(k);
			}
			columns = ['file.name', 'file.folder', ...[...propKeys].sort((a, b) => a.localeCompare(b))];
			allRows = filtered.map((note) => {
				const row: Record<string, SqlScalar> = {};
				for (const col of columns) {
					row[col] = readNoteColumn(note, col);
				}
				return row;
			});
		} else {
			columns = parsed.selectItems.map((item) => item.alias);
			allRows = filtered.map((note) => {
				const row: Record<string, SqlScalar> = {};
				for (const item of parsed.selectItems) {
					row[item.alias] = readNoteColumn(note, item.expr);
				}
				return row;
			});
		}
	}

	if (parsed.orderBy.length > 0) {
		allRows.sort((a, b) => {
			for (const ord of parsed.orderBy) {
				const va = a[ord.column] ?? null;
				const vb = b[ord.column] ?? null;
				const diff = compareScalars(va, vb);
				if (diff !== 0) return ord.direction === 'DESC' ? -diff : diff;
			}
			return 0;
		});
	}

	const totalMatchedRows = allRows.length;
	const afterOffset = parsed.offset > 0 ? allRows.slice(parsed.offset) : allRows;
	const requested = parsed.limit !== null ? afterOffset.slice(0, parsed.limit) : afterOffset;
	const cap = isProUser ? PRO_MAX_ROWS : FREE_MAX_ROWS;
	const truncated = requested.length > cap;
	const truncatedReason = truncated
		? `Showing ${cap} of ${requested.length} rows. Upgrade to Pro to return up to ${PRO_MAX_ROWS} rows.`
		: '';
	const rows = requested.slice(0, cap);

	const markdownTable =
		columns.length > 0
			? [
					`| ${columns.join(' | ')} |`,
					`| ${columns.map(() => '---').join(' | ')} |`,
					...rows.map(
						(r) =>
							`| ${columns.map((c) => String(r[c] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`,
					),
				].join('\n')
			: '';

	let csvExport = '';
	let jsonExport = '';
	if (isProUser) {
		csvExport =
			columns.length > 0
				? [
						columns.map((c) => csvCell(c)).join(','),
						...rows.map((r) => columns.map((c) => csvCell(r[c] ?? null)).join(',')),
					].join('\r\n')
				: '';
		jsonExport = JSON.stringify({ sql, columns, rowCount: rows.length, rows }, null, 2);
	}

	return {
		ok: true,
		error: '',
		sql,
		isPro: isProUser,
		truncated,
		truncatedReason,
		totalNotesScanned: input.notes.length,
		totalMatchedRows,
		rowCount: rows.length,
		columns,
		rows,
		markdownTable,
		csvExport,
		jsonExport,
	};
}
