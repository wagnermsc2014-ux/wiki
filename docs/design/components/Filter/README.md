Level 3: a dropdown that names itself and shows the current choice, such as "Rank: All".

- It is for a choice that swaps what a page shows, such as the Duel's week. Narrowing a table by a column goes in that column's menu. See TableOptions.
- Call `ui.dropdown({ id, label, value, options, pick })`. Options are `{ key, label, count }`.
- It turns `tint` and `accent` while it is narrowing the table, so people can see why rows are missing.
- Works with arrow keys, Enter and Escape.
