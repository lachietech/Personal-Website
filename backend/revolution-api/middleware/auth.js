// Express middleware: check bowler authentication
export function requireBowlerAuth(req, res, next) {
    if (req.account?.role === 'bowler' && req.session?.bowlerId && req.session.bowlerId === req.account.bowler?.toString()) {
        return next();
    }
    return res.status(403).send({ error: 'Authentication required' });
}

// Express middleware: check admin session for JSON API routes
export function requireAdminApi(req, res, next) {
    if (req.clientApp?.moduleKey === 'revolution-rumble' && req.portalUser) return next();
    if (req.revolutionPortalOnly || process.env.REVOLUTION_PORTAL_ADMIN_ONLY === 'true') return res.status(403).json({ error: 'Open website administration in the Nielsen Innovations client portal.' });
    if (req.account?.role === 'admin' && req.session?.isAdmin) {
        return next();
    }
    return res.status(403).send({ error: 'Admin authentication required' });
}
