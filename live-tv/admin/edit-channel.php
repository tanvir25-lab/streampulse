<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

require_admin();
$pdo = get_pdo();
$id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
if (!$id) {
    header('Location: channels.php');
    exit;
}

$stmt = $pdo->prepare('SELECT * FROM channels WHERE id = ?');
$stmt->execute([$id]);
$channel = $stmt->fetch();
if (!$channel) {
    exit('Channel not found.');
}

$categories = $pdo->query('SELECT * FROM categories ORDER BY display_order ASC')->fetchAll();
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    try {
        $name = trim((string)($_POST['name'] ?? ''));
        $streamUrl = trim((string)($_POST['stream_url'] ?? ''));
        $logoUrl = trim((string)($_POST['logo'] ?? ''));
        $categoryId = (int)($_POST['category_id'] ?? $channel['category_id']);
        $country = trim((string)($_POST['country'] ?? 'International'));
        $description = trim((string)($_POST['description'] ?? ''));
        $status = ($_POST['status'] ?? 'active') === 'inactive' ? 'inactive' : 'active';
        $featured = isset($_POST['featured']) ? 1 : 0;
        $order = (int)($_POST['display_order'] ?? 1);

        if ($name === '' || !is_valid_http_url($streamUrl)) {
            throw new RuntimeException('Valid channel name and stream URL are required.');
        }

        if (!empty($_FILES['logo_file']['name'])) {
            $logoUrl = handle_logo_upload($_FILES['logo_file'], __DIR__ . '/../uploads/logos');
        }

        $upd = $pdo->prepare('UPDATE channels SET name=?, logo=?, stream_url=?, category_id=?, country=?, description=?, status=?, featured=?, display_order=? WHERE id=?');
        $upd->execute([$name, $logoUrl, $streamUrl, $categoryId, $country, $description, $status, $featured, $order, $id]);

        header('Location: channels.php');
        exit;
    } catch (Throwable $e) {
        $error = $e->getMessage();
    }
}
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <title>Edit Channel</title>
  <link rel="stylesheet" href="../assets/css/style.css">
</head>
<body>
<main class="container main-content" style="max-width:680px;">
  <h1 style="margin-bottom:20px;">Edit TV Channel</h1>
  <?php if ($error): ?><div class="alert alert-error"><?= e($error) ?></div><?php endif; ?>
  <form method="post" enctype="multipart/form-data" style="display:grid;gap:14px;">
    <?= csrf_field() ?>
    <input type="text" name="name" value="<?= e($channel['name']) ?>" required class="input">
    <input type="url" name="stream_url" value="<?= e($channel['stream_url']) ?>" required class="input">
    <input type="text" name="logo" value="<?= e($channel['logo']) ?>" placeholder="Logo URL" class="input">
    <label style="font-size:0.85rem;">Upload new logo: <input type="file" name="logo_file" accept="image/png,image/jpeg,image/webp"></label>
    <select name="category_id">
      <?php foreach ($categories as $cat): ?>
        <option value="<?= (int)$cat['id'] ?>" <?= (int)$cat['id'] === (int)$channel['category_id'] ? 'selected' : '' ?>><?= e($cat['name']) ?></option>
      <?php endforeach; ?>
    </select>
    <input type="text" name="country" value="<?= e($channel['country']) ?>" class="input">
    <textarea name="description" rows="3"><?= e($channel['description']) ?></textarea>
    <select name="status">
      <option value="active" <?= $channel['status'] === 'active' ? 'selected' : '' ?>>Active</option>
      <option value="inactive" <?= $channel['status'] === 'inactive' ? 'selected' : '' ?>>Inactive</option>
    </select>
    <input type="number" name="display_order" value="<?= (int)$channel['display_order'] ?>" class="input">
    <label><input type="checkbox" name="featured" value="1" <?= $channel['featured'] ? 'checked' : '' ?>> Feature on Homepage</label>
    <div style="display:flex;gap:12px;">
      <button type="submit" class="btn-primary">Update Channel</button>
      <a href="channels.php" class="btn-secondary">Cancel</a>
    </div>
  </form>
</main>
</body>
</html>
