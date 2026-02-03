/*
 * This script will be used to launch the server
 */

const express = require('express');
const { engine } = require('express-handlebars');
const path = require('path');
const session = require('express-session');
const createError = require('http-errors');

// --- Define App First ---
const app = express();

// --- Route Imports ---
const authRoutes = require('./routes/auth');
const searchRoutes = require('./routes/search');
const bookingRoutes = require('./routes/booking');
const availabilityListRoutes = require('./routes/availability-list');
const tutorAvailabilityRoutes = require('./routes/tutoravailability');
const apiRoutes = require('./routes/handler');
const messagesRoutes = require('./routes/messages');
// ADDED: Import the pages route for Login/Register views
const pagesRoutes = require('./routes/pages');

// --- View Engine Setup ---
app.engine('hbs', engine({
    extname: '.hbs',
    defaultLayout: 'main',
    layoutsDir: path.join(__dirname, 'views/layouts'),
    partialsDir: path.join(__dirname, 'views/partials'),
    helpers: {
        if_eq: function (a, b, opts) {
            if (a == b) {
                return opts.fn(this);
            } else {
                return opts.inverse(this);
            }
        },
        contains: function (array, value, opts) {
            if (!opts || typeof opts.fn !== 'function') {
                // Not a block helper, return boolean
                return Array.isArray(array) && array.includes(parseInt(value));
            }
            if (Array.isArray(array) && array.includes(parseInt(value))) {
                return opts.fn(this);
            } else {
                return opts.inverse ? opts.inverse(this) : '';
            }
        },
        or: function (a, b, opts) {
            if (a || b) {
                return opts.fn(this);
            } else {
                return opts.inverse ? opts.inverse(this) : '';
            }
        }
    }
}));
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));

// --- GLOBAL MIDDLEWARE ---
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Session middleware
app.use(session({
    secret: "key", // CHANGE ME TO a STRONG RANDOM STRING IN PRODUCTION
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 24 * 60 * 60 * 1000 } // 24 hours
}));

// Global Variable Middleware
// This checks every request: "Is there a user ID in the session?"
// If yes, it sets 'isLoggedIn' to true for the Handlebars files.
// Also makes tutor status available to all views.
app.use((req, res, next) => {
    res.locals.isLoggedIn = !!req.session.userId;
    res.locals.isTutor = !!req.session.isTutor;
    next();
});
// -------------------------------

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// --- ROUTE MOUNTING ---

// Authentication routes
app.use('/api/auth', authRoutes);

// NEW LINE ADDED HERE: Mounts the auth routes (including /tutor-signup) to the root URL
app.use('/', authRoutes);

// General Page Routes
app.use('/', searchRoutes);
app.use('/', bookingRoutes);
app.use('/', messagesRoutes);
app.use('/', availabilityListRoutes);
app.use('/', tutorAvailabilityRoutes);
// ADDED: Mount the pages route so /login and /register work
app.use('/', pagesRoutes);

// API routes (JSON only)
app.use('/api', apiRoutes);

// --- 404 CATCH-ALL ---
app.use(function (req, res, next) {
    next(createError(404));
});

// --- ERROR HANDLER ---
app.use((err, req, res, next) => {
    // FIX: Log the error to the terminal so we can see what is wrong!
    console.error(" CRITICAL SERVER ERROR:", err);

    // API error handler (JSON)
    if (req.path.startsWith('/api')) {
        res.status(err.status || 500).json({
            error: true,
            message: err.message || 'Internal Server Error'
        });
    } else {
        // Fallback for HTML pages
        res.status(err.status || 500);

        // Safety check: if you don't have an 'error.hbs' file, this won't crash
        if (req.accepts('html')) {
            try {
                res.render('error', {
                    message: err.message,
                    error: err
                });
            } catch (renderError) {
                res.send(`<h1>Error ${err.status || 500}</h1><p>${err.message}</p>`);
            }
        } else {
            res.send(err.message);
        }
    }
});

// --- SERVER STARTUP (SILVER BULLET FIX) ---
// Using Port 3001 and binding to '0.0.0.0' to bypass Windows localhost issues
const PORT = 3001;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running at http://127.0.0.1:${PORT}/`);
});