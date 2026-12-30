Level 2: the pages of one section, the first row of every page.

- Call `ui.tabs(label, items)`. Items are `{ label, href, on }`. The council's frame, in `staff/app.js`, adds them to every page by itself.
- Every page has them, even when its section has only one page. A new event is a new tab.
- They sit on a 3px `head` line across the page. The current tab is bold, in `accent` on a `tint` fill.
- When the same table stays and only its rows or view change, use a Filter or a Switch.
- When one page holds a few pages of its own, such as the bosses on World Boss, call `ui.subtabs(label, items)` with the same items. It goes at the left of the line above the table, each page has its own address, and it stays quieter than the tabs above.
- On a phone the row scrolls sideways, with the current tab in view.
