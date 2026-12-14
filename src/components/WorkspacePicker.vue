<template>
  <!--
    In front of the box, not among the filters: the workspace decides what the
    question can mean — which fields Smart Search knows, where it looks a named
    record up — so it is answered before the question is asked. Tucked away in
    the folded filters, a question asked without it quietly became a search for
    a word.
  -->
  <NcSelect v-if="shown"
            v-model="choice"
            class="workspace-picker"
            label="name"
            :options="options"
            :clearable="false"
            :input-label="t('Search in')" />
</template>

<script setup lang="ts">
/**
 * Picks the workspace a search runs in, and remembers it for this browser.
 * See filters/workspace.ts for why it is context rather than a filter, and how
 * it rides along in the one scope a search has.
 */
import { computed, onMounted } from 'vue'
import { NcSelect } from '@nextcloud/vue'
import { HAS_ENTITY_SCOPE } from '../constants'
import { useI18n } from '../composables/useI18n'
import { useSearchStore } from '../stores/searchStore'
import type { ScopeRealm } from '../types/Search'

const { t } = useI18n()
const store = useSearchStore()

/** Not a workspace id Core hands out; stands for searching them all. */
const ALL_ID = -1

const all = computed<ScopeRealm>(() => ({ id: ALL_ID, name: t('All workspaces') }))

onMounted(() => store.loadVocabulary())

/**
 * A choice of one is no choice: with a single workspace there is nothing to
 * pick. Still shown when a search runs in a workspace the list does not offer
 * — a saved one, say — since a context nobody can see is one nobody can leave.
 */
const shown = computed(() => HAS_ENTITY_SCOPE
  && (store.realms.length > 1 || (store.workspaceId !== null && !offered(store.workspaceId))))

/**
 * @param id a workspace's id
 */
function offered(id: number): boolean {
  return store.realms.some((realm) => realm.id === id)
}

/**
 * The workspace a search runs in that the list does not offer, under the name
 * it was saved with — so the field says where the search looks, and picking
 * another one is a choice rather than a correction nobody asked for.
 */
const stray = computed<ScopeRealm | null>(() => {
  const id = store.workspaceId
  if (id === null || offered(id)) {
    return null
  }
  const scope = store.query.scope
  return { id, name: scope?.level === 'realm' && scope.label ? scope.label : t('A workspace you cannot open') }
})

const options = computed(() => [all.value, ...store.realms, ...(stray.value ? [stray.value] : [])])

const choice = computed<ScopeRealm>({
  get: () => options.value.find((option) => option.id === (store.workspaceId ?? ALL_ID)) ?? all.value,
  set: (next) => store.setWorkspace(next === null || next.id === ALL_ID ? null : next),
})
</script>

<style scoped lang="scss">
/*
 * NcSelect's own width, which it will not go below (260px, measured), and
 * fixed there: left to size itself it grew with the name chosen, and the box
 * beside it jumped. A longer name ellipsizes; the open list shows it whole.
 * Its margins (6px above, for the label, and 4px below) are meant for a
 * column of fields; on a line of controls centred on the box they put it a
 * pixel below the box beside it. The room its label needs above the border is
 * the bar's, so the whole line moves down with it. Aimed through NcSelect's own
 * classes, because it sets that margin on three of them and loads after us.
 */
.workspace-picker.nc-select.v-select {
  flex: 0 0 260px;
  width: 260px;
  margin: 0;
}
</style>
