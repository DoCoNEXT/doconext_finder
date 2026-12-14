/**
 * The workspace a search runs in, as the picker in front of the search box
 * shows it.
 *
 * A workspace is context, not one filter among the others: it decides which
 * fields Smart Search knows, where it looks a named record up, and what the
 * metadata fields are called. So it is chosen first, before the question, and
 * stays when the scope narrows — to an entity type, an entity, or a folder.
 *
 * There is still one scope per search, because that is what the server, the
 * saved searches and the scheduled ones understand. The workspace rides along
 * in it: a scope *is* the workspace (level `realm`), or carries the workspace
 * it lies in as `realmId`. The server only ever sees the level and the id, so
 * nothing stored changes shape.
 */
import { realmOfScope } from './metadata'
import type { ScopeRealm, ScopeSelection } from '../types/Search'

/** Where the browser keeps the last workspace picked: per device, like Filer's. */
const STORAGE_KEY = 'doconext_finder.workspace'

/**
 * The workspace a scope lies in. Null for "all workspaces".
 * @param scope the search's scope
 */
export function workspaceOf(scope: ScopeSelection | null | undefined): number | null {
  return realmOfScope(scope)
}

/**
 * The scope that is only a workspace, or none for "all workspaces".
 * @param realm the workspace
 */
export function workspaceScope(realm: ScopeRealm | null): ScopeSelection | null {
  return realm === null ? null : { level: 'realm', id: realm.id, label: realm.name }
}

/**
 * The workspace named by id, with its name from the vocabulary when it is
 * known there. A workspace no longer offered keeps a scope's own label.
 * @param id the workspace's id
 * @param realms the workspaces the user may search
 * @param fallback what to call it when the vocabulary does not know it
 */
function realmNamed(id: number, realms: ScopeRealm[], fallback = ''): ScopeRealm {
  return realms.find((candidate) => candidate.id === id) ?? { id, name: fallback }
}

/**
 * The scope after the user picked a workspace in front of the box.
 *
 * What narrows within the same workspace stays: an entity type or an entity
 * already in it, and a folder, which is a place and belongs to no workspace.
 * Anything that lies in another workspace is a contradiction, not a narrower
 * search, so it gives way to the new workspace as a whole.
 * @param scope the scope before
 * @param realm the workspace picked, or null for all of them
 */
export function withWorkspace(scope: ScopeSelection | null, realm: ScopeRealm | null): ScopeSelection | null {
  if (scope?.level === 'folder') {
    const folder = { ...scope }
    delete folder.realmId
    return realm === null ? folder : { ...folder, realmId: realm.id }
  }
  if (realm !== null && (scope?.level === 'entity' || scope?.level === 'entityType') && scope.realmId === realm.id) {
    return scope
  }

  return workspaceScope(realm)
}

/**
 * The scope with everything narrower than the workspace taken off: what
 * clearing the scope filter leaves, since the workspace is not a filter.
 * @param scope the scope before
 * @param realms the workspaces the user may search, to name the one left
 */
export function bareWorkspace(scope: ScopeSelection | null, realms: ScopeRealm[]): ScopeSelection | null {
  if (scope?.level === 'realm') {
    return scope
  }
  const id = workspaceOf(scope)

  return id === null ? null : workspaceScope(realmNamed(id, realms))
}

/** The workspace this browser picked last, or null for all of them. */
export function rememberedWorkspace(): ScopeRealm | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (stored && typeof stored.id === 'number' && typeof stored.name === 'string') {
      return { id: stored.id, name: stored.name }
    }
  } catch {
    // Unreadable is the same as never picked.
  }
  return null
}

/**
 * Remembers the workspace picked, for the next visit and the next new search.
 * @param realm the workspace, or null for all of them
 */
export function rememberWorkspace(realm: ScopeRealm | null): void {
  try {
    if (realm === null) {
      window.localStorage.removeItem(STORAGE_KEY)
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: realm.id, name: realm.name }))
    }
  } catch {
    // Private mode or a full store: the choice holds for this visit only.
  }
}
