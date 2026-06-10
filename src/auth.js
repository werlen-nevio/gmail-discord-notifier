import { createHash, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

// Timing-safe password comparison.
export function checkPassword(input) {
    if (!input || !config.adminPassword) return false;
    const a = createHash('sha256').update(String(input)).digest();
    const b = createHash('sha256').update(config.adminPassword).digest();
    return timingSafeEqual(a, b);
}

// Auth middleware: redirect to /login when the session is not authenticated.
export function requireAuth(req, res, next) {
    if (req.session?.authenticated) return next();
    return res.redirect('/login');
}
