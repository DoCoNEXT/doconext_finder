# DoCoNEXT Finder — Conventions

How this app is built, and the traps that cost time before. Most of it is shared
with the other DoCoNEXT apps, which start from a common internal template: a
convention that applies beyond Finder is changed there first and then copied
here, so the apps do not drift apart.

## Tech Stack
- **Backend**: PHP 8.2+, Nextcloud App Framework (Nextcloud 33–35)
- **Frontend**: Vue 3 + TypeScript (`<script setup>`), Nextcloud Vue components, Pinia
- **Build**: `@nextcloud/vite-config` → `js/` + `css/`
- **Architecture**: three-layer — Controller → Service → Mapper

## Structure
```
appinfo/       info.xml (id/version/deps/settings), routes.php (empty — see below)
lib/
├── AppInfo/   Application.php (bootstrap), AppConstants.php (identity: APP_ID, log prefix, display name)
├── Controller/ thin HTTP layer (ApiController for /api/*; PageController for pages)
├── Service/    business logic — the ONLY layer that talks to Mappers
├── Db/         DbConstants.php (every table name) + Entity + QBMapper per table
├── Migration/  VersionXXXXXXDateYYYYMMDDHHMMSS.php
└── Settings/   Admin/Personal Settings + Section
src/           Vue: main.ts, admin/personal-settings.ts entries, views/, components/,
               composables/, services/, stores/, types/, constants.ts
templates/     PHP mount points (one <div id> per bundle)
img/           app.svg (white-filled) + app-dark.svg (black-filled)
```

## Routing (important)
- Routes are `#[FrontpageRoute(verb, url)]` attributes on controller methods — **NOT** `#[ApiRoute]` (that registers under `/ocs/v2.php/…`). App endpoints live under `/apps/<id>/…`.
- `appinfo/routes.php` stays empty (NC just needs the file to exist).
- **Method declaration order = route registration order.** Declare literal-path routes (`/api/notes/recent`) BEFORE parametric ones (`/api/notes/{id}`), or `{id}` swallows the literal.
- After changing route attributes: `php occ maintenance:repair` (clears the route cache).
- API controllers extend `ApiController` (CORS preflight); page controllers extend `Controller`.

## Backend conventions
- PSR-12, type hints everywhere. Controllers stay thin; logic lives in Services; only Services use Mappers.
- API request bodies are **snake_case**; PHP return arrays + all TS types are **camelCase** (`Entity::toArray()`).
- Migration index/FK/constraint names must be **globally unique across the whole NC schema** — build them from `DbConstants::DB_TABLE_PREFIX`.
- The user-facing product name is **configurable** (app-config `display_name`) with a functional fallback (`AppConstants::DEFAULT_DISPLAY_NAME`) — never surface the raw app id.

### Identity constants (same shape in every DoCoNEXT app)
The app's identity lives in parts, and everything else is composed from them —
`AppConstants` holds `COMPANY_NAME` / `COMPANY_NAME_ABBREV` / `APP_NAME` /
`APP_NAME_ABBREV`, and composes `APP_ID` and `LOG_PREFIX`; `Db/DbConstants`
composes `DB_TABLE_PREFIX` from the two abbreviations and every table name from
that. The abbreviations exist because two identifiers have a length budget: log
lines are grepped by eye, and Oracle caps DB object names at 30 characters.

- **Never spell out an app id, a table name or an index prefix by hand.** Mappers
  take `DbConstants::DB_TABLENAME_*`; migrations take the same constant for
  `createTable`/`hasTable` and `DB_TABLE_PREFIX . '<short>_idx'` for indexes.
- A new table is two lines in `DbConstants`: a `private const` for the bare name
  and a `public const DB_TABLENAME_*` composing it onto the prefix.
- A table an app no longer has, but a migration still names (a table it drops or
  renames), is spelled out as a **frozen literal** instead of composed. A
  historical name must not follow a rebrand to something that never existed.
- Composed values are byte-identical to the literals they replaced
  (`dcn_finder_searches`, `dcn_finder_srch_*_idx`) — this was a refactor of who
  owns the string, never a schema change.

## Look and shared components (`@doconext/nc-ui`)
The DoCoNEXT apps share one look and a set of components, from the package
`@doconext/nc-ui` (repository `DoCoNEXT/doconext-nc-ui`). It sits on top of
Nextcloud's own controls rather than replacing them: buttons, fields, selects
and switches stay `NcButton`, `NcTextField`, `NcSelect`, so theming, dark mode
and keyboard handling keep working.

- **Read `node_modules/@doconext/nc-ui/README.md` before building UI.** It
  lists the components and their props (`DcnPageTitle`, `DcnCard`, `DcnBadge`,
  `DcnSegmented`, `DcnStat`, `DcnDialog`, `DcnFileIcon`, `DcnLoading`, `DcnPrincipalPicker`,
  `DcnSettingsNavigation`, the navigation rail, `useSidebarResize`) and the
  markup each expects. It ships with the package, so it matches the version
  the app is on.
- **Wiring**, as `src/main.ts` and the settings entry points show: every entry
  point imports `@doconext/nc-ui/styles` and calls `configure({ appId, t })`
  before mounting. `class="dcn-app"` goes on `NcContent` and on the root of
  every other mount point; a settings page's root also takes
  `dcn-settings-page`. An app with an `NcAppNavigation` adds the rail
  (`useNavigationRail`, `DcnNavigationRailToggle`, and
  `@doconext/nc-ui/navigation-rail.css` in the shell's scoped style).
- **Don't restyle what the package already styles**: no page title, card,
  table, badge or spinner CSS of the app's own. Tables are
  `<table class="dcn-table">`. A change to the look belongs in the package,
  so every app gets it; an app overrides only what is truly its own.
- **Where settings go**: server matters (connections, keys, limits) on
  Nextcloud's admin page; the app's functional configuration (types, lists,
  templates) inside the app, behind a cog in the navigation footer, with
  `DcnSettingsNavigation` in place of the app's navigation while it is open;
  a user's own preferences on Nextcloud's personal page. The README's
  "Functional settings" says more.
- **Versions**: `package.json` pins a tag,
  `"@doconext/nc-ui": "github:DoCoNEXT/doconext-nc-ui#vX.Y.Z"`, and CI installs
  it from GitHub. A change to the package is a new tag (CHANGELOG.md in the
  package says what changed); each app moves to it when it is ready. To try an
  unreleased change, point the app at `file:../doconext-nc-ui` for a while and
  add `resolve.dedupe: ['vue', '@nextcloud/vue', '@lucide/vue']` to
  `vite.config.ts`; never push that, since CI has no folder beside the app.
- The package says a few words itself ("Loading…", "Leave settings"), through
  the `t` given to `configure()`; their keys go in the app's own catalogue.

## Frontend conventions
- **Always** use the `useI18n` composable — never import `translate` from `@nextcloud/l10n` directly. Key = the English string. Its result is **plain text**: the library's escaping and sanitising are off, because they are meant for `v-html` and Vue escapes text itself (with them on, "R&D" showed as "R&amp;D"). So never put a translation in `v-html`.
- **Always** use `<NcButton>` with `variant=` (`primary`|`secondary`|`tertiary`|`error`|`warning`) — never a plain `<button>`, never `type=`.
- Theme-safe colors: use `var(--color-primary-element)` / `-element-light` (never raw `var(--color-primary)`) for foreground/borders; `-text`-suffixed vars for text.
- Read bootstrap data synchronously via `loadState` (`src/constants.ts`) — the PHP handler must call `InitialStateProvider::provide()`.
- `NcCheckboxRadioSwitch` for toggles; `:deep()` to override styles inside Nc components.
- UI icons come from **`@lucide/vue`** (`<Star :size="20" />`) — the set the other DoCoNEXT apps draw with — never `@mdi/js`, and never `NcIconSvgWrapper` around a path. The one exception is what kind of file a row is: that is `DcnFileIcon`, which shows the icon Nextcloud's Files app shows for the mime type, so a file looks the same in every app — no Lucide file icon picked by mime type, and no thumbnail. A slotted Lucide `<svg>` is neither `.material-design-icon` nor `.icon-vue`, so it misses the icon box `NcActionButton`/`NcActionLink` size by class; `src/styles/action-icons.scss` gives it back (global, because NcActions teleports to `<body>`).

## Icons (NC33 + NC34)
Ship **only** `img/app.svg` (white-filled, `fill="#ffffff"`) + `img/app-dark.svg` (black-filled). Draw both as **filled silhouettes with negative-space detail** — never stroke outlines (they collapse when NC force-fills `currentColor`). Do NOT add an app-id-named `img/<id>.svg` (breaks NC33).

Put the `fill` on the **root `<svg>` element and nowhere else** — exactly how core does it (`apps/files/img/app.svg`). The apps page (`apps/appstore`) inlines the file through `NcIconSvgWrapper`, whose `svg { fill: currentColor }` beats the presentation attribute on the root but loses against a `fill` on each `<path>`/`<rect>`; a per-child `fill="#ffffff"` therefore renders white-on-white, i.e. no icon at all in the list. (The app sidebar's `useAppIcon.ts` rewrites `fill="#fff"` to `currentColor` itself, so the bug shows up **only** in the apps list — check there, not in the sidebar.) Negative-space detail must be holes via `fill-rule="evenodd"` in one compound path, not white-filled shapes on top.

## Serving and embedding files
Two failures that cost hours each, both invisible from the code that suffers them.

- **Never point an `<iframe>` (or a link you expect to render) at a WebDAV URL.** Nextcloud's DAV layer adds `Content-Disposition: attachment` to every GET (`apps/dav/lib/Connector/Sabre/FilesPlugin.php::httpGet`), suppressed only when `$downloadAttachment` is false — which `apps/dav/lib/Server.php` fills with `getSystemValueBool('debug', false) === false`. It is therefore absent on a dev instance with `debug` on and present everywhere else, so the preview renders locally and downloads on every deployed server. A client cannot override a response header: serve the bytes from an endpoint of your own that sets `Content-Disposition: inline`, or fetch them with axios as a blob (that header governs navigation and framing, never `fetch`).
- **A response you intend to frame must say so.** The App Framework's default policy ends in `frame-ancestors 'none'`, so Chrome refuses to draw it and shows a broken-document icon **while the request still answers 200** — nothing appears in the network log. Attach an `EmptyContentSecurityPolicy` with `addAllowedFrameAncestorDomain("'self'")`. A `TemplateResponse` already carries `frame-ancestors 'self'`; a `DataResponse`/`StreamResponse` does not.

## Licensing
REUSE layout, like every Nextcloud app: full licence texts in `LICENSES/`, `REUSE.toml` says which covers what (directory-level annotations, not per-file SPDX headers), and CI runs `fsfe/reuse-action`.

`LICENSES/` holds **only** licences that a *tracked* file actually uses — `reuse lint` fails on a licence text nothing references, and that is a red CI, not a warning. So do **not** add a licence text when you add a dependency: `js/` and `css/` are generated and never in git, and each built bundle ships its own `js/<bundle>.mjs.license` sidecar (written by `@nextcloud/vite-config`) naming every package compiled in. That sidecar *is* the attribution. Add a licence text only when you check a third-party **file** into the repo — an icon copied from Lucide, say — and give it its own `[[annotations]]` block. Do not hand-maintain a third-party licence document; nothing in the NC ecosystem ships one.

## Translations
NC loads `l10n/<lang>.json` (PHP) + `l10n/<lang>.js` (browser). Both must exist + stay in sync per language. `make l10n-pot` extracts strings into `translationfiles/`; `make l10n-from-po` writes a translated `.po` back **over** `l10n/<lang>.*` — run it only for a language whose `.po` is complete, or it ships English where you had translations. Missing keys fall back to English.

## Quality gates
CI runs every one of these; `.github/workflows/ci.yml` is the source of truth.
```
composer lint          # PHP syntax (CI: 8.2–8.5)
composer cs:check      # PSR-12 (cs:fix to apply)
composer psalm         # static analysis; tests/psalm-baseline.xml holds the
                       # known-and-accepted findings — never grow it to silence
                       # a new one, fix the code instead
composer test:unit     # PHPUnit (CI: 8.2–8.5, plus a run against the NC34 stubs)
composer test:platform # the core-private search classes against a server checkout
                       # (NEXTCLOUD_SERVER_DIR; defaults to the server this app sits in)
npm run lint / stylelint / build / test
make appstore          # the release tarball, and what CI checks the shape of
```
Psalm needs `<extraFiles><directory name="vendor"/></extraFiles>` in `psalm.xml`: without it, it never reads `vendor/nextcloud/ocp` and reports every OCP class as undefined.

GitHub actions are pinned by **full commit SHA**, not by tag — core pins 217 of its 220 `uses:` lines that way. A tag is a moving pointer someone else controls.

`npm ci` runs with no flags, and it must stay that way: `--legacy-peer-deps` disables peer *installation* as well as the check, which silently strips plugins their parents need. When a peer genuinely cannot be satisfied — `@nextcloud/viewer` declares `vue@^2.7.16` because the Viewer app has not migrated, though the published package never imports Vue — say so about that one package instead of turning the check off globally:
```json
"overrides": { "@nextcloud/viewer": { "vue": "$vue" } }
```

## Dev + deploy
The toolchain is pinned in `.nvmrc` (node 24); `npm`'s `preinstall` hook refuses
an older one rather than letting it fail strangely later.
```
nvm use                             # before any npm command
php occ app:enable <id>
php occ maintenance:repair          # after route/attr changes
npm run watch                       # frontend watch
./deploy.sh --host <host> [--user root] [--container <name>] [--update]
```
`deploy.sh` uploads exactly what `make appstore` builds — one exclude list, in
the Makefile — and puts the dev composer dependencies back afterwards, since
the release build strips them from this working tree.
