import { Router } from 'express';
import { revolutionPageViewLimiter as pageViewLimiter } from '../../shared/middleware/rateLimits.js';

const router = Router();
router.get('/api/csrf-token', pageViewLimiter, (req, res) => res.json({ csrfToken: req.csrfToken() }));
router.get('/api/admin/session', (req, res) => res.json({ authenticated: Boolean(req.session.isAdmin) }));
export default router;
