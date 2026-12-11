import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => ({ translate: [] as unknown[][], translatePlural: [] as unknown[][] }))

vi.mock('@nextcloud/l10n', () => ({
  translate: (...args: unknown[]) => { calls.translate.push(args); return '' },
  translatePlural: (...args: unknown[]) => { calls.translatePlural.push(args); return '' },
}))

const { useI18n } = await import('../../src/composables/useI18n')

// The library's defaults escape the variables and sanitise the result, for
// v-html. Everything here renders as text, which escapes on its own: with the
// defaults, a name with "&" showed as "&amp;" and "<x>" disappeared.
describe('useI18n', () => {
  beforeEach(() => {
    calls.translate = []
    calls.translatePlural = []
  })

  it('returns plain text: no escaping, no sanitising', () => {
    useI18n().t('Deleted {name}', { name: 'R&D <x>' })
    expect(calls.translate[0][2]).toEqual({ name: 'R&D <x>' })
    expect(calls.translate[0][4]).toEqual({ escape: false, sanitize: false })
  })

  it('does the same for plurals', () => {
    useI18n().n('{n} file', '{n} files', 2, { n: 2 })
    expect(calls.translatePlural[0][5]).toEqual({ escape: false, sanitize: false })
  })
})
