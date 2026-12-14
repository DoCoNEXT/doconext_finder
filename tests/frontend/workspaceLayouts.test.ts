import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

// The search page shows each workspace through its own columns and grouping.
// A workspace starts from a copy of the general layout, and the copy is only
// made when the user first changes something there: until then it follows
// the general one, and changing it never touches the general one.

vi.mock('@nextcloud/dialogs', () => ({ showError: vi.fn(), showSuccess: vi.fn() }))

// The server hands back what it was sent, which is what it does for a clean value.
const api = { savePreferences: vi.fn(async (sent: unknown) => JSON.parse(JSON.stringify(sent))) }
vi.mock('../../src/services/SearchApi', () => ({ SearchApi: api }))

const { usePreferencesStore } = await import('../../src/stores/preferencesStore')
const { useSearchStore } = await import('../../src/stores/searchStore')

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

const ids = (columns: { id: string, visible: boolean }[]) => columns.filter((c) => c.visible).map((c) => c.id)

function inWorkspace(id: number | null) {
	useSearchStore().query.scope = id === null ? null : { level: 'realm', id, label: `Workspace ${id}` }
}

describe('layouts per workspace', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		const preferences = usePreferencesStore()
		preferences.adopt({
			columns: [
				{ id: 'name', visible: true, label: '' },
				{ id: 'folder', visible: true, label: '' },
				{ id: 'meta:dcn_core_zaaknummer', visible: true, label: '' },
			],
			grouping: ['type'],
			favoritesGrouping: [],
			pageSize: 50,
			sort: 'mtime',
			descending: true,
			doubleClick: '',
			sidebarPinned: false,
			highlightColor: '',
		})
	})

	it('shows the general layout in a workspace that has none of its own', () => {
		inWorkspace(7)
		const preferences = usePreferencesStore()

		expect(ids(preferences.columnsFor('search'))).toEqual(['name', 'folder', 'meta:dcn_core_zaaknummer'])
		expect(preferences.groupingFor('search')).toEqual(['type'])
		expect(preferences.workspaceLayouts).toEqual([])
	})

	it('starts a workspace\'s own layout from a copy at the first change, and leaves the general one', async () => {
		inWorkspace(7)
		const preferences = usePreferencesStore()

		preferences.remove('search', 'meta:dcn_core_zaaknummer')
		preferences.addGrouping('search', 'folder')
		await settled()

		expect(ids(preferences.columnsFor('search'))).toEqual(['name', 'folder'])
		expect(preferences.groupingFor('search')).toEqual(['type', 'folder'])

		inWorkspace(null)
		expect(ids(preferences.columnsFor('search'))).toEqual(['name', 'folder', 'meta:dcn_core_zaaknummer'])
		expect(preferences.groupingFor('search')).toEqual(['type'])

		inWorkspace(8)
		expect(ids(preferences.columnsFor('search'))).toEqual(['name', 'folder', 'meta:dcn_core_zaaknummer'])
	})

	it('sends the workspace layouts with the rest', async () => {
		inWorkspace(7)
		usePreferencesStore().toggle('search', 'folder')
		await settled()

		const sent = api.savePreferences.mock.calls.at(-1)?.[0] as { workspaceLayouts: { realmId: number }[] }
		expect(sent.workspaceLayouts.map((layout) => layout.realmId)).toEqual([7])
	})

	it('keeps Favorites on the general columns, whatever workspace the search is in', async () => {
		inWorkspace(7)
		const preferences = usePreferencesStore()
		preferences.toggle('search', 'folder')
		await settled()

		expect(ids(preferences.columnsFor('favorites'))).toEqual(['name', 'folder', 'meta:dcn_core_zaaknummer'])
	})

	it('resets only the workspace picked', async () => {
		inWorkspace(7)
		const preferences = usePreferencesStore()
		preferences.toggle('search', 'folder')
		await preferences.resetLayout('search')

		expect(preferences.workspaceLayouts[0]).toEqual({ realmId: 7, columns: [], grouping: [] })
		expect(preferences.columns).toHaveLength(3)
		expect(preferences.grouping).toEqual(['type'])
	})
})
