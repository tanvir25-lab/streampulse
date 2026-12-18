<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

$admin = require_admin();
$pdo = get_pdo();

$totalChannels = (int)$pdo->query('SELECT COUNT(*) FROM channels')->fetchColumn();
$activeChannels = (int)$pdo->query("SELECT COUNT(*) FROM channels WHERE status = 'active'")->fetchColumn();
$inactiveChannels = (int)$pdo->query("SELECT COUNT(*) FROM channels WHERE status = 'inactive'")->fetchColumn();
$totalCategories = (int)$pdo->query('SELECT COUNT(*) FROM categories')->fetchColumn();
$totalPlaylists = (int)$pdo->query('SELECT COUNT(*) FROM playlists')->fetchColumn();
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Dashboard</title>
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
      <a href="categories.php">Categories</a>
      <a href="settings.php">Settings</a>
    </nav>
    <div style="display:flex;gap:10px;">
      <a href="../index.php" class="btn-secondary">View Site</a>
      <a href="logout.php" class="btn-primary">Logout</a>
    </div>
  </div>
</header>
<main class="container main-content">
  <h1 style="margin-bottom:20px;">Welcome, <?= e($admin['username']) ?></h1>
  <div class="grid" style="margin-bottom:32px;">
    <div class="card"><div class="card-body"><div class="card-meta">Total Channels</div><h2><?= $totalChannels ?></h2></div></div>
    <div class="card"><div class="card-body"><div class="card-meta">Active Channels</div><h2><?= $activeChannels ?></h2></div></div>
    <div class="card"><div class="card-body"><div class="card-meta">Inactive Channels</div><h2><?= $inactiveChannels ?></h2></div></div>
    <div class="card"><div class="card-body"><div class="card-meta">Categories</div><h2><?= $totalCategories ?></h2></div></div>
    <div class="card"><div class="card-body"><div class="card-meta">Playlists</div><h2><?= $totalPlaylists ?></h2></div></div>
  </div>
  <div style="display:flex;gap:12px;flex-wrap:wrap;">
    <a href="add-channel.php" class="btn-primary">Add Channel</a>
    <a href="import-playlist.php" class="btn-secondary">Import M3U Playlist</a>
  </div>
</main>
</body>
</html>
