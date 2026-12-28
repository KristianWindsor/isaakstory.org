<?php
// Lists every public page. The router passes its own lists, so that a page it serves needs no entry here.
require_once __DIR__ . '/history.php';

function serveSitemap(array $interactive, array $chapters, array $galleries): void
{
    $pages = [
        '/',
        ...array_map(fn($folder) => "/$folder/", $interactive),
        '/history/',
        ...array_map(fn($slug) => "/history/$slug", array_keys(historyArticles())),
        '/novel/',
        ...array_map(fn($chapter) => "/novel/$chapter", $chapters),
        ...array_map(fn($gallery) => "/$gallery", $galleries),
    ];
    header('Content-Type: application/xml; charset=UTF-8');
    echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
    foreach ($pages as $path) {
        echo "    <url><loc>https://isaakstory.org$path</loc></url>\n";
    }
    echo "</urlset>\n";
}
