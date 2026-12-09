<?php

declare(strict_types=1);

namespace OCA\DcnFinder\Tests\Unit;

use OCA\DcnFinder\Search\FileScope;
use PHPUnit\Framework\TestCase;

/**
 * Bringing the entities under an entity along is the user's choice, and only an
 * entity has anything under it.
 */
final class FileScopeTest extends TestCase
{
    public function testAnEntityBringsItsChildrenOnlyWhenAsked(): void
    {
        $this->assertTrue(FileScope::fromArray(['level' => 'entity', 'id' => 7, 'includeChildren' => true])->includeChildren);
        $this->assertFalse(FileScope::fromArray(['level' => 'entity', 'id' => 7])->includeChildren);
    }

    /** Only a literal true: "1", "yes" or an empty string from a stray client is not a choice. */
    public function testOnlyTrueIsAChoice(): void
    {
        $this->assertFalse(FileScope::fromArray(['level' => 'entity', 'id' => 7, 'includeChildren' => 'yes'])->includeChildren);
    }

    public function testOtherLevelsHaveNothingUnderThemToInclude(): void
    {
        $this->assertFalse(FileScope::fromArray(['level' => 'folder', 'id' => 7, 'includeChildren' => true])->includeChildren);
        $this->assertFalse(FileScope::fromArray(['level' => 'entityType', 'id' => 7, 'includeChildren' => true])->includeChildren);
    }
}
