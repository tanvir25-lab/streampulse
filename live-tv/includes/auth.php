<?php
declare(strict_types=1);

function start_secure_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function get_client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}

function check_rate_limit(PDO $pdo, string $ip): ?int
{
    $stmt = $pdo->prepare('SELECT attempts, UNIX_TIMESTAMP(last_attempt) AS last_ts FROM login_attempts WHERE ip_address = ?');
    $stmt->execute([$ip]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $elapsed = time() - (int)$row['last_ts'];
    if ($elapsed > 900) {
        $del = $pdo->prepare('DELETE FROM login_attempts WHERE ip_address = ?');
        $del->execute([$ip]);
        return null;
    }
    if ((int)$row['attempts'] >= 5) {
        return 900 - $elapsed;
    }
    return null;
}

function record_failed_attempt(PDO $pdo, string $ip): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO login_attempts (ip_address, attempts, last_attempt) VALUES (?, 1, NOW())
         ON DUPLICATE KEY UPDATE attempts = attempts + 1, last_attempt = NOW()'
    );
    $stmt->execute([$ip]);
}

function clear_failed_attempts(PDO $pdo, string $ip): void
{
    $stmt = $pdo->prepare('DELETE FROM login_attempts WHERE ip_address = ?');
    $stmt->execute([$ip]);
}

function require_admin(): array
{
    start_secure_session();
    if (empty($_SESSION['admin_id'])) {
        header('Location: login.php');
        exit;
    }
    return [
        'id' => (int)$_SESSION['admin_id'],
        'username' => (string)$_SESSION['admin_username'],
        'email' => (string)$_SESSION['admin_email'],
    ];
}
