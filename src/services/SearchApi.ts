/**
 * Thin API client for the search endpoints. `@nextcloud/axios` handles the CSRF
 * token + session cookie automatically.
 *
 * Search is a POST because a query is a structured document (a condition list),
 * not a handful of scalars — the same reason WebDAV uses a SEARCH body.
 */
import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { API_BASE, SCHEDULE_LIMIT } from '../constants'
import { RETIRED_FIELDS } from '../filters/fields'
import { useI18n } from '../composables/useI18n'
import type {
  FieldsResponse,
  Principal,
  ScopeEntity,
  ScopeFileEntity,
  ScopeVocabulary,
  SearchHistory,
  SearchRequest,
  SearchResponse,
  SearchSchedule,
  SearchShare,
  SearchState,
  Sharee,
  ShareType,
  StoredSearch,
  Preferences,
} from '../types/Search'

const url = (path: string) => generateUrl(`${API_BASE}${path}`)

/**
 * A stored query as this version of the interface reads it.
 *
 * Searches kept from before the term and the phrase to look inside files became
 * one question hold the two in separate fields — `{ term: '', content: 'lease' }`
 * for "look inside the files", sorted by the index's own relevance. Read back
 * unchanged they would open with an empty search box, so the phrase becomes the
 * term with the toggle on: the same search, expressed in the controls that now
 * run it. Relevance goes with it — nothing offers that ordering any more.
 *
 * Conditions on a field this app no longer offers are dropped the same way: the
 * server refuses them, and the filter rows should show what really runs. See
 * RETIRED_FIELDS.
 *
 * Applied at the door every stored search comes through, so nothing downstream
 * has to know the old shape existed.
 * @param query whatever the server had stored for this search
 */
function restored(query: SearchState & { content?: string, typePreset?: string }): SearchState {
  const phrase = (query.content ?? '').trim()
  const rest: SearchState & { content?: string, typePreset?: string } = {
    ...query,
    typePresets: typeIds(query),
    conditions: (query.conditions ?? []).filter((c) => !RETIRED_FIELDS.includes(c.field)),
  }
  delete rest.content
  delete rest.typePreset
  if (phrase === '') {
    return rest
  }

  return {
    ...rest,
    term: rest.term.trim() === '' ? phrase : rest.term,
    searchContent: true,
    sort: rest.sort === 'relevance' ? 'mtime' : rest.sort,
  }
}

/** The Type fields of a stored query, in either shape it may have been kept in. */
type LegacyTypes = { typePresets?: unknown, typePreset?: string }

/**
 * The picked Type filters. A search stored before several could be picked holds
 * one id in `typePreset`, "any" for none — the same rule as
 * `StoredQuery::typeIds()` on the server.
 * @param query whatever the server had stored for this search
 */
function typeIds(query: LegacyTypes): string[] {
  if (Array.isArray(query.typePresets)) {
    return query.typePresets.filter((id): id is string => typeof id === 'string' && id !== 'any')
  }
  const legacy = query.typePreset ?? 'any'

  return legacy === 'any' ? [] : [legacy]
}

/**
 * @param entry one stored search, straight off the wire
 */
function restoredSearch(entry: StoredSearch): StoredSearch {
  return { ...entry, query: restored(entry.query) }
}

/**
 * Turns an axios failure into the server's own message where it sent one.
 * @param error
 */
function describe(error: unknown): Error {
  const data = (error as { response?: { data?: { error?: string, reason?: string } } })
    ?.response?.data
  const refusal = data?.reason ? refusalMessage(data.reason) : ''
  return new Error(refusal || data?.error || useI18n().t('Search failed'))
}

/**
 * Why Nextcloud's sharing rules refused a share, in the reader's language. The
 * server sends a code next to its English message, because Finder's pages
 * word their own messages — see ShareRefusedException.
 * @param reason one of the codes in ShareRecipients::REFUSALS
 */
function refusalMessage(reason: string): string {
  const { t } = useI18n()
  const messages: Record<string, string> = {
    sharing_disabled: t('You are not allowed to share'),
    self: t('You cannot share a search with yourself'),
    no_such_user: t('This user does not exist'),
    not_in_shared_group: t('You can only share with members of your own groups'),
    group_sharing_disabled: t('Sharing with groups is not allowed'),
    no_such_group: t('This group does not exist'),
    not_group_member: t('You can only share with groups you are a member of'),
    not_team_member: t('You can only share with teams you are a member of'),
    max_schedules: t('You can be notified about at most {count} searches. Stop one to start another.', { count: SCHEDULE_LIMIT }),
  }
  return messages[reason] ?? ''
}

export const SearchApi = {
  async fields(): Promise<FieldsResponse> {
    try {
      const { data } = await axios.get<FieldsResponse>(url('/search/fields'))
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * The workspaces and entity types this user may scope by. Empty lists are a
   * normal answer, not a failure: it means DoCoNEXT Core is not installed.
   */
  async scope(): Promise<ScopeVocabulary> {
    try {
      const { data } = await axios.get<ScopeVocabulary>(url('/scope'))
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Typeahead over entities, optionally narrowed to one type. An empty term
   * returns suggestions instead: starred entities, then recently changed ones.
   * @param term what the user has typed so far, or '' for suggestions
   * @param entityTypeId restrict to this type, when one is chosen
   */
  async scopeEntities(term: string, entityTypeId?: number): Promise<ScopeEntity[]> {
    try {
      const { data } = await axios.get<{ entities: ScopeEntity[] }>(url('/scope/entities'), {
        params: { q: term, entityTypeId },
      })
      return data.entities ?? []
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Whether an entity has entities under it that the user may see — whether
   * "and the ones under it" is worth offering. False is also the answer for
   * an entity the user may not see; null means it cannot be said (no Core, an
   * older one, a failed call), which is not the same as no.
   * @param entityId the entity chosen as scope
   */
  async entityHasChildren(entityId: number): Promise<boolean | null> {
    try {
      const { data } = await axios.get<{ hasChildren: boolean | null }>(
        url('/scope/entity-children'),
        { params: { entityId } },
      )
      return typeof data.hasChildren === 'boolean' ? data.hasChildren : null
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * The DoCoNEXT Core entity a file belongs to, or null when it belongs to none
   * — which is a normal answer, not a failure.
   * @param fileId the file to ask about
   */
  async entityForFile(fileId: number): Promise<ScopeFileEntity | null> {
    try {
      const { data } = await axios.get<{ entity: ScopeFileEntity | null }>(
        url('/scope/entity-for-file'),
        { params: { fileId } },
      )
      return data.entity ?? null
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * People a principal metadata field can be filtered on, matched on name.
   *
   * Finder asks its own server, which asks DoCoNEXT Core: the field's own rules
   * about who may be picked live there. An empty list is a normal answer — no
   * Core, or a field that names nobody — and the row falls back to a plain box.
   * @param field the field being filtered, e.g. meta:dcn_core_behandelaar
   * @param term what has been typed
   */
  async principals(field: string, term: string): Promise<Principal[]> {
    try {
      const { data } = await axios.get<{ principals: Principal[] }>(
        url('/principals'),
        { params: { field, q: term } },
      )
      return data.principals ?? []
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * @param request what to search for
   * @param signal aborts the request when the search is stopped; it then
   *               rejects with an error named 'AbortError'
   */
  async search(request: SearchRequest, signal?: AbortSignal): Promise<SearchResponse> {
    try {
      const { data } = await axios.post<SearchResponse>(url('/search'), request, { signal })
      return data
    } catch (error) {
      if (signal?.aborted) {
        throw new DOMException('Search stopped', 'AbortError')
      }
      throw describe(error)
    }
  },

  /**
   * Nextcloud has no OCS favorites route; this is the app's own endpoint.
   * @param fileId
   * @param favorite
   */
  async setFavorite(fileId: number, favorite: boolean): Promise<void> {
    try {
      const path = `/files/${fileId}/favorite`
      await (favorite ? axios.post(url(path)) : axios.delete(url(path)))
    } catch (error) {
      throw describe(error)
    }
  },

  async history(): Promise<SearchHistory> {
    try {
      const { data } = await axios.get<SearchHistory>(url('/searches'))
      return {
        saved: (data.saved ?? []).map(restoredSearch),
        recents: (data.recents ?? []).map(restoredSearch),
        shared: (data.shared ?? []).map(restoredSearch),
      }
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Records that a search ran. Best-effort by design: history is a convenience,
   * and a failure here must never make a successful search look broken.
   * @param query the interface state that reproduces the search
   */
  async recordRecent(query: SearchState): Promise<void> {
    try {
      await axios.post(url('/searches/recent'), { query })
    } catch {
      // ignored on purpose — see above
    }
  },

  /**
   * @param name
   * @param description
   * @param query
   */
  async save(name: string, description: string, query: SearchState): Promise<StoredSearch> {
    try {
      const { data } = await axios.post<StoredSearch>(url('/searches'), { name, description, query })
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * @param id
   * @param name
   * @param description
   */
  async rename(id: number, name: string, description: string): Promise<StoredSearch> {
    try {
      const { data } = await axios.put<StoredSearch>(url(`/searches/${id}`), { name, description })
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Replaces what a saved search searches for, keeping its name and its id.
   * @param id
   * @param query
   */
  async replaceQuery(id: number, query: SearchState): Promise<StoredSearch> {
    try {
      const { data } = await axios.put<StoredSearch>(url(`/searches/${id}/query`), { query })
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * @param id
   */
  async remove(id: number): Promise<void> {
    try {
      await axios.delete(url(`/searches/${id}`))
    } catch (error) {
      throw describe(error)
    }
  },

  async clearRecents(): Promise<void> {
    try {
      await axios.delete(url('/searches/recent'))
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Moves a saved search to the top of the list. Best-effort: ordering is not
   * worth failing a run over.
   * @param id
   */
  async markRun(id: number): Promise<void> {
    try {
      await axios.post(url(`/searches/${id}/run`))
    } catch {
      // ignored on purpose — see above
    }
  },

  /**
   * Users, groups and teams matching a typed name, under the same rules the
   * Files share dialog applies.
   * @param term what was typed
   */
  async sharees(term: string): Promise<Sharee[]> {
    try {
      const { data } = await axios.get<{ sharees: Sharee[] }>(url('/sharees'), { params: { search: term } })
      return data.sharees ?? []
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Whether the user may share with this recipient — asked when they are
   * picked, before there is a search to share.
   * @param type what kind of recipient
   * @param withId the recipient's id
   * @return '' when allowed; otherwise why not, in the reader's language
   */
  async checkSharee(type: ShareType, withId: string): Promise<string> {
    try {
      const { data } = await axios.get<{ allowed: boolean, reason?: string, error?: string }>(
        url('/sharees/check'),
        { params: { type, with: withId } },
      )
      return data.allowed ? '' : (refusalMessage(data.reason ?? '') || data.error || useI18n().t('Sharing failed'))
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * @param id the saved search
   */
  async shares(id: number): Promise<SearchShare[]> {
    try {
      const { data } = await axios.get<{ shares: SearchShare[] }>(url(`/searches/${id}/shares`))
      return data.shares ?? []
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Shares a saved search; sharing again with the same recipient changes what
   * the existing share allows.
   * @param id the saved search
   * @param type what kind of recipient
   * @param withId the recipient's id
   * @param canEdit whether they may rename it and replace its query
   */
  async share(id: number, type: ShareType, withId: string, canEdit: boolean): Promise<SearchShare> {
    try {
      const { data } = await axios.post<SearchShare>(url(`/searches/${id}/shares`), {
        type,
        with: withId,
        can_edit: canEdit,
      })
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * @param id the saved search
   * @param shareId the share
   * @param canEdit whether they may rename it and replace its query
   */
  async updateShare(id: number, shareId: number, canEdit: boolean): Promise<SearchShare> {
    try {
      const { data } = await axios.put<SearchShare>(url(`/searches/${id}/shares/${shareId}`), { can_edit: canEdit })
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * @param id the saved search
   * @param shareId the share
   */
  async unshare(id: number, shareId: number): Promise<void> {
    try {
      await axios.delete(url(`/searches/${id}/shares/${shareId}`))
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Sets when the reader is told what is new in a saved search, or changes it.
   * @param id the saved search, theirs or shared with them
   * @param schedule frequency, day of the week (weekly) and time
   * @param schedule.frequency
   * @param schedule.weekday
   * @param schedule.time
   */
  async setSchedule(id: number, schedule: Pick<SearchSchedule, 'frequency' | 'weekday' | 'time'>): Promise<SearchSchedule> {
    try {
      const { data } = await axios.put<SearchSchedule>(url(`/searches/${id}/schedule`), schedule)
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * @param id the saved search to stop hearing about
   */
  async removeSchedule(id: number): Promise<void> {
    try {
      await axios.delete(url(`/searches/${id}/schedule`))
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Removes a search someone shared with the reader from their own list. The
   * owner and everyone else it is shared with keep it.
   * @param id the shared search
   */
  async hide(id: number): Promise<void> {
    try {
      await axios.post(url(`/searches/${id}/hide`))
    } catch (error) {
      throw describe(error)
    }
  },

  async preferences(): Promise<Preferences> {
    try {
      const { data } = await axios.get<Preferences>(url('/preferences'))
      return data
    } catch (error) {
      throw describe(error)
    }
  },

  /**
   * Returns what the server actually stored, not what was sent: it drops unknown
   * columns and appends missing ones, so the client adopts that rather than
   * holding a copy that quietly disagrees.
   * @param preferences
   */
  async savePreferences(preferences: Preferences): Promise<Preferences> {
    try {
      const { data } = await axios.put<Preferences>(url('/preferences'), preferences)
      return data
    } catch (error) {
      throw describe(error)
    }
  },
}
