import crypto from 'node:crypto'
import { Database } from 'node:sqlite'

const db = new Database('chat.db')
const randomCode = crypto.randomBytes(10).toString('hex')
console.log(randomCode)

var insert

try {
    insert = db.prepare('INSERT INTO welcome_codes (code) VALUES (?)')
}
catch (err) {
    console.log(err)
}

insert.run(randomCode)

// const run = db.prepare('DELETE FROM welcome_codes WHERE code = ?')
// run.run('ecd5e6')