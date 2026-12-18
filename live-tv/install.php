<?php
declare(strict_types=1);
require_once __DIR__ . '/includes/functions.php';

$lockFile = __DIR__ . '/config/.installed';
if (file_exists($lockFile)) {
    http_response_code(403);
    exit('Installer is locked. Remove config/.installed manually only if re-installing.');
}

$error = '';
$success = '';
$stepResult = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $host = trim((string)($_POST['db_host'] ?? '127.0.0.1'));
    $dbName = trim((string)($_POST['db_name'] ?? 'live_tv'));
    $dbUser = trim((string)($_POST['db_user'] ?? 'root'));
    $dbPass = (string)($_POST['db_pass'] ?? '');
    $adminUser = trim((string)($_POST['admin_user'] ?? 'admin'));
    $adminEmail = trim((string)($_POST['admin_email'] ?? ''));
    $adminPass = (string)($_POST['admin_pass'] ?? '');
    $siteName = trim((string)($_POST['site_name'] ?? 'AetherStream Live TV'));
    $action = (string)($_POST['action'] ?? 'install');

    try {
        $dsn = sprintf('mysql:host=%s;charset=utf8mb4', $host);
        $pdo = new PDO($dsn, $dbUser, $dbPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        ]);

        if ($action === 'test') {
            $stepResult = 'Database connection succeeded!';
        } else {
            if (strlen($adminUser) < 3 || !filter_var($adminEmail, FILTER_VALIDATE_EMAIL) || strlen($adminPass) < 8) {
                throw new RuntimeException('Provide a valid admin username (3+ chars), email, and password (8+ chars).');
            }

            $safeDbName = preg_replace('/[^a-zA-Z0-9_]/', '', $dbName);
            $pdo->exec("CREATE DATABASE IF NOT EXISTS `{$safeDbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            $pdo->exec("USE `{$safeDbName}`");

            $schemaSql = file_get_contents(__DIR__ . '/database/schema.sql');
            if ($schemaSql === false) {
                throw new RuntimeException('database/schema.sql not found.');
            }
            $pdo->exec($schemaSql);

            $hash = password_hash($adminPass, PASSWORD_DEFAULT);
            $stmt = $pdo->prepare('INSERT INTO admins (username, email, password) VALUES (?, ?, ?)');
            $stmt->execute([$adminUser, $adminEmail, $hash]);

            $setStmt = $pdo->prepare('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)');
            $setStmt->execute(['website_name', $siteName]);
            $setStmt->execute(['homepage_title', $siteName . ' — Live TV']);

            $configContent = "<?php\ndeclare(strict_types=1);\n"
                . "define('DB_HOST', " . var_export($host, true) . ");\n"
                . "define('DB_NAME', " . var_export($safeDbName, true) . ");\n"
                . "define('DB_USER', " . var_export($dbUser, true) . ");\n"
                . "define('DB_PASS', " . var_export($dbPass, true) . ");\n"
                . "define('DB_CHARSET', 'utf8mb4');\n\n"
                . "function get_pdo(): PDO {\n"
                . "    static \$pdo = null;\n"
                . "    if (\$pdo instanceof PDO) return \$pdo;\n"
                . "    \$dsn = sprintf('mysql:host=%s;dbname=%s;charset=%s', DB_HOST, DB_NAME, DB_CHARSET);\n"
                . "    \$pdo = new PDO(\$dsn, DB_USER, DB_PASS, [\n"
                . "        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,\n"
                . "        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,\n"
                . "        PDO::ATTR_EMULATE_PREPARES => false,\n"
                . "    ]);\n"
                . "    return \$pdo;\n"
                . "}\n";

            file_put_contents(__DIR__ . '/config/database.php', $configContent);
            file_put_contents($lockFile, 'installed:' . date('c'));
            $success = 'Installation completed! The installer has been locked.';
        }
    } catch (Throwable $e) {
        $error = $e->getMessage();
    }
}
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Install Live TV Platform</title>
  <link rel="stylesheet" href="assets/css/style.css">
</head>
<body style="display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;">
<div style="max-width:520px;width:100%;background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:32px;">
  <h1 style="margin-bottom:8px;">Live TV Installation Wizard</h1>
  <p style="color:var(--muted);font-size:0.9rem;margin-bottom:24px;">Configure MySQL connection, create schema tables, and register the first administrator.</p>

  <?php if ($error): ?><div class="alert alert-error"><?= e($error) ?></div><?php endif; ?>
  <?php if ($stepResult): ?><div class="alert alert-success"><?= e($stepResult) ?></div><?php endif; ?>
  <?php if ($success): ?>
    <div class="alert alert-success"><?= e($success) ?></div>
    <a href="admin/dashboard.php" class="btn-primary">Go to Admin Dashboard</a>
  <?php else: ?>
  <form method="post" style="display:grid;gap:14px;">
    <input type="text" name="db_host" value="<?= e($_POST['db_host'] ?? '127.0.0.1') ?>" placeholder="Database Hostname" required class="input">
    <input type="text" name="db_name" value="<?= e($_POST['db_name'] ?? 'live_tv') ?>" placeholder="Database Name" required class="input">
    <input type="text" name="db_user" value="<?= e($_POST['db_user'] ?? 'root') ?>" placeholder="Database Username" required class="input">
    <input type="password" name="db_pass" value="" placeholder="Database Password" class="input">
    <hr style="border-color:var(--border);">
    <input type="text" name="site_name" value="<?= e($_POST['site_name'] ?? 'AetherStream Live TV') ?>" placeholder="Website Name" required class="input">
    <input type="text" name="admin_user" value="<?= e($_POST['admin_user'] ?? 'admin') ?>" placeholder="Admin Username" required class="input">
    <input type="email" name="admin_email" value="<?= e($_POST['admin_email'] ?? '') ?>" placeholder="Admin Email" required class="input">
    <input type="password" name="admin_pass" placeholder="Admin Password (min 8 chars)" required class="input">
    <div style="display:flex;gap:12px;">
      <button type="submit" name="action" value="test" class="btn-secondary">Test Connection</button>
      <button type="submit" name="action" value="install" class="btn-primary" style="flex:1;">Complete Installation</button>
    </div>
  </form>
  <?php endif; ?>
</div>
</body>
</html>
