<?php
header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
$name = preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($data['name'] ?? ''));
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

if (!unlink($filename)) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to delete file']);
    exit;
}

echo json_encode(['ok' => true, 'name' => $name]);
