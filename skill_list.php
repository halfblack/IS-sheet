<?php
header('Content-Type: application/json');

$file = __DIR__ . '/Skills/skills.json';

if (!file_exists($file)) {
    echo json_encode(['skills' => []]);
    exit;
}

$fp = fopen($file, 'r');
if ($fp === false) {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to read skills']);
    exit;
}

flock($fp, LOCK_SH);
$contents = stream_get_contents($fp);
flock($fp, LOCK_UN);
fclose($fp);

$skills = json_decode($contents, true);
if (!is_array($skills)) {
    $skills = [];
}

echo json_encode(['skills' => array_values($skills)]);
