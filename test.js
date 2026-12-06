const s = new WebSocket('ws://localhost:8080')
s.onmessage = e => {
    console.log(e.data)
    const msg = JSON.parse(e.data)
    if (msg.type === 'loginOk') {
        s.send(JSON.stringify({type: 'auth', token: msg.token}))
    }
}
s.onopen = () => s.send(JSON.stringify({type: 'register', username: 'philly', password: 'hunter27', displayName: 'Phil', code: '5849d6e57af89171fac9'}))