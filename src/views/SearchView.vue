<template>
  <div class="finder">
    <!-- The box first, on a line of its own with the workspace it is asked in
         and the buttons that act on it; the filters that narrow it sit
         underneath. Type and Modified used to share the line and pushed the
         box down to a third of the width. -->
    <div class="finder__bar">
      <WorkspacePicker />
      <SearchBox v-model="searchTerm"
                 class="finder__term"
                 :placeholder="termPlaceholder"
                 :understand="HAS_ENTITY_SCOPE"
                 :understand-disabled="!aiReady || distiller.running.value || store.loading || searchTerm.trim() === ''"
                 :understanding="distiller.running.value"
                 @search="search"
                 @pick="runSuggestion"
                 @understand="askAi" />

      <!--
        Icons only unless the user asked for words (personal settings): with
        the workspace in front, three labelled buttons left the box a third of
        the line. Each keeps its name as its accessible name and its tooltip,
        so without the words it is still a button with a name. One group, so a
        narrow window moves them to the next line together.

        While a search runs, its button stops it: a search inside many files
        can take a while, and waiting it out was the only way back.
      -->
      <div class="finder__actions">
        <NcButton v-if="store.loading"
                  variant="secondary"
                  :aria-label="t('Stop')"
                  :title="t('Stop')"
                  @click="store.stop()">
          <template #icon>
            <Square :size="20" />
          </template>
          <template v-if="buttonText">
            {{ t('Stop') }}
          </template>
        </NcButton>
        <NcButton v-else
                  variant="primary"
                  :aria-label="t('Search')"
                  :title="t('Search')"
                  @click="search">
          <template #icon>
            <Search :size="20" />
          </template>
          <template v-if="buttonText">
            {{ t('Search') }}
          </template>
        </NcButton>
        <NcButton variant="secondary"
                  :disabled="!store.hasCriteria"
                  :aria-label="t('Save')"
                  :title="t('Save this search')"
                  @click="save">
          <template #icon>
            <Save :size="20" />
          </template>
          <template v-if="buttonText">
            {{ t('Save') }}
          </template>
        </NcButton>
        <!--
          Clearing by hand meant emptying the box, putting both presets back on
          "any" and deleting every condition row one by one — five actions to get
          back to where the page starts.
        -->
        <NcButton variant="tertiary"
                  :disabled="!store.hasCriteria && !store.searched"
                  :aria-label="t('New search')"
                  :title="t('Clear the term, the filters and the results')"
                  @click="newSearch">
          <template #icon>
            <X :size="20" />
          </template>
          <template v-if="buttonText">
            {{ t('New search') }}
          </template>
        </NcButton>
        <DetailsPanelToggle />
      </div>
    </div>

    <!--
      Not a filter, so not folded away with them: it does not narrow what
      matches, it widens it, and it changes what the words in the box mean — so
      it sits right under the box, on a line of its own. Tucked in beside the
      filters, or at the far end of their line, it went unnoticed, and hardly
      anyone would find out the files can be searched inside at all. Only
      offered when this server has an index to look inside.
    -->
    <NcCheckboxRadioSwitch v-if="HAS_CONTENT_SEARCH"
                           v-model="searchContent"
                           type="switch"
                           class="finder__contents"
                           :title="t('Also match files whose text mentions the term, not only their names')">
      {{ t('Search file contents too') }}
    </NcCheckboxRadioSwitch>

    <!--
      The filters fold away under one line, and start folded: most searches are a
      term and nothing else, and three rows of controls pushed the results down
      the page for every one of them. Folded is not hidden, though — each filter
      still narrowing the search is a chip on that line, since a filter that acts
      where nobody can see it is the kind nobody thinks to undo. The chip is also
      the quickest way to undo it. The count stays on the button when the
      filters are open, where the values themselves are marked.
    -->
    <div class="finder__toggle">
      <NcButton class="finder__toggle-button"
                variant="tertiary"
                :aria-expanded="filtersOpen"
                aria-controls="finder-filters"
                @click="filtersOpen = !filtersOpen">
        <template #icon>
          <component :is="filtersOpen ? ChevronDown : ChevronRight" :size="20" />
        </template>
        <span class="finder__toggle-label">
          {{ t('Filters') }}
          <NcCounterBubble v-if="filters.length"
                           :count="filters.length"
                           type="highlighted" />
        </span>
      </NcButton>
      <div v-if="!filtersOpen && filters.length" class="finder__active">
        <template v-for="(filter, index) in filters" :key="filter.key">
          <!-- "Any condition" makes the conditions alternatives; side by side
               without a word between them they would read as all of them. -->
          <span v-if="orBefore(index)" class="muted">{{ t('or') }}</span>
          <span class="finder__chip">
            <NcChip variant="secondary"
                    :text="filter.label"
                    :aria-label-close="t('Remove {filter}', { filter: filter.label })"
                    @close="clearFilter(filter)" />
          </span>
        </template>
        <NcButton variant="tertiary" @click="clearFilters">
          {{ t('Clear filters') }}
        </NcButton>
      </div>
    </div>

    <!--
      v-show, not v-if: the workspace fields load their vocabulary when they
      mount and keep the levels above a chosen entity only in themselves, so
      folding them away must not tear them down.
    -->
    <div v-show="filtersOpen" id="finder-filters" class="finder__panel">
      <!--
        One grid for every field, so the columns line up because they are the
        same columns rather than because every field happens to be as wide.
        The workspace fields join it from their own component and start a line
        of their own.
      -->
      <div class="finder__grid">
        <TypeFilter v-model="typeSelection" :options="typeOptions" />

        <NcSelect v-model="timeOption"
                  :class="{ 'finder-filter--set': canonicalModifiedPreset(store.query.modifiedPreset) !== 'any' }"
                  label="label"
                  :options="timeOptions"
                  :clearable="false"
                  :input-label="t('Modified')" />

        <FolderScope />

        <ScopeSelector />
      </div>

      <!--
        Conditions without a fold of their own: a second fold inside the first
        looked like its sibling rather than its child. "All or any" only means
        something once there are two to combine.
      -->
      <div v-if="store.query.conditions.length > 1" class="finder__match">
        <span>{{ t('Match:') }}</span>
        <NcCheckboxRadioSwitch v-model="matchMode" type="radio" value="all" name="match">
          {{ t('all conditions') }}
        </NcCheckboxRadioSwitch>
        <NcCheckboxRadioSwitch v-model="matchMode" type="radio" value="any" name="match">
          {{ t('any condition') }}
        </NcCheckboxRadioSwitch>
      </div>

      <template v-if="conditionSchema">
        <ConditionRow v-for="(condition, index) in store.query.conditions"
                      :key="index"
                      :condition="condition"
                      :schema="conditionSchema"
                      :realm-id="store.workspaceId"
                      @update:condition="store.query.conditions.splice(index, 1, $event)"
                      @remove="store.query.conditions.splice(index, 1)" />

        <NcButton variant="tertiary" @click="addCondition">
          <template #icon>
            <Plus :size="20" />
          </template>
          {{ t('Add condition') }}
        </NcButton>
      </template>
      <NcLoadingIcon v-else :size="20" />
    </div>

    <!--
      What was left of the question beside the filters it became: one click to
      add it, rather than a term that quietly empties the result. The filters
      themselves are not repeated here; they are on the line beside "Filters",
      with every other filter, whoever set them.
    -->
    <div v-if="offers.length" class="finder__chips">
      <NcButton v-for="offer in offers"
                :key="offer.label"
                class="finder__offer"
                variant="tertiary"
                size="small"
                @click="acceptOffer(offer)">
        <template #icon>
          <Plus :size="16" />
        </template>
        {{ offer.label }}
      </NcButton>
    </div>
    <!--
      A warning, not a muted aside: this says the search on screen is narrower
      than the question that produced it, which is the one thing about a
      distilled scope somebody has to notice.
    -->
    <NcNoteCard v-if="distiller.dropped.value.length" type="warning">
      {{ t('Understood, but not applied — this search does not cover it:') }}
      <ul class="finder__unapplied">
        <li v-for="item in distiller.dropped.value" :key="item">{{ item }}</li>
      </ul>
    </NcNoteCard>
    <p v-if="aiMessage" class="muted finder__dropped">{{ aiMessage }}</p>

    <!--
      What a scheduled search found: opened with something new in it, the page
      shows only that, as the notification counted it. Not a filter in the
      panel — it has no control there and is never saved with the search — so
      it gets a line of its own, always visible, and closing it shows the rest.
    -->
    <div v-if="store.since" class="finder__chips">
      <NcChip :text="sinceChip"
              :aria-label-close="t('Show all results')"
              @close="showAll" />
    </div>

    <NcNoteCard v-if="message" :type="messageType">{{ message }}</NcNoteCard>

    <!--
      Reading inside the files is the one part of a search here that is not
      exhaustive: the index answers with its best matches, and the filters
      narrow those. Names are matched in full, so only the other half of the
      list is capped — saying so is the difference between "these are all of
      them" and "these are the ones it found first".
    -->
    <p v-if="rankedResults" class="muted finder__ranked">
      {{ t('Every matching name is listed. Files that only mention the term are the index’s best matches, so there may be more of those.') }}
    </p>

    <!--
      The list's own toolbar — grouping, columns — sits in the card, on top of
      the list it arranges, rather than loose on the page above it.
    -->
    <DcnCard v-if="hasList" class="finder__results">
      <ViewOptions v-if="store.results.length"
                   class="finder__toolbar"
                   scope="search"
                   :partial="store.hasMore && !store.loadedAll" />
      <DcnLoading v-if="store.loading" class="finder__loading" :label="t('Searching…')" />

      <!--
        Not when the scope reached nowhere: "loosen the filters" would send
        someone after the wrong cause, and the warning above already says it.
      -->
      <NcEmptyContent v-else-if="store.searched && store.results.length === 0 && store.error !== 'scope-unavailable'"
                      :name="t('No files found')"
                      :description="t('Try a different term, or loosen the filters.')">
        <template #icon>
          <Search />
        </template>
      </NcEmptyContent>

      <template v-else-if="store.results.length">
        <FileTable :files="store.results"
                   scope="search"
                   :sort="store.query.sort"
                   :descending="store.query.descending"
                   :selected-id="selection.file?.fileid"
                   @sort="store.sortBy(t, $event)"
                   @toggle-favorite="store.toggleFavorite"
                   @changed="refresh"
                   @select="selection.select($event)" />
      </template>
    </DcnCard>

    <div v-if="store.results.length" class="finder__paging">
      <template v-if="!store.loadedAll">
        <NcButton variant="secondary" :disabled="store.offset === 0 || store.loading" @click="page(-1)">
          {{ t('Previous') }}
        </NcButton>
        <NcButton variant="secondary" :disabled="!store.hasMore || store.loading" @click="page(1)">
          {{ t('Next') }}
        </NcButton>
        <NcButton v-if="store.hasMore" variant="secondary" :disabled="store.loading" @click="store.loadAll(t)">
          {{ t('Load all') }}
        </NcButton>
      </template>
      <span class="muted">{{ rangeLabel }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { DcnCard, DcnLoading } from '@doconext/nc-ui'
import { computed, onMounted, ref, watch } from 'vue'
import {
  NcButton,
  NcCheckboxRadioSwitch,
  NcEmptyContent,
  NcLoadingIcon,
  NcChip,
  NcCounterBubble,
  NcNoteCard,
  NcSelect,
} from '@nextcloud/vue'
import { ChevronDown, ChevronRight, Plus, Save, Search, Square, X } from '@lucide/vue'
import { HAS_CONTENT_SEARCH, HAS_ENTITY_SCOPE } from '../constants'
import { useI18n } from '../composables/useI18n'
import { useSearchStore } from '../stores/searchStore'
import { useSelectionStore } from '../stores/selectionStore'
import { useHistoryStore } from '../stores/historyStore'
import { useSaveSearch } from '../composables/useSaveSearch'
import { useDistiller } from '../composables/useDistiller'
import { AiApi } from '../services/AiApi'
import { anyTime, canonicalModifiedPreset, fileTypePresets, modifiedPresets, selectedTypes } from '../filters/presets'
import { activeFilters } from '../filters/describe'
import { sinceLabel } from '../filters/schedule'
import ConditionRow from '../components/ConditionRow.vue'
import FolderScope from '../components/FolderScope.vue'
import TypeFilter from '../components/TypeFilter.vue'
import ScopeSelector from '../components/ScopeSelector.vue'
import FileTable from '../components/FileTable.vue'
import SearchBox from '../components/SearchBox.vue'
import ViewOptions from '../components/ViewOptions.vue'
import WorkspacePicker from '../components/WorkspacePicker.vue'
import { usePreferencesStore } from '../stores/preferencesStore'
import DetailsPanelToggle from '../components/DetailsPanelToggle.vue'
import type { ActiveFilter } from '../filters/describe'
import type { FileTypePreset, ModifiedPreset } from '../filters/presets'
import type { ScopeChip } from '../filters/distilled'
import type { StoredSearch } from '../types/Search'

const { t } = useI18n()
const store = useSearchStore()

/**
 * Whether the results card has anything to hold: a search running, its
 * results, or the word that it found none. Before the first search it is not
 * drawn at all; an empty card there was a large white block with nothing in it.
 */
const hasList = computed(() => store.loading
  || store.results.length > 0
  || (store.searched && store.error !== 'scope-unavailable'))

const preferences = usePreferencesStore()

/** Whether the buttons beside the box say their name; see the personal settings. */
const buttonText = computed(() => preferences.buttonText)

// A new page starts with contents searched or not as the user chose in the
// settings, once those have arrived — and only while nothing was searched or
// typed yet, so a page in use never flips under someone's hands.
watch(() => preferences.loaded, (loaded) => {
  if (loaded && !store.searched && store.query.term === '') {
    store.query.searchContent = preferences.searchContent
  }
}, { immediate: true })

/**
 * Whether the term is looked for inside the files as well as in their names.
 *
 * A toggle beside one box rather than a choice between two: the search used to
 * ask "search in names or in contents", which made a user pick a field before
 * they had asked their question, and quietly emptied the box when they changed
 * their mind. Looking inside is now something a search *also* does, so turning
 * it on can only ever add rows.
 */
const searchContent = computed<boolean>({
  get: () => store.query.searchContent,
  set: (next) => { store.query.searchContent = next },
})

const distiller = useDistiller()

/**
 * Whether Core's AI can actually run. A round trip, unlike everything else this
 * page gates on — Core publishes its name in the capabilities but not yet its
 * AI availability, so there is nothing synchronous to read. Gating whether the
 * button is enabled, rather than whether it exists, keeps the bar from
 * reflowing once the answer lands.
 */
const aiReady = ref(false)

onMounted(async () => {
  if (HAS_ENTITY_SCOPE) {
    aiReady.value = (await AiApi.status()).available
  }
})

const aiMessage = computed(() => {
  switch (distiller.outcome.value) {
    case 'empty': return t('Nothing in that question maps to a filter this workspace has.')
    case 'failed': return t('Could not understand that question. The filters below still work.')
    case 'timeout': return t('Understanding the question took too long. Try again, or set the filters yourself.')
    case 'busy': return t('Many questions were asked in a short time. Wait a few minutes and try again, or set the filters yourself.')
    default: return ''
  }
})

/** The box says how wide its net is, since the control that decides sits below it. */
const termPlaceholder = computed(() => (
  store.query.searchContent
    ? t('Search by name and contents, or pick a recent or saved search…')
    : t('Search by name, or pick a recent or saved search…')
))

const searchTerm = computed({
  get: () => store.query.term,
  set: (value: string) => { store.query.term = value },
})

/**
 * Hands whatever is in the box to Core, applies what comes back, and runs it.
 *
 * The question is consumed: it was a way of describing filters, and leaving it
 * in the box afterwards would search for its words as well as its meaning.
 */
async function askAi() {
  const question = searchTerm.value.trim()
  if (question === '') {
    return
  }

  // The workspace in front of the box, also once the scope has narrowed
  // inside it — a named record is looked up there, and nowhere else.
  const realmId = store.workspaceId
  const understood = await distiller.distil(t, question, store.query, store.schema, realmId)

  if (understood) {
    store.apply(understood)
    store.run(t, 0)
  }
}
const selection = useSelectionStore()
const history = useHistoryStore()
const { saveSearch } = useSaveSearch()

/**
 * The configured Type filters, plus the distilled one when a question asked for
 * something the list has no name for. Shown as an ordinary option so the filter
 * is visible and can be changed — a filter that acts but does not appear is the
 * kind nobody can correct.
 */
const typeOptions = computed(() => {
  // No "Any type" to pick: with several to choose, picking none is what leaves
  // the type open, and the placeholder says so.
  const presets = fileTypePresets(t).filter((p) => p.id !== 'any')
  const custom = store.query.customType

  return custom ? [...presets, custom] : presets
})
const timeOptions = modifiedPresets(t)

onMounted(() => store.loadSchema())

// A new result set makes the old selection meaningless — and the panel would
// otherwise keep describing a file that is no longer on screen.
watch(() => store.results, () => selection.onResults())

/**
 * The store keeps preset *ids* (that is what history stores); the dropdowns bind
 * whole option objects. Translate between the two here rather than storing the
 * objects, so a stored search never carries a stale label.
 */
const typeSelection = computed<FileTypePreset[]>({
  get: () => selectedTypes(t, store.query.typePresets, store.query.customType),
  set: (next) => {
    store.query.typePresets = (next ?? []).map((o) => o.id)
    // Taking the distilled type out retires it: keeping it in the list would
    // offer a type that belongs to a question already answered.
    if (!store.query.typePresets.includes(store.query.customType?.id ?? '')) {
      store.query.customType = null
    }
  },
})

const timeOption = computed<ModifiedPreset>({
  get: () => timeOptions.find((o) => o.id === canonicalModifiedPreset(store.query.modifiedPreset)) ?? anyTime(t),
  set: (next) => { store.query.modifiedPreset = next?.id ?? 'any' },
})

const matchMode = computed<'all' | 'any'>({
  get: () => (store.query.matchAny ? 'any' : 'all'),
  set: (next) => { store.query.matchAny = next === 'any' },
})

/**
 * Whether the filters are unfolded. Starts folded on every visit and is not a
 * preference: it says how much room the controls take, not how anyone searches.
 * The page is kept alive, so it does stay as it was left while switching pages.
 */
const filtersOpen = ref(false)

/** The schema the condition rows label their fields from, named for the scope. */
const conditionSchema = computed(() => store.schema && { ...store.schema, metadata: store.metadata })

/** The filters in force: the chips on the folded line, and the count on the button. */
const filters = computed(() => activeFilters(t, store.query, store.schema?.metadata))

/**
 * Whether an "or" goes before this chip: between two types, always, and between
 * two conditions when any one of them is enough.
 * @param index position in {@link filters}
 */
function orBefore(index: number): boolean {
  if (index === 0) {
    return false
  }
  const kind = filters.value[index].kind
  if (kind !== filters.value[index - 1].kind) {
    return false
  }

  return kind === 'type' || (kind === 'condition' && store.query.matchAny)
}

/**
 * Takes one filter back out, the way its own control would: a preset back to
 * "any", the scope to everywhere, a condition row removed.
 *
 * Like every other change to the filters it does not run the search; the
 * results on screen stay until Search is pressed, as they do when a filter is
 * changed in its own control.
 * @param filter the chip that was closed
 */
function clearFilter(filter: ActiveFilter) {
  switch (filter.kind) {
    case 'scope':
      store.clearScope()
      break
    case 'type':
      store.query.typePresets = store.query.typePresets.filter((id) => id !== filter.id)
      if (filter.id === store.query.customType?.id) {
        store.query.customType = null
      }
      break
    case 'time':
      store.query.modifiedPreset = 'any'
      break
    case 'condition':
      if (filter.index !== undefined) {
        store.query.conditions.splice(filter.index, 1)
      }
      break
  }
}

/** Every filter at once; the term, whether it looks inside files, and the workspace stay. */
function clearFilters() {
  store.clearScope()
  store.query.typePresets = []
  store.query.customType = null
  store.query.modifiedPreset = 'any'
  store.query.conditions = []
  store.query.matchAny = false
}

const rangeLabel = computed(() => {
  const first = store.offset + 1
  const last = store.offset + store.results.length
  if (store.loadedAll) {
    return t('Showing all {count}', { count: store.results.length })
  }
  return store.hasMore
    ? t('Showing {first}–{last}+', { first, last })
    : t('Showing {first}–{last}', { first, last })
})

/** Store errors are codes for cases the view words itself; the rest pass through. */
const message = computed(() => {
  switch (store.error) {
    case '': return ''
    case 'no-criteria': return t('Enter a search term, or pick a filter.')
    case 'capped': return t('Stopped after {count} results. Narrow the search to see the rest.', { count: store.results.length })
    case 'scope-truncated': return t('This scope covers too many folders to search at once. Pick a dossier type or a single dossier.')
    case 'scope-unavailable': return t('This search looks in a place you cannot open, or one that no longer exists. Pick another scope to search.')
    default: return store.error
  }
})

/** Offers still open: gone once a term is set, by the offer or by hand. */
const offers = computed(() => (store.query.term.trim() === ''
  ? distiller.chips.value.filter((chip) => chip.kind === 'offer')
  : []))

/**
 * Adds an offered term to the search, and runs it.
 * @param offer what was left of the question
 */
function acceptOffer(offer: ScopeChip) {
  store.query.term = String(offer.value ?? '')
  store.query.searchContent = offer.searchContent === true
  store.run(t, 0)
}

/** True while part of what is on screen came from the index rather than the filecache. */
const rankedResults = computed(() => (
  store.results.length > 0 && store.query.searchContent && store.query.term.trim() !== ''
))

const messageType = computed(() => (
  ['capped', 'scope-truncated', 'scope-unavailable'].includes(store.error) ? 'warning' : 'error'
))

function search() {
  store.run(t, 0)
}

const sinceChip = computed(() => (store.since
  ? t('New or changed since {since}', { since: sinceLabel(store.since) })
  : ''))

/** Drops the "new since" narrowing; unlike a filter chip it has no Search to wait for. */
function showAll() {
  store.since = null
  store.run(t, 0, false)
}

/**
 * Clears the search and everything said about it.
 *
 * The chips look after themselves — they show only while the query still
 * carries what they name — but what the distiller could not apply, and how the
 * last attempt ended, are notes about a question that is now gone.
 */
function newSearch() {
  store.reset()
  distiller.reset()
}

/**
 * Re-reads the page that is on screen after a command changed a file. Not
 * `search()`: that would jump back to the first page and record the search
 * again, and neither is what "I just uploaded a new version" means.
 */
function refresh() {
  store.run(t, store.offset, false)
}

/**
 * Picking a suggestion is an explicit choice of a whole search, so it loads and
 * runs it — unlike a click in the Searches list, which only selects.
 * @param entry the saved or recent search that was picked
 */
function runSuggestion(entry: StoredSearch) {
  history.markRun(entry)
  store.open(entry)
  // Re-running a stored search is not itself a new search worth recording.
  store.run(t, 0, entry.kind !== 'saved')
}

function page(direction: number) {
  store.run(t, store.offset + direction * store.pageSize, false)
}

function addCondition() {
  const schema = store.schema
  const field = schema && Object.keys(schema.fields)[0]
  const operator = field ? schema.operators[field]?.[0] : undefined
  if (!field || !operator) {
    return
  }
  store.query.conditions.push({ field, operator, value: '' })
}

/**
 * Saving used to jump to the Searches page, which threw away the results you
 * were looking at and the criteria you were still refining. Saving is a note
 * to self, not a destination: the toast says it worked and the page stays put.
 */
async function save() {
  try {
    await saveSearch(store.query, store.query.term || t('Saved search'))
  } catch (e) {
    store.error = (e as Error).message
  }
}
</script>

<style scoped lang="scss">
// The page is a column that fills the content area: the criteria and the paging
// bar keep their place while only the results scroll, so the controls you are
// working with never scroll off. Full width on purpose — a result grid with
// several metadata columns needs every pixel.
.finder {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 0 16px 12px;

  // The box and the buttons that act on it, on one line and vertically centred
  // on it — the buttons belong to the box, not to the row below.
  &__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    // Room for the picker's label, which sits on its top border and reaches
    // above the line; on the bar, so the box and buttons stay level with it.
    padding-top: 6px;
    margin-bottom: 10px;

    // The box gives way, never the actions. Without this the buttons shrink to
    // "Sear…" and "Sa…" once the term control claims its width — and a button
    // whose label is cut is a button nobody can be sure of. Aimed through the
    // component's own class because NcButton sets its box properties at the
    // specificity a single scoped class reaches.
    :deep(.button-vue) {
      flex: 0 0 auto;
    }
  }

  // Gives way down to a width a term still fits in, and then the buttons move
  // to the next line; below that the box would vanish under its own AI button.
  &__term {
    flex: 1 1 240px;
    min-width: min(240px, 100%);
  }

  // Together while they fit; narrower than the four of them, they wrap too
  // rather than run off the edge.
  &__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  &__toggle {
    display: flex;
    // Top, not centre: when the chips wrap to a second line the button stays
    // level with the first, where the line it labels starts.
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
    margin-bottom: 8px;

    // The Filters button by its own class: .button-vue would also reach the
    // close button in each chip and Clear filters beside them, and pull those
    // 10px back over their text.
    .finder__toggle-button {
      flex: 0 0 auto;
      // The chevron in line with the switch above and the picker's border,
      // not inset by the button's padding and the room around its icon.
      margin-inline-start: -10px;
    }
  }

  &__toggle-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  // Wraps rather than cutting off: every chip is a filter that acts, and one
  // hidden behind an ellipsis is one nobody can see to remove. Every item is a
  // clickable area tall — the chips through a wrapper, so the chip keeps its own
  // height — and the first line sits level with the button beside it.
  &__active {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 6px;
    min-width: 0;

    > * {
      min-height: var(--default-clickable-area);
      display: inline-flex;
      align-items: center;
    }
  }

  &__ranked {
    margin: 0 0 4px;
    font-size: 90%;
  }

  &__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 6px;
  }

  &__dropped {
    margin: 0 0 6px;
    font-size: 90%;
  }

  &__unapplied {
    margin: 4px 0 0;
    padding-inline-start: 20px;
  }

  // The tracks are NcSelect's own width, and not a little wider: the condition
  // rows below keep the library's width for their dropdowns, and wider columns
  // left their Field and Condition boxes short of the ones above them.
  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, 260px);
    align-items: end;
    gap: 12px 8px;
    margin-bottom: 12px;
  }

  // As wide as what it says: a switch spanning the page would flip from a click
  // far to the right of its label.
  // The switch's track starts at the bar's left edge, under the picker's
  // border, not 9px in: that is the padding NcCheckboxRadioSwitch puts around
  // its content, drawn as nothing.
  &__contents {
    width: fit-content;
    margin-bottom: 4px;
    margin-inline-start: -9px;
  }

  &__panel {
    margin-bottom: 16px;
  }

  &__match {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 8px 0 12px;
    color: var(--color-text-maxcontrast);
  }

  &__loading {
    margin: 32px auto;
  }

  // Everything above this stays; this is the only part that scrolls.
  &__results {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;

    // The table scrolls itself, below the toolbar, which stays in view.
    > :not(.finder__toolbar) {
      flex: 1 1 auto;
      min-height: 0;
    }
  }

  &__toolbar {
    flex: 0 0 auto;
    margin: 0;
    padding: 8px 12px;
    border-bottom: 1px solid var(--color-border);
  }

  &__paging {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 16px;
  }
}

.muted {
  color: var(--color-text-maxcontrast);
}
</style>
