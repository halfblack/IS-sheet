<?php
header('Content-Type: application/json');

$name = preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($_GET['name'] ?? ''));
$name = substr($name, 0, 64);

if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid name']);
    exit;
}

// Only accept filenames matching exactly what autosave_save.php generates,
// to prevent path traversal via a crafted "file" parameter.
$file = basename(trim($_GET['file'] ?? ''));
if (!preg_match('/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}Z(-[0-9]+)?\.json$/', $file)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid autosave file']);
    exit;
}

$filename = __DIR__ . '/Characters/Autosaves/' . $name . '/' . $file;

if (!file_exists($filename)) {
    http_response_code(404);
    echo json_encode(['error' => 'Autosave not found']);
    exit;
}

$contents = file_get_contents($filename);
if ($contents === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to read autosave']);
    exit;
}

// Return the state directly, same shape as load.php
echo $contents;
