<?php
declare(strict_types=1);
$siteName = $settings['website_name'] ?? 'AetherStream Live TV';
$pageTitle = $pageTitle ?? ($settings['homepage_title'] ?? $siteName);
$themeClass = (($settings['default_theme'] ?? 'dark') === 'light') ? '' : 'dark';
?>
<!DOCTYPE html>
<html lang="en" class="<?= e($themeClass) ?>">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($pageTitle) ?></title>
  <meta name="description" content="<?= e($settings['website_description'] ?? '') ?>">
  <?php if (!empty($settings['favicon'])): ?>
    <link rel="icon" href="<?= e($settings['favicon']) ?>">
  <?php endif; ?>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Outfit:wght@600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/css/style.css">
</head>
<body>
<header class="site-header">
  <div class="container nav-row">
    <a href="index.php" class="brand"><?= e($siteName) ?></a>
    <nav class="nav-links" aria-label="Main navigation">
      <a href="index.php">Home</a>
      <a href="categories.php">Categories</a>
      <a href="favorites.php">Favorites</a>
      <a href="search.php">Search</a>
    </nav>
    <a href="admin/index.php" class="btn-primary">Admin Panel</a>
  </div>
</header>
<main class="container main-content">
