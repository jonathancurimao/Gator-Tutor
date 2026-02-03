const express = require('express');
const router = express.Router();
const db = require('../conf/database');
const { requireTutor } = require('../middleware/session');

// Show the availability page for the tutor to edit
router.get('/tutor/availability', requireTutor, async (req, res) => {
  try {
    const tutorID = req.tutorID;

    const [scheduleRows] = await db.query(
      'SELECT scheduleID FROM schedule WHERE tutorID = ?',
      [tutorID]
    );

    let scheduleID;
    if (scheduleRows.length === 0) {
      const [insertResult] = await db.query(
        'INSERT INTO schedule (tutorID) VALUES (?)',
        [tutorID]
      );
      scheduleID = insertResult.insertId;
    } else {
      scheduleID = scheduleRows[0].scheduleID;
    }

    const [blocks] = await db.query(
      `SELECT blockID AS slotID, startTime, endTime
       FROM scheduleBlock
       WHERE scheduleID = ?
       ORDER BY startTime`,
      [scheduleID]
    );

    // Group by weekday for the "WEEKLY AVAILABILITY" section using a map
    const weeklyMap = new Map();

    for (const block of blocks) {
      const jsDate = new Date(block.startTime);
      const weekday = jsDate.toLocaleDateString('en-US', { weekday: 'long' });
      const dateOnly = jsDate.toISOString().split('T')[0]; // Extract date part

      if (!weeklyMap.has(weekday)) {
        weeklyMap.set(weekday, {
          dayLabel: weekday,
          slots: []
        });
      }

      weeklyMap.get(weekday).slots.push({
        slotID: block.slotID,
        date: dateOnly,
        startTime: block.startTime,
        endTime: block.endTime
      });
    }

    const weeklyAvailability = Array.from(weeklyMap.values());

    // Render the page
    res.render('tutor/availability', {
      layout: 'tutor',
      useDashboardStyles: true,
      scheduleID,
      weeklyAvailability,
      successMessage: req.query.saved ? 'Schedule Updated.' : null
    });
  } catch (err) {
    console.error('Error in loading schedule:', err);
    res.status(500).send('Error in loading schedule');
  }
});

// Add a new availability block
router.post('/tutor/availability', requireTutor, async (req, res) => {
  const { date, startTime, endTime } = req.body;

  if (!date || !startTime || !endTime) {
    return res.status(400).send('All fields are required');
  }

  try {
    const tutorID = req.tutorID;

    const [scheduleRows] = await db.query(
      'SELECT scheduleID FROM schedule WHERE tutorID = ?',
      [tutorID]
    );

    let scheduleID;
    if (scheduleRows.length === 0) {
      const [insertResult] = await db.query(
        'INSERT INTO schedule (tutorID) VALUES (?)',
        [tutorID]
      );
      scheduleID = insertResult.insertId;
    } else {
      scheduleID = scheduleRows[0].scheduleID;
    }

    const startDateTime = `${date} ${startTime}`;
    const endDateTime = `${date} ${endTime}`;

    // Insert new availability block
    // Note: scheduleBlock table uses startTime and endTime as DATETIME, not separate date column
    await db.query(
      `INSERT INTO scheduleBlock (scheduleID, startTime, endTime)
       VALUES (?, ?, ?)`,
      [scheduleID, startDateTime, endDateTime]
    );

    res.redirect('/tutor/availability?saved=1');
  } catch (err) {
    console.error('Error saving availability:', err);
    res.status(500).send('Error saving availability');
  }
});

// Delete a specific availability block
router.post('/tutor/availability/delete', requireTutor, async (req, res) => {
  const { slotID } = req.body;

  try {
    const tutorID = req.tutorID;

    // Verify the slot belongs to this tutor before deleting
    const [verifyRows] = await db.query(
      `SELECT sb.blockID
       FROM scheduleBlock sb
       JOIN schedule s ON sb.scheduleID = s.scheduleID
       WHERE sb.blockID = ? AND s.tutorID = ?`,
      [slotID, tutorID]
    );

    if (verifyRows.length === 0) {
      return res.status(403).send('Unauthorized to delete this slot');
    }

    await db.query(
      'DELETE FROM scheduleBlock WHERE blockID = ?',
      [slotID]
    );

    res.redirect('/tutor/availability?saved=1');
  } catch (err) {
    console.error('Error deleting availability:', err);
    res.status(500).send('Error deleting availability');
  }
});

module.exports = router;


