import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";

/* One pool per server process (kept across hot reloads in dev). */
const g = globalThis as unknown as { __dsPool?: Pool; __dsInstalled?: Promise<void> };

export function pool(): Pool {
  if (!g.__dsPool) {
    g.__dsPool = mysql.createPool({
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASS,
      database: process.env.DB_NAME || "duniya_diaries",
      connectionLimit: 8,
      timezone: "+05:30",
      dateStrings: true,
      charset: "utf8mb4",
    });
    g.__dsPool.on("connection", (c) => c.query("SET time_zone = '+05:30'"));
  }
  return g.__dsPool;
}

export async function rows<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await install();
  const [r] = await pool().query<RowDataPacket[]>(sql, params);
  return r as T[];
}
export async function row<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  return (await rows<T>(sql, params))[0] ?? null;
}
export async function exec(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  await install();
  const [r] = await pool().query<ResultSetHeader>(sql, params);
  return r;
}

/* Tables are created on first use (plain names). */
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL DEFAULT '',
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(10) NOT NULL DEFAULT 'user',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ip VARCHAR(45) NOT NULL,
    success TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY ip_time (ip, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS settings (
    user_id INT NOT NULL,
    name VARCHAR(60) NOT NULL,
    value TEXT NULL,
    is_secret TINYINT(1) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS videos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    post_date DATE NOT NULL,
    position INT NOT NULL DEFAULT 1,
    folder_name VARCHAR(190) NOT NULL,
    title VARCHAR(300) NOT NULL DEFAULT '',
    description TEXT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    drive_folder_id VARCHAR(80) NULL,
    video_name VARCHAR(255) NULL,
    video_size BIGINT NULL,
    has_thumbnail TINYINT(1) NOT NULL DEFAULT 0,
    yt_id VARCHAR(40) NULL,
    fb_id VARCHAR(40) NULL,
    ig_id VARCHAR(40) NULL,
    fails INT NOT NULL DEFAULT 0,
    error VARCHAR(500) NULL,
    posted_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY user_folder (user_id, drive_folder_id),
    KEY user_date (user_id, post_date, position),
    KEY user_status (user_id, status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS upload_sessions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    video_id INT NOT NULL,
    kind VARCHAR(10) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime VARCHAR(100) NOT NULL,
    size BIGINT NOT NULL,
    session_url TEXT NOT NULL,
    bytes_sent BIGINT NOT NULL DEFAULT 0,
    drive_file_id VARCHAR(80) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY video (video_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS video_stats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    video_id INT NOT NULL,
    platform VARCHAR(12) NOT NULL,
    views BIGINT NOT NULL DEFAULT 0,
    likes BIGINT NOT NULL DEFAULT 0,
    comments BIGINT NOT NULL DEFAULT 0,
    captured_on DATE NOT NULL,
    UNIQUE KEY one_a_day (video_id, platform, captured_on)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS activity (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(30) NOT NULL,
    message VARCHAR(500) NOT NULL,
    video_id INT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY user_created (user_id, created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

/* later additions (MariaDB: IF NOT EXISTS makes them safe to re-run) */
const MIGRATIONS = [
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS width INT NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS height INT NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS duration INT NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS playlist VARCHAR(150) NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS yt_privacy VARCHAR(10) NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS fb_format VARCHAR(10) NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS skip VARCHAR(60) NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS audio_name VARCHAR(200) NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS vid_vol TINYINT NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS manual TINYINT NOT NULL DEFAULT 0",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS at_date DATE NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS at_hour TINYINT NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS stage VARCHAR(120) NULL",
  "ALTER TABLE videos ADD COLUMN IF NOT EXISTS posting_since BIGINT NULL",
  `CREATE TABLE IF NOT EXISTS trending_cache (
    user_id INT NOT NULL,
    query_key VARCHAR(190) NOT NULL,
    data MEDIUMTEXT NOT NULL,
    fetched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, query_key)
  )`,
  "ALTER TABLE users MODIFY password_hash VARCHAR(255) NULL",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500) NULL",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS provider VARCHAR(20) NOT NULL DEFAULT 'password'",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS plan VARCHAR(30) NOT NULL DEFAULT 'free'",
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at DATETIME NULL",
  `CREATE TABLE IF NOT EXISTS support_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    message TEXT NOT NULL,
    reply TEXT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'open',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    replied_at DATETIME NULL,
    KEY user_id (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    role VARCHAR(10) NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY user_id (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

function install(): Promise<void> {
  g.__dsInstalled ??= (async () => {
    for (const s of SCHEMA) await pool().query(s);
    for (const s of MIGRATIONS) await pool().query(s);
  })().catch((e) => {
    g.__dsInstalled = undefined;
    throw e;
  });
  return g.__dsInstalled;
}

export async function logActivity(userId: number, type: string, message: string, videoId: number | null = null) {
  await exec("INSERT INTO activity (user_id, type, message, video_id) VALUES (?, ?, ?, ?)", [userId, type, message.slice(0, 500), videoId]);
}
