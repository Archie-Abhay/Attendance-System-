const mysql = require('mysql2/promise');
require('dotenv').config();

let poolConfig;

const rawDbUrl = process.env.DATABASE_URL || process.env.MYSQL_URL;

if (rawDbUrl) {
    if (rawDbUrl.startsWith('${{')) {
        console.warn('[DB Notice] DATABASE_URL contains an unresolved Railway reference: "' + rawDbUrl + '".');
        console.warn('[DB Notice] Please copy the actual connection URL from your MySQL service in Railway and paste it directly.');
    }
} else {
    console.warn('[DB Notice] Neither DATABASE_URL nor MYSQL_URL is set in environment variables.');
}

const isValidUrl = rawDbUrl && !rawDbUrl.startsWith('${{') && (rawDbUrl.startsWith('mysql://') || rawDbUrl.startsWith('mysql2://'));
const poolLimit = parseInt(process.env.DB_POOL_LIMIT || '25', 10);
const queueLimit = parseInt(process.env.DB_QUEUE_LIMIT || '500', 10);

if (isValidUrl) {
    const isSSL = process.env.DB_SSL === 'true' || rawDbUrl.includes('ssl=') || rawDbUrl.includes('ssl-mode=');
    poolConfig = {
        uri: rawDbUrl,
        waitForConnections: true,
        connectionLimit: poolLimit,
        queueLimit: queueLimit,
        connectTimeout: 10000,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        ssl: isSSL ? { rejectUnauthorized: false } : undefined
    };
    console.log('[DB] Connecting via connection URI');
} else {
    const host = process.env.MYSQLHOST || process.env.DB_HOST || 'localhost';
    const user = process.env.MYSQLUSER || process.env.DB_USER || 'root';
    const password = process.env.MYSQLPASSWORD || process.env.DB_PASSWORD || '';
    const database = process.env.MYSQLDATABASE || process.env.DB_NAME || 'attendance_db';
    const port = parseInt(process.env.MYSQLPORT || process.env.DB_PORT || 3306, 10);
    const ssl = process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined;

    poolConfig = {
        host,
        user,
        password,
        database,
        port,
        waitForConnections: true,
        connectionLimit: poolLimit,
        queueLimit: queueLimit,
        connectTimeout: 10000,
        enableKeepAlive: true,
        keepAliveInitialDelay: 10000,
        ssl
    };
    console.log(`[DB] Connecting to host: ${host}:${port}, database: ${database}, user: ${user}`);
}

const pool = mysql.createPool(poolConfig);

module.exports = pool;


