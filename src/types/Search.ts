/** Shapes returned by the doconext_finder search endpoints. */

/** A condition operator, as named by GET /api/search/fields. */
export type Operator = 'eq' | 'lt' | 'lte' | 'gt' | 'gte' | 'contains'

export interface Condition {
  field: string
  operator: Operator
  value: string | number | boolean
  /** Not offered for join-backed fields; the server rejects those. */
  negate?: boolean
  /**
   * How the condition reads when its value alone does not say it — the business
   * date a distilled range came from. A display snapshot, like the scope's
   * label: it is kept with a stored search and never sent to the server.
   */
  label?: string
}

export interface FileResult {
  fileid: number
  name: string
  /** Path relative to the user's files root, e.g. Legal/Dossiers/case.pdf */
  path: string
  mimetype: string
  isFolder: boolean
  size: number
  /** Unix seconds. */
  mtime: number
  creationTime: number
  permissions: number
  /**
   * A received share's attributes as JSON, as WebDAV's nc:share-attributes gives
   * them; null for anything not received as a share. See filters/access.ts.
   */
  shareAttributes: string | null
  /** Mutated optimistically by the star toggle. */
  favorite: boolean
  /** The passage a content search matched, or '' — see SearchState.searchContent. */
  excerpt: string
  /** uid of the file's owner. */
  owner: string
  /** Display name of the owner — the nearest thing Nextcloud keeps to a creator. */
  createdBy: string
  /** Display name of whoever wrote the current revision; the owner when unrecorded. */
  modifiedBy: string
  /** Registry key → displayable value, for keys this file actually carries. */
  metadata: Record<string, string>
}

export interface SearchResponse {
  results: FileResult[]
  /** True when another page exists — the backend returns no total count. */
  hasMore: boolean
  offset: number
  limit: number
  /**
   * True when the scope covered more folders than are worth querying and the
   * server searched only some of them. Results are real but incomplete.
   */
  truncated?: boolean
  /**
   * True when the scope led to no folder the user can open — deleted, or
   * shared by someone who can open it and they cannot. Results are empty, and
   * not because nothing matched.
   */
  scopeUnavailable?: boolean
}

/**
 * The three levels a search can be scoped to, from widest to narrowest. They are
 * strictly nested, so a scope names one level — the deepest one chosen.
 *
 * `folder` works without DoCoNEXT Core and carries a plain Nextcloud file id;
 * the other three are Core's own hierarchy, and its own ids. A scope is one or
 * the other, never both.
 */
export type ScopeLevel = 'folder' | 'realm' | 'entityType' | 'entity'

/** A DoCoNEXT Core workspace, as offered by GET /api/scope. */
export interface ScopeRealm {
  id: number
  name: string
}

export interface ScopeEntityType {
  id: number
  /** Plural, as the picker lists it: "Huurovereenkomsten". */
  name: string
  /** What one of them is called; labels the entity box once this type is chosen. */
  singularName: string
  realmId: number
}

/** One typeahead suggestion. `context` is what tells two same-named ones apart. */
export interface ScopeEntity {
  id: number
  name: string
  context: string
}

/**
 * The Core entity a file sits in. `url` is Core's own page for it — built there,
 * because Core owns its routes.
 */
export interface ScopeFileEntity {
  id: number
  name: string
  code: string
  typeId: number
  typeName: string
  url: string
}

/** Empty lists mean DoCoNEXT Core is absent; the folder scope does not need it. */
export interface ScopeVocabulary {
  realms: ScopeRealm[]
  entityTypes: ScopeEntityType[]
}

/**
 * A chosen scope. `label` is a snapshot, not a lookup key: a saved search made
 * last year must still read as "Huurovereenkomsten" even after that type was
 * renamed or removed, and only the id is ever sent back to the server.
 */
export interface ScopeSelection {
  level: ScopeLevel
  id: number
  label: string
  /**
   * The workspace the search runs in, for a scope narrower than one — the
   * picker in front of the box (see filters/workspace.ts). It names the
   * metadata fields the way that workspace does and tells Smart Search where
   * to look; it narrows nothing, and the server is never told. A folder
   * carries it too: a folder belongs to no workspace, but the search that
   * looks in it still runs in one.
   */
  realmId?: number
  /**
   * For an entity: whether the entities under it come along — a client's
   * matters, whose folders are not inside the client's. Absent means its own
   * folder only, which is what every scope saved before the choice meant.
   */
  includeChildren?: boolean
}

/** The server describes its own filterable surface, so menus aren't hardcoded. */
export interface MetadataField {
  /** Bare registry key, e.g. dcn_core_rechtsgebied. */
  key: string
  /** How the API addresses it, e.g. meta:dcn_core_rechtsgebied. */
  field: string
  /** What to call the field when no workspace says otherwise. */
  label: string
  /**
   * What each workspace calls it, by workspace id — DoCoNEXT Core labels its
   * fields per workspace. Empty without Core, and for any other app's keys.
   */
  labels: Record<number, string>
  type: string
  /** Only indexed keys can be filtered or sorted on. */
  filterable: boolean
  /**
   * What the field holds where it names people: the one kind of principal it
   * accepts — `user` or `group`, null where it takes any — and whether it can
   * name several at once. Null on every other field, and on all of them without
   * DoCoNEXT Core, which is the only app that knows.
   */
  principal: { type: string | null, multi: boolean } | null
  /**
   * Whether the field holds a calendar day or a moment, so it can be asked
   * on, before or after a day. Null on every other field, and on all of them
   * without DoCoNEXT Core. Absent from a server older than the question.
   */
  dateKind?: 'date' | 'datetime' | null
}

/**
 * Someone a principal field names, as the picker offers them.
 *
 * A file stores the bare `id`; the name is looked up for showing, and travels
 * with a stored search as the condition's label so a restored filter still
 * reads as a person rather than as an account id.
 */
export interface Principal {
  /** 'user', 'group', or 'circle' — a Nextcloud Team. */
  type: string
  id: string
  displayName: string
}

export interface FieldsResponse {
  /** field name → value type ('string' | 'integer' | 'boolean') */
  fields: Record<string, string>
  /** field name → the operators that field actually accepts */
  operators: Record<string, Operator[]>
  sorts: string[]
  maxLimit: number
  /** Whatever this server's apps registered — Core's fields appear here. */
  metadata: MetadataField[]
  metadataOperators: Operator[]
  /** For a metadata field with a `dateKind`. Absent from an older server. */
  metadataDateOperators?: Operator[]
}

export interface SearchRequest {
  term?: string
  /**
   * Matched against the file's text by the full-text index, as an *alternative*
   * to `term` rather than a further narrowing of it. Still a field of its own on
   * the wire because the two are answered by different engines; the interface
   * fills it with the term itself — see SearchState.searchContent.
   */
  content?: string
  conditions?: Condition[]
  /**
   * Preset filters. Kept apart from `conditions` because they AND with
   * everything: "match any" must not widen the chosen type or date range.
   */
  mimetypes?: string[]
  /** Unix seconds; only files modified after this. */
  modifiedAfter?: number
  /**
   * Unix seconds; only files modified before this. Sent only by a preset that
   * names a period that has ended ("Last year"), where an open-ended cutoff
   * would reach forward into today.
   */
  modifiedBefore?: number
  /**
   * Unix seconds; only files written or uploaded after this, folders left out.
   * What a scheduled search counts — never part of a stored query.
   */
  changedSince?: number
  /** Where the search starts. Not a condition — see FileScope on the server. */
  scope?: { level: ScopeLevel, id: number, includeChildren?: boolean }
  matchAny?: boolean
  limit?: number
  offset?: number
  sort?: string
  descending?: boolean
}

/**
 * The interface state that reproduces a search — what saved searches and recents
 * store. Deliberately holds preset *ids* rather than the values they resolve to:
 * storing the timestamp behind "Last 7 days" would freeze it to the week it was
 * saved.
 */
export interface SearchState {
  term: string
  /**
   * Whether the term is looked for inside the files as well as in their names.
   *
   * Widens the search rather than narrowing it: a file matches when its name
   * matches or its text does. It is a toggle rather than a second box because
   * there is one question — "find me the lease" — and asking it twice, once per
   * field, was the part nobody could make sense of. Only offered where the
   * server has a full-text index; see HAS_CONTENT_SEARCH.
   */
  searchContent: boolean
  /**
   * The Type filters picked, as ids. Several are alternatives — a file matches
   * when it is any one of them — and an empty list leaves the type open.
   * Stored searches from before this was a list carry a single `typePreset`
   * instead; `restored()` in src/services/SearchApi.ts turns that into this.
   */
  typePresets: string[]
  /**
   * A file type the distiller chose that no configured Type filter matches —
   * "Word document", say, where this server only offers the broader
   * "Documents". Carried as a whole preset so it can sit in the Type dropdown
   * as an ordinary option, editable and visible, rather than as a hidden
   * filter. Null once it is no longer among `typePresets`.
   */
  customType: { id: string, label: string, mimetypes: string[] } | null
  modifiedPreset: string
  conditions: Condition[]
  matchAny: boolean
  sort: string
  descending: boolean
  /** null when the search is not scoped. Rides along in the stored query JSON. */
  scope: ScopeSelection | null
}

export interface StoredSearch {
  id: number
  kind: 'saved' | 'recent'
  name: string | null
  description: string | null
  query: SearchState
  /**
   * Unix seconds. For a search shared with the reader, when *they* last ran
   * it — or when it was shared, until they do.
   */
  lastRun: number
  /** False for a search someone else shared with the reader. */
  mine: boolean
  /** Mine: shared with anyone. Not mine: always true. */
  shared: boolean
  /** Whether the reader may rename it and replace its query. */
  canEdit: boolean
  /** Only on a search shared with the reader. */
  owner?: string
  ownerDisplayName?: string
  /**
   * Only on a search shared with the reader: its scope leads nowhere they can
   * open, and its label was withheld.
   */
  scopeUnavailable?: boolean
  /** The reader's own schedule on a saved search; null when there is none. */
  schedule?: SearchSchedule | null
}

export type ScheduleFrequency = 'daily' | 'weekdays' | 'weekly'

/**
 * When the reader is told what is new in a saved search. Theirs alone, also on
 * a search someone shared with them.
 */
export interface SearchSchedule {
  frequency: ScheduleFrequency
  /** ISO day of the week for 'weekly', 1 = Monday; 0 otherwise. */
  weekday: number
  /** HH:MM on the reader's own clock. */
  time: string
  /** Unix seconds. */
  nextRun: number
  /** Unix seconds: what changed after this is new. */
  seenAt: number
  /**
   * How many the last run found since seenAt; 0 once seen. More than
   * SCHEDULE_COUNT_LIMIT means "more than that".
   */
  unseen: number
}

export interface SearchHistory {
  saved: StoredSearch[]
  recents: StoredSearch[]
  /** Saved searches others shared with the reader, minus those they hid. */
  shared: StoredSearch[]
}

/** Who a search can be shared with. 'circle' is a Nextcloud Team. */
export type ShareType = 'user' | 'group' | 'circle'

/** Someone the share dialog offers, from GET /api/sharees. */
export interface Sharee {
  type: ShareType
  id: string
  displayName: string
  /** What tells two of the same name apart: an e-mail address, an id, a team's description. */
  subname: string
}

/**
 * A recipient in the save dialog's list, before the dialog saves. One that
 * already exists on the server carries its share id and what it allowed then,
 * so saving sends only what changed.
 */
export interface StagedShare {
  key: string
  type: ShareType
  with: string
  displayName: string
  canEdit: boolean
  /** Set for a share that exists already. */
  shareId?: number
  /** What the existing share allowed when the dialog read it. */
  savedCanEdit?: boolean
}

/** One share of a saved search, as its owner sees it. */
export interface SearchShare {
  id: number
  type: ShareType
  with: string
  displayName: string
  canEdit: boolean
  /** Unix seconds. */
  created: number
}

/** A column in the result grid. `label` empty means "use the built-in name". */
export interface ColumnPref {
  id: string
  visible: boolean
  label: string
}

/** The result lists that keep their own view options. */
export type GroupScope = 'search' | 'favorites'

/**
 * The search page's columns and grouping in one workspace. Made when the user
 * first changes them there, from a copy of the general ones; until then that
 * workspace follows the general layout.
 */
export interface WorkspaceLayout {
  realmId: number
  columns: ColumnPref[]
  grouping: string[]
}

/** Admin-configured "Type" filter entry — see GET config.fileTypeFilters. */
export interface BuiltinFileTypeFilterEntry {
  type: 'builtin'
  /** One of the ids src/filters/presets.ts defines a label + mimetype list for. */
  id: string
}

/** Admin-authored, shown as typed — never passed through translation. */
export interface CustomFileTypeFilterEntry {
  type: 'custom'
  id: string
  label: string
  mimetypes: string[]
}

export type FileTypeFilterEntry = BuiltinFileTypeFilterEntry | CustomFileTypeFilterEntry

export interface Preferences {
  columns: ColumnPref[]
  /** Ordered grouping levels for the search results, outermost first. */
  grouping: string[]
  /** The same, for the favorites list — a separate page, so separate levels. */
  favoritesGrouping: string[]
  pageSize: number
  sort: string
  descending: boolean
  /** What a click on a file's name does: a FileOpenAction from `@doconext/nc-ui`, '' for its default. */
  nameClick?: string
  /** What a double-click on a row does: the same, read with readFileOpenAction. */
  doubleClick: string
  /**
   * Whether the details panel is on screen. A view option, not a live state: it
   * stays on until you close the panel, and while it is off a click selects a
   * row without a panel appearing.
   */
  /** Whether a new search starts with file contents switched on. */
  searchContent?: boolean
  /** Whether the buttons beside the search box show their name; icons only when not. */
  buttonText?: boolean
  /** The search page's layout per workspace, where it differs; see WorkspaceLayout. */
  workspaceLayouts?: WorkspaceLayout[]
  sidebarPinned: boolean
  /**
   * The colour the searched-for words are marked in inside a preview, as
   * `#rrggbb`. Empty means the preview app's own themed default — this app does
   * not draw the mark, so it has nothing better to put there.
   */
  highlightColor: string
}
