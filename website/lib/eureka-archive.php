<?php
// Only these named plates may be served from the research collection.
function eurekaPlate(string $name): ?string {
    $dir = __DIR__ . '/../../research/sources/dakota/img/';
    if (preg_match('/^(1893|1898|1904|1913|1921)-sheet-[1-6]\.jpg$/D', $name)) {
        $dir .= 'eureka-sanborn-fire-insurance-maps-1893-1921/';
    } elseif (in_array($name, ['p393-farmers-unloading-wheat.jpg', 'p393-street-scene-in-the-fall.jpg', 'p425-grain-warehouses.jpg'], true)) {
        $dir .= 'eureka-south-dakota-northwestern-miller-1900/';
    } elseif (in_array($name, ['p26-hardware-interior.jpg', 'p30-wireless-room.jpg', 'p31-main-street.jpg',
        'p33-lutheran-college.jpg', 'p35-variety-store.jpg'], true)) {
        $dir .= 'eureka-views/';
    } else {
        return null;
    }
    return is_file($dir . $name) ? $dir . $name : null;
}
