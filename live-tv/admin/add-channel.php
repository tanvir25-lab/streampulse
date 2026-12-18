<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

require_admin();
$pdo = get_pdo();
$categories = $pdo->query('SELECT * FROM categories ORDER BY display_order ASC')->fetchAll();
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    try {
        $name = trim((string)($_POST['name'] ?? ''));
        $streamUrl = trim((string)($_POST['stream_url'] ?? ''));
        $logoUrl = trim((string)($_POST['logo'] ?? ''));
        $categoryId = (int)($_POST['category_id'] ?? 0);
        $country = trim((string)($_POST['country'] ?? 'International'));
        $description = trim((string)($_POST['description'] ?? ''));
        $status = ($_POST['status'] ?? 'active') === 'inactive' ? 'inactive' : 'active';
        $featured = isset($_POST['featured']) ? 1 : 0;
        $order = (int)($_POST['display_order'] ?? 1);

        if ($name === '' || !is_valid_http_url($streamUrl)) {
            throw new RuntimeException('Channel name and valid HTTP/HTTPS stream URL are required.');
        }

        if (!empty($_FILES['logo_file']['name'])) {
            $logoUrl = handle_logo_upload($_FILES['logo_file'], __DIR__ . '/../uploads/logos');
        } elseif ($logoUrl !== '' && !is_valid_http_url($logoUrl)) {
            throw new RuntimeException('Logo URL must be HTTP or HTTPS.');
        }

        $stmt = $pdo->prepare('INSERT INTO channels (name, logo, stream_url, category_id, country, description, status, featured, display_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$name, $logoUrl, $streamUrl, $categoryId, $country, $description, $status, $featured, $order]);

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
  <title>Add Channel</title>
  <link rel="stylesheet" href="../assets/css/style.css">
</head>
<body>
<main class="container main-content" style="max-width:680px;">
  <h1 style="margin-bottom:20px;">Add New TV Channel</h1>
  <?php if ($error): ?><div class="alert alert-error"><?= e($error) ?></div><?php endif; ?>
  <form method="post" enctype="multipart/form-data" style="display:grid;gap:14px;">
    <?= csrf_field() ?>
    <input type="text" name="name" placeholder="Channel Name" required class="input">
    <input type="url" name="stream_url" placeholder="M3U8 Stream URL (https://...)" required class="input">
    <input type="url" name="logo" placeholder="Channel Logo URL (optional)" class="input">
    <label style="font-size:0.85rem;">Or upload logo image (PNG/JPEG/WebP): <input type="file" name="logo_file" accept="image/png,image/jpeg,image/webp"></label>
    <select name="category_id">
      <?php foreach ($categories as $cat): ?>
        <option value="<?= (int)$cat['id'] ?>"><?= e($cat['name']) ?></option>
      <?php endforeach; ?>
    </select>
    <input type="text" name="country" value="International" placeholder="Country" class="input">
    <textarea name="description" rows="3" placeholder="Channel description"></textarea>
    <select name="status">
      <option value="active">Active</option>
      <option value="inactive">Inactive</option>
    </select>
    <input type="number" name="display_order" value="1" min="1" class="input">
    <label><input type="checkbox" name="featured" value="1"> Feature on Homepage</label>
    <div style="display:flex;gap:12px;">
      <button type="submit" class="btn-primary">Save Channel</button>
      <a href="channels.php" class="btn-secondary">Cancel</a>
    </div>
  </form>
</main>
</body>
</html>
