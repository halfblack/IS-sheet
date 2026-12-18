<?php
header('Content-Type: application/json');

$name = preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($_GET['name'] ?? ''));
$name = substr($name, 0, 64);

if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid name']);
    exit;
}

$dir = __DIR__ . '/Characters/Autosaves/' . $name;

if (!is_dir($dir)) {
    echo json_encode(['autosaves' => []]);
    exit;
}

$files = glob($dir . '/*.json');
sort($files); // chronological, since filenames are timestamps
$files = array_reverse($files); // newest first

$autosaves = [];
foreach ($files as $file) {
    $autosaves[] = [
        'file' => basename($file),
        'timestamp' => basename($file, '.json')
    ];
}

echo json_encode(['autosaves' => $autosaves]);
