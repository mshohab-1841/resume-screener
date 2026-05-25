-- Run this once to set up the database
-- mysql -u root -p < db_setup.sql

CREATE DATABASE IF NOT EXISTS resume_screener
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE resume_screener;

CREATE TABLE IF NOT EXISTS scan_history (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    session_id    VARCHAR(64)  NOT NULL,
    resume_name   VARCHAR(255),
    job_snippet   TEXT,
    match_score   INT,
    summary       TEXT,
    suggestions   JSON,
    keywords      JSON,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_session (session_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
