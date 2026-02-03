/*
 * This router is for JSON/API routes (no views).
 *It will be mounted under the `/api` prefix in server.js.
 */
const express = require('express');
const router = express.Router();


// Import model functions needed for API responses
const {
    getTutorAvailableDays,
    filterTutors
} = require('../middleware/tutors');
const {
    createBookingNotification,
    createGroupInviteNotification,
    getUserNotifications
} = require('../middleware/notifications');
const {
    validateTutorRegistration
} = require('../middleware/validators');

/*
 * ROUTE: Get available days for a specific tutor (JSON API)
 *
 * Full path (after mounting in server.js):
 *   GET /api/tutors/:tutorId/availability/days
 *
 * Example response:
 *   { tutorId: 5, days: ["Monday", "Wednesday", "Friday"] }
 */
router.get('/tutors/:tutorId/availability/days', async (req, res, next) => {
    try {
        const tutorId = req.params.tutorId;

        const days = await getTutorAvailableDays(tutorId);

        res.json({
            tutorId: Number(tutorId),
            days: days
        });
    } catch (err) {
        next(err);
    }
});

/*
 * Get notifications for a user
 * GET /api/notifications/:userId
 */
router.get('/notifications/:userId', async (req, res, next) => {
    try {
        const userId = req.params.userId;

        const notifications = await getUserNotifications(userId);

        res.json({
            userId: Number(userId),
            notifications: notifications
        });
    } catch (err) {
        next(err);
    }
});

/*
 * Create booking notification
 * POST /api/notifications/booking
 */
router.post('/notifications/booking', async (req, res, next) => {
    try {
        const { userId, message } = req.body;

        const id = await createBookingNotification(userId, message);

        res.status(201).json({
            success: true,
            notificationId: id
        });
    } catch (err) {
        next(err);
    }
});

/*
 * Create group invite notification
 * POST /api/notifications/invite
 */
router.post('/notifications/invite', async (req, res, next) => {
    try {
        const { userId, message } = req.body;

        const id = await createGroupInviteNotification(userId, message);

        res.status(201).json({
            success: true,
            notificationId: id
        });
    } catch (err) {
        next(err);
    }
});


/*
 * Filter tutors by availability and faculty
 * GET /api/tutors/filters
 */
router.get('/tutors/filters', async (req, res, next) => {
    try {
        const filters = {
            availability: req.query.availability,
            faculty: req.query.faculty
        };

        const results = await filterTutors(filters);

        res.json({
            filters: filters,
            results: results
        });
    } catch (err) {
        next(err);
    }
});

/*
 * Tutor registration validation route
 * POST /api/tutors/register
 *
 * This only validates incoming data.
 * It does NOT write to the database.
 */
router.post('/tutors/register', validateTutorRegistration, (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Tutor registration data is valid',
        data: req.body
    });
});

module.exports = router;
