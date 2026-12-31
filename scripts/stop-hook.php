<?php
// Claude Code runs this whenever it is about to end a turn (see .claude/settings.json), with the event as JSON on
// stdin. If the session stands in a task's worktree, it sends the agent back to work when the site has changed since
// the last preview, or when no reply has given the preview's link. See "Previewing a change" in AGENTS.md.
$event = json_decode((string) stream_get_contents(STDIN), true) ?: [];
$git = 'git -C ' . escapeshellarg((string) ($event['cwd'] ?? ''));
$task = trim((string) shell_exec("$git rev-parse --show-toplevel 2>/dev/null"));
exec("$git worktree list --porcelain 2>/dev/null", $worktrees);
if ($task === '' || realpath($task) === realpath(substr($worktrees[0] ?? '', strlen('worktree ')))) {
    exit; // outside the repo, or in the user's own checkout, which comes first in the list
}

$preview = __DIR__ . '/preview.sh';
$run = 'cd ' . escapeshellarg($task) . ' && bash ' . escapeshellarg($preview);
$command = is_file("$task/scripts/preview.sh") ? 'scripts/preview.sh' : $preview; // an older branch has no copy
$status = trim((string) shell_exec("$run --status 2>/dev/null"));
$reply = $event['last_assistant_message'] ?? null;
$reason = null;
if ($status === 'stale') {
    $reason = "The site has changed since its last preview. From $task, run $command, then reply again with the link it prints first.";
} elseif (is_string($reply) && preg_match('~^current (http://localhost:\d+)/$~', $status, $match)) {
    if (str_contains($reply, $match[1])) {
        exec("$run --linked");
    } else {
        $reason = "No reply has given the user the preview link since the site last changed. From $task, run $command and reply again with the link it prints first.";
    }
}
// Once per turn: stop_hook_active says that this turn has already been sent back
if ($reason !== null && empty($event['stop_hook_active'])) {
    echo json_encode(['decision' => 'block', 'reason' => $reason], JSON_UNESCAPED_SLASHES);
}
