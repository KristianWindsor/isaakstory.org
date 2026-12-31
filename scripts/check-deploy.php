<?php
// Check that a change to any file in the image also deploys it: everything the Dockerfile copies has to match a
// path that starts .github/workflows/build-and-deploy.yml. See docs/deployment.md.
chdir(dirname(__DIR__));
$workflow = '.github/workflows/build-and-deploy.yml';
preg_match_all("/^\s+- '([^']+)'$/m", file_get_contents($workflow), $paths);
$deploys = array_map(fn($path) => '~^' . strtr(preg_quote($path, '~'), ['\*\*' => '.*', '\*' => '[^/]*']) . '$~', $paths[1]);

$problems = [];
preg_match_all('/^COPY\s+(.+)$/m', str_replace("\\\n", ' ', file_get_contents('Dockerfile')), $copies);
foreach ($copies[1] as $copy) {
    $sources = array_slice(preg_grep('/^--/', preg_split('/\s+/', trim($copy)), PREG_GREP_INVERT), 0, -1);
    foreach ($sources as $source) {
        $files = is_dir($source)
            ? array_keys(iterator_to_array(new RecursiveIteratorIterator(new RecursiveDirectoryIterator(rtrim($source, '/'), FilesystemIterator::SKIP_DOTS))))
            : glob($source);
        if (!$files) {
            $problems[] = "The Dockerfile copies $source, which doesn't exist";
        }
        foreach ($files as $file) {
            if (!array_filter($deploys, fn($pattern) => preg_match($pattern, $file))) {
                $problems[] = "The image contains $file, but changing it wouldn't deploy the site. Add it to paths in $workflow";
                break;
            }
        }
    }
}
if (!$paths[1] || !$copies[1] || $problems) {
    fwrite(STDERR, implode("\n", $problems ?: ["Couldn't read the Dockerfile or $workflow"]) . "\n");
    exit(1);
}
echo 'Every file that the Dockerfile copies is among the ' . count($paths[1]) . " paths that deploy the site.\n";
