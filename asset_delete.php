<?php
header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
$id = isset($data['id']) ? preg_replace('/[^a-zA-Z0-9_\-]/', '', trim($data['id'])) : '';

if ($id === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid id']);
    exit;
}

$file = __DIR__ . '/Assets/assets.json';
if (!file_exists($file)) {
    http_response_code(404);
    echo json_encode(['error' => 'Asset not found']);
    exit;
}

$fp = fopen($file, 'c+');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to open assets store']);
    exit;
}
flock($fp, LOCK_EX);

$contents = stream_get_contents($fp);
$assets = json_decode($contents, true);
if (!is_array($assets)) {
    $assets = [];
}

$newAssets = array_values(array_filter($assets, function ($a) use ($id) {
    return !isset($a['id']) || $a['id'] !== $id;
}));

if (count($newAssets) === count($assets)) {
    flock($fp, LOCK_UN);
    fclose($fp);
    http_response_code(404);
    echo json_encode(['error' => 'Asset not found']);
    exit;
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode($newAssets, JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true, 'id' => $id]);
