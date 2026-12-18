<?php
declare(strict_types=1);
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/includes/functions.php';

$pdo = get_pdo();
$settings = get_site_settings($pdo);

$q = trim((string)($_GET['q'] ?? ''));
$catId = filter_input(INPUT_GET, 'category_id', FILTER_VALIDATE_INT) ?: 0;
$country = trim((string)($_GET['country'] ?? ''));
$page = max(1, (int)(filter_input(INPUT_GET, 'page', FILTER_VALIDATE_INT) ?: 1));
$perPage = 12;
$offset = ($page - 1) * $perPage;

$where = ["c.status = 'active'"];
$params = [];
if ($q !== '') {
    $where[] = '(c.name LIKE ? OR c.description LIKE ?)';
    $params[] = '%' . $q . '%';
    $params[] = '%' . $q . '%';
}
if ($catId > 0) {
    $where[] = 'c.category_id = ?';
    $params[] = $catId;
}
if ($country !== '') {
    $where[] = 'c.country = ?';
    $params[] = $country;
}

$sql = 'SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE ' . implode(' AND ', $where) . " ORDER BY c.display_order ASC LIMIT $perPage OFFSET $offset";
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$channels = $stmt->fetchAll();

$categories = $pdo->query('SELECT * FROM categories ORDER BY display_order ASC')->fetchAll();
$countries = $pdo->query("SELECT DISTINCT country FROM channels WHERE status = 'active' ORDER BY country ASC")->fetchAll(PDO::FETCH_COLUMN);

$pageTitle = 'Search — ' . ($settings['website_name'] ?? 'Live TV');
require_once __DIR__ . '/includes/header.php';
?>
<h1 style="margin-bottom:16px;">Search Channels</h1>
<form method="get" class="filter-bar">
  <input type="search" name="q" value="<?= e($q) ?>" placeholder="Search channel name..." class="input" style="min-width:240px;">
  <select name="category_id">
    <option value="">All Categories</option>
    <?php foreach ($categories as $cat): ?>
      <option value="<?= (int)$cat['id'] ?>" <?= $catId === (int)$cat['id'] ? 'selected' : '' ?>><?= e($cat['name']) ?></option>
    <?php endforeach; ?>
  </select>
  <select name="country">
    <option value="">All Countries</option>
    <?php foreach ($countries as $c): ?>
      <option value="<?= e($c) ?>" <?= $country === $c ? 'selected' : '' ?>><?= e($c) ?></option>
    <?php endforeach; ?>
  </select>
  <button type="submit" class="btn-primary">Filter</button>
</form>

<div class="grid">
  <?php foreach ($channels as $ch): ?>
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
<?php require_once __DIR__ . '/includes/footer.php'; ?>
