const db = require('../conf/database');

/*
 * This is the "Model" (the M in MVC).
 * Its job is to run the database query and return the data.
 * It is no longer a "Controller" (it doesn't call res.render).
 *
 * NOTE:
 * These functions are tutor-focused.
 * Later, student-related logic can be moved into a shared user model
 * while keeping this tutor-specific logic intact.
 */


/*
 * Internal helper:
 * Builds the base SELECT and JOINs used across tutor queries.
 * This reduces duplication and makes future schema changes safer.
 *
 * 1. Base query joins all 4 required tables from your schema.
 *    (tutor, user, courseTracker, course)
 */
function buildBaseTutorQuery() {
    return `
        SELECT DISTINCT
            tutor.tutorID,
            tutor.costPerSession AS price,
            tutor.picturePath AS imageUrl,
            user.username AS name,
            course.courseSubject AS category,
            course.courseNumber AS courseNumber,
            course.courseName AS description,
            CONCAT(course.courseSubject, ' ', course.courseNumber) AS courseCode
        FROM 
            tutor
        INNER JOIN 
            user ON tutor.userID = user.userID
        INNER JOIN 
            courseTracker ON tutor.tutorID = courseTracker.tutorID
        INNER JOIN 
            course ON courseTracker.courseID = course.courseID
    `;
}

/*
 * This is the "Model" (the M in MVC).
 * Its job is to run the database query and return the data.
 * It is no longer a "Controller" (it doesn't call res.render).
 */
exports.searchTutors = async (category, searchText) => {
    try {
        /*
         * This is the core logic.
         * 1. We build the base query with all JOINs.
         * 2. We dynamically add WHERE clauses based on the search.
         */

        // 1. Base query joins all 4 required tables from your schema.
        let baseQuery = buildBaseTutorQuery();

        const queryParams = [];
        const whereClauses = [];

        // 2. Dynamically add WHERE clauses

        // Add category filter if it's provided AND NOT EMPTY
        if (category) {
            whereClauses.push(`course.courseSubject = ?`);
            queryParams.push(category);
        }

        // Add text search filter if it's provided AND NOT EMPTY
        if (searchText) {
            // Search across: tutor name, course name, course subject, course number, and full course code
            whereClauses.push(`(
                user.username LIKE ? 
                OR course.courseName LIKE ? 
                OR course.courseSubject LIKE ?
                OR CAST(course.courseNumber AS CHAR) LIKE ?
                OR CONCAT(course.courseSubject, ' ', course.courseNumber) LIKE ?
            )`);
            const searchTerm = `%${searchText}%`;
            queryParams.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
        }

        // 3. Assemble the final query
        if (whereClauses.length > 0) {
            baseQuery += " WHERE " + whereClauses.join(" AND ");
        }

        // 4. Run the query
        const [results, fields] = await db.query(baseQuery, queryParams);

        // 5. Attach availability preview to each tutor
        const tutorsWithAvailability = await Promise.all(
            results.map(async (tutor) => {
                let days = [];

                try {
                    days = await exports.getTutorAvailableDays(tutor.tutorID);
                } catch (err) {
                    console.error("Error loading availability for tutor", tutor.tutorID, err);
                }

                return {
                    ...tutor,
                    availabilityPreview: formatAvailabilityDays(days)
                };
            })
        );

        // 6. Return the raw data + availability preview to the Controller (search.js)
        return tutorsWithAvailability;

    } catch (err) {
        // Log the error and re-throw it to be caught by the Controller
        console.error("Database query error in searchTutors:", err);
        throw err;
    }
};

// Helper: convert an array of days into a short preview string
function formatAvailabilityDays(days) {
    if (!days || days.length === 0) {
        return 'No availability set';
    }

    if (days.length <= 3) {
        return days.join(', ');
    }

    const firstDays = days.slice(0, 3);
    const remaining = days.length - 3;
    return `${firstDays.join(', ')} +${remaining} more`;
}

// Get all distinct available days for a given tutor
exports.getTutorAvailableDays = async (tutorId) => {
    try {
        /*
         * TODO: Update names to match your actual schema
         */
        const sql = `
            SELECT DISTINCT dayOfWeek
            FROM tutor_availability
            WHERE tutorID = ?
            ORDER BY dayOfWeek;
        `;

        const [rows, fields] = await db.query(sql, [tutorId]);

        // Return a simple array like ["Monday", "Wednesday", "Friday"]
        return rows.map((row) => row.dayOfWeek);

    } catch (err) {
        console.error("Database query error in getTutorAvailableDays:", err);
        throw err;
    }
};

// Filter tutors by availability and/or faculty
exports.filterTutors = async (filters) => {
    try {
        /*
         * This function reuses the same base tutor query as searchTutors,
         * but adds a LEFT JOIN on tutor_availability so we can filter by day.
         *
         * This keeps tutor logic in one place and prepares us for future
         * student/tutor role merging while avoiding duplicated SQL.
         */
        let sql = buildBaseTutorQuery() + `
            LEFT JOIN tutor_availability 
                ON tutor.tutorID = tutor_availability.tutorID
        `;

        const conditions = [];
        const params = [];

        // Filter by availability day
        if (filters.availability) {
            conditions.push(`tutor_availability.dayOfWeek = ?`);
            params.push(filters.availability);
        }

        // Filter by faculty/subject
        if (filters.faculty) {
            conditions.push(`course.courseSubject = ?`);
            params.push(filters.faculty);
        }

        if (conditions.length > 0) {
            sql += ' WHERE ' + conditions.join(' AND ');
        }

        const [rows] = await db.query(sql, params);
        return rows;

    } catch (err) {
        console.error("Error in filterTutors:", err);
        throw err;
    }
};
