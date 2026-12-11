# Contributing to the KOZ Chaos Wiki

## Branches and pull requests

Day-to-day practice for this repository is in `docs/BRANCHING.md`.

- `main` is the live site. Every change to `main` publishes automatically.
- Do not commit on `main`. Start a short branch (`feature/`, `content/`, `fix/`, or `docs/`) and open a pull request into `main`.
- Run `node tests/regression.cjs` before the pull request. The workflow runs that file and the site build. A red check means the change is not ready.
- The upstream wiki at `kozchaos/wiki` still collects work on `dev` and ships a release pull request into `main`. Do not push this copy there.

## Versions

Releases are tagged `vMAJOR.MINOR.PATCH` and listed in `CHANGELOG.md` and on the Releases page.

- **Major**: structure or navigation overhaul.
- **Minor**: a new page or feature.
- **Patch**: content fixes.

Add a line under "Unreleased" in `CHANGELOG.md` with each pull request. The release PR moves those lines under the new version.

## Editing pages

Each page is one file in `pages/`. The front matter at the top sets:

- `id`: the page's address (`#id`). Don't change it once a page is live. If a page must be renamed, merged or split, add a forward from the old id.
- `title`, `section`, `order`: where it shows in the menu.
- `updated`: the date shown on the page (`YYYY-MM-DD`). Update it when the content changes.

Link to another page with `[text](page-id)`. Images go in `assets/` and are referenced as `assets/name.png`.

## Previewing

```
pip install -r requirements.txt
python3 build.py . template.html _site/index.html --files
cp -r assets _site/assets
```

Open `_site/index.html`. Check every change on a phone-width window as well as desktop: most members read on phones. Look at layout and scrolling, not only the words.

## House rules for content

- No em dashes.
- No personal account details, coordinates, rankings or screenshots that show someone's account.
- No R4/R5 names.
- No numbers that vary by account (queue counts and the like). Give the strategy.
- Alliance Duel content lives on the Duel pages only.
- Outside links: guide and article pages are fine, including guides on shop sites. Never link to top-up shops or purchasing pages.
- Keep pages short. Prefer side-by-side images over stacked ones, and collapsible sections for long tables.

## Feedback from members

Every page links to a "Suggest a change" form. Suggestions are reviewed by Daniel; approved ones come in as normal pull requests.
