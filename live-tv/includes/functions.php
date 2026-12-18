<?php
declare(strict_types=1);

function e(?string $value): string
{
    return htmlspecialchars($value ?? '', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function slugify(string $text): string
{
    $slug = strtolower(trim($text));
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug) ?? '';
    $slug = trim($slug, '-');
    return $slug !== '' ? $slug : 'category';
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf_token" value="' . e(csrf_token()) . '">';
}

function verify_csrf(): void
{
    $submitted = $_POST['csrf_token'] ?? '';
    $expected = $_SESSION['csrf_token'] ?? '';
    if (!is_string($submitted) || $expected === '' || !hash_equals($expected, $submitted)) {
        http_response_code(403);
        exit('Security verification failed (CSRF token mismatch).');
    }
}

function get_site_settings(PDO $pdo): array
{
    $defaults = [
        'website_name' => 'AetherStream Live TV',
        'website_logo' => '',
        'favicon' => '',
        'website_description' => 'Live TV Streaming Website',
        'homepage_title' => 'AetherStream Live TV',
        'footer_text' => 'AetherStream Live TV Platform.',
        'default_theme' => 'dark',
        'maintenance_mode' => '0',
    ];
    try {
        $stmt = $pdo->query('SELECT setting_key, setting_value FROM settings');
        foreach ($stmt->fetchAll() as $row) {
            $defaults[$row['setting_key']] = (string)$row['setting_value'];
        }
    } catch (Throwable $e) {
        // Fallback to defaults if not yet installed
    }
    return $defaults;
}

function is_valid_http_url(string $url): bool
{
    $trimmed = trim($url);
    if (!filter_var($trimmed, FILTER_VALIDATE_URL)) {
        return false;
    }
    $scheme = strtolower((string)parse_url($trimmed, PHP_URL_SCHEME));
    return $scheme === 'http' || $scheme === 'https';
}

/**
 * SSRF Protection: Validates URL scheme, hostname, resolved IPs (blocks private/loopback/reserved),
 * and re-validates every redirect destination.
 */
function assert_safe_remote_url(string $url): string
{
    $trimmed = trim($url);
    if (!is_valid_http_url($trimmed)) {
        throw new RuntimeException('Only HTTP and HTTPS URLs are permitted.');
    }
    $parts = parse_url($trimmed);
    if (!$parts || empty($parts['host'])) {
        throw new RuntimeException('Invalid URL host.');
    }
    if (!empty($parts['user']) || !empty($parts['pass'])) {
        throw new RuntimeException('URLs with embedded credentials are not allowed.');
    }

    $host = strtolower($parts['host']);
    if ($host === 'localhost' || str_ends_with($host, '.localhost') || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
        throw new RuntimeException('Localhost and internal hostnames are blocked.');
    }

    $ips = [];
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        $ips[] = $host;
    } else {
        $resolved = gethostbynamel($host);
        if ($resolved === false || count($resolved) === 0) {
            throw new RuntimeException('Unable to resolve remote hostname.');
        }
        $ips = $resolved;
    }

    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            throw new RuntimeException('Remote host resolves to a private or reserved IP address.');
        }
    }

    return $trimmed;
}

function fetch_remote_playlist_safely(string $url, int $maxBytes = 2097152): string
{
    $currentUrl = assert_safe_remote_url($url);

    for ($redirects = 0; $redirects <= 3; $redirects++) {
        $ch = curl_init($currentUrl);
        if ($ch === false) {
            throw new RuntimeException('Failed to initialize HTTP client.');
        }

        $body = '';
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => false,
            CURLOPT_HEADER => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_USERAGENT => 'AetherStream-M3U-Importer/1.0',
            CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$body, $maxBytes): int {
                if (strlen($body) + strlen($chunk) > $maxBytes) {
                    return 0; // Abort transfer cleanly
                }
                $body .= $chunk;
                return strlen($chunk);
            },
        ]);

        $ok = curl_exec($ch);
        $statusCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $headerSize = (int)curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($ok === false) {
            throw new RuntimeException('Remote request failed or exceeded 2 MB limit: ' . $err);
        }

        $rawHeaders = substr($body, 0, $headerSize);
        $content = substr($body, $headerSize);

        if ($statusCode >= 300 && $statusCode < 400) {
            if (preg_match('/^Location:\s*(.+)$/mi', $rawHeaders, $m)) {
                $nextUrl = trim($m[1]);
                $currentUrl = assert_safe_remote_url($nextUrl);
                continue;
            }
            throw new RuntimeException('Redirect response missing Location header.');
        }

        if ($statusCode < 200 || $statusCode >= 300) {
            throw new RuntimeException('Remote server returned HTTP ' . $statusCode);
        }

        return $content;
    }

    throw new RuntimeException('Too many redirects while fetching playlist.');
}

function parse_m3u_content(string $raw): array
{
    $raw = preg_replace('/^\xEF\xBB\xBF/', '', trim($raw)) ?? '';
    if ($raw === '') {
        throw new RuntimeException('Playlist content is empty.');
    }

    $lines = array_values(array_filter(array_map('trim', preg_split('/\r\n|\r|\n/', $raw) ?: [])));
    $entries = [];
    $pending = null;

    foreach ($lines as $line) {
        if (stripos($line, '#EXTM3U') === 0) {
            continue;
        }
        if (stripos($line, '#EXTINF') === 0) {
            $tvgId = preg_match('/tvg-id="([^"]*)"/i', $line, $m1) ? trim($m1[1]) : '';
            $tvgName = preg_match('/tvg-name="([^"]*)"/i', $line, $m2) ? trim($m2[1]) : '';
            $tvgLogo = preg_match('/tvg-logo="([^"]*)"/i', $line, $m3) ? trim($m3[1]) : '';
            $groupTitle = preg_match('/group-title="([^"]*)"/i', $line, $m4) ? trim($m4[1]) : '';

            $commaPos = strrpos($line, ',');
            $title = $commaPos !== false ? trim(substr($line, $commaPos + 1)) : '';

            $pending = [
                'tvg_id' => $tvgId,
                'tvg_name' => $tvgName,
                'tvg_logo' => is_valid_http_url($tvgLogo) ? $tvgLogo : '',
                'group_title' => $groupTitle !== '' ? $groupTitle : 'International',
                'name' => $title !== '' ? $title : ($tvgName !== '' ? $tvgName : 'Untitled Channel'),
            ];
            continue;
        }
        if (str_starts_with($line, '#')) {
            continue;
        }
        if (is_valid_http_url($line)) {
            $entries[] = [
                'tvg_id' => $pending['tvg_id'] ?? '',
                'tvg_name' => $pending['tvg_name'] ?? 'Live Channel',
                'tvg_logo' => $pending['tvg_logo'] ?? '',
                'group_title' => $pending['group_title'] ?? 'International',
                'name' => $pending['name'] ?? 'Live Channel',
                'stream_url' => $line,
            ];
            $pending = null;
        } else {
            $pending = null;
        }
    }

    if (count($entries) === 0) {
        throw new RuntimeException('No valid HTTP/HTTPS stream URLs found in playlist.');
    }

    return $entries;
}

function handle_logo_upload(array $file, string $uploadDir): string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new RuntimeException('File upload failed.');
    }
    if (($file['size'] ?? 0) > 2 * 1024 * 1024) {
        throw new RuntimeException('Logo file exceeds 2 MB limit.');
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);
    $extMap = [
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/webp' => 'webp',
    ];
    if (!isset($extMap[$mime])) {
        throw new RuntimeException('Invalid logo image type. Only PNG, JPEG, and WebP are allowed.');
    }

    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0755, true);
    }

    $filename = bin2hex(random_bytes(16)) . '.' . $extMap[$mime];
    $dest = rtrim($uploadDir, '/\\') . DIRECTORY_SEPARATOR . $filename;
    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        throw new RuntimeException('Could not save uploaded logo.');
    }

    return 'uploads/logos/' . $filename;
}
