<?php
header('Content-Type: application/json');

$dir = __DIR__ . '/Characters';

if (!is_dir($dir)) {
    echo json_encode(['characters' => []]);
    exit;
}

$files = glob($dir . '/*.json');
$names = [];
foreach ($files as $file) {
    $names[] = basename($file, '.json');
}

sort($names);
echo json_encode(['characters' => $names]);
