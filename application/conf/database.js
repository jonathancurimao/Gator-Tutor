


const mysql = require('mysql2');

const pool = mysql.createPool({
    host: 'localhost',
    user: 't7backend',
    password: 't7backend',
    database: 'appDB',
    queueLimit : 0,
    connectionLimit: 20,
    waitForConnections: true
});

const promisePool = pool.promise();

module.exports = promisePool;

