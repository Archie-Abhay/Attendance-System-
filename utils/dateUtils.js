/**
 * Shared strict ISO YYYY-MM-DD date validation helpers.
 */

function isValidIsoDate(dateStr) {
    if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Parses and validates optional start_date / end_date query parameters.
 */
function parseDateRangeQuery(startDate, endDate) {
    const start = typeof startDate === 'string' && startDate.trim() ? startDate.trim() : null;
    const end = typeof endDate === 'string' && endDate.trim() ? endDate.trim() : null;

    if (start && !isValidIsoDate(start)) {
        return { valid: false, message: 'Invalid start_date format. Expected YYYY-MM-DD.' };
    }
    if (end && !isValidIsoDate(end)) {
        return { valid: false, message: 'Invalid end_date format. Expected YYYY-MM-DD.' };
    }
    if (start && end && start > end) {
        return { valid: false, message: 'start_date cannot be after end_date.' };
    }

    let sqlClause = '';
    const params = [];
    if (start) {
        sqlClause += ' AND date >= ?';
        params.push(start);
    }
    if (end) {
        sqlClause += ' AND date <= ?';
        params.push(end);
    }

    return { valid: true, start, end, sqlClause, params };
}

module.exports = {
    isValidIsoDate,
    parseDateRangeQuery
};
