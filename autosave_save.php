<?php
header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
if (!$data || empty($data['name']) || !isset($data['state'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing name or state']);
    exit;
}

// Same sanitization rules as save.php: letters, numbers, spaces, hyphens, underscores
$name = preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($data['name']));
$name = substr($name, 0, 64);

if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid character name']);
    exit;
}

$dir = __DIR__ . '/Characters/Autosaves/' . $name;
if (!is_dir($dir)) {
    mkdir($dir, 0755, true);
}

// Server-generated, filesystem-safe, lexicographically-sortable timestamp
$timestamp = gmdate('Y-m-d\TH-i-s\Z');
$filename = $dir . '/' . $timestamp . '.json';

// Guard against the rare case of two autosaves landing in the same second
$suffix = 0;
while (file_exists($filename)) {
    $suffix++;
    $filename = $dir . '/' . $timestamp . '-' . $suffix . '.json';
}

$written = file_put_contents($filename, json_encode($data['state'], JSON_PRETTY_PRINT));
if ($written === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to write autosave']);
    exit;
}

// Keep only the 10 most recent autosaves for this character
$files = glob($dir . '/*.json');
sort($files); // timestamp filenames sort chronologically
while (count($files) > 10) {
    $oldest = array_shift($files);
    @unlink($oldest);
}

echo json_encode(['ok' => true, 'name' => $name, 'timestamp' => basename($filename, '.json')]);
