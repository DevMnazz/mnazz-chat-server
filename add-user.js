import { database } from 'node:sqlite'

const db = new Database('chat.db')
const username = process.argv[2]
const display_name = process.argv[3]
const pass = process.argv[4]