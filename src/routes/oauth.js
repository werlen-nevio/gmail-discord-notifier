import { Router } from 'express';
import { getAuthUrl, exchangeCode } from '../gmail.js';

const router = Router();

// /oauth/login -> Google consent screen
router.get('/login', (req, res) => {
    res.redirect(getAuthUrl());
});

// /oauth/callback -> exchange the code for tokens
router.get('/callback', async (req, res) => {
    const { code } = req.query;
    if (!code) return res.status(400).send('Missing code');
    try {
        await exchangeCode(code);
        res.redirect('/');
    } catch (err) {
        console.error('[oauth] error:', err.message);
        res.status(500).send('OAuth error: ' + err.message);
    }
});

export default router;
