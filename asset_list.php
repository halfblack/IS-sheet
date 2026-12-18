<?php
header('Content-Type: application/json');

$file = __DIR__ . '/Assets/assets.json';

if (!file_exists($file)) {
    echo json_encode(['assets' => []]);
    exit;
}

$fp = fopen($file, 'r');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to read assets']);
    exit;
}

flock($fp, LOCK_SH);
$contents = stream_get_contents($fp);
flock($fp, LOCK_UN);
fclose($fp);

$assets = json_decode($contents, true);
if (!is_array($assets)) {
    $assets = [];
}

echo json_encode(['assets' => array_values($assets)]);
