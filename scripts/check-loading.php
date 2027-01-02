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

foreach (['/style.css' => true, '/eureka/js/main.js' => true, '/home/eureka.webp' => false, '/home/fonts/fraunces.woff2' => false] as $path => $text) {
    [, $headers] = get($path);
    check(str_contains($headers, 'Cache-Control: no-cache') && preg_match('~^ETag: (\S+)~m', $headers, $tag), "browsers can't ask whether $path has changed");
    [$status, , $body] = get($path, "If-None-Match: $tag[1]");
    check($status === 304 && $body === '', "$path is sent again although it hasn't changed");
    check(get($path, 'If-None-Match: W/"0"')[0] === 200, "$path isn't sent after a change");
    check(!str_contains(get("$path?v=0")[1], 'immutable'), "an outdated address of $path is kept for good");
    check(str_contains(get($path, 'Accept-Encoding: gzip')[1], 'Content-Encoding: gzip') === $text, "$path has the wrong compression");
}

// A browser goes on with a picture that was cut off only if its mark is exact and the server sends just the rest
$picture = '/home/eureka.webp';
$contents = file_get_contents("website$picture");
check(preg_match('~^ETag: ("\w+")~m', get($picture)[1], $tag) === 1, "$picture has no exact mark of its contents");
[$status, $headers, $body] = get($picture, "Range: bytes=1000-\r\nIf-Range: $tag[1]");
check($status === 206 && $body === substr($contents, 1000), "$picture can't be resumed");
check(str_contains($headers, 'Content-Range: bytes 1000-' . strlen($contents) - 1 . '/' . strlen($contents)), "the rest of $picture has the wrong range");
check(get($picture, "Range: bytes=1000-\r\nIf-Range: \"0\"")[2] === $contents, "$picture is resumed although it has changed");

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

    // Everything in the page's folder of scripts is there, apart from its workers, which a script starts by
    // their own address
    $scripts = glob("website{$page}js/{*,*/*}.js", GLOB_BRACE);
    foreach ($scripts as $script) {
        $path = substr($script, strlen('website'));
        check(isset($imports[$path]) || str_ends_with($path, '-worker.js'), "the import map of $page lacks $path");
    }

    // The data and pictures that the page lists, for itself and for the homepage to fetch ahead
    preg_match_all('~<link rel="(preload|prefetch)"[^>]* href="([^"]+)"~', $html, $files, PREG_SET_ORDER);
    foreach ($files as [, , $address]) {
        checkMarked($address);
        check(($imports[strtok($address, '?')] ?? '') === $address, "the import map of $page lacks $address");
    }
    $later = strstr(strstr($html, '<template>') ?: '', '</template>', true);
    check(substr_count($later, 'rel="prefetch"') === substr_count($html, 'rel="prefetch"'), "$page has a prefetch link outside its template");

    // Its scripts have to look up the marked address of whatever is in the same folders, or a browser downloads it twice
    $folders = array_map(fn($file) => dirname($file[2]) . '/', $files);
    foreach ($scripts as $script) {
        $code = file_get_contents($script);
        preg_match_all('~(?:\bfetch\(|\.load\(|\.src ?= ?)(?:new URL\()?(?:\w+ \? )?[\'"`](?:\.\.?/)*([^\'"`]*/)~', $code, $plain);
        foreach ($plain[1] as $folder) {
            check(!in_array($folder[0] === '/' ? $folder : $page . $folder, $folders, true), "$script fetches something from $folder without import.meta.resolve");
        }
        check(!preg_match('~\bfetch\(\w+\)~', $code) || str_contains($code, 'import.meta.resolve('), "$script fetches something without import.meta.resolve");
    }
    $kinds = array_count_values(array_column($files, 1));
    echo "$page starts with ", count($preloads[1]), ' scripts and ', $kinds['preload'] ?? 0, ' other files, and lists ', $kinds['prefetch'] ?? 0, " for later\n";
}

[, , $home] = get('/');
checkIcons('/', $home);

// The browser must be able to reuse the preloads for the title when it reads the font faces.
preg_match_all('~<link rel="preload" href="([^"]+)" as="font" type="font/woff2" crossorigin>~', $home, $preloads);
$fonts = array_map(fn($url) => basename(strtok($url, '?')), $preloads[1]);
sort($fonts);
check($fonts === ['fraunces-bold.woff2', 'fraunces-italic.woff2'], 'Preload just the two title fonts');
foreach ($preloads[1] as $font) {
    check(str_contains($home, "src: url($font)"), "$font won't be reused by the title");
}
preg_match_all('~url\((/[^)]+)\)~', $home, $assets);
foreach ($assets[1] as $address) {
    checkMarked($address);
    if (str_contains($address, '.woff2')) {
        check(str_contains(get($address)[1], 'Content-Type: font/woff2'), "$address has the wrong font type");
    }
}
foreach (['crossing-small.webp' => 960, 'crossing.webp' => 2100] as $file => $width) {
    check(preg_match('~src(?:set)?="(/home/' . preg_quote($file, '~') . '[^"]*)"~', $home, $match) === 1, "Missing $file");
    checkMarked($match[1]);
    [$w, $h] = getimagesize("website/home/$file");
    check($w === $width && $h * 3 === $w, "Unexpected header dimensions for $file");
}

// The moving pictures: each file in website/home/previews is named by the page, marked and sent as it is
preg_match_all('~(?:data-[a-z]+="|import\(\')(/home/previews[^"\']*)~', $home, $previews);
$named = array_unique(array_map(fn($address) => strtok($address, '?'), $previews[1]));
sort($named);
$files = array_map(fn($path) => substr($path, strlen('website')), glob('website/home/previews/*'));
$files[] = '/home/previews.js';
sort($files);
check($named === $files, 'The homepage and website/home/previews should name the same previews: ' . implode(', ', array_diff($files, $named) ?: array_diff($named, $files)));
foreach (array_unique($previews[1]) as $address) {
    checkMarked($address);
    $type = ['webp' => 'image/webp', 'mp4' => 'video/mp4', 'js' => 'text/javascript'][pathinfo(strtok($address, '?'), PATHINFO_EXTENSION)];
    [, $headers] = get($address, 'Accept-Encoding: gzip');
    check(str_contains($headers, "Content-Type: $type") && (str_contains($headers, 'Content-Encoding: gzip') === ($type === 'text/javascript')), "$address is sent as the wrong kind of file");
}
foreach (['eureka', 'globe', 'dakota', 'family-tree', 'borders'] as $still) {
    check(getimagesize("website/home/$still.webp")[0] === 960 && getimagesize("website/home/$still.webp")[1] === 720, "$still.webp should be 960 × 720, the size of its preview");
}

// The homepage fetches ahead whatever the pages behind its entries list
preg_match_all('~<h2><a href="(/[^"]+)">~', $home, $entries);
check(count($entries[1]) === substr_count($home, 'class="entry"'), "an entry of the homepage has no link to fetch ahead");
foreach ($entries[1] as $page) {
    check(get($page)[0] === 200, "the homepage leads to $page, which isn't there");
}
