import { describe, expect, it } from 'vitest'
import { applyDistilled } from '../../src/filters/distilled'
import type { DistilledFileScope } from '../../src/types/Ai'
import type { FieldsResponse, MetadataField, SearchState } from '../../src/types/Search'

// "All documents of client Kortewind" names a client through a free-text field.
// Core hands the words back on their own; here they become a contains on that
// field, and nothing else is asked of the documents.
const t = (text: string, vars?: Record<string, unknown>) =>
	text.replace(/{(\w+)}/g, (_, name: string) => String(vars?.[name] ?? ''))

const clientName = (filterable: boolean): MetadataField => ({
	key: 'dcn_core_clientnaam',
	field: 'meta:dcn_core_clientnaam',
	label: 'Cliëntnaam',
	labels: {},
	type: 'string',
	filterable,
	principal: null,
	dateKind: null,
})

const schema = (fields: MetadataField[]): FieldsResponse => ({
	fields: {},
	operators: {},
	sorts: [],
	maxLimit: 200,
	metadata: fields,
	metadataOperators: ['eq', 'contains'],
})

const scope = (extra: Partial<DistilledFileScope> = {}): DistilledFileScope => ({
	mimetypes: [],
	mimeLabel: null,
	dateField: null,
	dateFieldKey: null,
	dateFrom: null,
	dateTo: null,
	dateLabel: null,
	metadata: [],
	topic: null,
	text: [{ fieldKey: 'clientnaam', fieldLabel: 'Cliëntnaam', fieldType: 'text', value: 'Kortewind' }],
	chips: [],
	...extra,
})

const base = { term: '', conditions: [], matchAny: false } as unknown as SearchState

describe('words for a free-text field', () => {
	it('become a contains on that field, with a chip to remove it', () => {
		const applied = applyDistilled(t, scope(), base, schema([clientName(true)]), true)

		expect(applied.state.conditions).toEqual([{ field: 'meta:dcn_core_clientnaam', operator: 'contains', value: 'Kortewind' }])
		expect(applied.state.term).toBe('')
		expect(applied.chips).toEqual([{
			label: 'Cliëntnaam contains “Kortewind”',
			kind: 'condition',
			field: 'meta:dcn_core_clientnaam',
			value: 'Kortewind',
		}])
		expect(applied.dropped).toEqual([])
	})

	it('are reported, not guessed at, where this server cannot filter the field', () => {
		const applied = applyDistilled(t, scope(), base, schema([clientName(false)]), true)

		expect(applied.state.conditions).toEqual([])
		expect(applied.dropped).toEqual(['Cliëntnaam contains “Kortewind”'])
	})

	it('are skipped without complaint when an older Core sends none', () => {
		const { text: _, ...older } = scope({ topic: 'Kortewind' })
		const applied = applyDistilled(t, older as DistilledFileScope, base, schema([clientName(true)]), true)

		expect(applied.state.conditions).toEqual([])
		expect(applied.state.term).toBe('Kortewind')
	})
})

// "Client Kortewind" can also turn out to be a record the asker may see. The
// search is then scoped to it — Core's scope takes the matters under it along —
// and the chip that says so puts the previous scope back when it is removed.
describe('a record the question named', () => {
	const kortewind = { id: 3445132, name: 'Kortewind Bouw B.V.', code: 'CLI00001', typeName: 'Cliënt' }

	it('becomes the scope, with a chip that remembers the scope it replaced', () => {
		const workspace = { level: 'realm' as const, id: 163, label: 'Demo Advocatuur' }
		const applied = applyDistilled(t, scope({ text: [], entity: kortewind }), { ...base, scope: workspace }, schema([clientName(true)]), true)

		expect(applied.state.scope).toEqual({ level: 'entity', id: 3445132, label: 'Kortewind Bouw B.V.', includeChildren: true })
		expect(applied.state.conditions).toEqual([])
		expect(applied.chips).toEqual([{
			label: 'Cliënt: Kortewind Bouw B.V.',
			kind: 'scope',
			value: 3445132,
			restore: workspace,
		}])
	})

	it('leaves the scope alone when there is none', () => {
		const applied = applyDistilled(t, scope({ entity: null }), { ...base, scope: null }, schema([clientName(true)]), true)

		expect(applied.state.scope).toBeNull()
	})
})

// "The latest invoice of Veldhorst" leaves "invoice" over beside the client.
// Applied as a term it emptied the result, so beside other filters it is offered.
describe('what is left of the question', () => {
	it('is offered, not applied, beside anything else', () => {
		const applied = applyDistilled(t, scope({ topic: 'factuur' }), base, schema([clientName(true)]), true)

		expect(applied.state.term).toBe('')
		expect(applied.state.searchContent).toBe(false)
		expect(applied.chips.filter((c) => c.kind === 'offer')).toEqual([{
			label: 'Also “factuur” in the name or text',
			kind: 'offer',
			value: 'factuur',
			searchContent: true,
		}])
	})

	it('offers the name alone where nothing indexes the text', () => {
		const applied = applyDistilled(t, scope({ topic: 'factuur' }), base, schema([clientName(true)]), false)

		expect(applied.chips.find((c) => c.kind === 'offer')?.label).toBe('Also “factuur” in the name')
		expect(applied.dropped).toEqual([])
	})

	it('is the search itself when it is all there is', () => {
		const applied = applyDistilled(t, scope({ text: [], topic: 'huur' }), base, schema([]), true)

		expect(applied.state.term).toBe('huur')
		expect(applied.state.searchContent).toBe(true)
		expect(applied.chips.map((c) => c.kind)).toEqual(['topic'])
	})
})
