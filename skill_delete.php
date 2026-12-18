<?php
header('Content-Type: application/json');

$data = json_decode(file_get_contents('php://input'), true);
$id = isset($data['id']) && is_string($data['id']) ? preg_replace('/[^a-zA-Z0-9_\-]/', '', trim($data['id'])) : '';

if ($id === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Missing or invalid id']);
    exit;
}

$file = __DIR__ . '/Skills/skills.json';
if (!file_exists($file)) {
    http_response_code(404);
    echo json_encode(['error' => 'Skill not found']);
    exit;
}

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

$newSkills = array_values(array_filter($skills, function ($s) use ($id) {
    return !isset($s['id']) || $s['id'] !== $id;
}));

if (count($newSkills) === count($skills)) {
    flock($fp, LOCK_UN);
    fclose($fp);
    http_response_code(404);
    echo json_encode(['error' => 'Skill not found']);
    exit;
}

ftruncate($fp, 0);
rewind($fp);
fwrite($fp, json_encode($newSkills, JSON_PRETTY_PRINT));
fflush($fp);
flock($fp, LOCK_UN);
fclose($fp);

echo json_encode(['ok' => true, 'id' => $id]);
