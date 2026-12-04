import WebSocket from "ws";
import { WebSocketServer } from "ws";

const wss = new WebSocketServer({
    port: 8080,
    host: '127.0.0.1'
})
const connections = new Map()
const users = new Map()
const userSockets = new Map()

users.set('test-bob', {id: 1, name: "Bob"})
users.set('test-jane', {id: 2, name: "Jane"})
users.set('test-joe', {id: 3, name: "Joe"})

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

wss.on('connection', function connection(ws) {
    const id = crypto.randomUUID();
    ws.id = id;
    connections.set(id,ws);
    const message = {uuid: ws.id, type: 'connect'};
    ws.send(JSON.stringify(message));
    console.log('user connected');

    ws.on('error', console.error);

    ws.on('message', function message(data) {
        console.log('recieved: %s', data);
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
        else if (back.type === 'auth' && ws.user === undefined) {
            const readUser = users.get(back.token)
            if (readUser !== undefined) {
                ws.user = readUser
                const reply = {type: "authOk", name: readUser.name, id: readUser.id}
                ws.send(JSON.stringify(reply))
                const socket_result = userSockets.get(readUser.id)
                if (socket_result === undefined) {
                    const socket_set = new Set()
                    userSockets.set(readUser.id, socket_set)
                    socket_set.add(ws)
                }
                else {
                    socket_result.add(ws)
                }
                console.log('auth good')
            }
            else {
                ws.close(4001, 'bad token')
            }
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