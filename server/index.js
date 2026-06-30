const express = require('express')
const http = require('http')
const { Server } = require('socket.io')
const cors = require('cors')

const app = express()
app.use(cors())
const server = http.createServer(app)
const io = new Server(server, { cors: { origin: '*' } })

const rooms = {}

io.on('connection', (socket) => {
  socket.on('join-room', ({ roomId, username }) => {
    socket.join(roomId)
    socket.data.username = username
    socket.data.roomId = roomId

    if (!rooms[roomId]) {
      rooms[roomId] = { playing: false, time: 0, videoId: '', host: username, users: [] }
    }

    rooms[roomId].users.push({ id: socket.id, username })
    socket.emit('room-state', rooms[roomId])
    io.to(roomId).emit('user-list', rooms[roomId].users)
    io.to(roomId).emit('user-joined', username)
  })

  socket.on('video-action', ({ roomId, action }) => {
    rooms[roomId] = { ...rooms[roomId], ...action }
    socket.to(roomId).emit('video-action', action)
  })

  socket.on('send-message', ({ roomId, message }) => {
    io.to(roomId).emit('new-message', message)
  })

  socket.on('disconnect', () => {
    const { username, roomId } = socket.data
    if (!roomId || !rooms[roomId]) return

    rooms[roomId].users = rooms[roomId].users.filter(u => u.id !== socket.id)
    io.to(roomId).emit('user-list', rooms[roomId].users)
    io.to(roomId).emit('user-left', username)

    // chuyển host nếu host disconnect
    if (rooms[roomId].host === username && rooms[roomId].users.length > 0) {
      rooms[roomId].host = rooms[roomId].users[0].username
      io.to(roomId).emit('new-host', rooms[roomId].host)
    }

    // xóa phòng nếu trống
        if (rooms[roomId].users.length === 0) {
      delete rooms[roomId]
    }
  })

  socket.on('request-resync', ({ roomId }) => {
    socket.to(roomId).emit('resync-needed', rooms[roomId])
  })

}) // đóng io.on('connection')

server.listen(3001, () => console.log('Server chạy tại port 3001'))