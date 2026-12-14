import { describe, expect, it } from 'vitest'
import { bareWorkspace, withWorkspace, workspaceOf } from '../../src/filters/workspace'
import { offeredIn } from '../../src/filters/metadata'
import type { ScopeSelection } from '../../src/types/Search'

// The workspace is chosen in front of the search box and is where a search
// runs, not one of its filters. It rides along in the search's one scope, so
// picking one, or clearing the filters, must keep what still makes sense and
// drop only what contradicts it.
const legal = { id: 1, name: 'Legal' }
const hr = { id: 2, name: 'HR' }
const realms = [legal, hr]

const entity: ScopeSelection = { level: 'entity', id: 40, label: 'Kortewind', realmId: 1, includeChildren: true }
const folder: ScopeSelection = { level: 'folder', id: 7, label: 'Projects' }

describe('withWorkspace', () => {
	it('makes the workspace the scope when nothing narrower was chosen', () => {
		expect(withWorkspace(null, legal)).toEqual({ level: 'realm', id: 1, label: 'Legal' })
		expect(withWorkspace({ level: 'realm', id: 2, label: 'HR' }, legal)).toEqual({ level: 'realm', id: 1, label: 'Legal' })
	})

	it('keeps an entity that lies in the workspace picked', () => {
		expect(withWorkspace(entity, legal)).toBe(entity)
	})

	it('drops an entity from another workspace, which would contradict it', () => {
		expect(withWorkspace(entity, hr)).toEqual({ level: 'realm', id: 2, label: 'HR' })
	})

	it('keeps a folder, and records the workspace the search runs in beside it', () => {
		expect(withWorkspace(folder, hr)).toEqual({ ...folder, realmId: 2 })
		expect(withWorkspace({ ...folder, realmId: 2 }, null)).toEqual(folder)
	})

	it('searches everywhere for "all workspaces", unless a folder says where', () => {
		expect(withWorkspace(entity, null)).toBeNull()
		expect(withWorkspace({ level: 'realm', id: 1, label: 'Legal' }, null)).toBeNull()
	})
})

describe('bareWorkspace', () => {
	it('takes the filter off and leaves the workspace', () => {
		expect(bareWorkspace(entity, realms)).toEqual({ level: 'realm', id: 1, label: 'Legal' })
		expect(bareWorkspace({ ...folder, realmId: 2 }, realms)).toEqual({ level: 'realm', id: 2, label: 'HR' })
	})

	it('leaves nothing when the search ran in all workspaces', () => {
		expect(bareWorkspace(folder, realms)).toBeNull()
		expect(bareWorkspace(null, realms)).toBeNull()
	})
})

describe('workspaceOf', () => {
	it('reads the workspace from every level of scope', () => {
		expect(workspaceOf({ level: 'realm', id: 2, label: 'HR' })).toBe(2)
		expect(workspaceOf(entity)).toBe(1)
		expect(workspaceOf(folder)).toBeNull()
	})
})

describe('offeredIn', () => {
	const field = (key: string, labels: Record<number, string>) => ({
		key, field: `meta:${key}`, label: key, labels, type: 'string', filterable: true, principal: null, dateKind: null,
	})
	const fields = [
		field('dcn_core_rechtsgebied', { 1: 'Rechtsgebied' }),
		field('dcn_core_afdeling', { 2: 'Afdeling' }),
		field('other_app_key', {}),
	]

	it('offers the workspace\'s own fields, and those no workspace owns', () => {
		expect(offeredIn(fields, 1).map((f) => f.key)).toEqual(['dcn_core_rechtsgebied', 'other_app_key'])
	})

	it('offers every field when the search runs in all workspaces', () => {
		expect(offeredIn(fields, null)).toHaveLength(3)
	})
})
