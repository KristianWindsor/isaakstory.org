<?php
// Chapters that have been renamed or removed. Each old name leads straight to the current one, or to null for 410 Gone.
// Chapter numbers change whenever one is inserted, so the router looks only at the words after them.
return [
    'the-alde-kerke' => null, // Soest in 1760, removed with the rest of the Soest origins
    'what-the-summer-took' => null,

    // Chapter One was rewritten as The Road East, which then became chapters 1 to 3. The first has its opening scenes.
    'the-warsaw-colonists' => 'the-year-of-the-locust',
    'the-road-east' => 'the-year-of-the-locust',

    'bessarabien' => 'the-tsars-manifesto',
    'the-steppe' => 'kolonne',
    'black-earth' => 'give-us-this-day',
    'the-contract' => 'it-has-been-decided',

    // The site's first links, such as /?chapter=chapter6, had only the numbers of the time
    'chapter1' => null,
    'chapter2' => 'the-year-of-the-locust',
    'chapter3' => 'kolonne',
    'chapter4' => 'give-us-this-day',
    'chapter5' => 'it-has-been-decided',
    'chapter6' => 'the-crossing',
    'chapter7' => 'wide-open-spaces',
    'chapter8' => 'the-quiet-son',
    'chapter9' => 'in-this-place-we-do-not-want-to-die',
    'chapter10' => 'the-hardware-store',
    'chapter11' => 'the-golden-wedding',
    'chapter12' => 'the-beloved-journeys',
    'chapter13' => 'the-corporal',
    'chapter14' => 'the-childrens-hour',
    'chapter15' => 'tante-frieda',
    'chapter16' => 'apparel-art',
];
