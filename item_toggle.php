<?php
header('Content-Type: application/json');

// Enables/disables one item's effects for one character, without
// unassigning it. Stored on the item as "disabledFor": [character names].
$data = json_decode(file_get_contents('php://input'), true);

$id = isset($data['id']) && is_string($data['id'])
    ? preg_replace('/[^a-zA-Z0-9_\-]/', '', trim($data['id']))
    : '';
$character = isset($data['character']) && is_string($data['character'])
    ? substr(preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($data['character'])), 0, 64)
    : '';
$enabled = !empty($data['enabled']);

if ($id === '' || $character === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing id or character']);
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

$found = false;
foreach ($items as $i => $item) {
    if (!isset($item['id']) || $item['id'] !== $id) continue;
    $found = true;

    $disabledFor = isset($item['disabledFor']) && is_array($item['disabledFor']) ? $item['disabledFor'] : [];
    $disabledFor = array_values(array_filter($disabledFor, function ($n) use ($character) {
        return $n !== $character;
    }));
    if (!$enabled) {
        $disabledFor[] = $character;
    }
    $items[$i]['disabledFor'] = $disabledFor;
    break;
}

if (!$found) {
    flock($fp, LOCK_UN);
    fclose($fp);
    http_response_code(404);
    echo json_encode(['error' => 'Item not found']);
    exit;
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode(array_values($items), JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true, 'id' => $id, 'enabled' => $enabled]);
