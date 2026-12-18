<?php
declare(strict_types=1);
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/includes/functions.php';

$pdo = get_pdo();
$settings = get_site_settings($pdo);

$id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
if (!$id) {
    header('Location: index.php');
    exit;
}

$stmt = $pdo->prepare("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.id = ? AND c.status = 'active'");
$stmt->execute([$id]);
$channel = $stmt->fetch();

if (!$channel) {
    http_response_code(404);
    exit('Channel not found or inactive.');
}

$pdo->prepare('UPDATE channels SET views = views + 1 WHERE id = ?')->execute([$id]);

$relStmt = $pdo->prepare("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.status = 'active' AND c.category_id = ? AND c.id != ? LIMIT 4");
$relStmt->execute([$channel['category_id'], $id]);
$related = $relStmt->fetchAll();

$pageTitle = $channel['name'] . ' — ' . ($settings['website_name'] ?? 'Live TV');
require_once __DIR__ . '/includes/header.php';
?>
<div style="margin-bottom:16px;">
  <a href="index.php" class="btn-secondary">&larr; Back to Channels</a>
</div>

<div class="player-wrap">
  <video id="live-video" controls playsinline data-stream-url="<?= e($channel['stream_url']) ?>" data-channel-id="<?= (int)$channel['id'] ?>"></video>
  <div id="player-status" class="player-status">
    <p id="player-status-text">Connecting to live broadcast...</p>
    <button type="button" id="player-retry" class="btn-primary hidden">Retry Playback</button>
  </div>
</div>

<div style="margin-top:20px; padding:20px; border:1px solid var(--border); border-radius:12px; background:var(--surface); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
  <div>
    <h1><?= e($channel['name']) ?></h1>
    <div class="card-meta"><?= e($channel['category_name']) ?> &middot; <?= e($channel['country']) ?></div>
    <?php if (!empty($channel['description'])): ?>
      <p style="margin-top:8px; font-size:0.9rem; color:var(--muted);"><?= e($channel['description']) ?></p>
    <?php endif; ?>
  </div>
  <button type="button" class="btn-secondary" data-fav-btn="<?= (int)$channel['id'] ?>">Save to Favorites</button>
</div>

<?php if (count($related) > 0): ?>
<section class="section-head">
  <h2>Related Channels</h2>
</section>
<div class="grid">
  <?php foreach ($related as $ch): ?>
  <article class="card">
    <a href="watch.php?id=<?= (int)$ch['id'] ?>" class="card-thumb">
      <?php if (!empty($ch['logo'])): ?>
        <img src="<?= e($ch['logo']) ?>" alt="<?= e($ch['name']) ?>" loading="lazy">
      <?php endif; ?>
      <span class="card-live"><span class="live-dot"></span> LIVE</span>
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
<?php endif; ?>

<?php require_once __DIR__ . '/includes/footer.php'; ?>
