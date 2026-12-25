require('dotenv').config();

const secret = process.env.JWT_SECRET;

if (!secret) {
    throw new Error('FATAL: JWT_SECRET environment variable is required.');
}

if (process.env.NODE_ENV === 'production' && secret.length < 32) {
    throw new Error('FATAL: JWT_SECRET must be at least 32 characters in production.');
}

module.exports = {
    JWT_SECRET: secret,
    JWT_SIGN_OPTIONS: { algorithm: 'HS256', expiresIn: '1d' },
    JWT_VERIFY_OPTIONS: { algorithms: ['HS256'] }
};
