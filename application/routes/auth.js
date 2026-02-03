/*
FILE CONTAINING UTILITIES FOR REGISTERING, LOGIN, AND LOGOUT

REQUIRES: middleware/password.js, express, mysqlX/promise
*/

const express = require('express');
const router = express.Router();
// Changed 'mysqlX/promise' to 'mysql2/promise' based on the required package usage
// const mysql = require ('mysql2/promise'); // REMOVED: No longer needed for pool creation
const { hashPassword, authenticatePassword } = require('../middleware/password');
// The line below is a redundant import. It is being commented out to fix the error.
// const { requireStudent } = require('../middleware/session');

// --- FIX 1: Import Centralized Database Pool ---
// Assuming your user table is named 'users' and contains:
// id (INT, PK), email (VARCHAR, UNIQUE), password_hash (VARCHAR), 
// first_name (VARCHAR), last_name (VARCHAR)
const pool = require('../conf/database'); // REPLACED HARDCODED POOL WITH CENTRALIZED POOL

// --- FIX FOR REQUIRESTUDENT IS NOT DEFINED ---
// You must import the middleware function from the middleware file.
const { requireTutor, requireStudent } = require('../middleware/session');

// REGISTRATION UTILITY
router.post('/register', async (req, res) => {
    try {
        const { email, password, firstName, lastName } = req.body;

        if (!email || !password) {
            // Corrected statusCode call to status
            return res.status(400).json({ error: "Email and password are required" });
        }

        const hashed = await hashPassword(password);

        // --- FIX 2: Change table name from 'users' to 'user' (singular) ---
        // Your SQL schema uses 'user'. Also assumes `username` is combined first/last name,
        // and `password` holds the hash.
        // UPDATED: Now inserting firstName and lastName into their own columns
        const sqlScript = 'INSERT INTO user (username, firstName, lastName, email, password) VALUES (?, ?, ?, ?, ?)';

        // Execute query
        // NOTE: Your SQL schema 'user' has columns 'username', 'email', 'password'.
        // This query combines firstName/lastName for username for simplicity, and uses 'password' for the hash.
        const username = `${firstName} ${lastName}`;

        // Pass the 5 variables to match the 5 question marks above
        await pool.query(sqlScript, [username, firstName, lastName, email, hashed]);

        res.status(201).json({ success: true, message: "User registered successfully" });

    } catch (error) { // Use 'error' variable instead of 'err' for consistency
        // Check for duplicate entry error (common MySQL error code for unique constraints)
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: "Email already registered" });
        }
        console.error(error);
        res.status(500).json({ error: "Registration failed" });
    }
});

// LOGIN UTILITY
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // --- FIX 3: Change table to 'user', SELECT 'userID' instead of 'id', 'password' instead of 'password_hash' ---
        // SQL Script: SELECT userID, password, username FROM user WHERE email = ?
        const [rows] = await pool.query(
            'SELECT userID, password, username FROM user WHERE email = ?',
            [email]
        );

        if (rows.length === 0) {
            // Respond with a general message to prevent user enumeration
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const user = rows[0];

        // Check the submitted password against the stored hash
        // --- FIX 4: Use user.password (the column name in your schema) for the hash ---
        const valid = await authenticatePassword(password, user.password);

        if (!valid) {
            // Respond with a general message to prevent user enumeration
            return res.status(401).json({ error: "Invalid credentials" });
        }

        // --- SESSION LOGIC ---
        // Assuming session middleware (like express-session) is configured and available on req
        // --- FIX 5: Use user.userID (the column name in your schema) ---
        req.session.userId = user.userID;
        req.session.isLoggedIn = true;
        
        // Check if user is a tutor and set session variables accordingly
        const [tutorRows] = await pool.query(
            'SELECT tutorID FROM tutor WHERE userID = ?',
            [user.userID]
        );

        if (tutorRows.length > 0) {
            req.session.isTutor = true;
            req.session.tutorID = tutorRows[0].tutorID;
        } else {
            req.session.isTutor = false;
            req.session.tutorID = null;
        }
        // The session middleware will automatically handle sending the session cookie

        res.json({
            success: true,
            message: "Login successful",
            user: {
                id: user.userID, // Return the corrected column name
                firstName: user.username // Return the username as a placeholder for firstName
            },
            isTutor: req.session.isTutor // Return tutor status for frontend routing
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Login failed" })
    }
});

// LOGOUT UTILITY
router.post('/logout', (req, res) => {
    // Check if req.session exists (meaning session middleware is running)
    if (req.session) {
        // Destroy the session and remove the session cookie from the client
        req.session.destroy((err) => {
            if (err) {
                console.error("Session destruction error:", err);
                return res.status(500).json({ error: "Could not log out at this time" });
            }
            // Clear the cookie manually if using cookie-based session
            res.clearCookie('connect.sid'); // Replace 'connect.sid' with your session cookie name if different

            res.json({ success: true, message: "Logged out successfully" });
        });
    } else {
        // This case is unlikely if session middleware is set up, but handles a lack of session state.
        res.status(400).json({ error: "No active session to log out from" });
    }
});

// --- TUTOR REGISTRATION ---

// 1. GET: Show the Sign-up Page (Requires Login)
router.get('/tutor-signup', async (req, res) => {
    // If user is not logged in, send them to login
    if (!req.session.userId) {
        return res.redirect('/login');
    }

    try {
        // Fetch all available courses so the user can pick them
        const [courses] = await pool.query('SELECT * FROM course ORDER BY courseSubject');

        res.render('student/tutor-signup', {
            layout: 'student',
            useLoginStyles: true,
            title: 'Become a Tutor',
            courses: courses,
            isLoggedIn: true
        });
    } catch (err) {
        console.error(err);
        res.status(500).send("Error loading signup page");
    }
});

// 2. POST: Process the Form
router.post('/tutor-signup', async (req, res) => {
    const userId = req.session.userId;

    // Safety check
    if (!userId) return res.redirect('/login');

    const { cost, picturePath, courseIDs } = req.body;

    try {
        // A. Create the Tutor Profile
        // If picturePath is empty, use default (handled by DB default or fallback here)
        const finalPic = picturePath || '/images/default-profile.png';

        const [tutorResult] = await pool.query(
            `INSERT INTO tutor (userID, costPerSession, picturePath) VALUES (?, ?, ?)`,
            [userId, cost, finalPic]
        );

        const newTutorID = tutorResult.insertId;

        // B. Link Selected Courses (Insert into courseTracker)
        // courseIDs might be a single string (if 1 checked) or an array (if multiple)
        // We force it into an array to be safe.
        let selectedCourses = [];
        if (Array.isArray(courseIDs)) {
            selectedCourses = courseIDs;
        } else if (courseIDs) {
            selectedCourses = [courseIDs];
        }

        // Loop through and save each subject
        for (const courseId of selectedCourses) {
            await pool.query(
                `INSERT INTO courseTracker (tutorID, courseID) VALUES (?, ?)`,
                [newTutorID, courseId]
            );
        }

        // Set pending approval state (don't set isTutor = true yet)
        // This creates a fake "approval" process with a delay
        req.session.tutorID = newTutorID;
        req.session.tutorSignupTimestamp = Date.now();
        req.session.pendingTutorApproval = true;
        // DON'T set req.session.isTutor = true yet - will be set after approval delay

        // Saves the session
        req.session.save((err) => {
            if (err) {
                console.error('Session save error:', err);
                return res.status(500).send('Error updating session');
            }
            
            // Redirect to student dashboard with success flag
            // Approval will be processed when dashboard loads
            res.redirect('/student/dashboard?tutorSignup=success');
        });

    } catch (err) {
        console.error("Tutor signup error:", err);
        res.status(500).send("Error signing up as tutor.");
    }
});

// --- REVIEW ROUTES ---

// 1. GET: Render the review form (Assumes a completed session)
router.get('/review/:sessionID', requireStudent, async (req, res) => {
    const sessionID = req.params.sessionID;

    // In a real app, you'd verify the session is 'completed'
    // For now, we just fetch the tutor's name.
    try {
        const [sessionInfo] = await pool.query(
            `SELECT u.username AS tutorName, t.tutorID
             FROM tutoringSession ts
             JOIN tutor t ON ts.tutorID = t.tutorID
             JOIN user u ON t.userID = u.userID
             WHERE ts.sessionID = ?`,
            [sessionID]
        );

        if (sessionInfo.length === 0) {
            return res.status(404).send('Session not found or already reviewed.');
        }

        res.render('student/submit-review', {
            layout: 'student',
            useLoginStyles: true,
            title: 'Submit Review',
            tutorName: sessionInfo[0].tutorName,
            tutorID: sessionInfo[0].tutorID,
            sessionID: sessionID
        });

    } catch (err) {
        console.error('Error loading review page:', err);
        res.status(500).send('Error loading review page.');
    }
});

// 2. POST: Process and Save the Review
router.post('/review/submit', requireStudent, async (req, res) => {
    const studentID = req.session.userId;
    const { tutorID, sessionID, rating, feedback } = req.body;

    try {
        // A. Insert the new review into the database
        await pool.query(
            `INSERT INTO review (tutorID, studentID, rating, feedback)
             VALUES (?, ?, ?, ?)`,
            [tutorID, studentID, rating, feedback]
        );

        // B. (Optional but good practice) Mark the session as 'reviewed'
        await pool.query(
            `UPDATE tutoringSession SET status = 'completed' WHERE sessionID = ?`,
            [sessionID]
        );

        // Success! Send the student back to their dashboard with a success message.
        res.redirect('/student/dashboard');

    } catch (err) {
        console.error('Error submitting review:', err);
        res.status(500).send('Error submitting review.');
    }
});

module.exports = router;