One design system for the KOZ Chaos wiki and the KOZ Council. They are one website: guides for everyone, and an officer area for the R4s and R5 of [KOZ] Chaos in Top Lords that shows member, event and captain data. Both use the values in `staff/tokens.css`, the same frame (banner, sidebar, page tabs) and the same tables. The wiki's own styles are in `template.html`.

## Principles

1. **Content comes first.** Text and tables stand out, and everything around them is quiet.
2. **Say how old the data is.** Every page and card shows when its data was captured, in the same place each time.
3. **Show what level a control is.** Main menu, page tabs and filters never share a look.
4. **Nothing jumps.** Title, controls and table start at the same height on every page.
5. **Color means something.** Purple is for where you are and what you chose. Gold asks for a look. Green and red are only for winning and losing.

## Controls come in three levels

| Level | Use it for | Look | Component |
| --- | --- | --- | --- |
| 1. Main menu | Sections of one area, wiki or council | Sidebar on `panel`, in the title font. The current item has a `tint` fill and an `accent` bar at its left | MainMenu |
| 2. Tabs | Pages of one section | The first row of every page, on a 3px `head` line. The current tab is bold, in `accent` on a `tint` fill | Tabs |
| Pages inside a tab | Pages that belong to one tab, such as the bosses on World Boss | A quieter row under the tabs: plain text, the current one bold with a 2px `accent` line under it | Tabs (`ui.subtabs`) |
| 3. Table controls | Changing what one table shows | A menu in the header of the column it is about, or the options button at the header's right end. A choice that swaps the data, such as a week, is a small outlined control beside the title | TableOptions, Filter |

- The menu shows one area at a time. The way to the other area is on the banner's language line: "R4/5 Sign In" on the wiki, "Wiki" in the council.
- Menu items, tabs and list items turn `soft` purple under the pointer.
- A new event is a tab on Events, not a menu item. The menu stays short.
- Use a Filter for a choice from a list that swaps what the page shows. Its label names it, such as "Week: Dec 21 vs NITE".
- A filter for a column is in that column's header, and only there. Whatever is on shows above the table as a label with an ×.
- Search is one box for the page, at the right end of the tab line. It keeps its text when the page changes.
- Use a Switch when there are two or three short choices and people flip between them, such as two views of the same page. It must not look like page tabs.
- What is known about a member (rank, power, castle, last login, kills, weekly donations, joined, tier) is available on every table with a row per member, from `staff/fields.js`. Past members are left out until asked for.
- Tabs joined to a table's top (Gold Mine's groups) are for sets of rows that don't belong in one list. A choice that swaps that table's data, such as the event, sits at the right end of the tabs' row, in line with the table's edge.
- An open list or box fits in the window, and a longer one scrolls inside itself. A pop-up never has a title that repeats its button. The page behind it stays still.
- Never use pills or filled buttons for navigation, and never the browser's own `select`, which brings its own colors.
- Columns few people need start off, behind the options button in the table header.

## Layout

- Every page starts with its section's tabs, even when there is only one. The page title is there for screen readers only.
- Council pages are up to 1200px wide (`width-page`). On the wiki, tabs, text, callouts and images share one 920px edge (`width-text`).
- "Last updated" sits at the right end of the line above the table, at the page's edge, so it is in the same place whatever the table's width. One date per page is enough, unless tables on it come from different captures. In a card, it sits at the bottom.
- Columns are equally wide where there is room, up to 180px. A table that nearly fills the page fills it, so its edge meets the line under the tabs. A narrow one keeps its own width. One that is too wide scrolls sideways. Give a table of short values a lower limit (`widest`), and it stays narrow and never fills the page.
- Related tables on one page line their columns up.
- The dashboard is its own kind of page. Its tables are small, sized to what they hold, and don't follow the column rules above. They sit in sections that fold, with a panel at the right for what recurs. Layout goes by the room there is (container queries), so the tables stack first and the panel goes below last. Two lists of the same kind are equally wide.
- Insights is laid out like the dashboard: lists sized to what they hold, by the room there is. One question is open at a time, each in the form that suits its data. Red marks only the most severe group.
- The dashboard shows a count that opens the list, not the names.
- Long lists by date go in weeks that open and close: this week first, then the ones ahead, then past weeks from the newest. An open week row is `week`, a closed one `soft`, and its rows are indented.
- A table heading stays on one line and always has room for the sort arrow before its label and one icon after it, used or not, so sorting, searching and icons never move a column.
- A table header is as tall as a row, 36px on computers, with its text near the line below it.
- A thick `accent` line separates two named groups of columns, and nothing else.
- Everything in a table is left-aligned, headings and numbers included.
- A past-week picker is a quiet Filter beside the title, because past weeks are rarely opened.
- The name column comes first and stays in view when a table scrolls sideways.
- The wiki is read mostly on phones, the council mostly on desktop. On a phone the sidebar becomes a Menu button, cards stack, tables scroll inside their own box and text drops one step.
- Instructions go behind an info icon (`KozGrid.info`) beside the thing they are about, as a few short points. Never a panel beside the table.

## Color

- Text is `ink` on any ground. Dates, notes and labels are `mute`.
- Pages sit on `bg`. Tables and cards share one look: rows on `table`, alternate rows on `stripe`, lines in `rule`, and a header on `head` with a 2px `accent` line under it, so it stays a header whatever row comes first.
- `brand` is the same in light and dark. Use it for the banner and the main button, with `on-brand` text. For purple text and lines on a page, use `accent`, which changes with the theme.
- `tint` marks a chosen control, a pinned row and the row under the pointer. `soft` fills callouts, which have an `accent` edge.
- `gold-bg` with `gold-ink` marks a value worth a look. Use it sparingly, or it stops working.
- `good` and `bad` always come with the word or the number they describe, never color alone.
- Dark mode uses soft text on near-black, not white on black. Never put pure white text on a page.

## Type

- Cinzel (`font-title`) is for the banner, the sidebar menu and guide headings only. Source Sans 3 (`font-text`) is for everything else, tabs and table titles included.
- A link is `ink` with a thin gold underline (`.lk`), purple under the pointer. Never add an arrow: the chevron means a section or list that opens.
- Use only the sizes in `staff/tokens.css`. Don't add sizes between them.
- Computers use the smaller set: 14.5px text and tables, 14px controls, 12px notes. At 860px wide and under, phones and tablets use the larger set (17, 16 and 14).
- Numbers use equal-width digits.

## Space, corners and shadows

- Space comes in 4, 8, 12, 16, 24 and 40. Table and card rows use `space-row`.
- Corners: 6 for small things inside a control, 8 for controls, 12 for panels, and a pill for badges only.
- Only open lists and pop-up boxes have a shadow. Cards and tables have a `rule` border instead.

## Focus and touch

- The focus ring is 3px, `accent` on a page and `gold` on the banner and menu. Never remove it.
- Everything works from the keyboard. Escape closes an open list or box and returns to its button.
- On phones and tablets, buttons and tabs are at least 44px high and table controls 38px. On a computer, where a mouse is used, they are 38px and 32px.

## Words and numbers

- Plain, short labels: "Low activity", "Days offline", "No turn yet". Sentence case, no exclamation marks and no emoji.
- Give dates and times, never "today" or "2 days ago". Where the game itself says "5h ago", the page's date says as of when.
- Say when data is partial: "Wed (partial)".
- Power is in millions with one decimal, 38.0M. Duel points have two, 12.05M. The exact number shows on hover.
- A dash means no value was captured. It is not zero. The note under a member table says what it means.
- An alliance is its tag alone, NITE, without the brackets the game puts around it.
- An asterisk means not in the alliance: beside a name, they have left; in an event's or day's column, they weren't in it then. The note under the table is always the same. Never use an X.
- The title above a table says something about the data, such as "99 members", and never repeats the tab.
- A count of what a member did never changes with the columns on screen.
- WIN and LOSS are the only words in capitals.
- Every text exists in English, Spanish and Portuguese. Leave room, since Spanish runs longer.

## The crest

- Use the crest file as it is, on the purple banner. Don't recolor, crop or redraw it.
- There is no icon set. The interface uses words, with an "i" for an explanation, a globe for languages, a chevron on lists and an arrow on the sorted column.

## Tried and dropped

- **One button style for every control.** Everything had the same weight, so nothing stood out.
- **Browser dropdowns.** They showed the browser's blue.
- **Gold as a bright yellow.** It fought with the purple.
- **Columns each shrunk to their own contents.** The table looked broken on a wide screen.
- **Tables stretched to the page.** The gaps made rows hard to follow.
- **Numbers on the right edge of wide columns.** Names on the left and numbers on the right looked unbalanced.
- **A page title above or beside the tabs.** It repeated the menu or the tab.
- **A dark purple sidebar.** Banner, sidebar and page in three strong colors looked choppy.
- **A count of who is online.** It was wrong moments after it was captured.
- **A column that says the same thing every week.** The rule went behind an info icon on the heading.
- **WIN and LOSS in pills.** Colored capitals are enough.
- **A line of filters above every table.** Each table had different ones, and some repeated a column.
- **A side panel with instructions.** It took the table's room for something read once.
- **Arrows on links.** They had the shape of the mark that folds a section.
- **Taller table headers, and thick bars or outlines on week rows.** They pulled the eye from the rows.

## Building a page

Components are plain JavaScript functions that return a page element. In the code they are in `staff/ui.js`, `staff/grid.js` and, for member columns, `staff/fields.js`. In the design system's bundle they are `KozCouncil.ui` and `KozCouncil.grid`. `staff/table.js` is the older table, which no page uses any more.

```js
const page = KozGrid.page("members", [
  KozGrid.line(capture.capturedAt, [KozGrid.title(members.length + " members")]),
  KozGrid.table({
    key: "members", find: true, sort: ["power", -1], gone: KozFields.gone,
    rows: members.map(m => ({ name: m.name, member: m.name })),
    cols: [KozFields.nameColumn()].concat(KozFields.columns(["rank", "power"]))
  })
]);
```

Before making something new, check whether a component here already does it. If a design needs a value that isn't a token, ask first instead of adding one.
