# Changelog

## Unreleased

- Public wiki shell updated from the official wiki through v3.9.7: shared design values, menu and tabs, and the council sign-in line. The alliance favicon stays on the wiki and the council.
- This copy keeps its council login, roster, weekly rewards, charts, and member data. Official council files from that release are in the repository beside that council.
- Council charts use Recharts 2.15.4, the same library as seu-sorriso-agora, and animate for 1.2 seconds when the page loads. Long lists use TanStack Virtual 3.13.19.
- The logged-in dashboard opens with the weekly VS ranking. Only listed places are shown.
- The full alliance list is in the council. R5 is King and the banner offices stay highlighted after login, together with a named court rank, position, or honor. R3, R2, and R1 are members and cannot sign in.
- Login nickname is a typed field. The page no longer offers the officer list, and a wrong nickname gets the same answer as a wrong password.
- Council for R4 and R5: ally performance, infraction CSV, and a roster login. The first visit asks each officer to replace the initial password.
- Development branch guide in `docs/BRANCHING.md`. Pull requests on this copy target `main`.

## v2.0.0 (2026-12-10)

- New menu: eight sections down the side on desktop, with each section's pages as tabs above the page. On phones, a Sections button under the banner opens the section list, and the page tabs wrap below it.
- New sections: Alliance & Kingdom, Glossary, Events, Gameplay, Heroes & Squads, Buildings, Research, Links & Tools.
- Home split into Our Alliance (welcome) and Kingdom (NAP Rules, Kingdom Laws). Member Expectations & Ranks merged into Our Alliance.
- Renamed pages: Current Ops, Squad Building, What to Upgrade First, Castle, Links & Tools. Old links, including links to a section of a page, still open the right place.
- New Modern Royal Purple colors in light and dark mode, matched to the crest.
- Compact banner on phones, with search behind an icon.
- One content width on desktop, so text, tables and boxes line up.
- Fewer font sizes, lighter tabs.
- The site is now built and published by GitHub Actions from the page sources in this repo.
- Added a contributor guide and this changelog.

## v1.0.0 (2026-12-09)

- The wiki as first published on GitHub Pages: 32 pages, Español and Português translation links, images loaded as separate files.
