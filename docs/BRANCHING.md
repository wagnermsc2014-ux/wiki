# Development branches

`main` is the published site. Work happens on a short branch, then lands through a pull request into `main`. GitHub Actions builds the site on the pull request and publishes GitHub Pages after the merge.

The upstream alliance wiki at `kozchaos/wiki` still collects changes on `dev` and ships them to `main` in a release pull request. This copy publishes the council from `main` directly. Do not push this copy to `kozchaos/wiki`.

## Names

- `feature/<short-name>` for product work, such as the council or login.
- `content/<short-name>` for a wiki page.
- `fix/<short-name>` for a defect.
- `docs/<short-name>` for contributor docs.

Use lowercase words and hyphens. One concern per branch.

## Start

```
git checkout main
git pull
git checkout -b feature/short-name
```

## While the branch is open

- Keep the branch current with `main` before opening the pull request.
- Run `node tests/regression.cjs` and keep it green.
- For a change in `staff/`, open the council in a browser and walk the path you touched: login, first visit, password change, and a CSV import when the import code changed.
- Council screens stay in Portuguese. Wiki pages and these docs stay in English.
- Do not commit tokens, `.env` files, or a downloaded council copy (`koz-conselho-*.json`).
- The officer roster in `staff/` is the login database the officers asked to publish. Wiki pages under `pages/` still omit personal account details, coordinates, rankings, and screenshots of someone's account.
- Do not write the initial password into `staff/seed.json`. That file stores salts and hashes. Officers see the initial password on the login screen and must replace it before the council opens.
- Avoid em dashes.

## Pull request

- Open it into `main`.
- Say what changed and why, in a sentence or two.
- The build and the regression tests must pass before merge.
- After merge, the public site is `https://wagnermsc2014-ux.github.io/wiki/` and the council is `https://wagnermsc2014-ux.github.io/wiki/staff/`.

## Do not

- Commit straight to `main`.
- Force-push.
- Mix an unrelated wiki rewrite into a council pull request.
