<?php
header('Content-Type: application/json');

$allowedTypes = ['Spell', 'Incantation', 'Ephemera', 'Kindled', 'Secret', 'Order', 'Forte'];
$allowedColors = ['Silver', 'Green', 'Blue', 'Indigo', 'Grey', 'Pale', 'Red', 'Gold', 'Invisible', 'N/A'];

$data = json_decode(file_get_contents('php://input'), true);
if (!$data || empty($data['name']) || empty($data['type'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing name or type']);
    exit;
}

// Name: freetext, sanitized
$name = trim(strip_tags($data['name']));
$name = substr($name, 0, 100);
if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid name']);
    exit;
}

// Type: must be one of the predetermined options
$type = trim($data['type']);
if (!in_array($type, $allowedTypes, true)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid type']);
    exit;
}

// Color: must be one of the predetermined options; defaults to N/A when omitted
$color = isset($data['color']) ? trim($data['color']) : 'N/A';
if ($color === '') $color = 'N/A';
if (!in_array($color, $allowedColors, true)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid color']);
    exit;
}

// Level: integer, clamped to a sane range
$level = isset($data['level']) ? intval($data['level']) : 0;
if ($level < 0) $level = 0;
if ($level > 999) $level = 999;

// No Cost: whether this asset's level carries no upkeep cost
$noCost = !empty($data['noCost']);

// Description: freetext
$description = isset($data['description']) ? trim(strip_tags($data['description'])) : '';
$description = substr($description, 0, 4000);

// Characters: ties this asset to zero or more saved characters. Same
// charset rules as character names in save.php/load.php. Empty array =
// unassigned.
$rawCharacters = isset($data['characters']) && is_array($data['characters']) ? $data['characters'] : [];
$characters = [];
foreach ($rawCharacters as $c) {
    if (!is_string($c)) continue;
    $clean = preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($c));
    $clean = substr($clean, 0, 64);
    if ($clean !== '' && !in_array($clean, $characters, true)) {
        $characters[] = $clean;
    }
}

// Existing id (for edits) — alphanumeric/underscore/hyphen only
$id = isset($data['id']) ? preg_replace('/[^a-zA-Z0-9_\-]/', '', trim($data['id'])) : '';

$dir = __DIR__ . '/Assets';
if (!is_dir($dir)) {
    mkdir($dir, 0755, true);
}
$file = $dir . '/assets.json';

// Open (creating the file if needed) and hold an exclusive lock for the
// whole read-modify-write cycle so concurrent saves can't clobber each other.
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

$asset = [
    'id' => $id !== '' ? $id : 'asset_' . bin2hex(random_bytes(8)),
    'name' => $name,
    'type' => $type,
    'color' => $color,
    'level' => $level,
    'noCost' => $noCost,
    'description' => $description,
    'characters' => $characters
];

$found = false;
foreach ($assets as $i => $existing) {
    if (isset($existing['id']) && $existing['id'] === $asset['id']) {
        $assets[$i] = $asset;
        $found = true;
        break;
    }
}
if (!$found) {
    $assets[] = $asset;
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode(array_values($assets), JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true, 'asset' => $asset]);
