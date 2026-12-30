<?php
// Runs whenever Claude Code (.claude/settings.json) or Codex (.codex/hooks.json) is about to end a turn, with the
// event as JSON on stdin. It sends the agent back to work if its task has changed the site since the last preview,
// or if the reply that reports such a change has no preview link. See "Previewing a change" in AGENTS.md.
$event = json_decode((string) stream_get_contents(STDIN), true) ?: [];
$again = !empty($event['stop_hook_active']); // already sent back once this turn, so don't insist
$reply = $event['last_assistant_message'] ?? null;
$preview = __DIR__ . '/preview.sh';

exec('git -C ' . escapeshellarg(__DIR__) . ' worktree list --porcelain 2>/dev/null', $lines);
$tasks = array_slice(preg_filter('/^worktree /', '', $lines), 1); // the first is the user's own checkout

// The task this session works on is where it stands, or else any worktree that fills its transcript
$here = trim((string) shell_exec('git -C ' . escapeshellarg((string) ($event['cwd'] ?? '')) . ' rev-parse --show-toplevel 2>/dev/null'));
$mine = array_filter($tasks, fn($task) => $here !== '' && realpath($task) === realpath($here));
if (!$mine && $tasks && is_file($log = (string) ($event['transcript_path'] ?? '')) && ($transcript = fopen($log, 'r'))) {
    $mentions = array_fill_keys($tasks, 0);
    while (($line = fgets($transcript)) !== false) {
        foreach ($tasks as $task) {
            $mentions[$task] += preg_match_all('~' . preg_quote($task, '~') . '(?=/|\\\\?")~', $line); // a file in it, or a command run there
        }
    }
    $mine = array_keys(array_filter($mentions, fn($count) => $count >= 20)); // where it works, not what it glanced at
}

foreach ($mine as $task) {
    $run = 'cd ' . escapeshellarg($task) . ' && bash ' . escapeshellarg($preview);
    $command = is_file("$task/scripts/preview.sh") ? 'scripts/preview.sh' : $preview;
    $status = trim((string) shell_exec("$run --status 2>/dev/null"));
    if ($status === 'stale') {
        $again || sendBack("The site has changed since its last preview. From $task, run $command, then reply again with the link it prints first.");
    } elseif (is_string($reply) && preg_match('~^current (http://localhost:\d+)/$~', $status, $match)) {
        if (str_contains($reply, $match[1])) {
            exec("$run --linked");
        } else {
            $again || sendBack("No reply has given the user the preview link since the site last changed. From $task, run $command and reply again with the link it prints first.");
        }
    }
}

function sendBack(string $reason): never
{
    echo json_encode(['decision' => 'block', 'reason' => $reason], JSON_UNESCAPED_SLASHES);
    exit;
}
