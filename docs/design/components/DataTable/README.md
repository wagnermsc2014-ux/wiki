The table for every page: sorting, filters in the column headers, the page's search, and one look. No page uses the older `table.create` any more; don't use it for anything new.

- Call `grid.table({ key, rows, cols, sort })` inside `grid.page(name, [...])`, with `grid.line(capturedAt, [grid.title("99 members")])` above it. `key` is the name its choices are kept under.
- The line above says what the table is and, at the page's right edge, when the data was captured. A second table from the same capture leaves the date out.
- A column is `{ key, label, value, cell }`. `value` sorts, `cell` shows. Mark one column `name`. Missing values stay last both ways.
- Give a column `filter: [{ key, label, test }]` when people narrow by it. It gets a menu in its header, with counts. Several choices widen it.
- Filters, search and grouping that are on show above the table as labels, each with an × to remove it. Nothing works out of sight: hiding a column drops its filter.
- `begin: { column: [choices] }` opens a table with a filter on, such as World Boss on KOZ. The label above shows it and removes it.
- `find: true` lets the page's one search, on the tab line, look in this table. Leave it off for tables without members.
- For rows about members, take the columns from `staff/fields.js`, so rank, tier and the rest read and filter the same everywhere.
- `sections` groups rows under headings that open and close, such as weeks. `pinned` keeps totals on top. `place` numbers people by the points column in use, and searching never changes a place.
- `tabs` are joined to the table's top, one set of rows each. `under` lines the columns up with the table above.
- Use `band` on columns that belong together, with `divide` on the first one of a new band. Then the columns don't repeat the band's name.
- Use `info: { label, body }` for a rule that is the same on every row. Don't repeat the rule down a column.
- Long tables open with 25 rows and say "Showing 25 of 99". Grouped tables show everyone.
- Columns are equally wide where there is room, up to 180px. A table that nearly fills the page fills it.
- Notes go under the table. An asterisk is someone not in the alliance. When a dash needs explaining, `empty` says what it means.
