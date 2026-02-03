/*
 * This route handles all student/tutor messaging functionality.
 */

const express = require('express');
const router = express.Router();
const pool = require('../conf/database');

// FIX: Removed requireLogin and ensured required functions are imported.
const { requireTutor, requireStudent } = require('../middleware/session');

// --- 1. GET: Display the Inbox (List of Conversations) ---
// FIX: Changed requireLogin to requireStudent
router.get('/messages', requireStudent, async (req, res) => {
    const userId = req.session.userId;

    try {
        // Query to find all users (tutors/students) this user has exchanged messages with.
        const [conversations] = await pool.query(
        `SELECT 
            partner.userID,
            partner.username,
            lastMsg.content as lastMessage,
            DATE_FORMAT(lastMsg.timestamp, '%b. %e, %h:%i %p') as lastTimestamp,
            lastMsg.timestamp as sortTime
            FROM (
            SELECT DISTINCT
            CASE 
             WHEN senderID = ? THEN receiverID 
             ELSE senderID 
           END as partnerID
         FROM message
         WHERE senderID = ? OR receiverID = ?
       ) as conversations
       JOIN user partner ON conversations.partnerID = partner.userID
       JOIN LATERAL (
         SELECT content, timestamp
         FROM message
         WHERE (senderID = ? AND receiverID = partner.userID)
            OR (senderID = partner.userID AND receiverID = ?)
         ORDER BY timestamp DESC
         LIMIT 1
       ) as lastMsg
       ORDER BY sortTime DESC`,
      [userId, userId, userId, userId, userId]
    );

        res.render('student/message-inbox', {
            layout: 'student',
            title: 'Your Inbox',
            conversations: conversations
        });

    } catch (err) {
        console.error('Error loading inbox:', err);
        res.status(500).send("Could not load messages.");
    }
});

// --- 2. GET: Display a Specific Conversation Thread ---
// FIX: Changed requireLogin to requireStudent
router.get('/messages/:partnerId', requireStudent, async (req, res) => {
    const userId = req.session.userId;
    const partnerId = req.params.partnerId;

    try {
        // Fetch all messages between the user and the partner
        const [messages] = await pool.query(
            `SELECT 
                m.senderID, 
                m.content, 
                DATE_FORMAT(m.timestamp, '%b. %e, %h:%i %p') as displayTime,
                u.username as senderName
             FROM message m
             JOIN user u ON m.senderID = u.userID
             WHERE (m.senderID = ? AND m.receiverID = ?) OR (m.senderID = ? AND m.receiverID = ?)
             ORDER BY m.timestamp ASC`,
            [userId, partnerId, partnerId, userId]
        );

        // Fetch the partner's name for the header
        const [partnerInfo] = await pool.query('SELECT username FROM user WHERE userID = ?', [partnerId]);

    // Checks if partner exists
    if (partnerInfo.length === 0) {
      return res.status(404).send('User not found');
    }

        res.render('student/message-thread', {
            layout: 'student',
            title: `Chat with ${partnerInfo[0].username}`,
            partnerName: partnerInfo.length ? partnerInfo[0].username : 'User',
            partnerId: partnerId,
            messages: messages,
            currentUserId: userId // Used in HBS to decide if a message is 'sent' or 'received'
        });

    } catch (err) {
        console.error('Error loading chat thread:', err);
        res.status(500).send("Could not load chat.");
    }
});

// --- 3. POST: Send a New Message ---
// FIX: Changed requireLogin to requireStudent
router.post('/messages/send', requireStudent, async (req, res) => {
    const senderID = req.session.userId;
    const { receiverID, content } = req.body;

    if (!content || !receiverID) {
        return res.status(400).send("Message content and recipient are required.");
    }

    if (content.trim().length === 0) { // Content must not be just whitespace
        return res.status(400).send("Message cannot be empty.");
    }


    try {
        await pool.query(
            `INSERT INTO message (senderID, receiverID, content) VALUES (?, ?, ?)`,
            [senderID, receiverID, content]
        );

        // Redirect back to the conversation thread to show the new message
        res.redirect(`/messages/${receiverID}`);

    } catch (err) {
        console.error('Error sending message:', err);
        res.status(500).send("Failed to send message.");
    }
});

module.exports = router;