/*
 * Middleware for getting Tutor and Student IDs from the session
 * or request. Used to protect routes that require authentication.
 */

// Middleware to ensure tutor is logged in / identified
function requireTutor(req, res, next) {
  // Check if user is logged in
  if (!req.session?.userId) {
    return res.redirect('/login');
  }

  // Check if user has tutor privileges
  if (!req.session?.isTutor) {
    return res.status(403).send('You must be a registered tutor to access this page.');
  }

  // Verify tutorID exists in session
  if (!req.session?.tutorID) {
    return res.status(403).send('Tutor profile not found. Please complete tutor registration.');
  }

  // Set tutorID on request for convenience in routes
  req.tutorID = req.session.tutorID;
  next();
}

// Middleware to ensure student is logged in
function requireStudent(req, res, next) {
    // FIX: Check for the userId property set during login
    const studentID = req.session?.userId;

    // NOTE: You may also need to check if this user is ACTUALLY a student
    // For now, we only check if they are logged in.
    if (!studentID) {
        // If you want to redirect instead of sending an error message:
        // return res.redirect('/login');
        return res.status(401).send('Please log in as a student');
    }

    // The name of the property you attach to the request should be consistent
    req.studentID = studentID;

    next();
}

// Export both middlewares
module.exports = {
    requireTutor,
    requireStudent
};
