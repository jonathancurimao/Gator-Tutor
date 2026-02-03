/*
 * Validation middleware for incoming requests
 * Example: tutor registration required fields
 */

exports.validateTutorRegistration = (req, res, next) => {
    const {
        username,
        email,
        password,
        major,
        faculty
    } = req.body;

    const errors = [];

    if (!username || username.trim().length < 3) {
        errors.push('Username is required and must be at least 3 characters long.');
    }

    if (!email || !email.includes('@')) {
        errors.push('A valid email address is required.');
    }

    if (!password || password.length < 6) {
        errors.push('Password is required and must be at least 6 characters long.');
    }

    if (!major || major.trim().length === 0) {
        errors.push('Major is required.');
    }

    if (!faculty || faculty.trim().length === 0) {
        errors.push('Faculty is required.');
    }

    if (errors.length > 0) {
        return res.status(400).json({
            success: false,
            errors
        });
    }

    next();
};
