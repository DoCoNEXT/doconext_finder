/**
 * The live search: its interface state, its results, and how to run it.
 *
 * Held in a store rather than in the search view because other pages hand
 * searches to it — running a saved search switches to Search with that query
 * already loaded — and because Favorites reuses the same result plumbing.
 */
import { defineStore } from 'pinia'
import { showError } from '@nextcloud/dialogs'
import { SearchApi } from '../services/SearchApi'
import { useI18n } from '../composables/useI18n'
import { useHistoryStore } from './historyStore'
import { usePreferencesStore } from './preferencesStore'
import { anyTime, canonicalModifiedPreset, mimetypesOf, modifiedPresets, modifiedRange, selectedTypes } from '../filters/presets'
import type { Translate } from '../filters/presets'
import { labelledFor, offeredIn, realmOfScope } from '../filters/metadata'
import { isUsable } from '../filters/fields'
import { sortStartsDescending } from '../filters/columns'
import { bareWorkspace, rememberedWorkspace, rememberWorkspace, withWorkspace, workspaceOf, workspaceScope } from '../filters/workspace'
import { HAS_ENTITY_SCOPE } from '../constants'
import type { Condition, FieldsResponse, FileResult, MetadataField, ScopeEntityType, ScopeRealm, ScopeSelection, SearchState, StoredSearch } from '../types/Search'

/**
 * How many rows "Load all" will fetch before stopping. A row cap rather than a
 * page cap, because the page size is now the user's to choose — capping pages
 * would quietly turn a larger page size into an eightfold bigger load.
 */
const MAX_LOADED_ROWS = 2000

/**
 * The search in flight, if any: stopping it aborts its request. One at a time —
 * a new search stops the one before, whose answer would otherwise land late
 * over the newer one. Outside the store's state: it is not something to show.
 */
let inFlight: AbortController | null = null

function begin(): AbortSignal {
  inFlight?.abort()
  inFlight = new AbortController()
  return inFlight.signal
}

function stopped(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function emptyState(): SearchState {
  return {
    term: '',
    searchContent: false,
    typePresets: [],
    customType: null,
    modifiedPreset: 'any',
    conditions: [],
    matchAny: false,
    sort: 'mtime',
    descending: true,
    scope: null,
  }
}

/**
 * Where a new search starts: in the workspace this browser picked last. Only
 * where there are workspaces at all.
 */
function startingScope(): ScopeSelection | null {
  return HAS_ENTITY_SCOPE ? workspaceScope(rememberedWorkspace()) : null
}

/** The vocabulary is asked once per page; every picker shares the answer. */
let vocabularyRequest: Promise<void> | null = null

interface State {
  query: SearchState
  /** The workspaces the user may search, from Core; empty without it. */
  realms: ScopeRealm[]
  /** Their entity types, each with the workspace it belongs to. */
  entityTypes: ScopeEntityType[]
  /** Whether the vocabulary has been answered, so pickers can adopt a scope. */
  vocabularyLoaded: boolean
  /**
   * Unix seconds: show only what was written or uploaded after this. Set when
   * a scheduled search is opened with something new in it, so the page shows
   * what the notification counted.
   *
   * Held apart from `query` on purpose: a moment frozen into a saved search
   * would be wrong the day after, and nothing that stores a query — saving,
   * recents — may carry it along.
   */
  since: number | null
  /**
   * The words the search that produced these results looked for, for the
   * preview to mark in the document. Held apart from `query`, which changes
   * with every keystroke in the search box: the marks belong to the search that
   * ran, not to the one being typed.
   */
  highlight: string
  schema: FieldsResponse | null
  results: FileResult[]
  hasMore: boolean
  offset: number
  loading: boolean
  searched: boolean
  loadedAll: boolean
  error: string
}

export const useSearchStore = defineStore('search', {
  state: (): State => ({
    query: { ...emptyState(), scope: startingScope() },
    realms: [],
    entityTypes: [],
    vocabularyLoaded: false,
    since: null,
    highlight: '',
    schema: null,
    results: [],
    hasMore: false,
    offset: 0,
    loading: false,
    searched: false,
    loadedAll: false,
    error: '',
  }),

  getters: {
    /**
     * The metadata fields, named the way the workspace the search is narrowed
     * to names them — the list every screen labels a field from.
     * @param state
     */
    metadata(state): MetadataField[] {
      return labelledFor(state.schema?.metadata ?? [], realmOfScope(state.query.scope))
    },

    /** The fields to pick a column, condition or grouping from; see {@link offeredIn}. */
    offeredMetadata(): MetadataField[] {
      return offeredIn(this.metadata, this.workspaceId)
    },

    /** The workspace the search runs in, or null for all of them. */
    workspaceId(state): number | null {
      return workspaceOf(state.query.scope)
    },

    /** The user's setting, so it applies to paging and to Load all alike. */
    pageSize: (): number => usePreferencesStore().pageSize,

    /**
     * True when there is anything to search by — a blank search is refused.
     * @param state
     */
    hasCriteria(state): boolean {
      return state.query.term.trim() !== ''
        || state.query.conditions.length > 0
        || state.query.typePresets.length > 0
        || state.query.modifiedPreset !== 'any'
        // "Everything in this dossier" is a search worth running on its own;
        // "everything in this workspace" is not. The workspace is where a
        // search runs rather than what it asks, and every page starts in one.
        || (state.query.scope !== null && state.query.scope.level !== 'realm')
    },
  },

  actions: {
    async loadSchema() {
      if (this.schema) {
        return
      }
      try {
        this.schema = await SearchApi.fields()
      } catch (e) {
        this.error = (e as Error).message
      }
    },

    /**
     * The workspaces and entity types, once per page. Unreachable is not
     * broken: the pickers offer nothing and the search runs unscoped.
     */
    loadVocabulary(): Promise<void> {
      if (!HAS_ENTITY_SCOPE) {
        this.vocabularyLoaded = true
        return Promise.resolve()
      }
      vocabularyRequest ??= SearchApi.scope()
        .then((vocabulary) => {
          this.realms = vocabulary.realms ?? []
          this.entityTypes = vocabulary.entityTypes ?? []
        })
        .catch(() => {
          this.realms = []
          this.entityTypes = []
        })
        .finally(() => {
          // A remembered workspace that is no longer offered — taken away, or
          // remembered from another account — is not where a page should
          // start searching.
          const scope = this.query.scope
          if (scope?.level === 'realm' && !this.realms.some((realm) => realm.id === scope.id)
            && scope.id === rememberedWorkspace()?.id) {
            rememberWorkspace(null)
            this.query.scope = null
          }
          this.vocabularyLoaded = true
        })
      return vocabularyRequest
    },

    /**
     * The workspace picked in front of the box. Remembered for this browser, so
     * the next visit and the next new search start there.
     * @param realm the workspace, or null for all of them
     */
    setWorkspace(realm: ScopeRealm | null) {
      this.query.scope = withWorkspace(this.query.scope, realm)
      rememberWorkspace(realm)
    },

    /** Takes the scope filter off; the workspace is not a filter, so it stays. */
    clearScope() {
      this.query.scope = bareWorkspace(this.query.scope, this.realms)
    },

    /**
     * A fresh search starts from the user's default sort, in the workspace the
     * last one ran in: "New search" clears the question, not where it is asked.
     */
    reset() {
      const preferences = usePreferencesStore()
      this.query = {
        ...emptyState(),
        sort: preferences.sort,
        descending: preferences.descending,
        searchContent: preferences.searchContent,
        scope: bareWorkspace(this.query.scope, this.realms),
      }
      this.since = null
      this.highlight = ''
      this.results = []
      this.searched = false
      this.loadedAll = false
      this.error = ''
      this.offset = 0
    },

    /**
     * Loads a stored search's interface state, ready to run.
     * @param query
     */
    apply(query: SearchState) {
      this.query = {
        ...emptyState(),
        ...query,
        typePresets: [...(query.typePresets ?? [])],
        conditions: [...(query.conditions ?? [])],
      }
      this.since = null
    },

    /**
     * Loads a stored search, and — when its schedule found something the user
     * has not seen — narrows it to that, from anywhere it is opened.
     * @param entry the saved or recent search to open
     */
    open(entry: StoredSearch) {
      this.apply(entry.query)
      const schedule = entry.schedule
      this.since = schedule && schedule.unseen > 0 ? schedule.seenAt : null
    },

    /**
     * Translates the interface state into a request. Presets are resolved here,
     * at run time, which is why history stores their ids: "Last 7 days" must mean
     * seven days before *this* run, not before the run that was saved.
     * @param t translation function, for resolving preset ids to their definitions
     * @param offset row to start at
     * @param limit how many rows to ask for
     */
    request(t: Translate, offset: number, limit: number) {
      // The distilled type counts when it is among those picked: it exists
      // precisely because no configured filter says what the question asked for.
      const types = selectedTypes(t, this.query.typePresets, this.query.customType)
      const time = modifiedPresets(t).find(
        (p) => p.id === canonicalModifiedPreset(this.query.modifiedPreset),
      ) ?? anyTime(t)
      const period = modifiedRange(time)

      const term = this.query.term.trim()

      return {
        term,
        // The same words, handed to the other engine. Sent as a field of its own
        // because that is what the index answers; the server ORs the two.
        content: this.query.searchContent ? term : '',
        // A half-filled row would fail the whole request; drop it rather than
        // making the user delete it before searching. The display label goes no
        // further than this app, for the reason the scope's does not either.
        conditions: this.query.conditions.filter(isUsable).map(sendable),
        mimetypes: mimetypesOf(types),
        modifiedAfter: period.after ?? undefined,
        modifiedBefore: period.before ?? undefined,
        changedSince: this.since ?? undefined,
        // The level, the id, and whether an entity brings what is under it; the
        // label is ours to display, and sending it back would invite the server
        // to trust a client's wording.
        scope: this.query.scope
          ? {
            level: this.query.scope.level,
            id: this.query.scope.id,
            ...(this.query.scope.includeChildren ? { includeChildren: true } : {}),
          }
          : undefined,
        matchAny: this.query.matchAny,
        sort: this.query.sort,
        descending: this.query.descending,
        limit,
        offset: Math.max(0, offset),
      }
    },

    /**
     * @param t translation function
     * @param offset row to start at
     * @param record whether to remember this as a recent search
     */
    async run(t: Translate, offset = 0, record = true) {
      if (!this.hasCriteria) {
        this.error = 'no-criteria'
        return
      }

      this.loading = true
      this.error = ''
      this.loadedAll = false
      const signal = begin()
      try {
        const response = await SearchApi.search(this.request(t, offset, this.pageSize), signal)
        this.results = response.results
        this.hasMore = response.hasMore
        this.offset = response.offset
        this.searched = true
        // The words the search asked for, for a preview to mark in the document
        // it opens. Held apart from `query`, which changes with every keystroke.
        this.highlight = this.query.term.trim()
        if (response.truncated) {
          this.error = 'scope-truncated'
        }
        if (response.scopeUnavailable) {
          this.error = 'scope-unavailable'
        }
        if (record) {
          // Not awaited: the results are already on screen and this only keeps
          // the history in step. Reloading it matters because the search box
          // orders its suggestions on when each search last ran, and it reads
          // that list once on mount — without this the search just run would
          // stay wherever it was until the page was left and come back.
          SearchApi.recordRecent({ ...this.query })
            .then(() => useHistoryStore().load(true))
        }
      } catch (e) {
        // Stopped: what was on screen stays, as it was before Search was pressed.
        if (stopped(e)) {
          return
        }
        this.error = (e as Error).message
        this.results = []
        this.hasMore = false
      } finally {
        if (!signal.aborted || inFlight?.signal === signal) {
          this.loading = false
        }
      }
    },

    /**
     * Pages through the whole result set. Grouping and any client-side work only
     * covers what is loaded, so a bounded "load all" is the honest way to make
     * them cover everything — bounded because the backend reports no total, and
     * an unbounded loop over someone's whole drive is not a feature.
     * @param t translation function
     */
    async loadAll(t: Translate) {
      if (!this.hasCriteria) {
        return
      }

      this.loading = true
      this.error = ''
      const signal = begin()
      try {
        const all: FileResult[] = []
        let more = true
        while (more && all.length < MAX_LOADED_ROWS) {
          const response = await SearchApi.search(this.request(t, all.length, this.pageSize), signal)
          all.push(...response.results)
          more = response.hasMore
          if (response.results.length === 0) {
            break // defensive: never spin on a page that returns nothing
          }
        }
        this.results = all
        this.hasMore = false
        this.offset = 0
        this.searched = true
        this.loadedAll = true
        this.highlight = this.query.term.trim()
        if (more) {
          this.error = 'capped'
        }
      } catch (e) {
        if (stopped(e)) {
          return
        }
        this.error = (e as Error).message
      } finally {
        if (!signal.aborted || inFlight?.signal === signal) {
          this.loading = false
        }
      }
    },

    /**
     * Stops the search that is running. Its request is aborted, so its answer
     * never arrives; the list keeps what it showed before.
     */
    stop() {
      inFlight?.abort()
      inFlight = null
      this.loading = false
    },

    /**
     * Sorting is server-side, so it re-runs from the first page.
     * @param t
     * @param field
     */
    async sortBy(t: Translate, field: string) {
      if (this.query.sort === field) {
        this.query.descending = !this.query.descending
      } else {
        this.query.sort = field
        this.query.descending = sortStartsDescending(field, this.metadata)
      }
      await this.run(t, 0, false)
    },

    async toggleFavorite(file: FileResult) {
      const next = !file.favorite
      file.favorite = next // optimistic: the star should not lag the click
      try {
        await SearchApi.setFavorite(file.fileid, next)
      } catch {
        file.favorite = !next
        // A toast rather than the search page's error line: the star is also
        // clicked from the details panel on the favorites page, which does
        // not show that line, and the star springing back unexplained reads
        // as a bug.
        showError(useI18n().t('Could not change the favorite of {name}.', { name: file.name }))
      }
    },
  },
})

/**
 * The condition as the server should see it: the display label is this app's
 * business, for the reason the scope's label is too.
 * @param condition the row to send
 */
function sendable(condition: Condition): Omit<Condition, 'label'> {
  const sent = { ...condition }
  delete sent.label

  return sent
}
