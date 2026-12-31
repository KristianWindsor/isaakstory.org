<?php
// Check that browsers can keep the site's files, and that each interactive page lists what it needs, on a running
// copy of the site: php scripts/check-loading.php http://localhost:8000
chdir(dirname(__DIR__));
$server = rtrim($argv[1] ?? 'http://localhost:8000', '/');

// Status, headers and body
function get(string $path, string $header = 'Accept: */*'): array
{
    global $server;
    $context = stream_context_create(['http' => ['follow_location' => 0, 'ignore_errors' => true, 'header' => $header]]);
    $response = fopen($server . $path, 'r', false, $context);
    $headers = implode("\n", stream_get_meta_data($response)['wrapper_data']);
    return [(int) substr($headers, 9, 3), $headers, stream_get_contents($response)];
}

function check(bool $ok, string $problem): void
{
    if (!$ok) {
        echo "FAIL: $problem\n";
        exit(1);
    }
}

// A marked address is kept for good, so it must never lead to other contents
function checkMarked(string $address): void
{
    static $checked = [];
    if (isset($checked[$address])) {
        return;
    }
    $checked[$address] = true;
    [$status, $headers, $body] = get($address);
    check($status === 200 && $body === file_get_contents('website' . strtok($address, '?')), "$address doesn't open its file");
    check(str_contains($headers, 'immutable'), "$address isn't kept by browsers");
}

foreach (['/style.css' => true, '/eureka/js/main.js' => true, '/home/eureka.webp' => false] as $path => $text) {
    [, $headers] = get($path);
    check(str_contains($headers, 'Cache-Control: no-cache') && preg_match('~^ETag: (\S+)~m', $headers, $tag), "browsers can't ask whether $path has changed");
    [$status, , $body] = get($path, "If-None-Match: $tag[1]");
    check($status === 304 && $body === '', "$path is sent again although it hasn't changed");
    check(get($path, 'If-None-Match: W/"0"')[0] === 200, "$path isn't sent after a change");
    check(!str_contains(get("$path?v=0")[1], 'immutable'), "an outdated address of $path is kept for good");
    check(str_contains(get($path, 'Accept-Encoding: gzip')[1], 'Content-Encoding: gzip') === $text, "$path has the wrong compression");
}

// The main pages, encyclopedia and interactive pages each have their own HTML head.
function checkIcons(string $page, string $html): void
{
    $head = strstr($html, '</head>', true);
    $links = [
        '/favicon.ico' => 'icon',
        '/favicon-96x96.png' => 'icon',
        '/favicon.svg' => 'icon',
        '/apple-touch-icon.png' => 'apple-touch-icon',
        '/site.webmanifest' => 'manifest',
    ];
    foreach ($links as $path => $rel) {
        check($head && str_contains($head, "<link rel=\"$rel\" href=\"$path\""), "$page doesn't link to $path");
    }
}

checkIcons('/history/', get('/history/')[2]);
check(str_contains(get('/favicon.ico')[1], 'Content-Type: image/vnd.microsoft.icon'), 'The ICO file has the wrong type');
[, $headers, $body] = get('/site.webmanifest');
check(str_contains($headers, 'Content-Type: application/manifest+json'), 'The site manifest has the wrong type');
$icons = json_decode($body, true, flags: JSON_THROW_ON_ERROR)['icons'];
check(in_array('maskable', array_column($icons, 'purpose'), true), 'The manifest has no maskable icon');
foreach ($icons as $icon) {
    $path = $icon['src'];
    [$status, $headers, $image] = get($path);
    check($status === 200 && str_contains($headers, 'Content-Type: image/png'), "$path isn't served as a PNG");
    [$width, $height] = getimagesizefromstring($image);
    check("{$width}x$height" === $icon['sizes'], "$path doesn't match its size in the manifest");
}

foreach (glob('website/*/index.html') as $file) {
    $page = '/' . basename(dirname($file)) . '/';
    [, , $html] = get($page);
    checkIcons($page, $html);
    $source = file_get_contents($file);
    check(strstr($html, '<body') === strstr($source, '<body'), "$page doesn't show $file");

    preg_match_all('~<link rel="stylesheet" href="([^"]+\.css)">~', $source, $styles);
    foreach ($styles[1] as $style) {
        $path = preg_replace('~^\./~', $page, $style);
        check(str_contains($html, file_get_contents("website$path")), "$page lacks the styles in $style");
    }

    // A page with no scripts, such as About, has no modules to preload.
    if (!str_contains($source, '<script')) {
        check(!is_dir(dirname($file) . '/js'), "$page has scripts but no script tag");
        continue;
    }

    // The import map must come first: older browsers ignore one that follows a script or a modulepreload
    check(preg_match('~^(.*?)<script type="importmap">(.*?)</script>(.*)$~s', $html, $parts) === 1, "$page has no import map");
    check(!str_contains($parts[1], 'module') && !str_contains($parts[3], 'importmap'), "the import map of $page isn't first");
    $imports = json_decode($parts[2], true)['imports'];
    array_map(checkMarked(...), $imports);
    preg_match_all('~<link rel="modulepreload" href="([^"]+)">~', $html, $preloads);
    preg_match('~<script type="module" src="([^"]+)">~', $html, $main);
    check(in_array($main[1], $preloads[1], true) && !array_diff($preloads[1], $imports), "$page preloads scripts under other addresses than it imports");

    // Everything in the page's folder of scripts is there, apart from what its worker loads for itself
    $scripts = glob("website{$page}js/{*,*/*}.js", GLOB_BRACE);
    foreach ($scripts as $script) {
        $path = substr($script, strlen('website'));
        check(isset($imports[$path]) || $path === '/globe/js/water-worker.js', "the import map of $page lacks $path");
    }

    preg_match_all('~<link rel="preload"[^>]* href="([^"]+)"|<link rel="preload" href="([^"]+)"~', $html, $data, PREG_SET_ORDER);
    foreach ($data as $match) {
        $path = preg_replace('~^\./~', $page, $match[1] ?: $match[2]);
        check(get($path)[0] === 200, "$page preloads $path, which isn't there");
    }
    echo "$page starts with ", count($preloads[1]), ' scripts and ', count($data), " other files\n";
}

// What the homepage fetches in advance has to be what the 3D town asks for
[, , $home] = get('/');
checkIcons('/', $home);
preg_match_all('~<link rel="prefetch" href="([^"]+)"~', $home, $ahead);
[, , $town] = get('/eureka/');
preg_match_all('~<link rel="(?:modulepreload|preload)" href="([^"]+)"~', $town, $needed);
check($needed[1] && !array_diff($needed[1], $ahead[1]), "the homepage doesn't fetch everything that /eureka/ starts with");
foreach ($ahead[1] as $address) {
    check(get($address)[0] === 200, "the homepage fetches $address, which isn't there");
}
echo 'The homepage fetches ', count($ahead[1]), " files ahead for /eureka/\n";
