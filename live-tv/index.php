<?php
declare(strict_types=1);
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/includes/functions.php';

if (!file_exists(__DIR__ . '/config/.installed') && file_exists(__DIR__ . '/install.php')) {
    // Allow browsing once installed or prompt install if DB tables missing
}

$pdo = get_pdo();
$settings = get_site_settings($pdo);

if (($settings['maintenance_mode'] ?? '0') === '1') {
    http_response_code(503);
    echo '<!DOCTYPE html><html><body style="font-family:sans-serif;background:#0b0d12;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;"><div><h1>' . e($settings['website_name']) . '</h1><p>Site is currently under maintenance.</p></div></body></html>';
    exit;
}

$featured = $pdo->query("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.status = 'active' AND c.featured = 1 ORDER BY c.display_order ASC LIMIT 1")->fetch();
$popular = $pdo->query("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.status = 'active' ORDER BY c.views DESC LIMIT 4")->fetchAll();
$recent = $pdo->query("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.status = 'active' ORDER BY c.created_at DESC LIMIT 8")->fetchAll();
$categories = $pdo->query('SELECT * FROM categories ORDER BY display_order ASC')->fetchAll();

require_once __DIR__ . '/includes/header.php';
?>
<?php if ($featured): ?>
<section class="hero-banner">
  <div class="hero-meta">
    <span class="live-tag"><span class="live-dot"></span> LIVE</span>
    <span>&middot;</span>
    <span><?= e($featured['category_name']) ?></span>
    <span>&middot;</span>
    <span><?= e($featured['country']) ?></span>
  </div>
  <h1><?= e($featured['name']) ?></h1>
  <p><?= e($featured['description'] ?: $settings['website_description']) ?></p>
  <a href="watch.php?id=<?= (int)$featured['id'] ?>" class="btn-primary">Watch Live Stream</a>
</section>
<?php endif; ?>

<section class="section-head">
  <h2>Popular TV Channels</h2>
  <a href="categories.php" class="btn-secondary">Browse Categories</a>
</section>
<div class="grid">
  <?php foreach ($popular as $ch): ?>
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

<section class="section-head">
  <h2>Recently Added Channels</h2>
</section>
<div class="grid">
  <?php foreach ($recent as $ch): ?>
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
