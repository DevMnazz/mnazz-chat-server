import crypto from 'node:crypto'

const KEY_LENGTH = 64
const SALT_LENGTH = 16

export function verifyPassword(password, salt, storedHash) {
    const attempt = crypto.scryptSync(password,salt,KEY_LENGTH)
    if (attempt.length !== storedHash.length) {
        return(false)
    }
    return(crypto.timingSafeEqual(attempt, storedHash))
}

export function hashPassword(password) {
    const randomSalt = crypto.randomBytes(SALT_LENGTH)
    const passHash = crypto.scryptSync(password, randomSalt, KEY_LENGTH)
    return({salt: randomSalt, hash: passHash})
}

export function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex')
}