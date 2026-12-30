Two pop-ups in a table's header: a column's own menu, and options for the whole table.

- A column with a `filter` has a menu at its right edge, three dots: which values to show, "Group by" when the column has `group`, and "Hide this column".
- The button at the header's right end is for the whole table: group by, include past members, and which columns show. Every table has it.
- Past members are left out until asked for. Pass `gone(row)` to the table and the choice appears, with how many there are.
- Put a choice in one place only. A filter lives in its column, never in a second menu.
- Only one pop-up is open at a time. It has no title that repeats its button, and it closes on Escape or a click anywhere else.
- A table where a member column could help but few people need it starts with that column off.
