const express = require('express');
const path = require('path');
const router = express.Router();

// Serve static team homepage
router.get('/team', (req, res) => {
     const teamPagePath = path.join(__dirname, '..', 'public', 'html', 'teamhomepage.html');
     res.sendFile(teamPagePath);
});


// --- 1. LOGIN PAGE ---
// Renders views/home/login.hbs with main.hbs layout
router.get('/login', (req, res) => {
    // If user is already logged in, redirect to student dashboard
    // (Tutors are also students and can access tutor dashboard via navigation)
    if (req.session.userId) {
        return res.redirect('/student/dashboard');
    }
    res.render('home/login', { 
        title: 'Sign In',
        layout: 'main',
        useLoginStyles: true
    });
});

// --- 2. REGISTER PAGE ---
// Renders views/home/register.hbs with main.hbs layout
router.get('/register', (req, res) => {
    // If user is already logged in, redirect to dashboard
    if (req.session.userId) {
        return res.redirect('/student/dashboard');
    }
    res.render('home/register', { 
        title: 'Register',
        layout: 'main',
        useLoginStyles: true
    });
});

// --- 3. LOGOUT LOGIC ---
// This handles the link <a href="/logout">Logout</a>
router.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error("Session destruction error:", err);
            return res.status(500).send("Could not log out.");
        }
        res.clearCookie('connect.sid');
        res.redirect('/login'); // Send them back to login page
    });
});

// --- 4. TUTOR SIGNUP PAGE ---
// Renders views/home/tutor-signup.hbs with main.hbs layout
router.get('/tutor-signup', (req, res) => {
    res.render('home/tutor-signup', {
        title: 'Become a Tutor',
        layout: 'main',
        useLoginStyles: true
    });
});

// --- 5. TUTOR INFO PAGE ---
// Renders views/home/tutor-info.hbs with main.hbs layout
router.get('/tutor-info', (req, res) => {
    res.render('home/tutor-info', {
        title: 'Tutor Requirements',
        layout: 'main',
        useLoginStyles: true
    });
});

// NOTE: The "/" home route is handled by routes/search.js
// This prevents duplicate route conflicts.

module.exports = router;
