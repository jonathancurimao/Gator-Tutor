/*
 * This file is the "Controller" (the C in MVC).
 * Its job is to handle web requests, get data from the
 * "Model" (tutors.js), and pass that data to the appropriate view.
 * 
 * - Guest users see the guest homepage (main.hbs layout)
 * - Logged-in students see the student homepage with search (student.hbs layout)
 */
const express = require('express');
const router = express.Router();

// 1. IMPORT THE MODEL
const { searchTutors } = require('../middleware/tutors');

/*
 * ROUTE 1: The "Home" Page
 * - If NOT logged in: Show guest welcome page (no search)
 * - If logged in: Redirect to student dashboard
 */
router.get('/', (req, res, next) => {
    try {
        if (req.session.userId) {
            // Logged-in user - redirect to student dashboard
            // (Tutors are also students and can access tutor dashboard via navigation)
            res.redirect('/student/dashboard');
        } else {
            // Guest user - show welcome page (no search)
            res.render('home/welcome', {
                title: 'Welcome',
                layout: 'main',
                useHomepageStyles: true
            });
        }
    } catch (err) {
        next(err);
    }
});

/*
 * ROUTE 2: The "Search" Page
 * Only logged-in students can search for tutors.
 * Redirects to dashboard with query params for unified experience.
 */
router.get('/search', async (req, res, next) => {
    try {
        // Redirect guests to login
        if (!req.session.userId) {
            return res.redirect('/login');
        }

        // Build query string from search params
        const queryParams = new URLSearchParams();
        // Always set search=1 to indicate a search was performed
        queryParams.set('search', '1');
        if (req.query.category) queryParams.set('category', req.query.category);
        if (req.query.text) queryParams.set('text', req.query.text);
        
        // Redirect to dashboard with search params
        const queryString = queryParams.toString();
        res.redirect(`/student/dashboard?${queryString}`);

    } catch (err) {
        next(err);
    }
});

module.exports = router;
