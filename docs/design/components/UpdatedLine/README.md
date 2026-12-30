When the data was captured, as a date and a time.

- Call `ui.updated([[label, capturedAt]])`. A card already includes it. On a page, `grid.line(capturedAt, [...])` writes "Last updated" for you.
- It is always in the same place: the right end of the line above a table, at the page's edge whatever the table's width, or the bottom of a card.
- With no label it says "Updated". With two captures, give each one a label.
- Never add "today", "yesterday" or "2 days ago". The data stays the same while those stop being true, and the game's day changes at 5 PM MT, not midnight.
- Use the capture time, never the time the page was opened or published.
