<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/auth.php';

start_secure_session();
if (!empty($_SESSION['admin_id'])) {
    header('Location: dashboard.php');
    exit;
}

$pdo = get_pdo();
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $ip = get_client_ip();
    $wait = check_rate_limit($pdo, $ip);
    if ($wait !== null) {
        $error = "Too many login attempts. Please wait {$wait} seconds.";
    } else {
        $username = trim((string)($_POST['username'] ?? ''));
        $password = (string)($_POST['password'] ?? '');
        $stmt = $pdo->prepare('SELECT * FROM admins WHERE username = ? OR email = ? LIMIT 1');
        $stmt->execute([$username, $username]);
        $admin = $stmt->fetch();

        if ($admin && password_verify($password, $admin['password'])) {
            clear_failed_attempts($pdo, $ip);
            session_regenerate_id(true);
            $_SESSION['admin_id'] = (int)$admin['id'];
            $_SESSION['admin_username'] = $admin['username'];
            $_SESSION['admin_email'] = $admin['email'];
            header('Location: dashboard.php');
            exit;
        }
        record_failed_attempt($pdo, $ip);
        $error = 'Invalid administrator credentials.';
    }
}
?>
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Login</title>
  <link rel="stylesheet" href="../assets/css/style.css">
</head>
<body style="display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;">
<div style="max-width:420px;width:100%;background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:32px;">
  <h1 style="margin-bottom:8px;">Admin Sign In</h1>
  <p style="color:var(--muted);font-size:0.9rem;margin-bottom:20px;">Protected broadcast control panel.</p>
  <?php if ($error): ?><div class="alert alert-error"><?= e($error) ?></div><?php endif; ?>
  <form method="post" style="display:grid;gap:14px;">
    <?= csrf_field() ?>
    <input type="text" name="username" placeholder="Username or Email" required class="input">
    <input type="password" name="password" placeholder="Password" required class="input">
    <button type="submit" class="btn-primary">Sign In</button>
  </form>
  <div style="margin-top:16px;text-align:center;">
    <a href="../index.php" style="font-size:0.85rem;color:var(--muted);">&larr; Back to Live TV</a>
  </div>
</div>
</body>
</html>
