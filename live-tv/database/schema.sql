-- Live TV Streaming Platform MySQL 8+ / MariaDB Schema
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `admins` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(60) NOT NULL,
  `email` VARCHAR(120) NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_admins_username` (`username`),
  UNIQUE KEY `uniq_admins_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(80) NOT NULL,
  `slug` VARCHAR(90) NOT NULL,
  `icon` VARCHAR(50) NOT NULL DEFAULT 'tv',
  `display_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_categories_slug` (`slug`),
  KEY `idx_categories_order` (`display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `playlists` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `playlist_name` VARCHAR(120) NOT NULL,
  `playlist_url` VARCHAR(1000) NOT NULL,
  `last_imported` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `channels` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(150) NOT NULL,
  `logo` VARCHAR(1000) NOT NULL DEFAULT '',
  `stream_url` VARCHAR(1000) NOT NULL,
  `category_id` INT UNSIGNED NOT NULL,
  `playlist_id` INT UNSIGNED DEFAULT NULL,
  `country` VARCHAR(80) NOT NULL DEFAULT 'International',
  `description` TEXT,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `featured` TINYINT(1) NOT NULL DEFAULT 0,
  `display_order` INT NOT NULL DEFAULT 1,
  `views` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_channels_category` (`category_id`),
  KEY `idx_channels_status_order` (`status`, `display_order`),
  KEY `idx_channels_featured` (`featured`),
  KEY `idx_channels_country` (`country`),
  CONSTRAINT `fk_channels_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_channels_playlist` FOREIGN KEY (`playlist_id`) REFERENCES `playlists` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key` VARCHAR(80) NOT NULL,
  `setting_value` TEXT,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_settings_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ip_address` VARCHAR(45) NOT NULL,
  `attempts` INT UNSIGNED NOT NULL DEFAULT 1,
  `last_attempt` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_ip` (`ip_address`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Default Categories
INSERT IGNORE INTO `categories` (`name`, `slug`, `icon`, `display_order`) VALUES
('Sports', 'sports', 'trophy', 1),
('News', 'news', 'newspaper', 2),
('Entertainment', 'entertainment', 'sparkles', 3),
('Movies', 'movies', 'film', 4),
('Music', 'music', 'music', 5),
('Kids', 'kids', 'smile', 6),
('Religious', 'religious', 'sun', 7),
('Documentary', 'documentary', 'globe', 8),
('International', 'international', 'radio', 9);

-- Default Settings
INSERT IGNORE INTO `settings` (`setting_key`, `setting_value`) VALUES
('website_name', 'AetherStream Live TV'),
('website_logo', ''),
('favicon', ''),
('website_description', 'Watch live television channels via adaptive HLS streaming.'),
('homepage_title', 'AetherStream Live TV — Watch Live Broadcast Channels'),
('footer_text', 'AetherStream Live TV Platform. Authorized public & open-source streams only.'),
('default_theme', 'dark'),
('maintenance_mode', '0');

-- Authorized Open-Source / Public HLS Test Channels
INSERT IGNORE INTO `channels` (`id`, `name`, `logo`, `stream_url`, `category_id`, `country`, `description`, `status`, `featured`, `display_order`) VALUES
(1, 'Aether Documentary Earth', '', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', 8, 'International', 'High-bitrate adaptive HLS showcase stream.', 'active', 1, 1),
(2, 'Global News Studio', '', 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8', 2, 'United States', 'Multi-bitrate fMP4 HLS reference broadcast feed.', 'active', 1, 2),
(3, 'Arena Sports Live', '', 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8', 1, 'Netherlands', 'Open-source Tears of Steel adaptive HLS stream.', 'active', 1, 3),
(4, 'Cinema Open Premiere', '', 'https://test-streams.mux.dev/tos_ismc/main.m3u8', 4, 'International', 'Open-source Tears of Steel 1080p adaptive HLS demonstration.', 'active', 0, 4);

SET FOREIGN_KEY_CHECKS = 1;
