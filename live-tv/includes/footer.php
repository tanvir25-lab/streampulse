<?php
declare(strict_types=1);
?>
</main>
<footer class="site-footer">
  <div class="container footer-row">
    <p>&copy; <?= date('Y') ?> <?= e($settings['website_name'] ?? 'AetherStream') ?>. <?= e($settings['footer_text'] ?? '') ?></p>
    <div class="footer-links">
      <a href="categories.php">Categories</a>
      <a href="favorites.php">Favorites</a>
      <button type="button" id="theme-toggle" class="link-btn">Toggle Theme</button>
    </div>
  </div>
</footer>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js"></script>
<script src="assets/js/app.js"></script>
</body>
</html>
