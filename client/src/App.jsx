import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import { useParams, useNavigate } from 'react-router-dom'

const socket = io(import.meta.env.VITE_SERVER_URL || 'http://localhost:3001')

function App() {
  const [username, setUsername] = useState('')
  const [roomId, setRoomId] = useState('')
  const [joined, setJoined] = useState(false)
  const [videoId, setVideoId] = useState('')
  const [messages, setMessages] = useState([])
  const [msgInput, setMsgInput] = useState('')
  const [users, setUsers] = useState([])
  const [host, setHost] = useState('')
  const playerRef = useRef(null)
  const hostRef = useRef('')
  const roomIdRef = useRef('')
  const usernameRef = useRef('')
  const chatEndRef = useRef(null)

  const { roomIdFromUrl } = useParams()
  const navigate = useNavigate()

  useEffect(() => {
    if (roomIdFromUrl) setRoomId(roomIdFromUrl)
  }, [roomIdFromUrl])

  const updateHost = (h) => {
    setHost(h)
    hostRef.current = h
  }

  useEffect(() => {
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    document.body.appendChild(tag)
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const initPlayer = (vidId) => {
    if (playerRef.current) {
      playerRef.current.loadVideoById(vidId)
      return
    }
    playerRef.current = new window.YT.Player('yt-player', {
      height: '100%',
      width: '100%',
      videoId: vidId,
      playerVars: { autoplay: 1 },
      events: {
        onStateChange: (e) => {
          if (usernameRef.current !== hostRef.current) return
          if (e.data === window.YT.PlayerState.PLAYING) {
            socket.emit('video-action', {
              roomId: roomIdRef.current,
              action: { playing: true, time: playerRef.current.getCurrentTime() }
            })
          }
          if (e.data === window.YT.PlayerState.PAUSED) {
            socket.emit('video-action', {
              roomId: roomIdRef.current,
              action: { playing: false, time: playerRef.current.getCurrentTime() }
            })
          }
        }
      }
    })
  }

  const joinRoom = () => {
    if (!username || !roomId) return
    usernameRef.current = username
    roomIdRef.current = roomId
    navigate(`/room/${roomId}`)
    socket.emit('join-room', { roomId, username })
    setJoined(true)

    socket.on('room-state', (state) => {
      updateHost(state.host)
      if (state.videoId) {
        setVideoId(state.videoId)
        const wait = setInterval(() => {
          if (window.YT && window.YT.Player) {
            clearInterval(wait)
            initPlayer(state.videoId)
            setTimeout(() => {
              if (playerRef.current && state.time > 0) {
                playerRef.current.seekTo(state.time, true)
                if (state.playing) playerRef.current.playVideo()
                else playerRef.current.pauseVideo()
              }
            }, 1500)
          }
        }, 300)
      }
    })

    socket.on('user-list', (list) => setUsers(list))

    socket.on('user-joined', (name) => {
      setMessages(prev => [...prev, { text: `${name} đã vào phòng`, system: true }])
    })

    socket.on('user-left', (name) => {
      setMessages(prev => [...prev, { text: `${name} đã rời phòng`, system: true }])
    })

    socket.on('new-host', (newHost) => {
      updateHost(newHost)
      setMessages(prev => [...prev, { text: `${newHost} trở thành host`, system: true }])
    })

    socket.on('new-message', (msg) => {
      setMessages(prev => [...prev, msg])
    })

    socket.on('video-action', (action) => {
      if (action.videoId) {
        setVideoId(action.videoId)
        const wait = setInterval(() => {
          if (window.YT && window.YT.Player) {
            clearInterval(wait)
            initPlayer(action.videoId)
          }
        }, 300)
      }
      if (usernameRef.current !== hostRef.current && playerRef.current) {
        if (action.time !== undefined) playerRef.current.seekTo(action.time, true)
        if (action.playing === true) playerRef.current.playVideo()
        if (action.playing === false) playerRef.current.pauseVideo()
      }
    })

    socket.on('resync-needed', () => {
      if (usernameRef.current === hostRef.current && playerRef.current) {
        socket.emit('video-action', {
          roomId: roomIdRef.current,
          action: { playing: true, time: playerRef.current.getCurrentTime() }
        })
      }
    })
  }

  const sendMessage = () => {
    if (!msgInput) return
    socket.emit('send-message', { roomId, message: { text: msgInput, sender: username } })
    setMsgInput('')
  }

  const resync = () => {
    socket.emit('request-resync', { roomId })
  }

  const copyInviteLink = () => {
    const link = `${window.location.origin}/room/${roomId}`
    navigator.clipboard.writeText(link)
  }

  const setVideo = (url) => {
    const id = url.split('v=')[1]?.split('&')[0]
    if (!id) return
    setVideoId(id)
    socket.emit('video-action', { roomId, action: { videoId: id, time: 0, playing: true } })
    const wait = setInterval(() => {
      if (window.YT && window.YT.Player) {
        clearInterval(wait)
        initPlayer(id)
      }
    }, 300)
  }

  if (!joined) return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="text-5xl mb-3">🎬</div>
          <h1 className="text-2xl font-semibold text-white">Watch Party</h1>
          <p className="text-zinc-500 text-sm mt-1">Xem phim cùng nhau, mọi lúc mọi nơi</p>
        </div>
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-6 space-y-3">
          <input
            placeholder="Tên của bạn"
            value={username}
            onChange={e => setUsername(e.target.value)}
            className="w-full bg-zinc-800/80 border border-zinc-700 rounded-xl px-4 py-2.5 text-white placeholder-zinc-500 outline-none focus:border-indigo-500 transition"
          />
          <input
            placeholder="Mã phòng"
            value={roomId}
            onChange={e => setRoomId(e.target.value)}
            className="w-full bg-zinc-800/80 border border-zinc-700 rounded-xl px-4 py-2.5 text-white placeholder-zinc-500 outline-none focus:border-indigo-500 transition"
          />
          <button
            onClick={joinRoom}
            className="w-full bg-indigo-600 hover:bg-indigo-500 transition rounded-xl py-2.5 font-medium text-white"
          >
            Vào phòng
          </button>
        </div>
      </div>
    </div>
  )

  const isHost = username === host

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col lg:flex-row">
      {/* Video area */}
      <div className="flex-1 flex flex-col p-4 lg:p-6 gap-3">
        {isHost &&
          <input
            placeholder="Paste link YouTube để phát"
            onBlur={e => setVideo(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2.5 text-white placeholder-zinc-500 outline-none focus:border-indigo-500 transition text-sm"
          />
        }
        <div className="relative flex-1 bg-black rounded-2xl overflow-hidden border border-zinc-800 min-h-[300px]">
          <div id="yt-player" className="w-full h-full" />
          {!videoId &&
            <div className="absolute inset-0 flex flex-col items-center justify-center text-zinc-600 gap-2">
              <span className="text-4xl">📺</span>
              <span className="text-sm">Chưa có video nào được phát</span>
            </div>
          }
        </div>
      </div>

      {/* Sidebar */}
      <div className="w-full lg:w-80 flex flex-col gap-3 p-4 lg:p-6 lg:pl-0 lg:h-screen lg:max-h-screen">
        {/* Room header */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex items-center justify-between">
          <div>
            <p className="text-xs text-zinc-500">Phòng</p>
            <p className="text-white font-medium">{roomId}</p>
          </div>
          <button
            onClick={copyInviteLink}
            className="text-xs bg-zinc-800 hover:bg-zinc-700 transition text-zinc-300 px-3 py-1.5 rounded-lg flex items-center gap-1.5"
          >
            <span>🔗</span> Copy link
          </button>
        </div>

        {!isHost &&
          <button
            onClick={resync}
            className="bg-indigo-600/90 hover:bg-indigo-500 transition text-white text-sm py-2 rounded-xl font-medium flex items-center justify-center gap-2"
          >
            🔄 Đồng bộ lại
          </button>
        }

        {/* Users */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
          <p className="text-xs font-medium text-zinc-400 mb-2">Trong phòng · {users.length}</p>
          <div className="space-y-1.5">
            {users.map((u, i) => (
              <div key={i} className="flex items-center gap-2 text-sm text-zinc-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {u.username}
                {u.username === host && <span className="text-xs">👑</span>}
              </div>
            ))}
          </div>
        </div>

        {/* Chat */}
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden min-h-[300px]">
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {messages.map((m, i) =>
              m.system ? (
                <div key={i} className="text-center text-xs text-zinc-600">{m.text}</div>
              ) : (
                <div key={i} className={`flex flex-col ${m.sender === username ? 'items-end' : 'items-start'}`}>
                  <span className="text-[11px] text-zinc-500 mb-0.5 px-1">{m.sender}</span>
                  <div className={`max-w-[80%] px-3 py-1.5 text-sm rounded-2xl break-words ${
                    m.sender === username
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : 'bg-zinc-800 text-zinc-100 rounded-bl-sm'
                  }`}>
                    {m.text}
                  </div>
                </div>
              )
            )}
            <div ref={chatEndRef} />
          </div>
          <div className="p-2.5 border-t border-zinc-800 flex gap-2">
            <input
              value={msgInput}
              onChange={e => setMsgInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendMessage()}
              placeholder="Nhắn gì đó..."
              className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-indigo-500 transition"
            />
            <button
              onClick={sendMessage}
              className="bg-indigo-600 hover:bg-indigo-500 transition text-white text-sm px-4 rounded-lg"
            >
              Gửi
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App