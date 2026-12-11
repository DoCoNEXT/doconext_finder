/**
 * Translation helper. ALWAYS use this — never import `translate` from
 * `@nextcloud/l10n` directly (it needs the app id on every call). The English
 * string itself is the translation key; missing keys fall back to it.
 *
 *   const { t } = useI18n()
 *   t('Save')
 *   t('Deleted {name}', { name })
 *
 * The result is plain text, not HTML. `@nextcloud/l10n` by default escapes the
 * variables and runs the whole result through DOMPurify, which is right for
 * v-html and wrong for everything else: `{{ }}`, a bound attribute or a
 * dialogs toast escapes again, so a record named "R&D <x>" read "R&amp;D ".
 * Both are off here — so never put the result in v-html.
 */
import { translate, translatePlural } from '@nextcloud/l10n'
import { APP_ID } from '../constants'

const RAW = { escape: false, sanitize: false }

export function useI18n() {
  return {
    t: (text: string, vars?: Record<string, unknown>) => translate(APP_ID, text, vars, undefined, RAW),
    n: (singular: string, plural: string, count: number, vars?: Record<string, unknown>) =>
      translatePlural(APP_ID, singular, plural, count, vars, RAW),
  }
}
