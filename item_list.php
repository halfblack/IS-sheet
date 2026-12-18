<?php
header('Content-Type: application/json');

// Returns every inventory item. Same shape/locking as asset_list.php.
$file = __DIR__ . '/Items/items.json';

if (!file_exists($file)) {
    echo json_encode(['items' => []]);
    exit;
}

$fp = fopen($file, 'r');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to read items']);
    exit;
}

// Shared lock: many readers allowed, but not while a save is mid-write
flock($fp, LOCK_SH);
$contents = stream_get_contents($fp);
flock($fp, LOCK_UN);
fclose($fp);

$items = json_decode($contents, true);
if (!is_array($items)) {
    $items = [];
}

echo json_encode(['items' => array_values($items)]);
