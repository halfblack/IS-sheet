<?php
header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
$id = isset($data['id']) && is_string($data['id']) ? preg_replace('/[^a-zA-Z0-9_\-]/', '', trim($data['id'])) : '';

if ($id === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid id']);
    exit;
}

$file = __DIR__ . '/Items/items.json';
if (!file_exists($file)) {
    http_response_code(404);
    echo json_encode(['error' => 'Item not found']);
    exit;
}

$fp = fopen($file, 'c+');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to open items store']);
    exit;
}
flock($fp, LOCK_EX);

$items = json_decode(stream_get_contents($fp), true);
if (!is_array($items)) {
    $items = [];
}

// Keep everything except the item being deleted
$newItems = array_values(array_filter($items, function ($it) use ($id) {
    return !isset($it['id']) || $it['id'] !== $id;
}));

// Nothing removed = unknown id
if (count($newItems) === count($items)) {
    flock($fp, LOCK_UN);
    fclose($fp);
    http_response_code(404);
    echo json_encode(['error' => 'Item not found']);
    exit;
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode($newItems, JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true, 'id' => $id]);
