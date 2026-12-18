<?php
header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
if (!$data || empty($data['name']) || !isset($data['state'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing name or state']);
    exit;
}

// Sanitize the character name: allow letters, numbers, spaces, hyphens, underscores
$name = preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($data['name']));
$name = substr($name, 0, 64); // max 64 chars

if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid character name']);
    exit;
}

$dir = __DIR__ . '/Characters';
if (!is_dir($dir)) {
    mkdir($dir, 0755, true);
}

$filename = $dir . '/' . $name . '.json';
$written = file_put_contents($filename, json_encode($data['state'], JSON_PRETTY_PRINT));

if ($written === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to write file']);
    exit;
}

echo json_encode(['ok' => true, 'name' => $name]);
