// server.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET','POST'] }
});

const PORT = process.env.PORT || 3000;

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date() }));

io.on('connection', socket => {
  console.log('connect', socket.id);

  socket.on('join-room', ({ room, userName }) => {

      // 🔹 Check how many are already in the room
      const roomInfo = io.sockets.adapter.rooms.get(room);
      const numClients = roomInfo ? roomInfo.size : 0;
  
      if (numClients >= 2) {
        // ❌ Room already has 2 people
        socket.emit('room-full', { room });
        console.log(`Room ${room} is full. ${userName} is not allowed`);
        return;
      }

    socket.join(room);
    socket.data.userName = userName;

   // 🔹 Build list of existing peers with their names
   const peers = [];
   const currentRoom = io.sockets.adapter.rooms.get(room) || new Set();

   for (const id of currentRoom) {
     if (id === socket.id) continue; // don't include yourself
     const s = io.sockets.sockets.get(id);
     peers.push({
       id,
       userName: s?.data.userName || "Guest",
     });
   }
    
   
    socket.emit('joined-room', { 
      you: socket.id,
       peers
       });


    socket.to(room).emit('peer-joined', {
       id: socket.id,
        userName 
      });
      console.log(`${socket.id} joined ${room}(now ${currentRoom.size} clients)`);
  });


  socket.on('signal', ({ to, from, payload }) => {
    io.to(to).emit('signal', { from, payload });
  });

  // Room leave
  socket.on('leave-room', ({ room }) => {
    socket.leave(room);

    
    socket.to(room).emit('peer-left', { 
      id: socket.id,
      userName: socket.data.userName,   // ✅ send name too
    });
  });

  socket.on('disconnecting', () => {
    // notify all rooms this socket is in
    for (const room of socket.rooms) {
      if (room === socket.id) continue;
      socket.to(room).emit('peer-left', { 
        id: socket.id,
        userName: socket.data.userName, 
      });
    }
  });

  socket.on('disconnect', () => {
    console.log('disconnect', socket.id);
  });
});

server.listen(PORT, () => console.log(`Server running http://localhost:${PORT}`));
