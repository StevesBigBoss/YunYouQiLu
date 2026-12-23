# YunYouQiLu (云游齐鲁)

YunYouQiLu is a Vue 3 + Django dashboard for culture and tourism along the Yellow River in Shandong. It covers all 16 prefecture-level cities; nine sit on the river. Weather and earthquake feeds are real; most tourism figures are labeled demo data. The interface starts in Chinese, with other languages in the top-bar menu.

## Live demo

**http://yunyou.longshanhq.com/**

Test account — username: `admin`, password: `123456`. You can also click **Enter as guest** on the login screen to browse without an account.

A temporary direct link, open for 24 hours only. If it no longer responds, run the project locally with the launcher described below.

## Running it

Double-click **`Start-Site.bat`** in the project folder and the browser opens at `http://localhost:4173/`. The launcher installs Node.js 22 if needed, installs the npm packages, copies the sample snapshots, builds the site, and starts the local server. If SmartScreen appears, choose "More info" and then "Run anyway". Running it again reuses the live server.

That is the only required step. Manual PowerShell setup, the Django admin and MySQL backend, and the optional tooling are documented under [Manual build](#manual-build) below.

## Manual build

An alternative to `Start-Site.bat`, for developers who need the Django admin, MySQL, the crawler, or the analytics scripts. The dashboard itself only needs Node.js.

### Requirements

| Component | Version | Needed for |
|---|---|---|
| Node.js | 20.19+ / 22.12+ | frontend build and dev server (npm is bundled) |
| Python | 3.8+ (3.12 recommended) | Django backend, spiders, forecast and analytics scripts |
| MySQL Server | 8.x | Django backend, database `dyinfo_schema` |

Everything except Django runs on language standard libraries. The dashboard reads committed JSON snapshots at build time, so it has no runtime dependency on Django or MySQL. Which data is real and which is demo is described in `PRIVACY_AND_DATA.md`.

### Backend: Django and MySQL

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1          # fallback: Set-ExecutionPolicy -Scope Process Bypass
pip install -r requirements.txt
```

Create the schema once. In the MySQL shell the password must follow `-p` with no space, otherwise MySQL reads it as a database name:

```sql
CREATE DATABASE dyinfo_schema CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

`.env` is loaded through `python-dotenv`. `DB_PASSWORD` and `SECRET_KEY` have no fallback, so an empty value stops the server; `DEBUG` and `ALLOWED_HOSTS` complete the file.

```powershell
python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 0.0.0.0:8000
```

The admin is at `http://127.0.0.1:8000/admin/`. A `staticfiles.W004 ... 'static' ... does not exist` warning is harmless.

### Frontend

```powershell
npm install
npm run dev -- --host        # http://localhost:5173, also reachable from the LAN
npm run build                # production bundle in dist/
npm run preview              # http://localhost:4173, 127.0.0.1 only
```

If npm stalls on the default registry, run `npm config set registry https://registry.npmmirror.com` and retry. `node scripts/serve-public.mjs` chains build and preview, starts a Cloudflare quick tunnel when `cloudflared.exe` is present, and writes the public address to `公网地址.txt`.

### Data snapshots

The bundle imports `data/normalized/{weather,quake,heritage,news}.json` at build time. A committed sample lives in `data/sample/normalized/`:

```powershell
npm run data:sample              # copy the sample into data/normalized
npm run check:snapshots          # validate counts, schema and checksums
node scripts/crawler/crawl.mjs   # or refetch from the public sources (~20 s)
```

The sample was fetched on 2026-11-02 and holds 16 city weather records, 20 earthquakes, 190 heritage items and 79 headlines, with no Douyin user data. Raw responses go to `data/raw/`, `data/manifest.json` keeps the last 20 runs, and a failing source still writes the others before exiting with code 2.

With Django running, the same files are exposed read-only:

```text
GET /api/snapshots/                                  status, sizes, SHA-256, freshness
GET /api/snapshots/{weather,quake,heritage,news}/    one snapshot, ETag and Last-Modified
```

The detail endpoints answer `If-None-Match` and `If-Modified-Since` with `304`, return `404` for other names and `503` for missing or corrupt files. Refresh through the crawler:

```powershell
python manage.py refresh_snapshots --check
python manage.py refresh_snapshots --run --source weather --source quake
```

No scheduler is bundled; on Windows point Task Scheduler at that command. The Vue app keeps using its bundled snapshot until it is rebuilt.

### Data provenance, privacy and ethics

- Every page shows a data-provenance badge (official / public-api / derived / demo) backed by `src/data/provenance.json`; click it for source, license, time and notes. Demo-only pages display an explicit notice.
- `docs/compliance/data_source_compliance.md` lists each data source, collection method, fields kept, storage and sharing rules.
- `docs/ethics/ethics_review_summary.md` tracks ethics-review status and required materials; no approval number is claimed before the institution issues one.
- `npm run privacy:audit` scans publishable files for forbidden personal fields and PII patterns.
- `node scripts/anonymize-social.mjs --in <file|dir> --out <file|dir>` anonymizes social text (needs `SOCIAL_HASH_SALT` when identifier fields are present); `npm run privacy:export -- --in <path> --out <file>` is the sanitized export entry.
- `npm run privacy:purge -- --apply --max-age-days 365` removes expired local raw social files (dry-run by default).
- `python manage.py anonymize_legacy_social --apply` scrubs legacy Django social tables.
- `npm run data:coverage` regenerates `docs/data_coverage.md` and `data/coverage.json`.
- `npm run check:media` validates heritage and opinion evidence metadata and image files.
- `npm test` runs Node privacy, provenance and media tests; `npm run build` runs the privacy/media/coverage checks through `prebuild`.

### Optional scripts

**Douyin data.** With `TIKTOK_COOKIE` set to a web cookie, `python spiders/yellow_river_spider.py` collects videos and comments for 黄河流域生态治理; without a cookie it writes seed rows instead. It uses the `dyinfo_schema` database, while the older `spiders/spider.py` fills `TiktokUser` in `tiktok_blogger_web` — create both schemas if you run both.

**Forecast.** `python scripts/forecast_qingdao.py` prints hold-out errors, the naive baseline, and 2025-2026 projections with 95% intervals from `data/real/qingdao_tourism_revenue.csv`. `--figure fig6.png` needs matplotlib from `requirements-dev.txt`. This is a demonstration, not an operational model.

**City analytics.** `python scripts/run_city_analytics.py` reads `data/real/shandong_city_tourism_2024.csv` — seven official indicators plus revenue per visitor and inbound share — and writes `data/analytics/city_analytics.{json,md}`. The modules in `app/analytics/` use only the standard library and a fixed seed of 42:

| Method | Output with seed 42 |
|---|---|
| K-means (k-means++, k chosen by silhouette) | k = 2, silhouette 0.5562, inertia 65.5081 |
| SOM (4x4 grid, 1,000 epochs) | quantization error 0.1580, topographic error 0.2500 |
| Sparse autoencoder (9-4-9, Adam, KL 0.05) | MSE 0.033307 vs baseline 0.056127 (-40.66%), active fraction 0.4062 |
| K-means on the 4-D codes | k = 2, silhouette 0.7329 |

With 16 samples and no hold-out set, read these as a reproducible description, not a validated segmentation.

## Background

The repo started as a Douyin blogger data exercise. The Django models and admin still use the older English naming: `TiktokUser`, `Video`, `VideoComment`, and an admin title that says 抖音博主数据分析系统后台. The dashboard then grew into a broader Shandong tourism project. Renaming the models would mean new migrations and admin changes without changing anything users see, so the old names stayed.

## Pages

- `/` is the landing page. It has a rotating topic line, a photo strip, a guest button, and a link to the login page.
- `/dashboard` is the main map. It shows city heat, the whole Yellow River course, resource points, and layers for nature reserves, public opinion, and disasters.
- `/nature` maps protected areas and species monitoring points. Click a city to narrow the scope.
- `/scenic` maps A-level scenic spots. Each spot has a visitor profile and a photo.
- `/food` lists 36 Shandong dishes with photos and short notes. Some photos are stand-ins from Wikimedia Commons when no free shot of the dish was available.
- `/flow` shows current visitor numbers, capacity warnings, visitor profiles, and a short trend. The numbers are synthetic.
- `/industry` covers revenue, visitor totals, investment, spending mix, and supply capacity. The figures are demo values. `/industry/cluster` shows the K-means, SOM, and sparse-autoencoder results; `/industry/forecast` reproduces the OLS hold-out errors and 2025-2026 forecast intervals.
- `/resource` is a resource ledger with a category tree, a table, and a red-line conflict list. The table is seeded with demo records. Guests can browse it read-only; editing controls are shown only to administrators.
- `/opinion/topic`, `/opinion/analyze`, `/opinion/wordcloud`, and `/opinion/heat` are the social-comment public-opinion pages. `/opinion/news` analyzes the collected news headlines; its sentiment denominator is the headline count, not likes or shares.
- `/marketing` shows an account matrix, content topics, city campaigns, and brand events. This page is mostly mock data.
- `/disaster` combines real weather and earthquake data with demo water levels, geological hazards, and flow warnings.
- `/heritage` maps 190 national intangible cultural heritage items by application area. Photos come from Wikimedia Commons; where no free image exists, the UI uses an AI-generated placeholder and marks it.

## Stack

Vue 3.5 and TypeScript do the UI. ECharts handles charts, Leaflet handles maps, and Vite 8 builds it. The Django side runs on 4.2 LTS, uses django-simpleui for the admin, and talks to MySQL 8 through PyMySQL. The Douyin spiders are Python. The Node crawler for public weather, earthquake, heritage, and news data has no npm dependencies. The dashboard imports four core JSON snapshots plus an auxiliary alerts snapshot at build time and does not call Django at runtime, so the UI runs on its own; Django adds the admin, the Douyin models, a few account endpoints, an optional read-only snapshot API, and read-only analytics endpoints for city clustering, forecasts, and news analysis.

## Tests and CI

```powershell
python manage.py test --settings=tiktok_blogger_web.settings_test
python scripts/run_city_analytics.py
npm run data:sample
npm run check:snapshots
npm run build
```

The Django suite now has 35 tests: the original OLS, account, and cascade tests;
the snapshot API and refresh-command tests; the K-means, SOM, and sparse
autoencoder tests; and 11 rule-based Chinese text-analysis tests. The test settings use SQLite in memory and do not need MySQL
or a `.env` file. The GitHub Actions workflow in `.github/workflows/ci.yml` runs
the Django tests, the forecast script, the city analytics script, the snapshot
check, and the production build.

## Versioning and reproducibility

The `package.json` version is `1.2.0` (review-response revision). The release
currently cited in the paper is tagged `v1.1.1`; publish and cite a new tag
after the updated paper and release are prepared together.
The inputs needed to rebuild the results are:

- the commit or tag, which fixes the front-end source and the sample snapshot;
- `data/real/qingdao_tourism_revenue.csv` plus `scripts/forecast_qingdao.py`,
  which reproduce every forecast number and the optional figure;
- `data/real/shandong_city_tourism_2024.csv` plus
  `scripts/run_city_analytics.py`, which reproduce the K-means, SOM, and sparse
  autoencoder metrics in `data/analytics/`.

No environment variable or database is needed for the forecast or the city
analytics. The Django tests run against SQLite in memory. The front-end build is
deterministic apart from Vite's content hashes, and `npm ci` uses the committed
`package-lock.json`. Absolute timestamps in the UI come from
`TOURISM_STATS_FETCHED_AT`, not from the clock, so two builds of the same commit
show the same date.

To archive the release, use the Zenodo-GitHub integration (or deposit the tagged
ZIP) and put the resulting DOI in the paper's Data availability statement. The
repository itself does not yet mint a DOI.

## Accounts

The Vue login is a front-end demo. The default account is `admin` and the password is `123456`. New accounts are saved in `localStorage` with a salted SHA-256 hash. That is convenient for a demo, but it is not access control. The guest button skips login entirely. The interface is a read-only public-dashboard prototype: nothing behind the login is confidential, and the demo credentials are printed in this README on purpose.

Django has its own `User` model and the `/login_user/`, `/reg_user/`, and `/change_password/` endpoints. These use Django's password hasher and never store plaintext, but the Vue app does not call them. Use the Django admin with the superuser you created. For a real deployment, replace both the demo localStorage login and the Django endpoints with a standard session or OIDC provider, and put the admin behind the same gate.

## Ethics, privacy, and platform terms

`PRIVACY_AND_DATA.md` has the detailed inventory. In short:

- The dashboard collects no visitor accounts, no location traces, and no analytics
  identifiers. The login demo stores only a username and a salted hash in the
  browser's `localStorage`.
- The Douyin collector stores public video and comment records in a local MySQL
  database. It is not part of the public snapshot, is not redistributed, and
  should not be run against accounts or content that the platform terms forbid.
  The crawler honours `robots.txt` where one is published, but platform terms and
  local law take precedence; review them before enabling it.
- Usernames, avatars, and comment text can identify people even when they are
  public. Before publishing any derived dataset, remove or hash user identifiers
  and paraphrase quoted comments. The repository's `data/sample/` deliberately
  contains no Douyin records.
- Weather, earthquake, heritage, and news snapshots are public facts or public
  list items. Photo credits and licences are kept in the JSON and shown in the
  UI. AI-generated placeholder images are labelled and must not be presented as
  photographs of the real site.
- The project involved no human-subjects intervention and no personal data
  collection beyond public platform content, so it did not require ethics
  approval. If you extend it to interviews, surveys, or user tracking, obtain
  ethics review and informed consent first.

## Known limitations

- The front end is a demonstration, not an operational early-warning or
  decision-support system. Flow, capacity, industry, marketing, resource,
  water-level, and hazard values are fixtures. Do not use them for safety,
  investment, or policy decisions.
- The four snapshots are still imported at build time. A read-only API and a
  `refresh_snapshots` command now expose and refresh the same files, but there
  is no bundled always-on scheduler, no database-backed dashboard API, and no
  automatic browser polling. A deployment must schedule the refresh command and
  rebuild or otherwise reload the UI.
- The city analytics use only 16 observations and nine features from one year,
  with no held-out evaluation set. The K-means, SOM, and autoencoder results are
  descriptive and reproducible, not validated predictive models.
- The forecast is a single-variable OLS illustration with six annual
  observations (2015, 2018, 2019, 2021, 2023, and 2024). 2016-2017 are not
  published in the source series, and 2020/2022 are excluded as pandemic years.
  Its 95% prediction intervals are wide. It is not a causal model and should not
  be read as a tourism demand forecast for policy.
- The sentiment labels are computed from headlines only. They are a coarse
  keyword heuristic, not a validated NLP model.
- The city visitor counts in the yearbook are not additive to the provincial
  total; only revenue is. The UI states this, but downstream users may still sum
  the wrong column.
- The interface has Chinese, English, and several machine-assisted translations.
  Non-Chinese strings have not been professionally proofread.
- Accessibility has not been audited. Colour contrast, keyboard navigation, and
  screen-reader labels need a dedicated pass before public-sector deployment.

## Environment variables

| Variable | Required | What it does |
|---|---|---|
| `DB_PASSWORD` | yes | MySQL root password |
| `SECRET_KEY` | yes | Django signing key; generate a random one |
| `TIKTOK_COOKIE` | no | Douyin cookie; empty means seed data |
| `DEBUG` | no | `True` for local debugging; defaults to `False` |
| `ALLOWED_HOSTS` | no | Comma-separated hosts; defaults to `127.0.0.1,localhost` |
| `SNAPSHOT_DIR` | no | Directory for normalized snapshots; defaults to `<BASE_DIR>/data/normalized` |
| `SNAPSHOT_MANIFEST` | no | Manifest path; defaults to the parent of `SNAPSHOT_DIR` plus `manifest.json` |
| `NODE_BINARY` | no | Node executable used by `refresh_snapshots`; defaults to `node` |

## Data and credits

- Weather comes from Open-Meteo (CC BY 4.0).
- Earthquakes come from the USGS FDSN API. The query is M3 or higher in a box around Shandong, starting in 2015.
- Heritage items come from ihchina.cn. The API does not expose detail-page URLs, so the `url` field is null.
- News headlines come from the Ministry of Culture and Tourism, Xinhua Shandong, and Dazhong. Keywords and sentiment are based on titles only, not on platform engagement.
- Photos come from Wikimedia Commons. The `credit` fields keep the author and license. Some heritage entries have no free photo; those use AI-generated images and are marked in the UI.
- The homepage's 2024 per-city tourism figures come from the Shandong Statistical Yearbook 2025 (tables 6-20, 6-21, 6-25, and 6-26) and are stored in `tourism_stats_real`. The county split, monthly heat table, flow, industry, resource, marketing, water-level, and hazard figures remain demo data.
- The Qingdao annual series used by the illustrative forecast is in `data/real/qingdao_tourism_revenue.csv`. It records the yearbook table and a `note` column for missing years (2016-2017). No values are imputed.
- `data/real/shandong_city_tourism_2024.csv` is a direct export of the 16-city 2024 indicators, with the source tables and units documented in `data/real/README.md`. The K-means, SOM, and sparse autoencoder results in `data/analytics/` are computed only from this file.
- To refresh the homepage data, run `python scripts/crawl_tourism_stats.py --year 2024`, then `python scripts/export_tourism_stats.py`, and rebuild the frontend. The generated snapshot is `src/data/tourismStats.ts`.
- The yearbook's city visitor counts are not additive to the provincial total, while city tourism revenue is. The homepage labels the multi-city KPI as a sum of city figures and shows the source caveat.

## Repository layout

```
app/                    Django models, views, admin
app/analytics/          dependency-free OLS, K-means, SOM, and sparse autoencoder
app/snapshots.py        allow-listed snapshot reader and freshness metadata
app/snapshot_views.py   read-only /api/snapshots/ endpoints
app/tests.py            unit tests for models, accounts, forecast, and analytics
app/test_snapshots.py   snapshot API and refresh-command tests
app/management/         refresh_snapshots management command
tiktok_blogger_web/     settings and URL config
tiktok_blogger_web/settings_test.py  SQLite test settings
spiders/                 Douyin spiders
src/                    Vue app
templates/              Django login and registration pages
scripts/                crawler, data build scripts, preview tunnel,
                        forecast and city analytics demos, architecture figure
data/sample/            committed public snapshot (weather, quake, heritage, news)
data/real/              source CSVs for the forecast and city analytics
data/analytics/         reproducible K-means/SOM/SAE outputs
public/                 GeoJSON and images
.github/workflows/      CI (Django tests, forecast, analytics, snapshot check, build)
```

The crawler output under `data/raw/`, `data/normalized/` (except the sample), and
the raw Douyin collection are ignored. `data/sample/`, `data/real/*.csv`, and
`data/analytics/` are committed on purpose so a fresh clone can build and
reproduce the paper's numbers.

## A few things that are easy to trip over

- `data/normalized/` and `data/raw/` are not in git. Run `npm run data:sample` after cloning, or copy a snapshot into `data/normalized/`.
- The JSON is bundled at build time. If you change a snapshot, run `npm run build` again. The `/api/snapshots/` endpoints serve the same files but do not rebuild the Vue app.
- The sample files must exist before running the Django snapshot tests or API; `SNAPSHOT_DIR` and `SNAPSHOT_MANIFEST` can point at another directory.
- The Django login view redirects to `http://localhost:5173/`, so it assumes the Vite dev server is on that port.
- The upstream short-video API changes often. Without a cookie, the spider intentionally falls back to seed data rather than failing.

## License

MIT. See [LICENCE.txt](LICENCE.txt).
