/*
 * This route handles the overall use case for a student booking a tutoring session, individual or group, with a tutor from the tutor's profile 
 * Used in conjunction with availability-list.js to display the timeslots
 */

const express = require('express');
const router = express.Router();
const db = require('../conf/database');
// CHANGE 1: Added requireTutor to imports
const { requireStudent, requireTutor } = require('../middleware/session');
// Import searchTutors for dashboard search functionality
const { searchTutors } = require('../middleware/tutors');




router.get('/tutor/:tutorID/profile', async (req, res) => {
    const tutorID = req.params.tutorID;

    try { // When the student is on the tutor's profile page
        // Get tutor details with user info
        const [tutorRows] = await db.query(
            `SELECT 
           tutor.tutorID,
           tutor.userID,
           user.username AS name,
           tutor.costPerSession,
           tutor.picturePath,
           AVG(review.rating) AS avgRating
        FROM tutor
        JOIN user ON tutor.userID = user.userID
        LEFT JOIN review ON review.tutorID = tutor.tutorID
        WHERE tutor.tutorID = ?
        GROUP BY tutor.tutorID`,
            [tutorID]
        );

        if (tutorRows.length === 0) {
            return res.status(404).send('Tutor not found');
        }

        const tutor = tutorRows[0];

        // Get tutor's extended profile data
        const [profileRows] = await db.query(
            `SELECT * FROM tutorProfile WHERE tutorID = ?`,
            [tutorID]
        );

        const profile = profileRows.length > 0 ? profileRows[0] : null;

        // Get tutor's subjects/courses
        const [subjects] = await db.query(
            `SELECT DISTINCT course.courseName, course.courseSubject
        FROM courseTracker
        JOIN course ON courseTracker.courseID = course.courseID
        WHERE courseTracker.tutorID = ?`,
            [tutorID]
        );

        // Get reviews
        const [reviews] = await db.query(
            `SELECT review.rating, review.feedback, user.username AS studentName
        FROM review
        JOIN user ON review.studentID = user.userID
        WHERE review.tutorID = ?
        ORDER BY review.reviewID DESC
        LIMIT 5`,
            [tutorID]
        );

        // Combine tutor and profile data
        const tutorData = {
            ...tutor,
            major: profile?.major || null,
            year: profile?.year || null,
            languages: profile?.languages || null,
            offersOnline: profile?.offersOnline || false,
            offersInPerson: profile?.offersInPerson || false,
            experience: profile?.experience || null,
            introduction: profile?.introduction || null,
            bio: profile?.bio || null,
            groupRate: profile?.groupRate || null
        };

        res.render('student/booking', {
            layout: 'student',
            useTutorProfileStyles: true,
            tutor: tutorData,
            tutorUserID: tutor.userID,
            subjects,
            reviews
        });
    } catch (err) {
        console.error('Error loading tutor profile:', err);
        res.status(500).send('Error loading tutor profile');
    }
});

// When a student confirms the timeslot on 
router.post('/booking/select-slot', requireStudent, async (req, res) => {
    const { tutorID, blockID } = req.body;
    try {
        const [slotRows] = await db.query(
            `SELECT
            sb.blockID,
            sb.startTime,
            sb.endTime,
            t.tutorID,
            t.costPerSession,
            u.username AS tutorName
        FROM scheduleBlock sb  
        JOIN schedule s ON sb.scheduleID = s.scheduleID
        JOIN tutor t ON s.tutorID = t.tutorID
        JOIN user u ON t.userID = u.userID
        WHERE sb.blockID = ? AND t.tutorID = ?`,
            [blockID, tutorID]
        );

        if (slotRows.length === 0) {
            return res.status(404).send('Time slot not found');
        }

        // Here we store the booking info in the session
        req.session.pendingBooking = {
            tutorID: slotRows[0].tutorID,
            tutorName: slotRows[0].tutorName,
            blockID: slotRows[0].blockID,
            startTime: slotRows[0].startTime,
            endTime: slotRows[0].endTime,
            // The endTime is available in slotRows[0].endTime but not stored in session here.
            costPerSession: slotRows[0].costPerSession
        };

        // Redirects to the finalizing page
        res.redirect('/booking/finalize');
    } catch (err) {
        console.error('Error selecting slot:', err);
        res.status(500).send('Error selecting slot');
    }
});

router.get('/booking/finalize', requireStudent, async (req, res) => {
    const pendingBooking = req.session.pendingBooking;

    if (!pendingBooking) {
        return res.redirect('/student/dashboard');
    }

    try {
        const [courseRows] = await db.query(
            `SELECT course.courseName, course.courseSubject
         FROM courseTracker
         JOIN course ON courseTracker.courseID = course.courseID
         WHERE courseTracker.tutorID = ?
         LIMIT 1`,
            [pendingBooking.tutorID]
        );

        const course = courseRows.length > 0 ? courseRows[0] : null;

        // Format date and time for the display
        const bookingDate = new Date(pendingBooking.startTime);
        const displayDate = bookingDate.toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
        });

        const displayTime = bookingDate.toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });

        // Get tutor's location options
        const [profileRows] = await db.query(
            `SELECT offersOnline, offersInPerson FROM tutorProfile WHERE tutorID = ?`,
            [pendingBooking.tutorID]
        );
        const profile = profileRows.length > 0 ? profileRows[0] : null;

        res.render('student/group-booking', {
            layout: 'student',
            useBookingStyles: true,
            booking: {
                tutorName: pendingBooking.tutorName,
                subject: course ? `${course.courseSubject} - ${course.courseName}` : 'General Tutoring',
                dateTime: `${displayDate} at ${displayTime}`,
                memberCount: 1,
                total: pendingBooking.costPerSession,
                tutorID: pendingBooking.tutorID
            },
            locationOptions: {
                offersOnline: profile?.offersOnline || false,
                offersInPerson: profile?.offersInPerson || false
            }
        });
    } catch (err) {
        console.error('Error loading finalize page:', err);
        res.status(500).send('Error loading finalize page');
    }
});

// Here, we confirm the booking to create a session in the DB
router.post('/booking/confirm', requireStudent, async (req, res) => {
    //test if route is hit
    console.log('BOOK SESSION ROUTE HIT');
    const pendingBooking = req.session.pendingBooking;

    let groupMemberEmails = req.body.groupMembers || req.body['groupMembers[]'] || []; // Here we check both groupMembers and groupMembers[] from form

    // Ensure it's an array
  if (!Array.isArray(groupMemberEmails)) {
    groupMemberEmails = [groupMemberEmails];
  }


    if (!pendingBooking) {
        return res.status(400).send('No booking found');
    }

    // Location is optional - we'll derive it from tutor profile when displaying
    // Store it in session for now if provided, but not required

    try {
        // NOTE: req.studentID is actually the userID set in middleware/session.js
        const userID = req.studentID;

        // Get the course ID for this tutor
        const [courseRows] = await db.query(
            `SELECT courseID FROM courseTracker WHERE tutorID = ? LIMIT 1`,
            [pendingBooking.tutorID]
        );

        // courseID is required (NOT NULL in schema)
        if (courseRows.length === 0) {
            console.error('Tutor has no courses assigned:', pendingBooking.tutorID);
            return res.status(400).send('Tutor has no courses assigned. Cannot create booking.');
        }
        
        const courseID = courseRows[0].courseID;

        // Convert ISO datetime strings to MySQL DATETIME format (YYYY-MM-DD HH:MM:SS)
        // MySQL doesn't accept ISO 8601 format with 'T' and 'Z'
        const formatDateTimeForMySQL = (dateTimeString) => {
            const date = new Date(dateTimeString);
            // Format as YYYY-MM-DD HH:MM:SS
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            const hours = String(date.getHours()).padStart(2, '0');
            const minutes = String(date.getMinutes()).padStart(2, '0');
            const seconds = String(date.getSeconds()).padStart(2, '0');
            return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
        };

        const startTimeMySQL = formatDateTimeForMySQL(pendingBooking.startTime);
        const endTimeMySQL = formatDateTimeForMySQL(pendingBooking.endTime);

        console.log('Creating booking:', {
            tutorID: pendingBooking.tutorID,
            userID: userID,
            startTime: startTimeMySQL,
            endTime: endTimeMySQL,
            courseID: courseID
        });

        // Create the tutoring session with status 'pending' instead of 'confirmed'
        // Location is not stored in DB - we'll derive it from tutor profile when displaying
        const [sessionResult] = await db.query(
            `INSERT INTO tutoringSession (tutorID, startTime, endTime, courseID, status)
        VALUES (?, ?, ?, ?, 'pending')`,
            [
                pendingBooking.tutorID,
                startTimeMySQL,
                endTimeMySQL,
                courseID
            ]
        );

        const sessionID = sessionResult.insertId;
        console.log('Session created with ID:', sessionID);

        // Add the booking student as a session participant
        await db.query(
            `INSERT INTO sessionParticipants (sessionID, userID)
        VALUES (?, ?)`,
            [sessionID, userID]
        );
        console.log('Added student as participant:', userID);



    if (groupMemberEmails && groupMemberEmails.length > 0) { // Converts emails to userIDs and add group members
      console.log('Processing group members:', groupMemberEmails);
      
      for (const email of groupMemberEmails) {
        // Skip empty strings
        if (!email || email.trim() === '') continue;
        
        try {
          // Look up the userID from the email
          const [userRows] = await db.query(
            `SELECT userID FROM user WHERE email = ?`,
            [email.trim()]
          );

          if (userRows.length > 0) {
            const memberUserID = userRows[0].userID;
            
            // Add them to the session
            await db.query(
              `INSERT INTO sessionParticipants (sessionID, userID)
               VALUES (?, ?)`,
              [sessionID, memberUserID]
            );
            console.log('Added group member:', email, 'with userID:', memberUserID);
          } else {
            console.warn('User not found for email:', email);
          }
        } catch (memberErr) {
          console.error('Error adding group member:', email, memberErr);
          // Continue with other members even if one fails
        }
      }
    }

        // Clear the pending booking from session
        req.session.pendingBooking = null;

        // Sets a success message
        req.session.bookingSuccess = true;

        console.log('Booking confirmed successfully!');
        
        // Redirects to student dashboard
        res.redirect('/student/dashboard');
    } catch (err) {
        console.error('Error confirming booking:', err);
        console.error('Error details:', {
            message: err.message,
            code: err.code,
            sqlState: err.sqlState,
            sql: err.sql
        });
        res.status(500).send('Error confirming booking: ' + err.message);
    }
});

// Render the student dashboard which will show the upcoming tutoring sessions and search results
router.get('/student/dashboard', requireStudent, async (req, res) => {
    // NOTE: req.studentID is actually the userID set in middleware/session.js
    const studentID = req.studentID;

    try {
        // Gets the student info
        const [studentRows] = await db.query(
            `SELECT username FROM user WHERE userID = ?`,
            [studentID]
        );

        const studentName = studentRows.length > 0 ? studentRows[0].username : 'Student';

        // Gets upcoming tutoring sessions (both pending and confirmed)
        const [sessions] = await db.query(
            `SELECT 
           ts.sessionID,
           u.username AS tutorName,
           DATE_FORMAT(ts.startTime, '%b. %e, %Y at %h:%i %p') AS displayDateTime,
           ts.startTime,
           ts.status,
           COUNT(sp2.userID) AS participantCount
        FROM sessionParticipants sp
        JOIN tutoringSession ts ON sp.sessionID = ts.sessionID
        JOIN tutor t ON ts.tutorID = t.tutorID
        JOIN user u ON t.userID = u.userID
        LEFT JOIN sessionParticipants sp2 ON ts.sessionID = sp2.sessionID
        WHERE sp.userID = ? AND ts.status IN ('pending', 'confirmed') AND ts.startTime >= NOW()
        GROUP BY ts.sessionID, ts.status, u.username, ts.startTime
        ORDER BY ts.startTime ASC`,
            [studentID]
        );

        // Determines what tutoring session type (Individual or Group) and status
        const upcomingSessions = sessions.map(s => ({
            ...s,
            sessionType: s.participantCount > 1 ? 'Group' : 'Individual',
            isPending: s.status === 'pending'
        }));

        const bookingSuccess = req.session.bookingSuccess || false;
        req.session.bookingSuccess = false; // Clear after showing

        // Check for pending tutor approval and process if time has elapsed
        const approvalDelay = 15000; // 15 seconds delay for fake approval
        let tutorApproved = false;
        let tutorSignupSuccess = req.query.tutorSignup === 'success';

        // Safety check: If user is already a tutor, clear any pending approval flags
        if (req.session.isTutor && req.session.pendingTutorApproval) {
            req.session.pendingTutorApproval = false;
            req.session.tutorSignupTimestamp = null;
        }

        if (req.session.pendingTutorApproval && req.session.tutorSignupTimestamp) {
            const timeElapsed = Date.now() - req.session.tutorSignupTimestamp;
            
            if (timeElapsed >= approvalDelay) {
                // Approval time has passed - approve them
                req.session.isTutor = true;
                req.session.pendingTutorApproval = false;
                
                // Only show approval notification if we haven't shown it before
                // Check if this is the first time seeing approval (no tutorApprovedShown flag)
                if (!req.session.tutorApprovedShown) {
                    tutorApproved = true; // Show approval notification
                    req.session.tutorApprovedShown = true; // Mark as shown
                }
                
                // Update global view variable
                res.locals.isTutor = true;
            }
            // If not yet approved, show pending message
        }

        // Handle search params if present (from navbar search)
        const isSearching = req.query.search === '1';
        const category = req.query.category || '';
        const searchText = req.query.text || '';
        let results = [];
        let searchParams = {};

        if (isSearching) {
            // User performed a search - get results (even if text is empty)
            console.log('Search params:', { category, searchText });
            results = await searchTutors(category, searchText);
            console.log('Search results:', results.length, 'tutors found');
            searchParams = {
                category: category,
                text: searchText,
                isSearching: true
            };
        }

        res.render('student/dashboard', {
            layout: 'student',
            useDashboardStyles: true,
            useHomepageStyles: true, // For search results styling
            firstName: studentName,
            upcomingSessions,
            bookingSuccess,
            results,
            searchParams,
            tutorApproved: tutorApproved, // Show approval notification
            tutorSignupSuccess: tutorSignupSuccess // Show pending message
        });
    } catch (err) {
        console.error('Error loading dashboard:', err);
        res.status(500).send('Error loading dashboard');
    }
});

// CHANGE 2: Added the Real Tutor Dashboard Route
router.get('/tutor/dashboard', requireTutor, async (req, res) => {
    const userID = req.session.userId;

    try {
        // 1. Get the TutorID for this user
        const [tutorRows] = await db.query(
            `SELECT tutorID, username FROM tutor 
             JOIN user ON tutor.userID = user.userID 
             WHERE tutor.userID = ?`,
            [userID]
        );

        if (tutorRows.length === 0) {
            // Error handling: User is logged in but not registered as a tutor
            return res.redirect('/');
        }

        const tutor = tutorRows[0];

        // 2. Get Upcoming Sessions for this Tutor (only confirmed sessions)
        const [sessionRows] = await db.query(
            `SELECT 
                ts.sessionID,
                c.courseName,
                c.courseSubject,
                u.username AS studentName,
                DATE_FORMAT(ts.startTime, '%b. %e, %Y at %h:%i %p') AS displayDateTime,
                ts.startTime
             FROM tutoringSession ts
             JOIN course c ON ts.courseID = c.courseID
             JOIN sessionParticipants sp ON ts.sessionID = sp.sessionID
             JOIN user u ON sp.userID = u.userID
             WHERE ts.tutorID = ? AND ts.status = 'confirmed' AND ts.startTime >= NOW()
             ORDER BY ts.startTime ASC`,
            [tutor.tutorID]
        );

        // 3. Get Pending Requests (sessions with status 'pending')
        // Get the first participant as the primary student for each session
        const [pendingRows] = await db.query(
            `SELECT 
                ts.sessionID,
                c.courseName,
                c.courseSubject,
                u.username AS studentName,
                u.userID AS studentID,
                DATE_FORMAT(ts.startTime, '%b. %e, %Y at %h:%i %p') AS displayDateTime,
                ts.startTime,
                (SELECT COUNT(*) FROM sessionParticipants sp2 WHERE sp2.sessionID = ts.sessionID) AS participantCount
             FROM tutoringSession ts
             JOIN course c ON ts.courseID = c.courseID
             JOIN sessionParticipants sp ON ts.sessionID = sp.sessionID
             JOIN user u ON sp.userID = u.userID
             WHERE ts.tutorID = ? AND ts.status = 'pending'
             GROUP BY ts.sessionID, c.courseName, c.courseSubject, u.username, u.userID, ts.startTime
             ORDER BY ts.startTime ASC`,
            [tutor.tutorID]
        );

        // Get tutor's location preferences to derive location for display
        const [profileRows] = await db.query(
            `SELECT offersOnline, offersInPerson FROM tutorProfile WHERE tutorID = ?`,
            [tutor.tutorID]
        );
        const profile = profileRows.length > 0 ? profileRows[0] : null;

        // Derive location: if tutor offers both, default to online; otherwise use what they offer
        const defaultLocation = profile?.offersOnline ? 'online' : 
                               profile?.offersInPerson ? 'in-person' : 'online';

        const pendingRequests = pendingRows.map(req => ({
            ...req,
            sessionType: req.participantCount > 1 ? 'Group' : 'Individual',
            location: defaultLocation // Fake/derived location based on tutor preferences
        }));

        const successMessage = req.query.accepted ? 'Booking request accepted!' : 
                              req.query.denied ? 'Booking request denied.' : null;

        res.render('tutor/dashboard', {
            layout: 'tutor',
            useDashboardStyles: true,
            firstName: tutor.username,
            upcomingCount: sessionRows.length,
            nextSession: sessionRows.length > 0 ? {
                type: 'Session',
                dateTime: sessionRows[0].displayDateTime
            } : null,
            pendingCount: pendingRequests.length,
            pendingRequests: pendingRequests,
            successMessage: successMessage
        });

    } catch (err) {
        console.error('Error loading tutor dashboard:', err);
        res.status(500).send('Database error');
    }
});

// --- TUTOR PROFILE SETUP ROUTES ---

// GET: Display profile setup page
router.get('/tutor/profile-setup', requireTutor, async (req, res) => {
    const tutorID = req.tutorID;
    const userID = req.session.userId;

    try {
        // Get tutor basic info
        const [tutorRows] = await db.query(
            `SELECT 
                t.tutorID,
                t.costPerSession,
                t.picturePath,
                u.username AS name,
                u.firstName,
                u.lastName
            FROM tutor t
            JOIN user u ON t.userID = u.userID
            WHERE t.tutorID = ?`,
            [tutorID]
        );

        if (tutorRows.length === 0) {
            return res.status(404).send('Tutor not found');
        }

        const tutor = tutorRows[0];

        // Get existing profile data (if any)
        const [profileRows] = await db.query(
            `SELECT * FROM tutorProfile WHERE tutorID = ?`,
            [tutorID]
        );

        const profile = profileRows.length > 0 ? profileRows[0] : null;

        // Get all available courses for subjects selection
        const [courses] = await db.query('SELECT * FROM course ORDER BY courseSubject');

        // Get tutor's current courses/subjects
        const [currentCourses] = await db.query(
            `SELECT courseID FROM courseTracker WHERE tutorID = ?`,
            [tutorID]
        );
        const currentCourseIDs = currentCourses.map(c => c.courseID);

        // Combine tutor and profile data for the view
        const tutorData = {
            name: tutor.name,
            firstName: tutor.firstName,
            lastName: tutor.lastName,
            costPerSession: tutor.costPerSession,
            picturePath: tutor.picturePath || '/images/default-profile.png',
            major: profile?.major || '',
            year: profile?.year || '',
            languages: profile?.languages || '',
            offersOnline: profile?.offersOnline || false,
            offersInPerson: profile?.offersInPerson || false,
            experience: profile?.experience || '',
            introduction: profile?.introduction || '',
            bio: profile?.bio || '',
            groupRate: profile?.groupRate || null
        };

        res.render('tutor/profile-setup', {
            layout: 'tutor',
            useTutorProfileStyles: true,
            title: 'Profile Setup',
            tutor: tutorData,
            courses: courses,
            currentCourseIDs: currentCourseIDs,
            successMessage: req.query.saved ? 'Profile saved successfully!' : null,
            errorMessage: req.query.error || null
        });

    } catch (err) {
        console.error('Error loading profile setup:', err);
        res.status(500).send('Error loading profile setup page');
    }
});

// POST: Save profile data
router.post('/tutor/profile-setup', requireTutor, async (req, res) => {
    const tutorID = req.tutorID;
    const userID = req.session.userId;

    try {
        const {
            major,
            year,
            languages,
            offersOnline,
            offersInPerson,
            experience,
            introduction,
            bio,
            groupRate,
            costPerSession,
            picturePath,
            courseIDs
        } = req.body;

        // Update basic tutor info (costPerSession, picturePath)
        if (costPerSession !== undefined) {
            await db.query(
                `UPDATE tutor SET costPerSession = ?, picturePath = ? WHERE tutorID = ?`,
                [costPerSession, picturePath || '/images/default-profile.png', tutorID]
            );
        }

        // Convert checkboxes to boolean (location is optional now)
        const offersOnlineBool = offersOnline === 'on' || offersOnline === true;
        const offersInPersonBool = offersInPerson === 'on' || offersInPerson === true;

        // Check if profile exists
        const [existingProfile] = await db.query(
            `SELECT profileID FROM tutorProfile WHERE tutorID = ?`,
            [tutorID]
        );

        if (existingProfile.length > 0) {
            // Update existing profile
            await db.query(
                `UPDATE tutorProfile SET
                    major = ?,
                    year = ?,
                    languages = ?,
                    offersOnline = ?,
                    offersInPerson = ?,
                    experience = ?,
                    introduction = ?,
                    bio = ?,
                    groupRate = ?
                WHERE tutorID = ?`,
                [
                    major || null,
                    year || null,
                    languages || null,
                    offersOnlineBool,
                    offersInPersonBool,
                    experience || null,
                    introduction || null,
                    bio || null,
                    groupRate || null,
                    tutorID
                ]
            );
        } else {
            // Create new profile
            await db.query(
                `INSERT INTO tutorProfile (
                    tutorID, major, year, languages, offersOnline, offersInPerson,
                    experience, introduction, bio, groupRate
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    tutorID,
                    major || null,
                    year || null,
                    languages || null,
                    offersOnlineBool,
                    offersInPersonBool,
                    experience || null,
                    introduction || null,
                    bio || null,
                    groupRate || null
                ]
            );
        }

        // Update courses/subjects
        // First, remove all existing course associations
        await db.query(
            `DELETE FROM courseTracker WHERE tutorID = ?`,
            [tutorID]
        );

        // Then, add selected courses
        if (courseIDs) {
            const selectedCourses = Array.isArray(courseIDs) ? courseIDs : [courseIDs];
            for (const courseId of selectedCourses) {
                await db.query(
                    `INSERT INTO courseTracker (tutorID, courseID) VALUES (?, ?)`,
                    [tutorID, courseId]
                );
            }
        }

        res.redirect('/tutor/profile-setup?saved=1');

    } catch (err) {
        console.error('Error saving profile:', err);
        res.redirect('/tutor/profile-setup?error=' + encodeURIComponent('Error saving profile. Please try again.'));
    }
});

// --- TUTOR BOOKING REQUEST MANAGEMENT ---

// Accept a pending booking request
router.post('/tutor/booking/accept', requireTutor, async (req, res) => {
    const tutorID = req.tutorID;
    const { sessionID } = req.body;

    if (!sessionID) {
        return res.status(400).send('Session ID required');
    }

    try {
        // Verify the session belongs to this tutor and is pending
        const [sessionRows] = await db.query(
            `SELECT sessionID FROM tutoringSession 
             WHERE sessionID = ? AND tutorID = ? AND status = 'pending'`,
            [sessionID, tutorID]
        );

        if (sessionRows.length === 0) {
            return res.status(404).send('Pending session not found or already processed');
        }

        // Update status to confirmed
        await db.query(
            `UPDATE tutoringSession SET status = 'confirmed' WHERE sessionID = ?`,
            [sessionID]
        );

        res.redirect('/tutor/dashboard?accepted=1');
    } catch (err) {
        console.error('Error accepting booking:', err);
        res.status(500).send('Error accepting booking request');
    }
});

// Deny a pending booking request
router.post('/tutor/booking/deny', requireTutor, async (req, res) => {
    const tutorID = req.tutorID;
    const { sessionID } = req.body;

    if (!sessionID) {
        return res.status(400).send('Session ID required');
    }

    try {
        // Verify the session belongs to this tutor and is pending
        const [sessionRows] = await db.query(
            `SELECT sessionID FROM tutoringSession 
             WHERE sessionID = ? AND tutorID = ? AND status = 'pending'`,
            [sessionID, tutorID]
        );

        if (sessionRows.length === 0) {
            return res.status(404).send('Pending session not found or already processed');
        }

        // Update status to denied (or delete the session)
        // Option 1: Set status to 'denied' (keeps record)
        await db.query(
            `UPDATE tutoringSession SET status = 'denied' WHERE sessionID = ?`,
            [sessionID]
        );

        // Option 2: Delete the session entirely (uncomment if preferred)
        // await db.query(`DELETE FROM tutoringSession WHERE sessionID = ?`, [sessionID]);

        res.redirect('/tutor/dashboard?denied=1');
    } catch (err) {
        console.error('Error denying booking:', err);
        res.status(500).send('Error denying booking request');
    }
});

module.exports = router;