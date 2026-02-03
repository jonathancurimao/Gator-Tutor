const db = require('../conf/database');

/*
 * Create a booking notification
 */
exports.createBookingNotification = async (userId, message) => {
    try {
        const sql = `
            INSERT INTO notifications (userID, type, message, isRead, createdAt)
            VALUES (?, 'booking', ?, 0, NOW());
        `;

        const [result] = await db.query(sql, [userId, message]);
        return result.insertId;

    } catch (err) {
        console.error('Error creating booking notification:', err);
        throw err;
    }
};

/*
 * Create a group invite notification
 */
exports.createGroupInviteNotification = async (userId, message) => {
    try {
        const sql = `
            INSERT INTO notifications (userID, type, message, isRead, createdAt)
            VALUES (?, 'invite', ?, 0, NOW());
        `;

        const [result] = await db.query(sql, [userId, message]);
        return result.insertId;

    } catch (err) {
        console.error('Error creating invite notification:', err);
        throw err;
    }
};

/*
 * Get all notifications for a user
 */
exports.getUserNotifications = async (userId) => {
    try {
        const sql = `
            SELECT 
                notificationID,
                type,
                message,
                isRead,
                createdAt
            FROM notifications
            WHERE userID = ?
            ORDER BY createdAt DESC;
        `;

        const [rows] = await db.query(sql, [userId]);
        return rows;

    } catch (err) {
        console.error('Error fetching user notifications:', err);
        throw err;
    }
};
