# Data provenance, privacy, and research ethics

This document describes how the YunYouQiLu (云游齐鲁 / CCV) repository handles
data. It is a research prototype, not a production tourism service. The paper
and the repository must use the same description; where they disagree, this
document and the code are the source of truth.

## 1. What is real and what is demo

| Layer | Source | Status |
|---|---|---|
| Weather | Open-Meteo API (CC BY 4.0) | Real public data, refreshed by the Node crawler |
| Earthquakes | USGS FDSN Event API | Real public data, refreshed by the Node crawler |
| National ICH list (190 items) | ihchina.cn | Real public list, with descriptions and credits |
| News headlines | Ministry of Culture and Tourism, Xinhua Shandong, Dazhong | Real public headlines |
| 2024 city tourism totals | Shandong Statistical Yearbook 2025, tables 6-20/6-21/6-25/6-26 | Official statistics, exported to `src/data/tourismStats.ts` |
| 2024 city analytics | Same yearbook tables, exported to `data/real/shandong_city_tourism_2024.csv` | Official inputs; reproducible K-means/SOM/SAE outputs in `data/analytics/` |
| Visitor flow, monthly heat, industry, marketing, resource ledger, water level, hazard layers | Generated in the front end from demo fixtures | Synthetic/demo data |
| County-level splits | Allocated from city totals with fixed weights | Demo allocation, not official county data |
| Disaster predictions and capacity warnings | Rule-based demo values | Synthetic/demo data |
| Douyin videos/comments | Collector output in the local MySQL database | Public platform content; not redistributed in the repository |
| Food, heritage, and scenic photos | Wikimedia Commons; some AI-generated placeholders | See the `credit` fields; AI placeholders are marked in the UI |

The front end labels the demo environment on the landing page and in the
global header. The `/flow`, `/industry`, `/resource`, `/marketing`, `/disaster`,
monthly heat, and county-split views are demonstrations of the interface, not
measurements.

## 2. Collection

- The Node crawler checks `robots.txt`, applies request-rate limits, and sends
  a User-Agent that identifies the crawler. These are polite-crawling measures;
  they do not by themselves establish compliance with a platform's terms of
  service or with research-ethics requirements.
- The Douyin collector requires a user-supplied cookie (`TIKTOK_COOKIE`). The
  repository does not include a cookie, a login bypass, or a CAPTCHA bypass.
- **Field minimization**: the collector no longer writes nicknames, gender, age,
  province, bio, followers, or author profile fields. Only public topic/title
  text, interaction counts, city labels and anonymized comment text are kept.
  Platform terms and the compliance checklist are documented in
  `docs/compliance/data_source_compliance.md`.
- All social snapshots in `src/mock/socialOpinion.*.json` are passed through
  `scripts/anonymize-social.mjs`: `@username`, phone numbers, ID numbers,
  emails and external links are replaced with placeholders; persona fields
  are removed. Any external export must go through
  `scripts/export_social_sanitized.mjs`.
- `npm run privacy:audit` scans publishable files and fails on forbidden
  personal fields or PII patterns; it runs in CI and before builds.
- The optional `/api/snapshots/` endpoints are read-only and allow-listed to
  weather, earthquake, heritage, news, alerts and news-analysis JSON. They do
  not expose Django models, the Douyin database, or arbitrary files.
- The Django admin hides social profile columns and disables raw Excel export
  for social models. Legacy databases can be scrubbed with
  `python manage.py anonymize_legacy_social --apply` (after setting
  `SOCIAL_HASH_SALT`).
- Without a cookie, the Douyin collector writes a small seed set rather than
  attempting to defeat access controls.
- No private messages, phone numbers, or account credentials are collected.
- The repository does not redistribute raw Douyin user profiles or comments.
  The public sample snapshot contains only weather, earthquake, ICH, and news
  data.

## 3. Personal data

The Django models can store the following fields for Douyin users and
commenters: nickname, gender, age, province, bio, follower/following counts,
engagement counts, video metadata, and comment text. These fields can identify
a person indirectly, especially when combined.

Implemented handling for public releases and paper artifacts:

1. Raw nicknames, bios, or account-level identifiers are never published.
2. `scripts/anonymize-social.mjs` removes forbidden persona fields, scrubs
   `@mentions`, phone numbers, ID numbers, emails and URLs, and supports
   HMAC-SHA256 pseudonyms using a local `SOCIAL_HASH_SALT` (salt is never
   committed).
3. The front end only reports aggregate counts, topics, sentiment
   distributions and anonymized comment text.
4. `scripts/privacy_audit.mjs` blocks builds/CI if forbidden keys or PII
   patterns appear in publishable files.
5. `python manage.py anonymize_legacy_social --apply` anonymizes existing
   Django social tables; admin no longer exposes raw profile columns or raw
   social Excel export.
6. Do not attempt to re-identify users or link accounts across platforms.

## 4. Retention and deletion

- Raw crawler output is written under `data/raw/`; the exported Douyin file
  `data/real/douyin_comments_raw.json` is git-ignored as well.
- Normalized snapshots are written under `data/normalized/` and are git-ignored.
- The public sample snapshot under `data/sample/` contains no Douyin personal
  data.
- Define a retention period before collection (for example, delete raw records
  after the paper is accepted or after 12 months) and document it in the
  project's data-management plan. A default 12-month retention is implemented
  in `scripts/purge_raw_social.mjs` (dry-run by default, add `--apply` to
  delete, or configure `RAW_SOCIAL_RETENTION_DAYS`).
- To delete a record, remove it from MySQL and from any exported CSV/JSON. If a
  public artifact already contains the record, withdraw and replace the
  artifact.

## 5. Access control

The Vue login is a front-end demo. It stores accounts in `localStorage` and the
guest button bypasses login. It is not authentication or access control. The
Django views expose account endpoints, but the Vue app does not call them.

For a production or multi-user deployment, put the application behind a
reverse proxy or an identity provider that enforces authentication, use HTTPS,
and restrict the Django admin and MySQL ports. Do not describe the demo login
as access control in the paper or in grant reports.

## 6. Minors and sensitive content

The project does not target minors. If a collected comment or profile appears
to belong to a minor, or contains sensitive personal information, do not quote
it; exclude it from the analysis and delete the raw record. The same rule
applies to content about sensitive locations or events.

## 7. AI-generated images and third-party content

- All 190 heritage entries use real photos from the public ihchina.cn
  catalogue; AI-generated placeholder images and their toggles have been
  removed. Each entry retains its public source URL, credit and license in
  `src/mock/heritageMedia.json`, and the map popup displays them.
- Wikimedia Commons images retain their author and license in the `credit`
  fields. Check the license before reuse in a publication.
- Open-Meteo data are used under CC BY 4.0. USGS data are public domain. The
  ihchina.cn list is used with attribution; check its terms before
  redistributing a full copy.
- News headlines are quoted for research and commentary. Do not reproduce full
  articles without permission.

## 8. Ethics review

The current status and required materials are tracked in
`docs/ethics/ethics_review_summary.md`. The repository does not claim an
approval number before the authors' institution issues one. Before submitting
a paper that analyzes platform users or comments, the authors must determine
whether their institution requires ethics review, obtain any required approval
or exemption, and keep the documentation. If the work is defined as software
evaluation with no human subjects, state that explicitly and explain why.

## 8.1 Demo vs real data and provenance

Every page carries a data-provenance badge sourced from
`src/data/provenance.json`. Levels are `official`, `public-api`, `derived`, and
`demo`. `npm run data:coverage` regenerates `docs/data_coverage.md` and
`data/coverage.json`, listing which pages use demo data. Demo data must not be
described as measured or real-time business data.

## 8.2 Real-scene photo verification

Heritage entries use `src/mock/heritageMedia.json`, which records real photo
source links, credit and license for all 190 items. Opinion hotspots use
`src/data/socialEvidence.json` with licensed real-scene photos and public
source links; cities without verified evidence show an explicit empty state.
`npm run check:media` validates completeness and file existence.

## 9. Reporting problems

If you find personal data, a licensing problem, or a privacy risk in the
repository, open an issue or contact the maintainer at the support address in
the README. Do not post the personal data in the issue itself.
