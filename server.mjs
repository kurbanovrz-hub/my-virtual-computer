import express from 'express'
import { createServer } from 'node:http'
import { randomInt } from 'node:crypto'
import { Server } from 'socket.io'

const app = express()
const server = createServer(app)
const allowedOrigins = (process.env.ROOM_ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean)
const io = new Server(server, {
  maxHttpBufferSize: 16_384,
  cors: { origin: allowedOrigins },
})
const rooms = new Map()
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max
const insideArena = ({ x, z }) => Math.hypot(x - 26, z + 10) < 7

function codeForRoom() {
  let code
  do {
    code = Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (rooms.has(code))
  return code
}

function leave(socket) {
  const code = socket.data.room
  const room = rooms.get(code)
  if (!room) return
  socket.leave(code)
  delete socket.data.room
  room.players.delete(socket.id)
  if (!room.players.size) rooms.delete(code)
  else io.to(code).emit('room:players', [...room.players.values()])
}

function validPiece(p) {
  return p && typeof p.id === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(p.id)
    && Number.isInteger(p.type) && finite(p.type, 0, 3)
    && Number.isInteger(p.turn) && finite(p.turn, 0, 3)
    && finite(p.x, -23, 33) && finite(p.z, -29, 25) && finite(p.y, -0.45, 18)
}

io.on('connection', socket => {
  function enter(room, hero, reply) {
    leave(socket)
    socket.join(room.code)
    socket.data.room = room.code
    room.players.set(socket.id, {
      id: socket.id, hero: Number.isInteger(hero) && finite(hero, 0, 2) ? hero : 0,
      x: -9, y: 0, z: 4, angle: Math.PI / 2, driving: false, score: 0,
    })
    reply({ code: room.code, pieces: [...room.pieces.values()], players: [...room.players.values()], chat: room.chat })
    socket.to(room.code).emit('room:players', [...room.players.values()])
  }

  socket.on('room:create', (hero, reply) => {
    if (typeof reply !== 'function') return
    const code = codeForRoom()
    const room = { code, pieces: new Map(), players: new Map(), chat: [] }
    rooms.set(code, room)
    enter(room, hero, reply)
  })

  socket.on('room:join', (request, reply) => {
    if (typeof reply !== 'function') return
    const code = typeof request?.code === 'string' ? request.code.trim().toUpperCase() : ''
    const room = rooms.get(code)
    if (!room) return reply({ error: 'Комната не найдена. Проверь код.' })
    if (socket.data.room === code) return reply({ error: 'Ты уже в этой комнате.' })
    if (room.players.size >= 4) return reply({ error: 'В комнате уже четыре игрока.' })
    enter(room, request.hero, reply)
  })

  socket.on('room:leave', () => leave(socket))
  socket.on('disconnecting', () => leave(socket))

  socket.on('player:pose', pose => {
    const room = rooms.get(socket.data.room)
    const player = room?.players.get(socket.id)
    if (!player || Date.now() - (socket.data.lastPose || 0) < 35) return
    if (!pose || !finite(pose.x, -25, 35) || !finite(pose.y, -4, 25)
      || !finite(pose.z, -31, 27) || !finite(pose.angle, -10, 10)) return
    socket.data.lastPose = Date.now()
    Object.assign(player, { x: pose.x, y: pose.y, z: pose.z, angle: pose.angle, driving: pose.driving === true })
    socket.to(room.code).volatile.emit('player:pose', player)
  })

  socket.on('piece:put', (piece, reply) => {
    if (typeof reply !== 'function') return
    const room = rooms.get(socket.data.room)
    if (!room || room.pieces.size >= 240 || !validPiece(piece) || room.pieces.has(piece.id)) return reply(false)
    room.pieces.set(piece.id, piece)
    io.to(room.code).emit('piece:put', piece)
    reply(true)
  })

  socket.on('piece:take', id => {
    const room = rooms.get(socket.data.room)
    if (room?.pieces.delete(id)) io.to(room.code).emit('piece:take', id)
  })

  socket.on('chat:send', value => {
    const room = rooms.get(socket.data.room)
    const player = room?.players.get(socket.id)
    if (!player || typeof value !== 'string' || Date.now() - (socket.data.lastChat || 0) < 450) return
    const text = value.trim().slice(0, 160)
    if (!text) return
    socket.data.lastChat = Date.now()
    const message = { id: socket.id, hero: player.hero, text }
    room.chat.push(message)
    if (room.chat.length > 30) room.chat.shift()
    io.to(room.code).emit('chat:message', message)
  })

  socket.on('arena:shot', angle => {
    const room = rooms.get(socket.data.room)
    const player = room?.players.get(socket.id)
    if (!player || player.driving || !insideArena(player) || !finite(angle, -10, 10)
      || Date.now() - (socket.data.lastShot || 0) < 420) return
    socket.data.lastShot = Date.now()
    const dx = Math.sin(angle)
    const dz = Math.cos(angle)
    let target
    let best = 9
    for (const other of room.players.values()) {
      if (other.id === player.id || other.driving || !insideArena(other)) continue
      const x = other.x - player.x
      const z = other.z - player.z
      const forward = x * dx + z * dz
      if (forward > 0 && forward < best && Math.abs(x * dz - z * dx) < 0.9
        && Math.abs(other.y - player.y) < 1.25) {
        best = forward
        target = other
      }
    }
    if (target) player.score++
    io.to(room.code).emit('arena:shot', { player, angle, distance: best, hit: target?.id ?? null })
  })
})

if (process.argv.includes('--dev')) {
  const { createServer: createVite } = await import('vite')
  const vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
}

const port = Number(process.env.PORT || 3000)
server.listen(port, '0.0.0.0', () => console.log('Мой виртуальный компьютер — порт ' + port))
