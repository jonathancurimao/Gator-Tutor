/*
* This route handles the event when a student views the timeslots of a selected tutor
*/
const express = require('express');
const router = express.Router();
const db = require('../conf/database');

// This represents the students' view
router.get('/tutor/:tutorID/availability', async (req, res) => {
  const tutorID = req.params.tutorID;

  try {
    // Get the tutor's info
    const [tutorRows] = await db.query(
      `SELECT
         tutor.tutorID,
         user.username AS name,
         tutor.picturePath,
         AVG(review.rating) AS rating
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

    // Get all FUTURE availability blocks for the tutor
    const [slots] = await db.query(
      `SELECT
         sb.blockID,
         DATE(sb.startTime) AS date,
         TIME_FORMAT(sb.startTime, '%h:%i %p') AS startTime,
         TIME_FORMAT(sb.endTime, '%h:%i %p') AS endTime,
         sb.startTime AS startDateTime,
         sb.endTime AS endDateTime
       FROM scheduleBlock sb
       JOIN schedule s ON sb.scheduleID = s.scheduleID
       WHERE s.tutorID = ? AND sb.startTime >= NOW()
       ORDER BY sb.startTime`,
      [tutorID]
    );

    // Group the slots by calendar day for easy rendering
    const daysMap = new Map();
    
    for (const slot of slots) {
      const dateKey = slot.date.toISOString().split('T')[0]; // YYYY-MM-DD
      
      if (!daysMap.has(dateKey)) {
        daysMap.set(dateKey, {
          dateKey,
          displayDate: slot.date.toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
          }),
          slots: []
        });
      }

      daysMap.get(dateKey).slots.push({
        id: slot.blockID,
        startTime: slot.startTime,
        endTime: slot.endTime
      });
    }

    const days = Array.from(daysMap.values());

    // Render the availability list
    res.render('student/availability', {
      layout: 'student',
      useBookingStyles: true,
      tutor,
      days
    });
  } catch (err) {
    console.error('Error loading tutor availability:', err);
    res.status(500).send('Error loading tutor availability');
  }
});

module.exports = router;
