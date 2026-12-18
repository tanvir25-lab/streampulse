<?php
declare(strict_types=1);
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/includes/functions.php';

$pdo = get_pdo();
$settings = get_site_settings($pdo);
$catSlug = trim((string)($_GET['cat'] ?? ''));

$categories = $pdo->query('SELECT * FROM categories ORDER BY display_order ASC')->fetchAll();

if ($catSlug !== '') {
    $stmt = $pdo->prepare("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.status = 'active' AND cat.slug = ? ORDER BY c.display_order ASC");
    $stmt->execute([$catSlug]);
} else {
    $stmt = $pdo->query("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.status = 'active' ORDER BY c.display_order ASC");
}
$channels = $stmt->fetchAll();

$pageTitle = 'Categories — ' . ($settings['website_name'] ?? 'Live TV');
require_once __DIR__ . '/includes/header.php';
?>
<h1 style="margin-bottom:16px;">Channel Categories</h1>
<div class="filter-bar">
  <a href="categories.php" class="<?= $catSlug === '' ? 'btn-primary' : 'btn-secondary' ?>">All</a>
  <?php foreach ($categories as $cat): ?>
    <a href="categories.php?cat=<?= e($cat['slug']) ?>" class="<?= $catSlug === $cat['slug'] ? 'btn-primary' : 'btn-secondary' ?>">
      <?= e($cat['name']) ?>
    </a>
  <?php endforeach; ?>
</div>

<div class="grid">
  <?php foreach ($channels as $ch): ?>
  <article class="card">
    <a href="watch.php?id=<?= (int)$ch['id'] ?>" class="card-thumb">
      <?php if (!empty($ch['logo'])): ?>
        <img src="<?= e($ch['logo']) ?>" alt="<?= e($ch['name']) ?>" loading="lazy">
      <?php endif; ?>
      <span class="card-live"><span class="live-dot"></span> LIVE</span>
      <button type="button" class="card-fav" data-fav-btn="<?= (int)$ch['id'] ?>" aria-label="Favorite">&#9829;</button>
    </a>
    <div class="card-body">
      <div>
        <div class="card-title"><?= e($ch['name']) ?></div>
        <div class="card-meta"><?= e($ch['category_name']) ?> &middot; <?= e($ch['country']) ?></div>
      </div>
      <a href="watch.php?id=<?= (int)$ch['id'] ?>" class="btn-primary">Watch Now</a>
    </div>
  </article>
  <?php endforeach; ?>
</div>
<?php require_once __DIR__ . '/includes/footer.php'; ?>
