<?php
// Sends the site's files so that browsers keep them, and lists what each interactive page needs. See docs/loading.md.

const FILE_TYPES = [
    'css' => 'text/css; charset=UTF-8',
    'geojson' => 'application/geo+json',
    'ico' => 'image/vnd.microsoft.icon',
    'jpg' => 'image/jpeg',
    'js' => 'text/javascript; charset=UTF-8',
    'json' => 'application/json',
    'mp3' => 'audio/mpeg',
    'png' => 'image/png',
    'svg' => 'image/svg+xml',
    'txt' => 'text/plain; charset=UTF-8',
    'webmanifest' => 'application/manifest+json',
    'webp' => 'image/webp',
];

// The address of a file with a mark of its contents, such as /style.css?v=1f0c…: browsers keep it for good
function assetUrl(string $path): string
{
    return $path . '?v=' . hash_file('xxh3', dirname(__DIR__) . $path);
}

// Without the current mark, a browser keeps the file too, but asks each time whether it has changed
function serveFile(string $file, string $type, string $otherwise = 'no-cache'): void
{
    $hash = hash_file('xxh3', $file);
    header("Content-Type: $type");
    header("ETag: W/\"$hash\"");
    header('Cache-Control: ' . (($_GET['v'] ?? '') === $hash ? 'public, max-age=31536000, immutable' : $otherwise));
    $text = !preg_match('~^(?:audio|image/(?!svg))~', $type);
    if ($text) {
        header('Vary: Accept-Encoding');
    }
    if (str_contains($_SERVER['HTTP_IF_NONE_MATCH'] ?? '', "\"$hash\"")) {
        http_response_code(304);
        return;
    }
    if ($text && str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip')) {
        $contents = compressed($file, $hash);
        header('Content-Encoding: gzip');
        header('Content-Length: ' . strlen($contents));
        echo $contents;
        return;
    }
    header('Content-Length: ' . filesize($file));
    readfile($file);
}

// Compressing three.js takes longer than everything else in a request, so do it once and keep the result
function compressed(string $file, string $hash): string
{
    $copy = sys_get_temp_dir() . "/isaakstory-$hash.gz";
    if (is_file($copy)) {
        return file_get_contents($copy);
    }
    $contents = gzencode(file_get_contents($file));
    // Put the copy in place in one step and only if all of it was written, so that no request gets half a file.
    // Without room for it, the site just compresses the file again next time.
    $new = @tempnam(sys_get_temp_dir(), 'isaakstory-');
    if ($new !== false && !(@file_put_contents($new, $contents) === strlen($contents) && @rename($new, $copy))) {
        @unlink($new);
    }
    return $contents;
}

// An address in a page or script, such as ../../history/links.js, as a path from the top of the site
function sitePath(string $address, string $from): string
{
    $parts = [];
    foreach (explode('/', $address[0] === '/' ? $address : dirname($from . '.') . "/$address") as $part) {
        if ($part === '..') {
            array_pop($parts);
        } elseif ($part !== '' && $part !== '.') {
            $parts[] = $part;
        }
    }
    return '/' . implode('/', $parts);
}

// Every script that a page can load, and whether it needs it from the start
function pageScripts(string $main, array $names): array
{
    $scripts = [];
    $queue = [[$main, true]];
    while ($queue) {
        [$path, $start] = array_shift($queue);
        if (($scripts[$path] ?? false) || isset($scripts[$path]) && !$start) {
            continue;
        }
        $scripts[$path] = $start;
        if (str_contains($path, '/vendor/')) {
            continue; // Libraries are single files
        }
        preg_match_all('~^\s*(?:import|export)\b(?:[^;\'"()=]*\bfrom)?\s*[\'"]([^\'"]+)[\'"]|\bimport\([\'"]([^\'"]+)[\'"]\)~m',
            file_get_contents(dirname(__DIR__) . $path), $imports, PREG_SET_ORDER);
        foreach ($imports as $import) {
            $address = $import[1] ?: $import[2];
            $queue[] = [sitePath($names[$address] ?? $address, $path), $start && $import[1] !== ''];
        }
    }
    return $scripts;
}

// List the SVG last so browsers that support it can match the tab's color scheme.
const SITE_ICONS = <<<'HTML'
    <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
    <link rel="icon" href="/favicon-96x96.png" type="image/png" sizes="96x96">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">
    <link rel="manifest" href="/site.webmanifest">
HTML;

// An interactive page. Its scripts import each other several levels deep, and a browser finds each level only after
// loading the last. So name them all at the top, with an import map that adds the mark to the address of each.
function interactivePage(string $page): string
{
    $html = file_get_contents(dirname(__DIR__) . "/$page/index.html");
    $html = str_replace('</head>', SITE_ICONS . "\n</head>", $html);
    // Put the styles in the page. As files, they would arrive among all the scripts and hold up the first picture.
    $html = preg_replace_callback('~<link rel="stylesheet" href="([^"]+)">~',
        fn($link) => "<style>\n" . file_get_contents(dirname(__DIR__) . sitePath($link[1], "/$page/")) . '</style>', $html);

    $names = [];
    $html = preg_replace_callback('~ *<script type="importmap">(.*?)</script>\n~s', function ($map) use (&$names) {
        $names = json_decode($map[1], true, flags: JSON_THROW_ON_ERROR)['imports'];
        return '';
    }, $html);

    return preg_replace_callback('~( *)<script type="module" src="([^"]+)"></script>~', function ($script) use ($page, $names) {
        [, $indent, $main] = $script;
        $main = sitePath($main, "/$page/");
        $scripts = pageScripts($main, $names);
        $marked = [];
        foreach ($scripts as $path => $start) {
            $marked[$path] = assetUrl($path);
        }
        $imports = array_map(fn($path) => $marked[$path], $names) + $marked;
        $lines = ['<script type="importmap">' . json_encode(['imports' => $imports], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . '</script>'];
        foreach (array_keys(array_filter($scripts)) as $path) {
            $lines[] = "<link rel=\"modulepreload\" href=\"$marked[$path]\">";
        }
        $lines[] = "<script type=\"module\" src=\"$marked[$main]\"></script>";
        return $indent . implode("\n$indent", $lines);
    }, $html);
}

// The files that an interactive page starts with, for another page to fetch in advance
function fetchAhead(string $page): string
{
    preg_match_all('~<link rel="(?:modulepreload|preload)"[^>]*>~', interactivePage($page), $links);
    return preg_replace('~rel="\w+"~', 'rel="prefetch"', implode('', $links[0]));
}

// Chrome and Edge fetch a page of this site when the pointer rests on its link
const FETCH_ON_HOVER = '<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/*.*"}}]},"eagerness":"moderate"}]}</script>';

// Show the copy of a large photograph that fits the screen, from img/screen, and open the full scan with a click
function screenCopies(string $html): string
{
    return preg_replace_callback('~<img ([^>]*)src="(/(?:img/(?:photos|maps)|eureka/archive)/([\w-]+)\.(?:jpg|png))"([^>]*)>~', function ($match) {
        [$image, $before, $scan, $name, $after] = $match;
        $copy = "/img/screen/$name.webp";
        return is_file(dirname(__DIR__) . $copy) ? "<a href=\"$scan\"><img {$before}src=\"$copy\"$after></a>" : $image;
    }, $html);
}
