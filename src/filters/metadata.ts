import type { MetadataField, ScopeSelection } from '../types/Search'

/** How the API addresses a metadata field, e.g. `meta:dcn_core_rechtsgebied`. */
export const METADATA_PREFIX = 'meta:'

export function isMetadataField(field: string): boolean {
  return field.startsWith(METADATA_PREFIX)
}

export function metadataKeyOf(field: string): string {
  return field.slice(METADATA_PREFIX.length)
}

/**
 * The workspace a scope lies in: the scope itself when it is one, otherwise
 * the one recorded with it. Null for no scope, or a folder picked while
 * searching all workspaces.
 * @param scope the search's scope
 */
export function realmOfScope(scope: ScopeSelection | null | undefined): number | null {
  if (!scope) {
    return null
  }
  if (scope.level === 'realm') {
    return scope.id
  }
  return scope.realmId ?? null
}

/**
 * The fields worth offering in a workspace: the ones it has, and the ones no
 * workspace owns — another app's keys, which Core does not label. A field of
 * another workspace is noise there: "Number of social housing units" in a
 * municipality's search matches nothing it holds. All of them without a
 * workspace.
 *
 * For lists to pick a field from only. A field already in use — a column, a
 * condition, a grouping — is looked up in the full list, so one from another
 * workspace keeps its name and can still be taken away.
 * @param fields the server's metadata registry
 * @param realmId the workspace the search runs in, if any
 */
export function offeredIn(fields: MetadataField[], realmId: number | null): MetadataField[] {
  if (realmId === null) {
    return fields
  }
  return fields.filter((field) => Object.keys(field.labels ?? {}).length === 0
    || field.labels[realmId] !== undefined)
}

/**
 * The fields, each called what the given workspace calls it. A field that
 * workspace does not have, or no workspace at all, keeps its general label.
 * @param fields the server's metadata registry
 * @param realmId the workspace the search is narrowed to, if any
 */
export function labelledFor(fields: MetadataField[], realmId: number | null): MetadataField[] {
  if (realmId === null) {
    return fields
  }
  return fields.map((field) => {
    const label = field.labels?.[realmId]
    return label ? { ...field, label } : field
  })
}
