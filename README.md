# Vault SQL Query Studio

Vault SQL Query Studio runs local SQL-like `SELECT`, `WHERE`, `GROUP BY`, and `ORDER BY` queries directly over your Obsidian YAML frontmatter and Bases properties with instant preview tables. Everything executes locally in memory with zero cloud sync, zero external database binaries, and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/vault-sql-query-studio/HEAD/docs/vault-sql-query-studio.gif" alt="Vault SQL Query Studio cycling through SQL editor queries, grouped aggregates, and Pro CSV and JSON exports" width="720">

## Features

### Local SQL-like SELECT, WHERE, and ORDER BY over frontmatter

<img src="https://raw.githubusercontent.com/theluckystrike/vault-sql-query-studio/HEAD/docs/sql-query-editor.png" alt="Vault SQL Query Studio editor running SELECT and WHERE filters over vault properties" width="720">

Searching structured properties across hundreds of Markdown notes usually means clicking through nested filters or learning a custom query dialect. Most technical users already know SQL by muscle memory.

Vault SQL Query Studio lets you query YAML frontmatter and virtual file fields (`file.name`, `file.path`, `file.folder`, `file.tags`) using familiar SQL syntax. Scope scans with `FROM "Projects"` or `FROM #task`, filter with `=`, `!=`, `>`, `>=`, `<`, `<=`, `LIKE`, `CONTAINS`, `IN (...)`, `IS NULL`, `AND`, and `OR`, and sort with multi-column `ORDER BY`. Results appear in a clean preview table right inside the modal or embedded inside any note through a `vault-sql-query-studio` code block.

### Grouped aggregates with COUNT, SUM, AVG, MIN, and MAX

<img src="https://raw.githubusercontent.com/theluckystrike/vault-sql-query-studio/HEAD/docs/sql-group-aggregates.png" alt="Vault SQL Query Studio grouped summary table showing COUNT, SUM, and AVG aggregates" width="720">

Flat note lists don't answer rollup questions like total budget per department or average review score per author. Copying tables into a spreadsheet just to sum a column breaks your workflow.

Add `GROUP BY` and standard aggregate functions (`COUNT(*)`, `COUNT(col)`, `SUM(col)`, `AVG(col)`, `MIN(col)`, `MAX(col)`) with clean `AS` aliases. Numeric sorting handles numbers properly instead of sorting `"100"` before `"20"`. You can copy any query output as a formatted Markdown table with one click.

### Pro saved-query presets and CSV and JSON export

<img src="https://raw.githubusercontent.com/theluckystrike/vault-sql-query-studio/HEAD/docs/sql-pro-csv-json.png" alt="Vault SQL Query Studio Pro saved query presets and RFC-4180 CSV and JSON vault export" width="720">

Free previews cap at 50 rows and 3 saved presets, which handles quick checks nicely. Larger vaults and recurring reporting pipelines need full result sets and machine-readable files.

NoteMods Pro raises the result cap to 5,000 rows per query, expands saved presets to 100 named queries, and writes RFC-4180 CSV and structured JSON files directly into your configured vault export folder.

## Install

Install Vault SQL Query Studio directly in Obsidian through BRAT or a manual GitHub release download.

1. Open Settings, go to Community plugins, and install BRAT if you don't already have it.
2. Open BRAT settings, select Add Beta plugin, and enter `theluckystrike/vault-sql-query-studio`.
3. Enable Vault SQL Query Studio under Community plugins and run `Open SQL query studio` from the command palette.

## Usage

Write standard SQL-like queries inside the interactive modal or embed live read-only tables in any Markdown note using a `vault-sql-query-studio` code block.

```vault-sql-query-studio
SELECT team, COUNT(*) AS active_projects, SUM(budget) AS total_budget
FROM "Projects"
WHERE status = 'active' AND budget >= 50000
GROUP BY team
ORDER BY total_budget DESC
LIMIT 20
```

You can also filter by tag using `FROM #project` or scan the entire vault with `FROM notes`.

## Settings

Open Settings and select Vault SQL Query Studio to customize your defaults. Default SQL query sets the initial statement loaded when you open the studio modal or run clipboard export commands.

Export folder controls where NoteMods Pro writes dated RFC-4180 CSV and JSON result files.

## FAQ

### Does Vault SQL Query Studio modify my notes

No. The query engine is strictly read-only and never edits frontmatter or note bodies. It only writes new files inside your configured export folder when you run the Pro CSV and JSON export command.

### Does this plugin require SQLite or native binaries

No. The parser and evaluator are written in pure TypeScript with zero native dependencies, so it works on both desktop and mobile Obsidian vaults.

### Which virtual file columns are available

Every query can select or filter on `file.name`, `file.path`, `file.folder`, and `file.tags` alongside any YAML frontmatter property in your notes.

## NoteMods Pro

The free MIT core handles `SELECT`, `WHERE`, `GROUP BY`, `ORDER BY`, `LIMIT`, `OFFSET`, aggregate functions, live embedded code blocks, clipboard Markdown tables, up to 3 saved presets, and up to 50 returned rows with no account required. NoteMods Pro raises the row limit to 5,000, supports up to 100 saved presets, and writes RFC-4180 CSV and structured JSON exports into your vault.

NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship activates Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565) for lifetime Tier 2 Pro access.
- [Sponsor $9 a month on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564) for monthly Pro access.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=vault-sql-query-studio&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Vault SQL Query Studio makes no network requests. Sign in uses the GitHub device flow. Vault SQL Query Studio sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Vault SQL Query Studio sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request SQL features on the [Vault SQL Query Studio GitHub repository](https://github.com/theluckystrike/vault-sql-query-studio/issues). You can also browse the [NoteMods documentation](https://notemods.com/docs/vault-sql-query-studio/) and starter vault templates at [notemods.com](https://notemods.com/starter-vault/).
