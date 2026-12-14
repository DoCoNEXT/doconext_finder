/**
 * Grid columns and grouping, shared by every page that shows results.
 *
 * Saving is fire-and-forget and adopts whatever the server returns: it drops
 * unknown columns and appends missing ones, so taking its answer keeps the two
 * sides from quietly disagreeing.
 */
import { defineStore } from 'pinia'
import { showError } from '@nextcloud/dialogs'
import { SearchApi } from '../services/SearchApi'
import { useI18n } from '../composables/useI18n'
import { useSearchStore } from './searchStore'
import type { ColumnPref, GroupScope, Preferences, WorkspaceLayout } from '../types/Search'

/**
 * A copy that shares nothing with the store: the columns are edited in place,
 * so a snapshot holding the same arrays would change along with them. JSON
 * rather than structuredClone, which refuses the store's reactive proxies.
 * @param preferences what to copy
 */
function detached(preferences: Preferences): Preferences {
  return JSON.parse(JSON.stringify(preferences)) as Preferences
}

/**
 * The workspace the search page runs in, whose layout it shows. Read at call
 * time: the search store reads this one too.
 */
function currentWorkspace(): number | null {
  return useSearchStore().workspaceId
}

/**
 * @param columns what to copy, so a workspace's columns share nothing with the general ones
 */
function copied(columns: ColumnPref[]): ColumnPref[] {
  return columns.map((column) => ({ ...column }))
}

/** The general grouping fields, as the store holds them. */
type GroupingHolder = Pick<State, 'grouping' | 'favoritesGrouping'>

/**
 * Puts a new list of levels in place: the general grouping fields are
 * assigned on the store itself, so its state sees the change.
 * @param store the preferences store
 * @param scope which result list
 * @param layout the layout the levels belong to
 * @param levels the levels
 */
function setGrouping(
  store: GroupingHolder,
  scope: GroupScope,
  layout: Pick<WorkspaceLayout, 'grouping'>,
  levels: string[],
) {
  if (scope === 'favorites') {
    store.favoritesGrouping = levels
  } else {
    layout.grouping = levels
  }
}

/** Mirrors the server's cap; offering more levels would silently drop them. */
export const MAX_GROUPING_LEVELS = 4

interface State {
  columns: ColumnPref[]
  /**
   * Counts saves so a slow response cannot undo a newer edit. Two quick clicks
   * would otherwise race: the first response arrives after the second change and
   * adopting it reverts that change on screen until the second response lands.
   */
  revision: number
  /** Ordered grouping levels for the search results, outermost first. */
  grouping: string[]
  /** The same, for the favorites list. */
  favoritesGrouping: string[]
  pageSize: number
  sort: string
  descending: boolean
  /** What a click on a file's name and a double-click on its row do; '' is the package's default. */
  nameClick: string
  doubleClick: string
  /** Whether the details panel is on screen; see `Preferences.sidebarPinned`. */
  sidebarPinned: boolean
  /** Whether a new search also looks inside files; see `Preferences.searchContent`. */
  searchContent: boolean
  /** Whether the buttons beside the search box say their name; see `Preferences.buttonText`. */
  buttonText: boolean
  /** Colour for the marked search terms in a preview; '' for the default. */
  highlightColor: string
  /** The search page's layouts per workspace; see `WorkspaceLayout`. */
  workspaceLayouts: WorkspaceLayout[]
  loaded: boolean
  /**
   * What the server last confirmed, so a save that fails can put the screen
   * back to it — otherwise the page shows a setting the server never kept,
   * and the next reload quietly takes it away.
   */
  stored: Preferences | null
}

export const usePreferencesStore = defineStore('preferences', {
  state: (): State => ({
    columns: [],
    grouping: [],
    favoritesGrouping: [],
    pageSize: 50,
    sort: 'mtime',
    descending: true,
    nameClick: '',
    doubleClick: '',
    sidebarPinned: false,
    searchContent: false,
    buttonText: false,
    highlightColor: '',
    workspaceLayouts: [],
    loaded: false,
    revision: 0,
    stored: null,
  }),

  getters: {
    /**
     * The layout one result list shows. On the search page each workspace may
     * have its own — a law firm's matters and an HR department's contracts
     * are not read through the same columns — and one that has none yet, or
     * "all workspaces", shows the general layout. Favourites run in no
     * workspace, so they always show the general columns.
     * @param state
     */
    layoutFor: (state) => (scope: GroupScope): { columns: ColumnPref[], grouping: string[] } => {
      if (scope === 'favorites') {
        return { columns: state.columns, grouping: state.favoritesGrouping }
      }
      const realmId = currentWorkspace()
      return (realmId !== null && state.workspaceLayouts.find((layout) => layout.realmId === realmId))
        || { columns: state.columns, grouping: state.grouping }
    },

    /** The columns of one result list, in their order; see layoutFor. */
    columnsFor(): (scope: GroupScope) => ColumnPref[] {
      return (scope) => this.layoutFor(scope).columns
    },

    visibleColumnsFor(): (scope: GroupScope) => ColumnPref[] {
      return (scope) => this.layoutFor(scope).columns.filter((c) => c.visible)
    },

    /**
     * The grouping levels of one result list. Search and Favorites are separate
     * pages showing different sets, so they keep separate levels — grouping the
     * search by "Type" should not silently regroup the favorites too.
     */
    groupingFor(): (scope: GroupScope) => string[] {
      return (scope) => this.layoutFor(scope).grouping
    },
  },

  actions: {
    async load() {
      if (this.loaded) {
        return
      }
      try {
        this.adopt(await SearchApi.preferences())
      } catch {
        // A preferences failure must not stop the app; the grid falls back to
        // whatever defaults the components carry.
      }
    },

    adopt(preferences: Preferences) {
      this.columns = preferences.columns
      this.grouping = preferences.grouping
      this.favoritesGrouping = preferences.favoritesGrouping ?? []
      this.pageSize = preferences.pageSize
      this.sort = preferences.sort
      this.descending = preferences.descending
      this.nameClick = preferences.nameClick ?? ''
      this.doubleClick = preferences.doubleClick
      this.sidebarPinned = preferences.sidebarPinned
      this.searchContent = preferences.searchContent ?? false
      this.buttonText = preferences.buttonText ?? false
      this.highlightColor = preferences.highlightColor ?? ''
      this.workspaceLayouts = preferences.workspaceLayouts ?? []
      this.loaded = true
      this.stored = detached(preferences)
    },

    async save() {
      const revision = ++this.revision
      try {
        const stored = await SearchApi.savePreferences({
          columns: this.columns,
          grouping: this.grouping,
          favoritesGrouping: this.favoritesGrouping,
          pageSize: this.pageSize,
          sort: this.sort,
          descending: this.descending,
          nameClick: this.nameClick,
          doubleClick: this.doubleClick,
          sidebarPinned: this.sidebarPinned,
          searchContent: this.searchContent,
          buttonText: this.buttonText,
          highlightColor: this.highlightColor,
          workspaceLayouts: this.workspaceLayouts,
        })
        // Adopt only while this is still the newest save in flight; a later edit
        // has already sent its own, whose response is the one that counts.
        if (revision === this.revision) {
          this.adopt(stored)
        }
      } catch {
        // Unlike a failed load, a failed save is something the user did and
        // has to hear about: the change is undone on screen, so what they see
        // is what the server keeps.
        if (revision === this.revision) {
          if (this.stored) {
            this.adopt(detached(this.stored))
          }
          showError(useI18n().t('Your settings could not be saved. Please try again.'))
        }
      }
    },

    /**
     * The layout a change to a list's columns or grouping lands in: the
     * workspace's own on the search page while a workspace is picked — made
     * now, from a copy of the general one, if it has none yet — and the
     * general one everywhere else.
     * @param scope which result list
     */
    editable(scope: GroupScope): { columns: ColumnPref[], grouping: string[] } {
      if (scope === 'favorites') {
        return { columns: this.columns, grouping: this.favoritesGrouping }
      }
      const realmId = currentWorkspace()
      if (realmId === null) {
        return this
      }
      let layout = this.workspaceLayouts.find((candidate) => candidate.realmId === realmId)
      if (!layout) {
        layout = { realmId, columns: copied(this.columns), grouping: [...this.grouping] }
        this.workspaceLayouts.push(layout)
      }
      return layout
    },

    /**
     * Appends a metadata column, visible, at the end of the grid.
     * @param scope which result list
     * @param id
     */
    addColumn(scope: GroupScope, id: string) {
      const layout = this.editable(scope)
      if (layout.columns.some((c) => c.id === id)) {
        return
      }
      layout.columns.push({ id, visible: true, label: '' })
      this.save()
    },

    /**
     * Metadata columns can be removed outright; built-ins only hidden.
     * @param scope which result list
     * @param id
     */
    remove(scope: GroupScope, id: string) {
      // In place: on Favorites the layout is a view onto the store's own list.
      const columns = this.editable(scope).columns
      const index = columns.findIndex((c) => c.id === id)
      if (index !== -1) {
        columns.splice(index, 1)
      }
      this.save()
    },

    toggle(scope: GroupScope, id: string) {
      const column = this.editable(scope).columns.find((c) => c.id === id)
      // Name identifies the row; hiding it would leave an unreadable grid, and
      // the server refuses it anyway.
      if (!column || id === 'name') {
        return
      }
      column.visible = !column.visible
      this.save()
    },

    rename(scope: GroupScope, id: string, label: string) {
      const column = this.editable(scope).columns.find((c) => c.id === id)
      if (column) {
        column.label = label.trim()
        this.save()
      }
    },

    /**
     * Name stays first — the grid pins it while the rest scrolls sideways, and
     * the server puts it back there anyway — so it neither moves nor is passed.
     * @param scope which result list
     * @param id
     * @param direction
     */
    move(scope: GroupScope, id: string, direction: -1 | 1) {
      const columns = this.editable(scope).columns
      const from = columns.findIndex((c) => c.id === id)
      const to = from + direction
      if (id === 'name' || from === -1 || to < 1 || to >= columns.length) {
        return
      }
      const [column] = columns.splice(from, 1)
      columns.splice(to, 0, column!)
      this.save()
    },

    addGrouping(scope: GroupScope, level: string) {
      const levels = this.editable(scope).grouping
      if (!level || levels.includes(level) || levels.length >= MAX_GROUPING_LEVELS) {
        return
      }
      levels.push(level)
      this.save()
    },

    removeGrouping(scope: GroupScope, level: string) {
      const layout = this.editable(scope)
      setGrouping(this, scope, layout, layout.grouping.filter((g) => g !== level))
      this.save()
    },

    /**
     * Order matters: the levels nest outermost first.
     * @param scope which result list
     * @param level
     * @param direction
     */
    moveGrouping(scope: GroupScope, level: string, direction: -1 | 1) {
      const levels = this.editable(scope).grouping
      const from = levels.indexOf(level)
      const to = from + direction
      if (from === -1 || to < 0 || to >= levels.length) {
        return
      }
      const [moved] = levels.splice(from, 1)
      levels.splice(to, 0, moved!)
      this.save()
    },

    clearGrouping(scope: GroupScope) {
      setGrouping(this, scope, this.editable(scope), [])
      this.save()
    },

    /**
     * The columns and grouping of one list back to the defaults — in a
     * workspace that workspace's only, which then starts from the defaults
     * rather than from the general layout. An empty column list makes the
     * server rebuild the default columns, so the defaults live in one place.
     * @param scope which result list
     */
    async resetLayout(scope: GroupScope) {
      const layout = this.editable(scope)
      layout.columns.splice(0)
      setGrouping(this, scope, layout, [])
      await this.save()
    },

    setPageSize(pageSize: number) {
      this.pageSize = pageSize
      this.save()
    },

    /**
     * The sort a new search starts from; the grid still sorts per search.
     * @param sort
     * @param descending
     */
    setDefaultSort(sort: string, descending: boolean) {
      this.sort = sort
      this.descending = descending
      this.save()
    },

    setNameClick(action: string) {
      this.nameClick = action
      this.save()
    },

    setDoubleClick(action: string) {
      this.doubleClick = action
      this.save()
    },

    /**
     * Shows or hides the details panel. Remembered, so the app comes back the
     * way you left it.
     * @param pinned whether the panel is on screen
     */
    setSidebarPinned(pinned: boolean) {
      this.sidebarPinned = pinned
      this.save()
    },

    /**
     * Whether a new search starts with "search file contents too" on. Only the
     * start: the switch on the search page still turns it off for one search.
     * @param on whether contents are searched by default
     */
    setSearchContent(on: boolean) {
      this.searchContent = on
      this.save()
    },

    /**
     * Whether the buttons beside the search box show their name as well as
     * their icon. Icons only by default: the box needs the room.
     * @param on whether they say their name
     */
    setButtonText(on: boolean) {
      this.buttonText = on
      this.save()
    },

    /**
     * The colour the search terms are marked in inside a preview.
     * @param colour `#rrggbb`, or '' to go back to the preview's own default
     */
    setHighlightColor(colour: string) {
      this.highlightColor = colour
      this.save()
    },

    async reset() {
      this.columns = []
      this.grouping = []
      this.favoritesGrouping = []
      this.pageSize = 50
      this.sort = 'mtime'
      this.descending = true
      this.nameClick = ''
      this.doubleClick = ''
      this.sidebarPinned = false
      this.buttonText = false
      this.workspaceLayouts = []
      // An empty column list makes the server rebuild the defaults and hand
      // them back, so the defaults live in one place.
      await this.save()
    },
  },
})
