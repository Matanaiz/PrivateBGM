CREATE DATABASE IF NOT EXISTS privatebgm
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE privatebgm;

CREATE TABLE IF NOT EXISTS `user` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_username (username)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `subject` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  bgm_subject_id BIGINT NOT NULL,
  name VARCHAR(255) NOT NULL DEFAULT '',
  name_cn VARCHAR(255) NOT NULL DEFAULT '',
  cover_url VARCHAR(1000) NOT NULL DEFAULT '',
  type INT NOT NULL DEFAULT 2,
  air_date VARCHAR(10) NOT NULL DEFAULT '',
  eps_count INT NOT NULL DEFAULT 0,
  summary TEXT NULL,
  rating_score DECIMAL(3,1) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_subject_bgm_id (bgm_subject_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `user_subject` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL,
  rating DECIMAL(3,1) NULL,
  five_plus TINYINT(1) NOT NULL DEFAULT 0,
  comment VARCHAR(500) NULL,
  rated_at DATETIME(3) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  started_at DATE NULL,
  finished_at DATE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_user_subject (user_id, subject_id),
  KEY idx_user_status_finished (user_id, status, finished_at),
  KEY idx_user_rating_time (user_id, rated_at),
  CONSTRAINT fk_user_subject_user FOREIGN KEY (user_id) REFERENCES `user` (id),
  CONSTRAINT fk_user_subject_subject FOREIGN KEY (subject_id) REFERENCES `subject` (id),
  CONSTRAINT chk_user_subject_status CHECK (status IN ('COLLECT', 'ON_HOLD')),
  CONSTRAINT chk_user_subject_rating CHECK (rating IS NULL OR (rating BETWEEN 5 AND 10 AND MOD(rating * 2, 1) = 0)),
  CONSTRAINT chk_user_subject_five_plus CHECK (five_plus = 0 OR rating = 10)
) ENGINE=InnoDB;
