<?php

declare(strict_types=1);

namespace OCA\DcnFinder\Service;

use OCA\DcnFinder\AppInfo\AppConstants;
use OCA\DcnFinder\Search\MetadataFields;
use OCP\Config\IUserConfig;

/**
 * Per-user interface preferences: which columns the result grid shows, in what
 * order, under what label, and how results are grouped.
 *
 * Stored as one JSON blob in the user's config rather than in a table. It is a
 * small document read whole on load and written whole on change, never queried
 * or joined — a table would add a migration for every new preference and buy
 * nothing.
 *
 * Unknown keys are dropped on read, so a preference removed from a later version
 * cannot resurrect itself, and a hand-edited value cannot inject anything into
 * the interface.
 */
class PreferencesService
{
    private const KEY = 'preferences';

    /**
     * Columns the grid can show, in their default order.
     *
     * `type` and `mimetype` are deliberately both here: "Type" is the readable
     * category a person filters by ("Spreadsheets"), `mimetype` the exact media
     * type a person pastes into a condition. Collapsing them loses one or the
     * other.
     */
    public const COLUMNS = [
        'name', 'folder', 'size', 'modified', 'created', 'type', 'mimetype', 'createdBy', 'modifiedBy',
    ];

    /** Shown unless the user says otherwise; the rest start hidden. */
    private const DEFAULT_VISIBLE = ['name', 'folder', 'size', 'modified'];

    /** Built-in grouping fields. A `meta:` key also works. */
    public const GROUPINGS = ['folder', 'type', 'mimetype', 'modified', 'createdBy', 'modifiedBy'];

    /**
     * Grouping levels a user may stack. Beyond a handful the headers outnumber
     * the rows and the grid stops being a list.
     */
    private const MAX_GROUPING_LEVELS = 4;

    /**
     * How many workspaces keep a layout of their own. Far more than anyone
     * works in; it only stops the stored value from growing without end.
     */
    private const MAX_WORKSPACE_LAYOUTS = 100;

    /** Page sizes offered. Bounded because every row costs a preview request later. */
    public const PAGE_SIZES = [25, 50, 100, 200];

    /**
     * What a click on a file's name and a double-click on its row may do: the
     * actions `@doconext/nc-ui` offers, which owns their defaults and what
     * each one does. '' is "never chosen", which the package reads as its
     * default — the same one DoCoNEXT Core uses.
     */
    public const CLICK_ACTIONS = ['here', 'files-new-tab', 'files-this-tab', 'local', 'folder', 'details', 'nothing'];

    /**
     * A double-click choice from before the package's list, stored by anyone
     * who saved a preference since; read as the action that does the same.
     * "open" opened the editor over the page, or Files in a new tab when there
     * was none, which is what "here" does in Finder.
     */
    private const LEGACY_CLICK_ACTIONS = ['open' => 'here', 'tab' => 'files-new-tab', 'none' => 'nothing'];

    /**
     * A colour the user picked for the marked search terms in a preview, as
     * `#rrggbb`. Empty means the preview app's own themed default, which is the
     * only sensible fallback: this app does not draw the mark and has no
     * business deciding what "no choice" looks like.
     */
    private const COLOUR = '/^#[0-9a-fA-F]{6}$/';

    /** Columns the grid can sort on, mirroring FileQuery::SORTS. */
    private const SORTS = ['name', 'size', 'mtime', 'creation_time'];

    public function __construct(
        private IUserConfig $userConfig,
        private MetadataFields $metadataFields,
    ) {
    }

    /** @return array<string,mixed> */
    public function get(string $userId): array
    {
        $stored = $this->userConfig->getValueArray($userId, AppConstants::APP_ID, self::KEY, []);

        return $this->sanitise($stored);
    }

    /**
     * @param array<string,mixed> $preferences
     * @return array<string,mixed> what was actually stored
     */
    public function set(string $userId, array $preferences): array
    {
        $clean = $this->sanitise($preferences);
        $this->userConfig->setValueArray($userId, AppConstants::APP_ID, self::KEY, $clean);

        return $clean;
    }

    /**
     * @param array<string,mixed> $raw
     * @return array<string,mixed>
     */
    private function sanitise(array $raw): array
    {
        $pageSize = (int)($raw['pageSize'] ?? 50);
        $sort = (string)($raw['sort'] ?? 'mtime');

        return [
            'columns'       => $this->sanitiseColumns($raw['columns'] ?? null),
            'grouping'      => $this->sanitiseGrouping($raw['grouping'] ?? []),
            // Favorites is its own list with its own shape; grouping it by folder
            // while the search results are grouped by type is a normal thing to
            // want, so the two keep separate levels.
            'favoritesGrouping' => $this->sanitiseGrouping($raw['favoritesGrouping'] ?? []),
            // The search page's columns and grouping for each workspace whose
            // layout the user changed; the others follow the ones above.
            'workspaceLayouts' => $this->sanitiseWorkspaceLayouts($raw['workspaceLayouts'] ?? []),
            'pageSize'      => in_array($pageSize, self::PAGE_SIZES, true) ? $pageSize : 50,
            // A metadata key is a valid sort too, as long as it is still indexed.
            'sort'          => $this->sanitiseSort($sort),
            'descending'    => (bool)($raw['descending'] ?? true),
            'nameClick'     => $this->sanitiseClick($raw['nameClick'] ?? '', false),
            'doubleClick'   => $this->sanitiseClick($raw['doubleClick'] ?? '', true),
            'sidebarPinned' => (bool)($raw['sidebarPinned'] ?? false),
            // Whether a new search starts with "search file contents too" on.
            'searchContent' => (bool)($raw['searchContent'] ?? false),
            // Whether the buttons beside the search box say their name, or
            // show their icon only (the default, which leaves the box room).
            'buttonText'    => (bool)($raw['buttonText'] ?? false),
            'highlightColor' => $this->sanitiseColour($raw['highlightColor'] ?? ''),
        ];
    }

    /**
     * A click action, or '' for the package's default. "Do nothing" is for a
     * double-click only: a name that did nothing on a click would read as broken.
     */
    private function sanitiseClick(mixed $raw, bool $doubleClick): string
    {
        $action = is_string($raw) ? (self::LEGACY_CLICK_ACTIONS[$raw] ?? $raw) : '';
        if ($action === 'nothing' && !$doubleClick) {
            return '';
        }

        return in_array($action, self::CLICK_ACTIONS, true) ? $action : '';
    }

    /**
     * A picked colour, or '' for the default.
     *
     * Six-digit hex only. The value is written into a CSS custom property, so
     * anything looser would be a way to smuggle a declaration into the page:
     * `red; position: fixed` is a perfectly ordinary-looking string until it
     * lands in a style attribute.
     */
    private function sanitiseColour(mixed $raw): string
    {
        $colour = is_string($raw) ? trim($raw) : '';

        return preg_match(self::COLOUR, $colour) === 1 ? strtolower($colour) : '';
    }

    /**
     * The grid sorts on one column. A sort saved against a metadata field that
     * has since been removed — or was never filterable — falls back to the
     * modification time rather than being rejected.
     */
    private function sanitiseSort(string $sort): string
    {
        if (in_array($sort, self::SORTS, true)) {
            return $sort;
        }

        return MetadataFields::isMetadata($sort)
            && $this->metadataFields->isFilterable(MetadataFields::key($sort))
                ? $sort
                : 'mtime';
    }

    /**
     * The columns and grouping of each workspace that has its own, cleaned as
     * the general ones are. A workspace is named by its id only: whether the
     * user may still open it is Core's to say, and a layout for one they lost
     * does no harm — it is only read when that workspace is picked.
     *
     * @return list<array{realmId: int, columns: list<array{id: string, visible: bool, label: string}>, grouping: list<string>}>
     */
    private function sanitiseWorkspaceLayouts(mixed $raw): array
    {
        $layouts = [];
        foreach (is_array($raw) ? $raw : [] as $entry) {
            if (!is_array($entry) || count($layouts) >= self::MAX_WORKSPACE_LAYOUTS) {
                continue;
            }
            $realmId = $entry['realmId'] ?? null;
            $realmId = is_int($realmId) || (is_string($realmId) && ctype_digit($realmId)) ? (int)$realmId : 0;
            if ($realmId <= 0 || in_array($realmId, array_column($layouts, 'realmId'), true)) {
                continue;
            }
            $layouts[] = [
                'realmId'  => $realmId,
                'columns'  => $this->sanitiseColumns($entry['columns'] ?? null),
                'grouping' => $this->sanitiseGrouping($entry['grouping'] ?? []),
            ];
        }

        return $layouts;
    }

    /**
     * Grouping is a list of levels, applied outermost first. Unknown or repeated
     * levels are dropped rather than rejected, so a preference saved while an app
     * was installed keeps working after it is removed — minus that level.
     *
     * @return list<string>
     */
    private function sanitiseGrouping(mixed $raw): array
    {
        $levels = [];
        foreach (is_array($raw) ? $raw : [] as $level) {
            $level = (string)$level;
            $known = in_array($level, self::GROUPINGS, true)
                || (MetadataFields::isMetadata($level) && $this->metadataFields->exists(MetadataFields::key($level)));

            if ($known && !in_array($level, $levels, true)) {
                $levels[] = $level;
            }
        }

        return array_slice($levels, 0, self::MAX_GROUPING_LEVELS);
    }

    /**
     * Returns the built-in columns exactly once in the user's order, plus any
     * metadata columns they added. Unknown ids are dropped and missing built-ins
     * appended in their default order, so a column added in a later version shows
     * up for existing users instead of silently never appearing.
     *
     * Name always comes first, whatever order was stored: the grid pins its first
     * column while the others scroll sideways, and only the name tells you which
     * file a row is once the rest has scrolled away.
     *
     * Metadata columns are only ever present because the user asked for them:
     * this server advertises around a hundred keys, and defaulting them on would
     * bury the grid.
     *
     * @return list<array{id: string, visible: bool, label: string}>
     */
    private function sanitiseColumns(mixed $raw): array
    {
        $byId = [];
        foreach (is_array($raw) ? $raw : [] as $entry) {
            if (!is_array($entry)) {
                continue;
            }
            $id = (string)($entry['id'] ?? '');
            $known = in_array($id, self::COLUMNS, true)
                || (MetadataFields::isMetadata($id) && $this->metadataFields->exists(MetadataFields::key($id)));
            if (!$known || isset($byId[$id])) {
                continue;
            }
            $byId[$id] = [
                'id'      => $id,
                'visible' => (bool)($entry['visible'] ?? true),
                // A renamed header is free text; cap it so it cannot break the layout.
                'label'   => mb_substr(trim((string)($entry['label'] ?? '')), 0, 40),
            ];
        }

        foreach (self::COLUMNS as $id) {
            $byId[$id] ??= [
                'id'      => $id,
                'visible' => in_array($id, self::DEFAULT_VISIBLE, true),
                'label'   => '',
            ];
        }

        // Name is what identifies a row; hiding it would leave an unreadable grid.
        // Rewritten whole rather than poking at ['visible']: the loop above put
        // every built-in column in $byId, but assigning into one key of a value
        // psalm cannot prove is set turns the entry's shape partial.
        $byId['name'] = [
            'id'      => 'name',
            'visible' => true,
            'label'   => $byId['name']['label'] ?? '',
        ];

        $ordered = [$byId['name']];
        foreach (is_array($raw) ? $raw : [] as $entry) {
            $id = is_array($entry) ? (string)($entry['id'] ?? '') : '';
            if (isset($byId[$id]) && !in_array($id, array_column($ordered, 'id'), true)) {
                $ordered[] = $byId[$id];
            }
        }
        foreach (self::COLUMNS as $id) {
            if (!in_array($id, array_column($ordered, 'id'), true)) {
                $ordered[] = $byId[$id];
            }
        }

        return $ordered;
    }
}
