<?php
// Every public page, found the way the router finds them, so that a new page needs no entry here
require_once __DIR__ . '/history.php';

function sitePages(array $chapters): array
{
    $site = dirname(__DIR__);
    return [
        '/',
        ...array_map(fn($file) => '/' . basename(dirname($file)) . '/', glob("$site/*/index.html")),
        '/history/',
        ...array_map(fn($slug) => "/history/$slug", array_keys(historyArticles())),
        '/novel/',
        ...array_map(fn($chapter) => "/novel/$chapter", $chapters),
        ...array_map(fn($file) => '/' . basename($file, '.md'), glob("$site/img/*.md")),
    ];
}

function serveSitemap(array $chapters): void
{
    header('Content-Type: application/xml; charset=UTF-8');
    echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
    foreach (sitePages($chapters) as $path) {
        echo "    <url><loc>https://isaakstory.org$path</loc></url>\n";
    }
    echo "</urlset>\n";
}
