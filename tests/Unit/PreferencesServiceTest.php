<?php

declare(strict_types=1);

namespace OCA\DcnFinder\Tests\Unit;

use OCA\DcnFinder\Search\MetadataFields;
use OCA\DcnFinder\Service\PreferencesService;
use OCP\Config\IUserConfig;
use PHPUnit\Framework\TestCase;

/**
 * Host-pure unit test for the preference sanitiser — the layer that decides
 * what a stored preference is allowed to be.
 */
class PreferencesServiceTest extends TestCase
{
    private function serviceReading(array $stored): PreferencesService
    {
        $userConfig = $this->createMock(IUserConfig::class);
        $userConfig->method('getValueArray')->willReturn($stored);

        return new PreferencesService($userConfig, $this->createMock(MetadataFields::class));
    }

    public function testHighlightColourIsKeptWhenItIsHex(): void
    {
        $preferences = $this->serviceReading(['highlightColor' => '#FFD54F'])->get('alice');

        // Lower-cased on the way in, so two spellings of one colour compare equal.
        $this->assertSame('#ffd54f', $preferences['highlightColor']);
    }

    public function testHighlightColourFallsBackToTheDefault(): void
    {
        // The value is written into a CSS custom property; anything that is not
        // plainly a colour is dropped rather than passed through, which is what
        // stops a stored preference from carrying a declaration into the page.
        foreach (['red', '#fff', 'rgb(1,2,3)', '#ffffff; position: fixed', '', null, ['#ffffff']] as $raw) {
            $preferences = $this->serviceReading(['highlightColor' => $raw])->get('alice');

            $this->assertSame('', $preferences['highlightColor'], var_export($raw, true) . ' should be refused');
        }
    }

    public function testHighlightColourIsEmptyWhenNeverSet(): void
    {
        $this->assertSame('', $this->serviceReading([])->get('alice')['highlightColor']);
    }

    /**
     * Do:     read the preferences of someone who never chose, and of someone who did.
     * Expect: contents are not searched by default; a stored choice is kept.
     * Why:    a content search is slower and wider, so it is the user's to switch on.
     */
    public function testSearchingContentsByDefaultIsTheUsersChoice(): void
    {
        $this->assertFalse($this->serviceReading([])->get('alice')['searchContent']);
        $this->assertTrue($this->serviceReading(['searchContent' => true])->get('alice')['searchContent']);
    }

    /**
     * Do:     read layouts kept per workspace, among them broken and repeated ones.
     * Expect: one per workspace id, cleaned like the general columns; the rest dropped.
     * Why:    the value comes from the browser, and a workspace keeps one layout.
     */
    public function testWorkspaceLayoutsAreOnePerWorkspace(): void
    {
        $layouts = $this->serviceReading(['workspaceLayouts' => [
            ['realmId' => 163, 'columns' => [['id' => 'size', 'visible' => false]], 'grouping' => ['type', 'nonsense']],
            ['realmId' => 163, 'columns' => [], 'grouping' => []],
            ['realmId' => '7', 'columns' => [], 'grouping' => []],
            ['realmId' => 0, 'columns' => [], 'grouping' => []],
            ['realmId' => 'x', 'columns' => [], 'grouping' => []],
            'not a layout',
        ]])->get('alice')['workspaceLayouts'];

        $this->assertSame([163, 7], array_column($layouts, 'realmId'));
        $this->assertSame(['type'], $layouts[0]['grouping']);
        $this->assertSame('name', $layouts[0]['columns'][0]['id']);
        $size = array_values(array_filter($layouts[0]['columns'], static fn (array $c): bool => $c['id'] === 'size'));
        $this->assertFalse($size[0]['visible']);
        $this->assertSame([], $this->serviceReading([])->get('alice')['workspaceLayouts']);
    }

    /**
     * Do:     read the button style of someone who never chose, and of someone who did.
     * Expect: icons only when never chosen; text when they asked for it.
     * Why:    the icons leave the search box the room beside the workspace picker.
     */
    public function testButtonTextIsTheUsersChoice(): void
    {
        $this->assertFalse($this->serviceReading([])->get('alice')['buttonText']);
        $this->assertTrue($this->serviceReading(['buttonText' => true])->get('alice')['buttonText']);
    }

    /**
     * Do:     read the click choices of someone who never chose, and of someone who did.
     * Expect: '' (the package's default) when never chosen; a choice the package offers is kept.
     * Why:    the default lives in @doconext/nc-ui, so Core and Finder start alike.
     */
    public function testClickChoicesAreTheUsersOrThePackageDefault(): void
    {
        $never = $this->serviceReading([])->get('alice');
        $this->assertSame('', $never['nameClick']);
        $this->assertSame('', $never['doubleClick']);

        $chosen = $this->serviceReading(['nameClick' => 'local', 'doubleClick' => 'folder'])->get('alice');
        $this->assertSame('local', $chosen['nameClick']);
        $this->assertSame('folder', $chosen['doubleClick']);
    }

    /**
     * Do:     read a double-click choice saved before the package's list.
     * Expect: the action that does the same.
     * Why:    everyone who ever saved a preference has one stored, and it must keep working.
     */
    public function testAnOlderDoubleClickChoiceKeepsDoingTheSame(): void
    {
        foreach (['open' => 'here', 'tab' => 'files-new-tab', 'folder' => 'folder', 'none' => 'nothing'] as $old => $new) {
            $this->assertSame($new, $this->serviceReading(['doubleClick' => $old])->get('alice')['doubleClick'], $old);
        }
    }

    /**
     * Do:     store a click choice the package does not offer.
     * Expect: the default instead; "do nothing" only for a double-click.
     * Why:    a name that does nothing on a click reads as broken, and there is no download.
     */
    public function testAChoiceOutsideTheListIsTheDefault(): void
    {
        foreach (['download', 'nothing', 'none', null, ['here']] as $raw) {
            $this->assertSame('', $this->serviceReading(['nameClick' => $raw])->get('alice')['nameClick'], var_export($raw, true));
        }
        $this->assertSame('', $this->serviceReading(['doubleClick' => 'download'])->get('alice')['doubleClick']);
    }

    public function testNameColumnComesFirstWhateverWasStored(): void
    {
        // Stored before the grid pinned its first column, when name could move.
        $columns = $this->serviceReading(['columns' => [
            ['id' => 'size', 'visible' => true, 'label' => ''],
            ['id' => 'name', 'visible' => true, 'label' => 'File'],
            ['id' => 'folder', 'visible' => false, 'label' => ''],
        ]])->get('alice')['columns'];

        $ids = array_column($columns, 'id');
        $this->assertSame(['name', 'size', 'folder'], array_slice($ids, 0, 3));
        $this->assertSame('File', $columns[0]['label'], 'the rename travels with it');
        $this->assertCount(1, array_keys($ids, 'name', true));
    }

}
