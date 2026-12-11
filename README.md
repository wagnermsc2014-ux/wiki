# The KOZ Chaos Wiki

Alliance wiki for [KOZ] Chaos, Top Lords Kingdom 127.

Live site: https://wagnermsc2014-ux.github.io/wiki/

Council (R4 and R5): https://wagnermsc2014-ux.github.io/wiki/staff/

Officers sign in with their game nickname. The first visit replaces the initial password before the council opens. Branch practice is in `docs/BRANCHING.md`.

## How it's built

- `pages/*.md`: one Markdown file per page, with a small front matter block (id, title, section, order, updated).
- `assets/`: images used by the pages and the template.
- `template.html`: the page shell (layout, styles, navigation, search).
- `build.py`: turns the pages into a single `index.html`.

Build locally:

```
pip install -r requirements.txt
python3 build.py . template.html _site/index.html --files
cp -r assets _site/assets
cp -r staff _site/staff
```

Then open `_site/index.html` in a browser. The council is `_site/staff/`.

Regression tests:

```
node tests/regression.cjs
```

GitHub Actions (`.github/workflows/deploy.yml`) builds the site on every pull request to check it still builds, and publishes it to GitHub Pages when `main` changes.

See `CONTRIBUTING.md` for the branch and release process, and `CHANGELOG.md` for what changed in each release.
