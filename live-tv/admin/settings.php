<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

require_admin();
$pdo = get_pdo();
$saved = false;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $keys = ['website_name', 'website_logo', 'favicon', 'website_description', 'homepage_title', 'footer_text', 'default_theme'];
    $stmt = $pdo->prepare('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)');
    foreach ($keys as $k) {
        $stmt->execute([$k, trim((string)($_POST[$k] ?? ''))]);
    }
    $stmt->execute(['maintenance_mode', isset($_POST['maintenance_mode']) ? '1' : '0']);
    $saved = true;
}

$settings = get_site_settings($pdo);
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <title>Website Settings</title>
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
<main class="container main-content" style="max-width:680px;">
  <h1 style="margin-bottom:16px;">Website Settings</h1>
  <?php if ($saved): ?><div class="alert alert-success">Settings updated successfully.</div><?php endif; ?>
  <form method="post" style="display:grid;gap:14px;">
    <?= csrf_field() ?>
    <input type="text" name="website_name" value="<?= e($settings['website_name']) ?>" placeholder="Website Name" class="input">
    <input type="text" name="homepage_title" value="<?= e($settings['homepage_title']) ?>" placeholder="Homepage Title" class="input">
    <input type="text" name="website_logo" value="<?= e($settings['website_logo']) ?>" placeholder="Website Logo URL" class="input">
    <input type="text" name="favicon" value="<?= e($settings['favicon']) ?>" placeholder="Favicon URL" class="input">
    <textarea name="website_description" rows="3"><?= e($settings['website_description']) ?></textarea>
    <input type="text" name="footer_text" value="<?= e($settings['footer_text']) ?>" placeholder="Footer Text" class="input">
    <select name="default_theme">
      <option value="dark" <?= $settings['default_theme'] === 'dark' ? 'selected' : '' ?>>Dark Theme</option>
      <option value="light" <?= $settings['default_theme'] === 'light' ? 'selected' : '' ?>>Light Theme</option>
    </select>
    <label><input type="checkbox" name="maintenance_mode" value="1" <?= $settings['maintenance_mode'] === '1' ? 'checked' : '' ?>> Enable Maintenance Mode</label>
    <button type="submit" class="btn-primary">Save Settings</button>
  </form>
</main>
</body>
</html>
