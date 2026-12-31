<?php
// Check the instructions that Claude Code and Codex share: every guide is in the map, both copies of each skill
// match, and each link between these files leads to a file and a heading that exist. See docs/instructions.md.
chdir(dirname(__DIR__));
$problems = [];

// An agent finds a guide through the map in AGENTS.md
$map = file_get_contents('AGENTS.md');
foreach (glob('docs/*.md') as $guide) {
    if (!preg_match('~\]\(' . preg_quote($guide, '~') . '[#)]~', $map)) {
        $problems[] = "$guide has no row in the map in AGENTS.md, so no agent will find it";
    }
}

// Each tool reads its own copy of a skill
$skills = [...glob('.claude/skills/*/SKILL.md'), ...glob('.agents/skills/*/SKILL.md')];
foreach (array_unique(array_map(fn($file) => basename(dirname($file)), $skills)) as $skill) {
    [$claude, $codex] = [".claude/skills/$skill/SKILL.md", ".agents/skills/$skill/SKILL.md"];
    if (!is_file($claude) || !is_file($codex)) {
        $problems[] = is_file($claude) ? "Copy $claude to $codex: Codex reads only its own" : "Copy $codex to $claude: Claude Code reads only its own";
    } elseif (file_get_contents($claude) !== file_get_contents($codex)) {
        $problems[] = "$claude and $codex differ. Copy the one you changed over the other";
    }
}

// Links between the instructions. Addresses on the site and on other websites are left alone.
$files = ['AGENTS.md', 'research/AGENTS.md', 'research/PROCEDURE.md', ...glob('docs/*.md'), ...glob('.claude/rules/*.md'), ...$skills];
foreach ($files as $file) {
    preg_match_all('~(?<!!)\[(?:[^][]|\[[^]]*\])*\]\(([^)\s]+)\)~', prose(file_get_contents($file)), $links); // not pictures
    foreach (array_unique($links[1]) as $link) {
        if (preg_match('~^(/|[a-z]+:)~i', $link)) {
            continue;
        }
        [$path, $heading] = explode('#', $link, 2) + [1 => ''];
        $target = $path === '' ? $file : dirname($file) . '/' . urldecode($path);
        if (!file_exists($target)) {
            $problems[] = "$file links to $link, but there is no such file";
        } elseif ($heading !== '' && str_ends_with($target, '.md') && !in_array($heading, headings($target), true)) {
            $problems[] = "$file links to $link, but " . ($path === '' ? 'it' : basename($target)) . ' has no such heading';
        }
    }
}

if ($problems) {
    fwrite(STDERR, implode("\n", $problems) . "\n");
    exit(1);
}
echo 'Checked ' . count(glob('docs/*.md')) . ' guides in the map, ' . count($skills) / 2 . ' skills in both copies and the links in ' . count($files) . " instruction files.\n";

// Markdown without its examples: fenced blocks and code spans
function prose(string $markdown): string
{
    return preg_replace(['/^```.*?^```/ms', '/`[^`\n]*`/'], '', $markdown);
}

// The addresses GitHub gives a file's headings
function headings(string $file): array
{
    static $known = [];
    if (!isset($known[$file])) {
        preg_match_all('/^#{1,6}\s+(.+?)\s*$/m', preg_replace('/^```.*?^```/ms', '', file_get_contents($file)), $titles);
        $known[$file] = [];
        foreach ($titles[1] as $title) {
            $title = preg_replace('~\[([^]]*)\]\([^)]*\)~', '$1', $title);
            $slug = preg_replace('/\s/u', '-', preg_replace('/[^\p{L}\p{N}\s_-]/u', '', mb_strtolower($title)));
            for ($n = 1, $unique = $slug; in_array($unique, $known[$file], true); $n++) {
                $unique = "$slug-$n";
            }
            $known[$file][] = $unique;
        }
    }
    return $known[$file];
}
