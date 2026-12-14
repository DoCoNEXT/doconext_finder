<template>
  <NcSettingsSection :name="PRODUCT_NAME" :description="t('These apply to you only, and take effect on your next search.')">
    <section class="settings__section">
      <h4>{{ t('Results') }}</h4>

      <!-- The label on the border, as the file-open choices below have it:
           one look for the selects on this page. -->
      <div class="settings__selects">
        <NcSelect :model-value="pageSizeOption"
                  :options="pageSizeOptions"
                  label="label"
                  :input-label="t('Results per page')"
                  :clearable="false"
                  :searchable="false"
                  @update:model-value="onPageSize" />
        <NcSelect :model-value="sortOption"
                  :options="sortOptions"
                  label="label"
                  :input-label="t('Sort new searches by')"
                  :clearable="false"
                  @update:model-value="onSort" />
      </div>

      <NcCheckboxRadioSwitch :model-value="preferences.descending"
                             @update:model-value="preferences.setDefaultSort(preferences.sort, $event)">
        {{ t('Sort descending') }}
      </NcCheckboxRadioSwitch>
      <!--
        Named for the direction rather than for one field's version of it: the
        list above sorts on names and metadata too, where "newest or largest"
        says nothing.
      -->
      <p class="muted settings__hint">
        {{ t('Highest value first — newest for dates, largest for sizes, Z to A for names.') }}
      </p>
    </section>

    <section class="settings__section">
      <h4>{{ t('Behaviour') }}</h4>

      <div class="settings__clicks">
        <DcnFileOpenSetting :model-value="nameClick"
                            gesture="name"
                            folder
                            @update:model-value="preferences.setNameClick($event)" />
        <DcnFileOpenSetting :model-value="doubleClick"
                            gesture="doubleClick"
                            folder
                            @update:model-value="preferences.setDoubleClick($event)" />
      </div>
      <p class="muted settings__hint">
        {{ t('A click beside the name selects a result; its details appear in the panel when the panel is open. A folder always opens.') }}
      </p>
      <p class="muted settings__hint">
        {{ t('Open it here: a file you may edit opens in its editor on top of Finder; close it to return to your results. Other files open in Files in a new tab.') }}
      </p>
      <p class="muted settings__hint">
        {{ t('DoCoNEXT Core offers the same choices for a record\'s Folder view, and keeps them apart.') }}
      </p>

      <template v-if="contentSearch">
        <NcCheckboxRadioSwitch :model-value="preferences.searchContent"
                               type="switch"
                               @update:model-value="preferences.setSearchContent($event)">
          {{ t('Search file contents too, by default') }}
        </NcCheckboxRadioSwitch>
        <p class="muted settings__hint">
          {{ t('Where a new search starts. The switch under the search box still changes it for one search.') }}
        </p>
      </template>
    </section>

    <section class="settings__section">
      <h4>{{ t('Appearance') }}</h4>
      <NcCheckboxRadioSwitch :model-value="preferences.buttonText"
                             type="switch"
                             @update:model-value="preferences.setButtonText($event)">
        {{ t('Show text on the buttons beside the search box') }}
      </NcCheckboxRadioSwitch>
      <p class="muted settings__hint">
        {{ t('When this is off, Search, Save and New search show only their icon, and the search box gets the room. Point at a button to see its name.') }}
      </p>
    </section>

    <!--
      Only where there is a preview to mark: without the Files Preview app a
      file is shown as a thumbnail, and a thumbnail has no words in it.
    -->
    <section v-if="richPreview" class="settings__section">
      <h4>{{ t('Preview') }}</h4>
      <p class="muted settings__hint">
        {{ t('The words you searched for are marked in the preview of a file. Pick the colour that stands out for you.') }}
      </p>

      <div class="settings__colour">
        <NcColorPicker :model-value="preferences.highlightColor || undefined"
                       advanced-fields
                       @submit="onHighlightColor">
          <NcButton variant="secondary">
            {{ t('Pick a colour') }}
          </NcButton>
        </NcColorPicker>

        <!-- The setting drawn as what it does, rather than as a swatch beside a word. -->
        <span class="settings__sample">
          {{ t('Terms are') }} <span class="settings__mark" :style="markStyle">{{ t('marked like this') }}</span>
        </span>

        <NcButton v-if="preferences.highlightColor"
                  variant="tertiary"
                  @click="preferences.setHighlightColor('')">
          {{ t('Use the default colour') }}
        </NcButton>
      </div>
    </section>

    <section class="settings__section">
      <h4>{{ t('Columns, grouping and the details panel') }}</h4>
      <p class="muted settings__hint">
        {{ t('These are set in the app itself, next to the results, where you can see their effect — and where the switch is beside the thing it switches.') }}
      </p>
      <NcButton variant="secondary" @click="confirmReset">
        {{ t('Reset everything to defaults') }}
      </NcButton>
    </section>
  </NcSettingsSection>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { NcButton, NcCheckboxRadioSwitch, NcColorPicker, NcSelect, NcSettingsSection } from '@nextcloud/vue'
import { useI18n } from '../composables/useI18n'
import { useColumnWidths } from '../composables/useColumnWidths'
import { usePreferencesStore } from '../stores/preferencesStore'
import { DcnFileOpenSetting, readFileOpenAction } from '@doconext/nc-ui'
import { useSearchStore } from '../stores/searchStore'
import { readableTextOn } from '../filters/colors'
import { HAS_CONTENT_SEARCH, HAS_RICH_PREVIEW, PRODUCT_NAME } from '../constants'

const { t } = useI18n()
const preferences = usePreferencesStore()
const { clearWidths } = useColumnWidths()
const search = useSearchStore()

onMounted(() => {
  preferences.load()
  // Needed for the metadata fields offered as sort options below.
  search.loadSchema()
})

const richPreview = HAS_RICH_PREVIEW
const contentSearch = HAS_CONTENT_SEARCH

/** Mirrors the server's list; anything else is refused and falls back to 50. */
const PAGE_SIZES = [25, 50, 100, 200]

/**
 * What the mark looks like with nothing chosen. The one line this app repeats
 * from the renderer that draws it (doconext_files_preview, FilePreview.vue): a
 * sample that showed some other colour than the preview would be worse than no
 * sample at all, and there is no stylesheet of that app on a settings page to
 * read the real value from.
 */
const DEFAULT_MARK = {
  backgroundColor: 'color-mix(in srgb, var(--color-primary-element) 35%, var(--color-primary-element-light))',
  color: 'var(--color-primary-element-light-text)',
}

const markStyle = computed(() => {
  const colour = preferences.highlightColor

  return colour
    ? { backgroundColor: colour, color: readableTextOn(colour) }
    : DEFAULT_MARK
})

/**
 * Saved when the picker is confirmed rather than while a colour is being
 * dragged around: the picker emits on every movement, and each of those would
 * be a write.
 * @param colour the chosen colour, or undefined when it was cleared
 */
function onHighlightColor(colour: string | undefined) {
  preferences.setHighlightColor(colour ?? '')
}

/**
 * Sorting is server-side, so only indexed metadata can be offered here — the
 * rest has no column to order by.
 */
const sortOptions = computed(() => [
  { value: 'mtime', label: t('Modified') },
  { value: 'name', label: t('Name') },
  { value: 'size', label: t('Size') },
  { value: 'creation_time', label: t('Created') },
  ...(search.schema?.metadata ?? [])
    .filter((field) => field.filterable)
    .map((field) => ({ value: field.field, label: field.label })),
])

interface Option { value: string, label: string }

const pageSizeOptions: Option[] = PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))
const pageSizeOption = computed(() => pageSizeOptions.find((o) => o.value === String(preferences.pageSize)) ?? null)

/** A metadata field chosen earlier shows by its key until the schema has loaded its name. */
const sortOption = computed<Option>(() => sortOptions.value.find((o) => o.value === preferences.sort)
  ?? { value: preferences.sort, label: preferences.sort })

function onPageSize(option: Option | null) {
  if (option) {
    preferences.setPageSize(Number(option.value))
  }
}

function onSort(option: Option | null) {
  if (option) {
    preferences.setDefaultSort(option.value, preferences.descending)
  }
}

const nameClick = computed(() => readFileOpenAction(preferences.nameClick, 'name', { folder: true }))
const doubleClick = computed(() => readFileOpenAction(preferences.doubleClick, 'doubleClick', { folder: true }))

/**
 * Reset drops a column layout that may have taken a while to arrange, so it
 * asks first.
 */
function confirmReset() {
  if (window.confirm(t('Reset all Finder settings, columns and grouping to their defaults?'))) {
    // Column widths live in this browser, not with the rest; see useColumnWidths.
    clearWidths()
    preferences.reset()
  }
}
</script>

<style scoped lang="scss">
.settings__section {
  margin-top: 20px;

  &:first-child {
    margin-top: 0;
  }

  h4 {
    margin: 0 0 8px;
    font-weight: 600;
  }
}

.settings__selects {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 480px;
  margin-bottom: 10px;
}

.settings__clicks {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 480px;
}

.settings__hint {
  margin: 4px 0 12px;
  font-size: 90%;
}

.settings__colour {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.settings__sample {
  color: var(--color-text-maxcontrast);
}

// Padded the way a marked word in a document is not — a mark there is the width
// of the word — but a chip needs a little air to read as a sample.
.settings__mark {
  padding: 1px 4px;
  border-radius: 2px;
  color: var(--color-main-text);
}

.muted {
  color: var(--color-text-maxcontrast);
}
</style>
