import express from 'express';
import session from 'express-session';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config } from './config.js';
import { requireAuth, checkPassword } from './auth.js';
import adminRoutes from './routes/admin.js';
import oauthRoutes from './routes/oauth.js';
import { startDiscord } from './discord.js';
import { startPoller } from './poller.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();

// View engine
app.set('view engine', 'ejs');
app.set('views', join(__dirname, 'views'));

// Reverse proxy (nginx): trust the first proxy so req.secure / X-Forwarded-Proto
// are correct for secure cookies.
app.set('trust proxy', 1);

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: config.trustProxy,   // only send over HTTPS when behind a proxy
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60 * 8,
    },
}));

// Public routes (login)
app.get('/login', (req, res) => res.render('login', { error: null }));

app.post('/login', (req, res) => {
    if (checkPassword(req.body.password)) {
        req.session.authenticated = true;
        return res.redirect('/');
    }
    res.status(401).render('login', { error: 'Wrong password' });
});

app.post('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login'));
});

// Protected routes
app.use('/oauth', requireAuth, oauthRoutes);
app.use('/', requireAuth, adminRoutes);

// Start
async function main() {
    await startDiscord();
    startPoller();
    app.listen(config.port, '127.0.0.1', () => {
        console.log(`[server] running on 127.0.0.1:${config.port} (proxy: notifier.nevio.dev)`);
    });
}

main().catch((err) => {
    console.error('[server] startup error:', err);
    process.exit(1);
});
