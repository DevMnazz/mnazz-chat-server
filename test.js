const s = new WebSocket('ws://localhost:8080')
s.onmessage = e => {
    console.log(e.data)
    const msg = JSON.parse(e.data)
    if (msg.type === 'loginOk') {
        s.send(JSON.stringify({type: 'auth', token: msg.token}))
    }
}
s.onopen = () => s.send(JSON.stringify({type: 'register', username: 'bob', password: 'hunter2626346', displayName: 'bobby', code: '87654321234567890987'}))