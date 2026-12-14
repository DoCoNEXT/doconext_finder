# Changelog

All notable changes to Finder are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the version
numbers are the ones in `appinfo/info.xml`.

## [Unreleased]

### Changed
- A result's icon is the one Nextcloud's Files app shows for that kind of
  file, in its colours, instead of an outline of Finder's own choosing. It
  stays an icon: Finder shows no thumbnail of the file in the list. A mail
  (.eml, .msg) shows an envelope, as it does in a record's folder.

### Fixed
- In a narrower window the search box no longer shrinks to nothing, with its
  AI button left over the Search button: the buttons move to a line of their
  own, and the box keeps room for a term. A condition's boxes also go under
  each other instead of running off the edge.

## [0.13.0] - 2026-12-14

### Added
- Smart Search finds a client, a party or a case by name or number, where it
  used to find nothing. "All documents of client Kortewind" narrows the search
  to that client and its matters. A name that is not a record you can see —
  an opposing party, say — searches the field that holds it. It needs a DoCoNEXT Core that does this; with an
  older one the name stays a search term, as before.
- What Smart Search cannot place beside its other filters — "invoice" in "the
  latest invoice of Veldhorst" — is offered as a button, "Also "invoice" in
  the name or text", instead of being searched for. Searched for, it emptied
  the result: the documents the filters found rarely say the word.
- Narrowing a search to a client, or any record with records under it, offers
  a switch "Include the dossiers under it", on by default: a client's matters
  each have a folder of their own outside the client's, so without them the
  search covered only what was filed on the client itself. Searches saved
  before keep searching the record's own folder, and their summary says which
  of the two a search does. Needs a DoCoNEXT Core that can answer it; with an
  older one there is no switch.

### Changed
- The workspace is chosen in front of the search box, "Search in", instead of
  among the filters, and this browser remembers it for the next visit and the
  next new search. It decides what a question can mean: Smart Search reads the
  fields of that workspace and finds a named client there, where without one
  it read your default workspace and "all documents of client Kortewind"
  found nothing. Narrowing to an entity or a folder keeps the workspace;
  "Clear filters" and "New search" leave it as it is. With one workspace
  there is nothing to choose and nothing is shown. A workspace on its own is
  no longer a search: "everything in this workspace" was too much to list.
- Each workspace keeps its own columns and grouping on the search page: a
  case number column added in a municipality's workspace no longer shows up
  in the law firm's. A workspace starts from a copy of your general layout,
  made the first time you change something there, so nothing you arranged
  is lost. "All workspaces" and Favorites keep the general layout; column
  widths stay per browser, as before. "Reset to defaults" in the Columns
  dialog now resets that list's columns and grouping only — in a workspace,
  only that workspace's — instead of every Finder setting; the personal
  settings still reset everything.
- Search, Save and New search beside the search box show their icon only,
  with their name as a tooltip, so the box keeps its room beside "Search
  in". The personal settings have a switch, "Show text on the buttons beside
  the search box", for whoever prefers the words. The magnifier inside the
  box is gone: the Search button carries it.
- With a workspace chosen, adding a column, a condition or a grouping level
  offers that workspace's fields only, and the fields no workspace owns. The
  list used to hold every field of every workspace — "Number of social
  housing units" in a municipality's search. A field already in use from
  another workspace stays, with its name, until you take it away.
- A click on a result's name opens it, and so does a double-click on its
  row; a click beside the name still selects it. What each of the two does
  is your choice in your personal settings: open it here, in Files in a new
  tab or this one, in the app on your computer, its folder, or show its
  details (and, for a double-click, nothing). The same choices and defaults
  as a record's Folder view in DoCoNEXT Core, from `@doconext/nc-ui`, which
  moves from 0.1.1 to the version that has them. A double-click choice you
  made before keeps doing the same.
- Opening a document here, if you may edit it, starts its editor on top of
  Finder instead of in a new tab that first loads Files: on a test document
  it was ready in about 8 seconds instead of 16 to 22. Closing the editor
  brings back your results. Files without an editor, or that you may only
  read, open in Files in a new tab.
- The details panel steps aside while an editor is open, so the document gets
  the whole screen; it comes back when the editor closes.
- The details panel adds and removes a favorite from its menu, as the menu of
  a search result does, instead of with a star beside the file's name.
- What Smart Search makes of a question shows once, on the line beside
  "Filters" with every other filter, instead of also as a second row of chips
  below it that said the same. Only what it could not place stays below, as
  an offer to add it.

### Fixed
- A name with an "&" in it shows as typed, where the filter summary and other
  labels read "&amp;"; a "<" in a name or search term no longer disappears.
- A result's name is no longer underlined under the mouse, as if one click
  would open it: one click selects it, a double click opens it.
- The workspace picker lines up with the search box and the buttons beside
  it, where it sat a pixel lower, and the switch and "Filters" below start
  at its left edge instead of a little further in.

## [0.12.0] - 2026-11-12

### Added
- Be notified about a saved search: every day, every weekday or once a week at
  a time you choose, Finder runs it and tells you how many files are new or
  changed since you last opened it. The notification names the search, never
  the files. Opening the search shows only what is new, until you close that
  filter. Works on searches shared with you too; the schedule is yours alone.
  Needs Nextcloud's background jobs running from cron to be on time.
- Pick several file types at once: "PDFs or Images" finds files that are
  either. Each type gets a chip of its own, so one can go without the others.
  Saved and recent searches with a single type open as they did.
- Stop a running search: while it runs, Search becomes Stop, and the list
  keeps what it showed before. A new search also stops the one before it.
- Choose under Behaviour whether a new search starts with "search file
  contents too" on. Off by default, as before.
- Filter a date or moment field from Core on, before or after a day picked
  from a calendar. "Contains" stays, so "2026" still finds a year. Needs a
  Core that says which fields hold dates; with an older one, every field
  searches as text as before.
- A question in plain language over a range of dates, say "September 2025 to
  March 2026", becomes that range on a date field, not a single year.

### Changed
- A refreshed look, in line with the other DoCoNEXT apps.
- Grouping and columns sit at the top of the results card and stay in view
  while the list scrolls. A grouping level is added from a "+ Level" button
  and shown as a chip, like the filters above it.
- The details panel opens and closes from an icon button beside New search,
  and draws a file's fields as Core draws a record's metadata: a label with
  its icon above each value.

### Fixed
- Opening Finder showed an empty white card before the first search.
- A dropdown switched between arrow and hand cursors when moving across it,
  and with the Type list open the first picked type was cut off.
- On the admin and personal settings pages, Nextcloud's menu button covered
  the start of the page.
- A day on a moment field counts from your own midnight, not UTC's: a mail
  sent at 00:16 in Amsterdam no longer falls on the day before.

## [0.11.0] - 2026-10-26

### Added
- Edit a file from its menu, in the editor the Files app would open it in.

### Changed
- Show in Files opens the file's folder with the file selected, instead of
  opening the file itself; a folder still opens. The full preview has the
  layout of DoCoNEXT Core's.
- Sortable column headers look and behave as Core's: an arrow on hover or once
  the column sorts, and a tooltip saying what a click does. Names start A→Z;
  dates, sizes and numeric metadata start newest or largest first.

### Fixed
- An action menu stayed open after an item in it was picked.

## [0.10.0] - 2026-10-20

### Added
- Share a saved search with people, groups or teams, read-only or with the
  right to edit it. What is shared is the search, never its results: whoever
  runs it sees only the files they can open themselves. Who may be shared with
  follows Nextcloud's own sharing settings.
- Searches shared with you are listed under "Shared with me" and offered by the
  search box. You can run, copy or remove them from your own list; only the
  owner deletes a search.
- A notification when someone shares a search with you, and a link that opens
  a saved search straight away.
- A description for a saved search.
- Resizable columns: drag a column heading's edge, or double-click it to let
  the column size itself again. Widths are kept per browser, like the width of
  the details panel.

### Changed
- Saving, renaming and sharing a search happen in one dialog instead of the
  browser's own prompts.
- A search that looks in a folder or dossier you cannot open says so, instead
  of reporting no files found.
- On the Searches page, a search without filters says "No filters", so the
  rows line up.

## [0.9.2] - 2026-10-14

### Changed
- The filters in force are easier to see. The Filters button counts them;
  folded, each one is a chip that removes it, with a button to clear them all;
  unfolded, the value of each filter in force is drawn bold in the theme's
  accent colour.

## [0.9.1] - 2026-10-12

### Added
- Structured search on name, size, created and modified date, matching all
  conditions or any of them; date filters mean calendar periods, as the Files
  app does.
- Search inside file contents on request, next to the name search that always
  runs, when the Full text search app is installed and indexing.
- Saved searches, with recent searches kept automatically.
- Configurable columns: choose, order and rename them. The column headings and
  the row menu stay in view while scrolling, and the name stays the first column.
- Grouping by type, folder or date, stacked in several levels.
- A favorites page, browsed and toggled from the same grid.
- File commands from the result row: open in Files or the desktop app, go to
  the containing folder, preview, download, upload a new version, add files to
  a folder. Adding files never overwrites one with the same name; Finder says
  which ones it skipped.
- Commands follow the file's own rights, as the Files app does: no preview,
  download or opening locally for a file that may be listed but not read, and
  no download where a share forbids it.
- A resizable details panel.
- With the DoCoNEXT Files Preview app: the file itself in the details panel and
  a full-screen preview, with the searched-for words marked in a colour of your
  choice.
- With DoCoNEXT Core: filters, grouping and columns on Core's metadata fields,
  under the names each workspace gives them; narrowing a search to a
  workspace, an entity type or a single entity; turning a question in plain
  language into filters; opening a result's entity in Core.
- Admin and personal settings.
- Dutch translation.
- Support for Nextcloud 33 to 35.
