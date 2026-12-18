<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

require_admin();
$pdo = get_pdo();
$error = '';
$success = '';
$preview = [];
$playlistName = '';
$playlistUrl = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $step = (string)($_POST['step'] ?? 'preview');
    $playlistName = trim((string)($_POST['playlist_name'] ?? 'Imported M3U Playlist'));
    $playlistUrl = trim((string)($_POST['playlist_url'] ?? ''));

    try {
        if ($step === 'preview') {
            if (!empty($_FILES['m3u_file']['tmp_name'])) {
                $raw = file_get_contents($_FILES['m3u_file']['tmp_name']);
                $preview = parse_m3u_content($raw ?: '');
                $playlistUrl = 'Uploaded File: ' . ($_FILES['m3u_file']['name'] ?? 'playlist.m3u');
            } elseif ($playlistUrl !== '') {
                $raw = fetch_remote_playlist_safely($playlistUrl);
                $preview = parse_m3u_content($raw);
            } else {
                throw new RuntimeException('Provide a playlist URL or upload an .m3u/.m3u8 file.');
            }
        } elseif ($step === 'commit') {
            $entriesJson = (string)($_POST['entries_json'] ?? '[]');
            $entries = json_decode($entriesJson, true);
            $selected = $_POST['selected'] ?? [];
            if (!is_array($entries) || !is_array($selected) || count($selected) === 0) {
                throw new RuntimeException('Select at least one channel to import.');
            }

            $plStmt = $pdo->prepare('INSERT INTO playlists (playlist_name, playlist_url, last_imported, status) VALUES (?, ?, NOW(), "active")');
            $plStmt->execute([$playlistName, $playlistUrl ?: 'Uploaded File']);
            $playlistId = (int)$pdo->lastInsertId();

            $count = 0;
            foreach ($selected as $idx) {
                $item = $entries[(int)$idx] ?? null;
                if (!$item || !is_valid_http_url($item['stream_url'] ?? '')) {
                    continue;
                }
                $group = trim((string)($item['group_title'] ?? 'International')) ?: 'International';
                $slug = slugify($group);
                $catStmt = $pdo->prepare('SELECT id FROM categories WHERE slug = ? LIMIT 1');
                $catStmt->execute([$slug]);
                $catId = $catStmt->fetchColumn();
                if (!$catId) {
                    $insCat = $pdo->prepare('INSERT INTO categories (name, slug, icon, display_order) VALUES (?, ?, "tv", 99)');
                    $insCat->execute([$group, $slug]);
                    $catId = (int)$pdo->lastInsertId();
                }

                $chStmt = $pdo->prepare('INSERT INTO channels (name, logo, stream_url, category_id, playlist_id, country, status) VALUES (?, ?, ?, ?, ?, "International", "active")');
                $chStmt->execute([
                    $item['name'] ?? 'Channel',
                    $item['tvg_logo'] ?? '',
                    $item['stream_url'],
                    (int)$catId,
                    $playlistId,
                ]);
                $count++;
            }
            $success = "Successfully imported {$count} channels into database.";
        }
    } catch (Throwable $e) {
        $error = $e->getMessage();
    }
}
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <title>Import M3U Playlist</title>
  <link rel="stylesheet" href="../assets/css/style.css">
</head>
<body>
<header class="site-header">
  <div class="container nav-row">
    <a href="dashboard.php" class="brand">Admin Console</a>
    <nav class="nav-links">
      <a href="dashboard.php">Dashboard</a>
      <a href="channels.php">Channels</a>
      <a href="playlists.php">Playlists</a>
    </nav>
    <a href="playlists.php" class="btn-secondary">All Playlists</a>
  </div>
</header>
<main class="container main-content" style="max-width:920px;">
  <h1 style="margin-bottom:16px;">Import M3U / M3U8 Playlist</h1>
  <?php if ($error): ?><div class="alert alert-error"><?= e($error) ?></div><?php endif; ?>
  <?php if ($success): ?><div class="alert alert-success"><?= e($success) ?></div><?php endif; ?>

  <form method="post" enctype="multipart/form-data" style="display:grid;gap:14px;background:var(--surface);padding:20px;border-radius:12px;border:1px solid var(--border);margin-bottom:24px;">
    <?= csrf_field() ?>
    <input type="hidden" name="step" value="preview">
    <input type="text" name="playlist_name" value="<?= e($playlistName) ?>" placeholder="Playlist Name" required class="input">
    <input type="url" name="playlist_url" value="<?= e($playlistUrl) ?>" placeholder="Remote M3U/M3U8 URL (SSRF-protected)" class="input">
    <label style="font-size:0.85rem;">Or upload .m3u / .m3u8 file: <input type="file" name="m3u_file" accept=".m3u,.m3u8,.txt"></label>
    <button type="submit" class="btn-primary">Parse &amp; Preview Channels</button>
  </form>

  <?php if (count($preview) > 0): ?>
  <form method="post">
    <?= csrf_field() ?>
    <input type="hidden" name="step" value="commit">
    <input type="hidden" name="playlist_name" value="<?= e($playlistName) ?>">
    <input type="hidden" name="playlist_url" value="<?= e($playlistUrl) ?>">
    <input type="hidden" name="entries_json" value="<?= e(json_encode($preview)) ?>">
    <div class="table-wrap" style="margin-bottom:16px;">
      <table>
        <thead><tr><th>Import</th><th>Name</th><th>Group</th><th>Stream URL</th></tr></thead>
        <tbody>
          <?php foreach ($preview as $i => $row): ?>
          <tr>
            <td><input type="checkbox" name="selected[]" value="<?= (int)$i ?>" checked></td>
            <td><?= e($row['name']) ?></td>
            <td><?= e($row['group_title']) ?></td>
            <td><?= e($row['stream_url']) ?></td>
          </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
    <button type="submit" class="btn-primary">Import Selected Channels</button>
  </form>
  <?php endif; ?>
</main>
</body>
</html>
