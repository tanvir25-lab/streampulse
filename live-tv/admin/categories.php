<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

require_admin();
$pdo = get_pdo();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = (string)($_POST['action'] ?? 'create');
    if ($action === 'create') {
        $name = trim((string)($_POST['name'] ?? ''));
        $icon = trim((string)($_POST['icon'] ?? 'tv'));
        $order = (int)($_POST['display_order'] ?? 1);
        if ($name !== '') {
            $stmt = $pdo->prepare('INSERT INTO categories (name, slug, icon, display_order) VALUES (?, ?, ?, ?)');
            $stmt->execute([$name, slugify($name), $icon, $order]);
        }
    } elseif ($action === 'delete') {
        $id = filter_input(INPUT_POST, 'id', FILTER_VALIDATE_INT);
        if ($id) {
            $pdo->prepare('DELETE FROM categories WHERE id = ?')->execute([$id]);
        }
    }
    header('Location: categories.php');
    exit;
}

$categories = $pdo->query('SELECT * FROM categories ORDER BY display_order ASC')->fetchAll();
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <title>Manage Categories</title>
  <link rel="stylesheet" href="../assets/css/style.css">
</head>
<body>
<header class="site-header">
  <div class="container nav-row">
    <a href="dashboard.php" class="brand">Admin Console</a>
    <nav class="nav-links">
      <a href="dashboard.php">Dashboard</a>
      <a href="channels.php">Channels</a>
      <a href="categories.php">Categories</a>
      <a href="settings.php">Settings</a>
    </nav>
    <a href="logout.php" class="btn-secondary">Logout</a>
  </div>
</header>
<main class="container main-content" style="max-width:760px;">
  <h1 style="margin-bottom:16px;">Categories</h1>
  <form method="post" class="filter-bar" style="margin-bottom:24px;">
    <?= csrf_field() ?>
    <input type="hidden" name="action" value="create">
    <input type="text" name="name" placeholder="Category Name" required class="input">
    <input type="text" name="icon" value="tv" placeholder="Icon" class="input">
    <input type="number" name="display_order" value="1" class="input" style="width:90px;">
    <button type="submit" class="btn-primary">Add Category</button>
  </form>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Name</th><th>Slug</th><th>Order</th><th>Action</th></tr></thead>
      <tbody>
        <?php foreach ($categories as $cat): ?>
        <tr>
          <td><?= e($cat['name']) ?></td>
          <td><?= e($cat['slug']) ?></td>
          <td><?= (int)$cat['display_order'] ?></td>
          <td>
            <form method="post" onsubmit="return confirm('Delete category?');">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$cat['id'] ?>">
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
