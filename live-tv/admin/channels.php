<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

require_admin();
$pdo = get_pdo();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = (string)($_POST['action'] ?? '');
    $id = filter_input(INPUT_POST, 'id', FILTER_VALIDATE_INT);
    if ($id) {
        if ($action === 'delete') {
            $pdo->prepare('DELETE FROM channels WHERE id = ?')->execute([$id]);
        } elseif ($action === 'toggle_status') {
            $pdo->prepare("UPDATE channels SET status = IF(status = 'active', 'inactive', 'active') WHERE id = ?")->execute([$id]);
        } elseif ($action === 'toggle_featured') {
            $pdo->prepare('UPDATE channels SET featured = IF(featured = 1, 0, 1) WHERE id = ?')->execute([$id]);
        }
    }
    header('Location: channels.php');
    exit;
}

$channels = $pdo->query('SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id ORDER BY c.display_order ASC, c.id DESC')->fetchAll();
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <title>Manage Channels</title>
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
      <a href="categories.php">Categories</a>
      <a href="settings.php">Settings</a>
    </nav>
    <a href="add-channel.php" class="btn-primary">Add Channel</a>
  </div>
</header>
<main class="container main-content">
  <h1 style="margin-bottom:20px;">Manage TV Channels</h1>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Name</th><th>Category</th><th>Country</th><th>Order</th><th>Status</th><th>Featured</th><th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($channels as $ch): ?>
        <tr>
          <td><?= e($ch['name']) ?></td>
          <td><?= e($ch['category_name']) ?></td>
          <td><?= e($ch['country']) ?></td>
          <td><?= (int)$ch['display_order'] ?></td>
          <td>
            <form method="post" style="display:inline;">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$ch['id'] ?>">
              <button type="submit" name="action" value="toggle_status" class="btn-secondary"><?= e($ch['status']) ?></button>
            </form>
          </td>
          <td>
            <form method="post" style="display:inline;">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$ch['id'] ?>">
              <button type="submit" name="action" value="toggle_featured" class="btn-secondary"><?= $ch['featured'] ? 'Yes' : 'No' ?></button>
            </form>
          </td>
          <td>
            <a href="edit-channel.php?id=<?= (int)$ch['id'] ?>" class="btn-secondary">Edit</a>
            <form method="post" style="display:inline;" onsubmit="return confirm('Delete this channel?');">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$ch['id'] ?>">
              <button type="submit" name="action" value="delete" class="btn-secondary">Delete</button>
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
