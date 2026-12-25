const CACHE_TTL_MS = 10 * 1000; // 10 seconds
const MAX_CACHE_ENTRIES = 5000;

const versionCache = new Map(); // userId -> { version, expiresAt }
const inFlightLookups = new Map(); // userId -> Promise<number | null>

function pruneIfNeeded() {
    if (versionCache.size < MAX_CACHE_ENTRIES) return;
    const now = Date.now();
    for (const [k, entry] of versionCache.entries()) {
        if (entry.expiresAt <= now) versionCache.delete(k);
    }
    if (versionCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = versionCache.keys().next().value;
        if (oldestKey !== undefined) versionCache.delete(oldestKey);
    }
}

/**
 * Retrieves current token_version for userId with a short TTL cache and single-flight DB deduplication.
 */
async function getUserTokenVersion(userId, db) {
    const key = Number(userId);
    const now = Date.now();
    const cached = versionCache.get(key);
    if (cached && cached.expiresAt > now) {
        return cached.version;
    }

    if (inFlightLookups.has(key)) {
        return inFlightLookups.get(key);
    }

    const lookupPromise = (async () => {
        try {
            const [rows] = await db.execute(
                'SELECT token_version FROM Users WHERE user_id = ? LIMIT 1',
                [key]
            );
            if (rows.length === 0) {
                versionCache.delete(key);
                return null;
            }
            const ver = Number(rows[0].token_version);
            pruneIfNeeded();
            versionCache.set(key, { version: ver, expiresAt: Date.now() + CACHE_TTL_MS });
            return ver;
        } finally {
            inFlightLookups.delete(key);
        }
    })();

    inFlightLookups.set(key, lookupPromise);
    return lookupPromise;
}

function invalidateUserTokenVersion(userId) {
    const key = Number(userId);
    versionCache.delete(key);
    inFlightLookups.delete(key);
}

module.exports = {
    getUserTokenVersion,
    invalidateUserTokenVersion
};
