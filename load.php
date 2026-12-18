<?php
header('Content-Type: application/json');

$name = preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($_GET['name'] ?? ''));
$name = substr($name, 0, 64);

if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid name']);
    exit;
}

$filename = __DIR__ . '/Characters/' . $name . '.json';

if (!file_exists($filename)) {
    http_response_code(404);
    echo json_encode(['error' => 'Character not found']);
    exit;
}

$contents = file_get_contents($filename);
if ($contents === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to read file']);
    exit;
}

// Return the state directly (it's already JSON)
echo $contents;
