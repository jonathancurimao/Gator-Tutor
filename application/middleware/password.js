/*
FILE CONTAINING THE UTILITY FOR HASHING AND AUTHENTICATING PASSWORDS

REQUIRES: bcrypt
*/

const bcrypt = require('bcrypt');

const SALT = 10;

//HASING PASSWORDS
async function hashPassword(password) {
    return await bcrypt.hash(password, SALT);
}

//VERIFY PASSWORDS
async function authenticatePassword(password, hashedPassword) {
    return await bcrypt.compare(password, hashedPassword);
}

module.exports = {hashPassword, authenticatePassword};