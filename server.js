import WebSocket from "ws";
import { hashPassword, hashToken, verifyPassword } from './password.js'
import { WebSocketServer } from "ws";
import { Database } from "node:sqlite"
import fs from 'node:fs'
import crypto from 'node:crypto'

const wss = new WebSocketServer({
    port: 8080,
    host: '127.0.0.1',
    maxPayload: 32000
})

const db = new Database('chat.db')
const file = fs.readFileSync('schema.sql','utf8')

db.exec(file)

const connections = new Map()
const userSockets = new Map()

const relayTypes = new Set(['call-invite', 'call-offer', 'call-answer', 'ice', 'call-hangup', 'call-decline'])



function parseJSON(data) {
    try {
        const test = JSON.parse(data);
        if (typeof(test) === "object" && test !== null && typeof(test.type) === "string") {
            return test
        }
        else {
            return false
        }
    } catch (err) {
        return false;
    }
}

function sendToUser(userID, object) {
    const userSet = userSockets.get(userID)
    if (userSet !== undefined) {
        let i = 0
        const toSend = JSON.stringify(object)
        for (const ws of userSet) {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(toSend)
                i += 1
            }
        }
        return(i)
    } else {
        return(0)
    }
}

function computeToken(id) {
    const token = crypto.randomBytes(32).toString('hex')
    const expire = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hashToken(token), id, expire)
    return(token)
}

wss.on('connection', function connection(ws) {
    const id = crypto.randomUUID();
    ws.id = id;
    connections.set(id,ws);
    const message = {uuid: ws.id, type: 'connect'};
    ws.send(JSON.stringify(message));
    console.log('user connected');

    ws.on('error', console.error);

    ws.on('message', function message(data) {
        const back = parseJSON(data)
        if (back.type === 'message' && typeof(back.message) === "string" && ws.user !== undefined) {
            const message = {from: ws.user.id, fromName: ws.user.name, type: 'message', message: back.message}
            for (const [id,client] of connections) {
                if (client.user !== undefined) {
                    if (client.readyState === WebSocket.OPEN) {
                        client.send(JSON.stringify(message));
                    }
                }
            }
        }
        else if (back.type === 'login' && ws.user === undefined) {
            const message = {type: 'loginFailed'}
            if (typeof back.username === "string" && typeof back.password === "string") {
                const row = db.prepare('SELECT id, display_name, password_hash, salt FROM users WHERE username = ?').get(back.username.toLowerCase())
                if (row === undefined || verifyPassword(back.password, row.salt, row.password_hash) === false) {
                    ws.send(JSON.stringify(message))
                    return
                }
                const token = computeToken(row.id)
                ws.send(JSON.stringify({type: 'loginOk', token: token}))
            }
            else {
                ws.send(JSON.stringify(message))
                return
            }
        }
        else if (back.type === 'register' && ws.user === undefined) {
            const failMessage = JSON.stringify({type: 'registerFailed'})
            if (typeof back.code === "string" && typeof back.username === "string" && typeof back.displayName === "string" && typeof back.password === "string") {
                const displayNameTrim = back.displayName.trim()
                if (back.username.length <= 10 && back.username.length >= 3 && displayNameTrim.length <= 15 && displayNameTrim.length >= 1 && back.password.length >= 8 && back.password.length <= 200 && back.code.length === 20) {
                    const pattern = /^[a-z0-9_]+$/i
                    if (pattern.test(back.username)) {
                        const code = back.code.toLowerCase()
                        const username = back.username.toLowerCase()
                        const displayName = back.displayName.trim()
                        const currentTime = Math.floor(Date.now() / 1000)
                        let token
                        db.exec('BEGIN')
                        try {
                            const row = db.prepare('SELECT code FROM welcome_codes WHERE code = ? AND used_by IS NULL').get(code)
                            if (row === undefined) {
                                throw new Error('invalid welcome code')
                            }
                            const pass = hashPassword(back.password)
                            const dbResultUsers = db.prepare('INSERT INTO users (username, display_name, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)').run(username, displayName, pass.hash, pass.salt, currentTime)
                            const dbResultCode = db.prepare('UPDATE welcome_codes SET used_by = ?, used_at = ? WHERE code = ? AND used_by IS NULL').run(dbResultUsers.lastInsertRowid, currentTime, code)
                            if (dbResultCode.changes !== 1) {
                                throw new Error('invalid welcome code')
                            }

                            token = computeToken(dbResultUsers.lastInsertRowid)
                            db.exec('COMMIT')
                        }
                        catch (err) {
                            console.log(err)
                            db.exec('ROLLBACK')
                            ws.send(failMessage)
                            return
                        }
                        ws.send(JSON.stringify({type: 'loginOk', token: token}))
                    }
                    else {
                        console.log('failed pattern test')
                        ws.send(failMessage)
                        return
                    }
                }
                else {
                    console.log('failed length test')
                    ws.send(failMessage)
                    return
                }
            }
            else {
                console.log('failed to send everything')
                ws.send(failMessage)
                return
            }
        }
        else if (back.type === 'auth' && ws.user === undefined) {
            if (typeof back.token === 'string') {
                const row = db.prepare(
                    'SELECT users.id, users.display_name FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token_hash = ? AND sessions.expires_at > ?'
                ).get(hashToken(back.token), Math.floor(Date.now() / 1000))
                
                if (row === undefined) {
                    ws.close(4001, 'bad token')
                    return
                }
                else {
                    ws.user = {id: row.id, name: row.display_name}
                }
            }
            else {
                ws.close(4001, 'bad token')
                return
            }
            const reply = {type: "authOk", name: ws.user.name, id: ws.user.id}
            ws.send(JSON.stringify(reply))
            const socket_result = userSockets.get(ws.user.id)
            if (socket_result === undefined) {
                const socket_set = new Set()
                userSockets.set(ws.user.id, socket_set)
                socket_set.add(ws)
            }
            else {
                socket_result.add(ws)
            }
            console.log('auth good')
        }
        else if (ws.user !== undefined && relayTypes.has(back.type)) {
            if (typeof back.to !== 'number') { return }
            if (typeof back.callId === 'string') {
                let out
                if (typeof back.reason === 'string') {
                    out = { type: back.type, from: ws.user.id, data: back.data, callId: back.callId, reason: back.reason }
                }
                else {
                    out = { type: back.type, from: ws.user.id, data: back.data, callId: back.callId}
                }
                const sent = sendToUser(back.to, out)
                if (sent === 0) { ws.send(JSON.stringify({ type: 'call-failed', to: back.to, reason: 'offline', callId: back.callId })) }
            }
            else { return }
        }
    });

    ws.on('close', (code, reason) => {
        connections.delete(ws.id);
        if (ws.user !== undefined) {
            const socket_set = userSockets.get(ws.user.id)
            socket_set.delete(ws)
            if (socket_set.size === 0) {
                userSockets.delete(ws.user.id)
            }
            console.log('ws closed')
        }
        console.log(`disconnected (code: ${code})`);
    })
})