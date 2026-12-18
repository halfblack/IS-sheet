<?php
header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
if (!is_array($data) || empty($data['name']) || !is_string($data['name'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Missing name']);
    exit;
}

// Name: freetext, sanitized
$name = substr(trim(strip_tags($data['name'])), 0, 100);
if ($name === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid name']);
    exit;
}

// Type: Mundane (default) or Object of Power
$allowedTypes = ['Mundane', 'Object of Power'];
$type = isset($data['type']) && is_string($data['type']) ? trim($data['type']) : 'Mundane';
if ($type === '') $type = 'Mundane';
if (!in_array($type, $allowedTypes, true)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid type']);
    exit;
}

// Description: freetext
$description = isset($data['description']) && is_string($data['description'])
    ? substr(trim(strip_tags($data['description'])), 0, 4000)
    : '';

// Level: optional whole number. Empty = no level shown. (0 is a real level.)
$level = null;
if (isset($data['level']) && is_numeric($data['level'])) {
    $level = intval($data['level']);
    if ($level < 0) $level = 0;
    if ($level > 999) $level = 999;
}

// Form: optional multi-line freetext, same handling as the description. Empty = not shown.
$form = isset($data['form']) && is_string($data['form'])
    ? substr(trim(strip_tags($data['form'])), 0, 4000)
    : '';

// Depletion: optional multi-line freetext, identical handling to Form. Empty = not shown.
$depletion = isset($data['depletion']) && is_string($data['depletion'])
    ? substr(trim(strip_tags($data['depletion'])), 0, 4000)
    : '';

// Color: same choices as assets. Empty = not shown.
$allowedColors = ['Silver', 'Green', 'Blue', 'Indigo', 'Grey', 'Pale', 'Red', 'Gold', 'Invisible', 'N/A'];
$color = isset($data['color']) && is_string($data['color']) ? trim($data['color']) : '';
if ($color !== '' && !in_array($color, $allowedColors, true)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid color']);
    exit;
}

// Price (stored under the "cost" key so existing items keep theirs):
// optional freetext (e.g. "3 Gem Orbs"). Empty = not shown.
$cost = isset($data['cost']) && is_string($data['cost'])
    ? substr(trim(strip_tags($data['cost'])), 0, 100)
    : '';

// Kindled: optional tag, only possible on an Object of Power
$kindled = $type === 'Object of Power' && !empty($data['kindled']);

// Characters: ties this item to zero or more saved characters. Same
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

// Effects: always-on, passive Bene/Vex bonuses granted to the owning
// characters. Each entry is { target, pool, amount }. Target must be one
// of the Certes/Qualia subsections, pool is bene or vex, amount is an
// integer 1-99. Anything invalid is dropped. Empty list = no effects.
$allowedTargets = [
    'CERTES/ACCURACY', 'CERTES/PHYSICALITY', 'CERTES/MOVEMENT', 'CERTES/PERCEPTION',
    'QUALIA/INTERACTION', 'QUALIA/INTELLECT', 'QUALIA/SORCERY', 'QUALIA/SORTILEGE'
];
$allowedPools = ['bene', 'vex'];
$rawEffects = isset($data['effects']) && is_array($data['effects']) ? $data['effects'] : [];
$effects = [];
foreach ($rawEffects as $e) {
    if (count($effects) >= 20) break;
    if (!is_array($e) || !isset($e['target'], $e['pool']) || !is_string($e['target']) || !is_string($e['pool'])) continue;
    $target = trim($e['target']);
    $pool = trim($e['pool']);
    if (!in_array($target, $allowedTargets, true) || !in_array($pool, $allowedPools, true)) continue;
    $amount = isset($e['amount']) ? intval($e['amount']) : 0;
    if ($amount < 1) continue;
    if ($amount > 99) $amount = 99;
    $effects[] = ['target' => $target, 'pool' => $pool, 'amount' => $amount];
}

// Existing id (for edits) — alphanumeric/underscore/hyphen only
$id = isset($data['id']) && is_string($data['id'])
    ? preg_replace('/[^a-zA-Z0-9_\-]/', '', trim($data['id']))
    : '';

$dir = __DIR__ . '/Items';
if (!is_dir($dir)) {
    mkdir($dir, 0755, true);
}
$file = $dir . '/items.json';

// Open (creating the file if needed) and hold an exclusive lock for the
// whole read-modify-write cycle so concurrent saves can't clobber each other.
$fp = fopen($file, 'c+');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to open items store']);
    exit;
}
flock($fp, LOCK_EX);

$items = json_decode(stream_get_contents($fp), true);
if (!is_array($items)) {
    $items = [];
}

$item = [
    'id' => $id !== '' ? $id : 'item_' . bin2hex(random_bytes(8)),
    'type' => $type,
    'name' => $name,
    'level' => $level,
    'form' => $form,
    'color' => $color,
    'description' => $description,
    'depletion' => $depletion,
    'cost' => $cost,
    'kindled' => $kindled,
    'characters' => $characters,
    'effects' => $effects
];

// Replace the existing entry when editing, otherwise append.
// Keep per-character toggle state (disabledFor) that item_toggle.php stores.
$found = false;
foreach ($items as $i => $existing) {
    if (isset($existing['id']) && $existing['id'] === $item['id']) {
        if (isset($existing['disabledFor']) && is_array($existing['disabledFor'])) {
            $item['disabledFor'] = $existing['disabledFor'];
        }
        $items[$i] = $item;
        $found = true;
        break;
    }
}
if (!$found) {
    $items[] = $item;
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode(array_values($items), JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true, 'item' => $item]);
