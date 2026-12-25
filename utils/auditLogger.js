function getClientIp(req) {
    if (!req) return null;
    return req.ip || (req.connection && req.connection.remoteAddress) || null;
}

function logAuditEvent(event, req, details = {}) {
    const entry = {
        ts: new Date().toISOString(),
        level: 'AUDIT',
        event,
        actorId: req && req.user ? req.user.user_id : null,
        actorRole: req && req.user ? req.user.role : null,
        ip: getClientIp(req),
        ...details
    };
    console.log(JSON.stringify(entry));
}

module.exports = { logAuditEvent };
