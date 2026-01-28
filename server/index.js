const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const config = require('../config');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: config.cors
});

app.use(cors());
app.use(express.static('client'));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    activeRooms: rooms.size,
    connectedUsers: users.size
  });
});

// Serve socket.io client library
app.get('/socket.io/socket.io.js', (req, res) => {
  res.sendFile(path.join(__dirname, '../node_modules/socket.io/client-dist/socket.io.js'));
});

// In-memory storage for demonstration (use database in production)
const rooms = new Map();
const users = new Map();

// Operational Transform for conflict resolution
class Operation {
  constructor(type, data, position, timestamp, userId) {
    this.id = uuidv4();
    this.type = type; // 'insert', 'delete', 'draw', 'move', 'format'
    this.data = data;
    this.position = position;
    this.timestamp = timestamp;
    this.userId = userId;
  }
}

class ConflictResolver {
  static transform(op1, op2) {
    // Simple operational transform for text operations
    if (op1.type === 'insert' && op2.type === 'insert') {
      if (op1.position <= op2.position) {
        op2.position += op1.data.length;
      }
    } else if (op1.type === 'insert' && op2.type === 'delete') {
      if (op1.position <= op2.position) {
        op2.position += op1.data.length;
      }
    } else if (op1.type === 'delete' && op2.type === 'insert') {
      if (op2.position <= op1.position) {
        op1.position += op2.data.length;
      }
    } else if (op1.type === 'delete' && op2.type === 'delete') {
      if (op1.position < op2.position) {
        op2.position -= op1.data.length;
      } else if (op2.position < op1.position) {
        op1.position -= op2.data.length;
      }
    }
    return [op1, op2];
  }

  static resolveConflicts(operations) {
    // Sort operations by timestamp
    operations.sort((a, b) => a.timestamp - b.timestamp);
    
    // Apply operational transform
    for (let i = 0; i < operations.length - 1; i++) {
      for (let j = i + 1; j < operations.length; j++) {
        [operations[i], operations[j]] = this.transform(operations[i], operations[j]);
      }
    }
    
    return operations;
  }
}

io.on('connection', (socket) => {
  // User connected

  socket.on('join-room', (roomId, userData) => {
    socket.join(roomId);
    
    // Initialize room if it doesn't exist
    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        id: roomId,
        operations: [],
        document: {
          content: '',
          whiteboard: []
        },
        users: new Map()
      });
    }

    const room = rooms.get(roomId);
    const user = {
      id: socket.id,
      name: userData.name || `User ${socket.id.substr(0, 6)}`,
      color: userData.color || `#${Math.floor(Math.random()*16777215).toString(16)}`,
      cursor: { x: 0, y: 0 },
      selection: null,
      lastSeen: Date.now()
    };

    room.users.set(socket.id, user);
    users.set(socket.id, { ...user, roomId });

    // Send current state to new user
    socket.emit('room-state', {
      document: room.document,
      operations: room.operations.slice(-100) // Last 100 operations
    });

    // Broadcast user joined to others in room
    socket.to(roomId).emit('user-joined', user);
    
    // Send current users list
    socket.emit('users-list', Array.from(room.users.values()));
    socket.to(roomId).emit('users-list', Array.from(room.users.values()));
  });

  socket.on('operation', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    const operation = new Operation(
      data.type,
      data.data,
      data.position,
      Date.now(),
      socket.id
    );

    // Add operation to room's operation history
    room.operations.push(operation);

    // Apply operation to document state
    applyOperation(room.document, operation);

    // Broadcast operation to other users in the room
    socket.to(user.roomId).emit('operation', operation);

    // Keep only last 1000 operations to prevent memory issues
    if (room.operations.length > 1000) {
      room.operations = room.operations.slice(-1000);
    }
  });

  socket.on('cursor-move', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    room.users.get(socket.id).cursor = data;
    socket.to(user.roomId).emit('cursor-update', {
      userId: socket.id,
      cursor: data
    });
  });

  socket.on('selection-change', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (!room) return;

    room.users.get(socket.id).selection = data;
    socket.to(user.roomId).emit('selection-update', {
      userId: socket.id,
      selection: data
    });
  });

  socket.on('disconnect', () => {
    // User disconnected
    
    const user = users.get(socket.id);
    if (user) {
      const room = rooms.get(user.roomId);
      if (room) {
        room.users.delete(socket.id);
        socket.to(user.roomId).emit('user-left', socket.id);
        socket.to(user.roomId).emit('users-list', Array.from(room.users.values()));
      }
      users.delete(socket.id);
    }
  });
});

function applyOperation(document, operation) {
  switch (operation.type) {
    case 'text-insert':
      const insertIndex = Math.min(operation.position, document.content.length);
      document.content = document.content.slice(0, insertIndex) + 
                        operation.data + 
                        document.content.slice(insertIndex);
      break;
    
    case 'text-delete':
      const deleteStart = Math.max(0, operation.position);
      const deleteEnd = Math.min(document.content.length, operation.position + operation.data.length);
      document.content = document.content.slice(0, deleteStart) + 
                        document.content.slice(deleteEnd);
      break;
    
    case 'draw-start':
    case 'draw-move':
    case 'draw-end':
      if (!document.whiteboard) document.whiteboard = [];
      document.whiteboard.push({
        type: operation.type,
        data: operation.data,
        userId: operation.userId,
        timestamp: operation.timestamp
      });
      break;
    
    case 'shape-add':
      if (!document.whiteboard) document.whiteboard = [];
      document.whiteboard.push({
        id: operation.data.id,
        type: 'shape',
        data: operation.data,
        userId: operation.userId,
        timestamp: operation.timestamp
      });
      break;
    
    case 'element-move':
    case 'element-resize':
      if (document.whiteboard) {
        const elementIndex = document.whiteboard.findIndex(el => el.id === operation.data.id);
        if (elementIndex !== -1) {
          document.whiteboard[elementIndex].data = { ...document.whiteboard[elementIndex].data, ...operation.data };
        }
      }
      break;
  }
}

const PORT = config.port;
server.listen(PORT, () => {
  console.log(`CollabBoard Live server running on port ${PORT}`);
  if (process.env.NODE_ENV !== 'production') {
    console.log(`Visit http://localhost:3000 to access the application`);
  }
});