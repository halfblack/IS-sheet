<?php
header('Content-Type: application/json');

$allowedCategories = ['Action', 'Narrative', 'Development'];

$data = json_decode(file_get_contents('php://input'), true);
if (!is_array($data) || empty($data['name']) || empty($data['category'])
    || !is_string($data['name']) || !is_string($data['category'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing name or category']);
    exit;
}

// Name: freetext, sanitized
$name = substr(trim(strip_tags($data['name'])), 0, 100);
if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid name']);
    exit;
}

// Category: must be one of the predetermined options
$category = trim($data['category']);
if (!in_array($category, $allowedCategories, true)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid category']);
    exit;
}

// Description: freetext
$description = isset($data['description']) && is_string($data['description'])
    ? substr(trim(strip_tags($data['description'])), 0, 4000)
    : '';

// Characters: list of { name, level } entries. Each character that has
// this skill gets its own level. Names use the same charset rules as
// save.php/load.php. Empty list = unassigned.
$rawCharacters = isset($data['characters']) && is_array($data['characters']) ? $data['characters'] : [];
$characters = [];
$seen = [];
foreach ($rawCharacters as $c) {
    if (!is_array($c) || !isset($c['name']) || !is_string($c['name'])) continue;
    $clean = substr(preg_replace('/[^a-zA-Z0-9 _\-]/', '', trim($c['name'])), 0, 64);
    if ($clean === '' || isset($seen[$clean])) continue;
    $level = isset($c['level']) ? intval($c['level']) : 0;
    if ($level < 0) $level = 0;
    if ($level > 999) $level = 999;
    $seen[$clean] = true;
    $characters[] = ['name' => $clean, 'level' => $level];
}

// Existing id (for edits) — alphanumeric/underscore/hyphen only
$id = isset($data['id']) && is_string($data['id'])
    ? preg_replace('/[^a-zA-Z0-9_\-]/', '', trim($data['id']))
    : '';

$dir = __DIR__ . '/Skills';
if (!is_dir($dir)) {
    mkdir($dir, 0755, true);
}
$file = $dir . '/skills.json';

// Hold an exclusive lock for the whole read-modify-write cycle.
$fp = fopen($file, 'c+');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to open skills store']);
    exit;
}
flock($fp, LOCK_EX);

$skills = json_decode(stream_get_contents($fp), true);
if (!is_array($skills)) {
    $skills = [];
}

$skill = [
    'id' => $id !== '' ? $id : 'skill_' . bin2hex(random_bytes(8)),
    'name' => $name,
    'category' => $category,
    'description' => $description,
    'characters' => $characters
];

$found = false;
foreach ($skills as $i => $existing) {
    if (isset($existing['id']) && $existing['id'] === $skill['id']) {
        $skills[$i] = $skill;
        $found = true;
        break;
    }
}
if (!$found) {
    $skills[] = $skill;
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode(array_values($skills), JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true, 'skill' => $skill]);
