INSERT INTO `user` (username, firstName, lastName, email, password) VALUES
('alice01', 'Alice', 'Johnson', '999222333@sfsu.edu', '$2b$10$hashedpassword1'),
('bob01',   'Bob',   'Smith',   '888111444@sfsu.edu', '$2b$10$hashedpassword2'),
('carol01', 'Carol', 'Davis',   '777333555@sfsu.edu', '$2b$10$hashedpassword3'),
('dave01',  'Dave',  'Wilson',  '666444777@sfsu.edu', '$2b$10$hashedpassword4');

INSERT INTO tutor (userID, picturePath, costPerSession) VALUES
(2, '/images/tutors/bob.jpg', 35.00),
(4, '/images/tutors/dave.jpg', 45.00);

INSERT INTO course (courseSubject, courseNumber, courseName) VALUES
('CSC', 101, 'Introduction to Computer Science'),
('CSC', 202, 'Data Structures'),
('MAT', 151, 'Calculus I'),
('PHY', 110, 'General Physics');

INSERT INTO courseTracker (tutorID, courseID) VALUES
(1, 1), -- Bob teaches CSC 101
(1, 2), -- Bob teaches CSC 202
(2, 3), -- Dave teaches Calculus
(2, 4); -- Dave teaches Physics

INSERT INTO courseTracker (tutorID, courseID) VALUES
(1, 1), -- Bob teaches CSC 101
(1, 2), -- Bob teaches CSC 202
(2, 3), -- Dave teaches Calculus
(2, 4); -- Dave teaches Physics

INSERT INTO schedule (tutorID) VALUES
(1),
(2);

INSERT INTO scheduleBlock (scheduleID, startTime, endTime) VALUES
(1, '2025-12-15 09:00:00', '2025-12-15 11:00:00'),
(1, '2025-12-16 13:00:00', '2025-12-16 15:00:00'),
(2, '2025-12-15 10:00:00', '2025-12-15 12:00:00');

INSERT INTO tutoringSession (tutorID, courseID, startTime, endTime, status) VALUES
(1, 1, '2025-12-15 09:00:00', '2025-12-15 10:00:00', 'confirmed'),
(2, 3, '2025-12-15 10:00:00', '2025-12-15 11:30:00', 'confirmed');

INSERT INTO sessionParticipants (sessionID, userID) VALUES
(1, 1), -- Alice attends Bob's CSC session
(2, 3); -- Carol attends Dave's Calculus session

INSERT INTO review (tutorID, studentID, rating, feedback) VALUES
(1, 1, 5, 'Great tutor, explained concepts very clearly.'),
(2, 3, 4, 'Very helpful and patient.');

INSERT INTO message (senderID, recieverID, content, isRead) VALUES
(1, 2, 'Hi Bob, are you available this week?', 1),
(2, 1, 'Yes! I have availability on Tuesday morning.', 1),
(3, 4, 'Thanks for the session!', 0);