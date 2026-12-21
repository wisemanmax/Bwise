# Self-hosted libraries

Copied unmodified from the npm packages (CodeMirror: from cdnjs), except the two
`.mjs` files, which are bundled from the npm package with esbuild.

| Files | Version |
|---|---|
| `chart-4.4.1.umd.js` | chart.js 4.4.1 |
| `fontawesome/` | Font Awesome Free 6.4.0 |
| `codemirror/` | codemirror 5.65.16 |
| `react/` | react and react-dom 18.2.0, prop-types 15.8.1, recharts 2.10.3, @babel/standalone 7.23.5 |
| `sqljs/` | sql.js 1.10.3 |
| `sql-formatter-15.10.1.min.mjs` | sql-formatter 15.10.1 (bundled) |
| `duckdb/` | @duckdb/duckdb-wasm 1.29.0 (module bundled; workers unmodified) |

The DuckDB `.wasm` binaries are 35 to 40 MB each, so `pages/Snowsight.html` loads
them from jsDelivr and checks them against a recorded SHA-384 hash. Change the
version and both hashes together.
