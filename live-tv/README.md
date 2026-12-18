# Live TV Streaming Platform (PHP 8+ & MySQL)

This directory contains the complete PHP 8+ & MySQL deployment package alongside the live Node/Express + React preview running in the root workspace.

## Requirements
- PHP 8.1+ with `pdo_mysql`, `curl`, `fileinfo`, and `mbstring` extensions
- MySQL 8.0+ or MariaDB 10.6+
- Apache or Nginx web server

## Installation Steps
1. Upload the `live-tv/` directory contents to your web root (e.g., `/var/www/html/live-tv`).
2. Ensure `config/` and `uploads/logos/` are writable by the web server user (`www-data`).
3. Open `https://your-domain.com/install.php` in your browser.
4. Enter your MySQL hostname, database name, username, and password, then click **Test Connection**.
5. Enter your Website Name and first Administrator credentials, then click **Complete Installation**.
6. Once installed, `install.php` automatically locks itself via `config/.installed`.
7. Access the admin console at `/admin/login.php`.

## Security Highlights
- Prepared SQL statements via PDO (`ATTR_EMULATE_PREPARES => false`)
- `password_hash()` / `password_verify()` authentication with session ID regeneration
- CSRF token verification on every administrative mutation
- Login rate limiting (5 attempts / 15 min per IP)
- SSRF protection on remote M3U playlist imports (HTTP/HTTPS only, blocks private/loopback/reserved IP ranges, validates DNS resolution and redirects, enforces timeout and 2 MB size cap)
- Strict file upload MIME verification via `finfo`
