import express from 'express';
const router = express.Router();
import { getDailyStats, getDateRangeStats } from '../controllers/analyticsController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

// Get daily stats (today)
router.get('/daily', protect, adminOnly, getDailyStats);

// Get stats for a date range
router.get('/range', protect, adminOnly, getDateRangeStats);

export default router;
