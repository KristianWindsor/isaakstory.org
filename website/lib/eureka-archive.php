<?php
// Only these named plates may be served from the research collection.
function eurekaPlate(string $name): ?string {
    $dir = __DIR__ . '/../../research/sources/dakota/img/';
    if (preg_match('/^(1893|1898|1904|1913|1921)-sheet-[1-6]\.jpg$/D', $name)) {
        $dir .= 'eureka-sanborn-fire-insurance-maps-1893-1921/';
    } elseif ($name === '2025-sheet-1.jpg') {
        $dir .= 'eureka-aerial-photograph-2025/';
    } elseif ($name === 'zion-lutheran-cemetery-aerial-2022.jpg') {
        $dir = __DIR__ . '/../../research/dossiers/places/img/';
    } elseif (in_array($name, ['p393-farmers-unloading-wheat.jpg', 'p393-street-scene-in-the-fall.jpg', 'p425-grain-warehouses.jpg'], true)) {
        $dir .= 'eureka-south-dakota-northwestern-miller-1900/';
    } elseif (in_array($name, ['p26-hardware-interior.jpg', 'p30-wireless-room.jpg', 'p31-main-street.jpg',
        'p33-lutheran-college.jpg', 'p35-variety-store.jpg'], true)) {
        $dir .= 'eureka-views/';
    } elseif (in_array($name, [
        'p011-edward-isaak.jpg', 'p011-richard-henry-isaak.jpg', 'p011-theodore-isaak.jpg',
        'p012-golden-jubilee-organization.jpg', 'p016-fred-schamber.jpg', 'p022-main-street-west.jpg',
        'p030-august-schumacher.jpg', 'p034-straub-store.jpg', 'p071-knickerbocker-hotel.jpg',
        'p097-johann-harr.jpg', 'p113-bank-of-eureka.jpg', 'p113-roller-mill.jpg',
        'p129-john-keim.jpg', 'p143-jacob-keim.jpg', 'p157-fred-netzer.jpg',
        'p193-first-lutheran.jpg', 'p195-pioneer-zion.jpg', 'p197-lutheran-ladies-aid.jpg',
        'p199-reformed-church.jpg', 'p200-baptist-church.jpg', 'p203-congregational-church.jpg',
        'p204-catholic-church.jpg', 'p208-hospital-auxiliary.jpg', 'p210-american-legion-auxiliary.jpg',
        'p245-eureka-lake.jpg',
    ], true)) {
        $dir .= 'eureka-1887-1937/';
    } else {
        return null;
    }
    return is_file($dir . $name) ? $dir . $name : null;
}
