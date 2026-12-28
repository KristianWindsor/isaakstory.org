<?php
// Chapters that have been renamed or removed. Each old name leads straight to the current one, or to null for 410 Gone.
// Chapter numbers change whenever one is inserted, so the router looks only at the words after them.
return [
    'the-alde-kerke' => null, // Soest in 1760, removed with the rest of the Soest origins
    'what-the-summer-took' => null,

    // Chapter One was rewritten as The Road East, which then became chapters 1 to 3. The first has its opening scenes
    'the-warsaw-colonists' => 'the-year-of-the-locust',
    'the-road-east' => 'the-year-of-the-locust',

    'bessarabien' => 'the-tsars-manifesto',
    'the-steppe' => 'kolonne',
    'black-earth' => 'give-us-this-day',

    // Most of The Contract was about the lease of 1873. Its first scene, Karl's death, moved to The Same Stars
    'the-contract' => 'it-has-been-decided',

    // The site's first links had only the numbers of the time
    '?chapter=chapter1' => null,
    '?chapter=chapter2' => 'the-year-of-the-locust',
    '?chapter=chapter3' => 'kolonne',
    '?chapter=chapter4' => 'give-us-this-day',
    '?chapter=chapter5' => 'it-has-been-decided',
    '?chapter=chapter6' => 'the-crossing',
    '?chapter=chapter7' => 'wide-open-spaces',
    '?chapter=chapter8' => 'the-quiet-son',
    '?chapter=chapter9' => 'in-this-place-we-do-not-want-to-die',
    '?chapter=chapter10' => 'the-hardware-store',
    '?chapter=chapter11' => 'the-golden-wedding',
    '?chapter=chapter12' => 'the-beloved-journeys',
    '?chapter=chapter13' => 'the-corporal',
    '?chapter=chapter14' => 'the-childrens-hour',
    '?chapter=chapter15' => 'tante-frieda',
    '?chapter=chapter16' => 'apparel-art',
];
