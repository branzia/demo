/** Builds the MariaDB/MySQL driver config from DATABASE_URL (mysql://user:pass@host:port/db). */
export function databaseConfig(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ""),
    connectionLimit: 10,
    // MySQL 8 default auth (caching_sha2_password) needs this without TLS
    allowPublicKeyRetrieval: true,
  };
}
