<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

require_admin();
$pdo = get_pdo();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $id = filter_input(INPUT_POST, 'id', FILTER_VALIDATE_INT);
    if ($id && ($_POST['action'] ?? '') === 'delete') {
        $pdo->prepare('DELETE FROM channels WHERE playlist_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM playlists WHERE id = ?')->execute([$id]);
    }
    header('Location: playlists.php');
    exit;
}

$playlists = $pdo->query('SELECT p.*, (SELECT COUNT(*) FROM channels c WHERE c.playlist_id = p.id) AS total_channels FROM playlists p ORDER BY p.id DESC')->fetchAll();
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <title>Manage Playlists</title>
  <link rel="stylesheet" href="../assets/css/style.css">
</head>
<body>
<header class="site-header">
  <div class="container nav-row">
    <a href="dashboard.php" class="brand">Admin Console</a>
    <nav class="nav-links">
      <a href="dashboard.php">Dashboard</a>
      <a href="channels.php">Channels</a>
      <a href="import-playlist.php">Import M3U</a>
      <a href="playlists.php">Playlists</a>
    </nav>
    <a href="import-playlist.php" class="btn-primary">Import Playlist</a>
  </div>
</header>
<main class="container main-content">
  <h1 style="margin-bottom:20px;">Imported M3U Playlists</h1>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Name</th><th>Source URL</th><th>Channels</th><th>Last Imported</th><th>Actions</th></tr></thead>
      <tbody>
        <?php foreach ($playlists as $pl): ?>
        <tr>
          <td><?= e($pl['playlist_name']) ?></td>
          <td><?= e($pl['playlist_url']) ?></td>
          <td><?= (int)$pl['total_channels'] ?></td>
          <td><?= e($pl['last_imported']) ?></td>
          <td>
            <form method="post" onsubmit="return confirm('Delete playlist and its channels?');">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$pl['id'] ?>">
              <button type="submit" name="action" value="delete" class="btn-secondary">Remove</button>
            </form>
          </td>
        </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</main>
</body>
</html>
