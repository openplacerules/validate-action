# OpenPlaceRules Validate

[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-OpenPlaceRules%20Validate-orange?logo=github)](https://github.com/marketplace/actions/openplacerules-validate)

A GitHub Action that checks a venue's `place-rules.json` (the file served at
`/.well-known/place-rules.json`) against the [OpenPlaceRules](https://openplacerules.org) schema.
Venues can run it before they publish, and integrators (camera glasses, robots, drones, AI capture
apps) can run it on the files they ingest.

- Uses the same schema and validator as the site (`place-rules/0.1`), vendored in [`vendor/`](vendor/)
  with the source commit recorded in [`vendor/VERSION.json`](vendor/VERSION.json).
- Shows each problem as an annotation on the right line of the file, plus a table in the job summary.
- Needs nothing installed and has no build step. It's plain JavaScript on the runner's bundled Node 24
  (`runs.using: node24`, since GitHub has deprecated Node 20 for actions).

Prefer a browser? Paste or upload your file at **https://openplacerules.org/validate/**.
API and integration docs: **https://openplacerules.org/developers/**
On GitHub Marketplace: **https://github.com/marketplace/actions/openplacerules-validate**

## Usage

> **Use `@v1.1.0` for now.** It accepts the optional `"openplacerules": {"id", "token"}` property that a venue adds to its file to verify its OpenPlaceRules entry ([/verify/](https://openplacerules.org/verify/)). `@v1` and `@v1.0.x` still carry the older schema and report that property as an unknown property.

```yaml
- uses: actions/checkout@v5
- uses: openplacerules/validate-action@v1.1.0
  with:
    path: .well-known/place-rules.json   # default
```

Validate a live file instead of one in the repo:

```yaml
- uses: openplacerules/validate-action@v1.1.0
  with:
    url: https://your-venue.example/.well-known/place-rules.json
```

## Inputs

| Input | Default | Description |
|---|---|---|
| `path` | `.well-known/place-rules.json` | File to validate, relative to the workspace. Ignored when `url` is set. |
| `url` | _(empty)_ | Fetch and validate this URL instead of a local file. |
| `fail-on-warnings` | `false` | Also fail the step on warnings, not only on schema errors. |

## Outputs

| Output | Description |
|---|---|
| `valid` | `true` if the file passes the schema, otherwise `false`. Warnings don't change it. |
| `error-count` | Number of JSON or schema errors. |
| `warning-count` | Number of warnings. |

The step fails when the file is invalid, or when it has warnings and `fail-on-warnings` is `true`.

### What counts as an error vs a warning

**Errors** break the schema. They include a missing `spec`, `updated`, `place` or `rules`; a value that isn't
`allowed`, `restricted` or `prohibited`; an unknown property; bad geometry, hours, email or URL; or broken JSON.

**Warnings** are advice. They cover a missing `source` link, a missing `contact`, no `place.geometry` or `place.url`,
an `expires` date that has passed, an `updated` date in the future, an unknown time zone, empty `rules`, `http://`
links, and a URL served without a JSON content type.

## Example workflow

`.github/workflows/place-rules.yml`:

```yaml
name: Check place rules
on:
  push:
    paths: ['.well-known/place-rules.json']
  pull_request:
    paths: ['.well-known/place-rules.json']
  schedule:
    - cron: '0 6 * * 1'   # weekly check of the live file
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - id: rules
        uses: openplacerules/validate-action@v1.1.0
        with:
          fail-on-warnings: true
      - if: always()
        run: echo "valid=${{ steps.rules.outputs.valid }} errors=${{ steps.rules.outputs.error-count }}"
  live:
    runs-on: ubuntu-latest
    steps:
      - uses: openplacerules/validate-action@v1.1.0
        with:
          url: https://your-venue.example/.well-known/place-rules.json
```

Once your file validates, see [/developers/](https://openplacerules.org/developers/) and
[/badges/](https://openplacerules.org/badges/) to get listed and claim your entry.

## Versioning

Releases have full tags (`v1.0.0`, `v1.0.1`, `v1.1.0`). The `v1` tag currently points at v1.0.0 and has not been moved to v1.1.0, so pin `@v1.1.0` (or a commit SHA) to get the current schema.

- **v1.1.0**: vendors the schema with the optional `openplacerules` verification property (SPEC section 7.3) and checks its `id` and `token`. Files without it validate exactly as before.
- **v1.0.1**: Marketplace description and README badge.
- **v1.0.0**: first release.

## Updating the schema (maintainers)

```sh
scripts/sync-schema.sh          # or: scripts/sync-schema.sh <commit-or-branch>
npm test
```

## Disclaimer

OpenPlaceRules is an informational project. This action only checks that a file is well formed. It doesn't
check whether the rules are accurate, current or lawful, and its output is not legal advice. Venues remain
responsible for their own policies and for following local law.

## Licence

Code: [MIT](LICENSE), © OpenPlaceRules contributors. The vendored schema and spec examples are CC-BY-4.0
(see [`vendor/README.md`](vendor/README.md)).
