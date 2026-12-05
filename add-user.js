import { Database } from 'node:sqlite'
import { hashPassword } from './password.js'

const db = new Database('chat.db')
const username = process.argv[2]
const display_name = process.argv[3]
const pass = process.argv[4]

if (username === undefined || display_name === undefined || pass === undefined) {
    console.log('usage: node add-user.js <username> <displayName> <password>')
    process.exit(1)
}

const result = hashPassword(pass)

const insert = db.prepare('INSERT INTO users (username, display_name, password_hash, salt) VALUES (?, ?, ?, ?)')

try {
    insert.run(username, display_name, result.hash, result.salt)
    console.log('Successful')
}
catch (err) {
    console.log(err)
}