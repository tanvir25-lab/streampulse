<?php
declare(strict_types=1);
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/includes/functions.php';

$pdo = get_pdo();
$settings = get_site_settings($pdo);
$allChannels = $pdo->query("SELECT c.*, cat.name AS category_name FROM channels c JOIN categories cat ON c.category_id = cat.id WHERE c.status = 'active'")->fetchAll();

$pageTitle = 'Favorites — ' . ($settings['website_name'] ?? 'Live TV');
require_once __DIR__ . '/includes/header.php';
?>
<h1 style="margin-bottom:8px;">Saved Favorites &amp; Recently Watched</h1>
<p style="color:var(--muted); margin-bottom:24px; font-size:0.9rem;">Stored locally in your browser.</p>

<div id="favorites-grid" class="grid"></div>

<script>
(function () {
  const all = <?= json_encode($allChannels, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;
  const favs = JSON.parse(localStorage.getItem('livetv_favorites_v1') || '[]');
  const container = document.getElementById('favorites-grid');
  const matched = all.filter(ch => favs.includes(Number(ch.id)));
  if (matched.length === 0) {
    container.innerHTML = '<p style="color:var(--muted);">No favorite channels saved yet.</p>';
    return;
  }
  matched.forEach(ch => {
    const card = document.createElement('article');
    card.className = 'card';
    const body = document.createElement('div');
    body.className = 'card-body';
    const title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = ch.name;
    const meta = document.createElement('div');
    meta.className = 'card-meta';
    meta.textContent = `${ch.category_name} · ${ch.country}`;
    const link = document.createElement('a');
    link.className = 'btn-primary';
    link.href = 'watch.php?id=' + encodeURIComponent(ch.id);
    link.textContent = 'Watch Now';
    body.append(title, meta, link);
    card.appendChild(body);
    container.appendChild(card);
  });
})();
</script>
<?php require_once __DIR__ . '/includes/footer.php'; ?>
