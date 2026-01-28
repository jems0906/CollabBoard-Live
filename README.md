# CollabBoard Live

A real-time collaborative whiteboard and document editor built with Node.js, Socket.IO, and HTML5 Canvas. Features include conflict resolution, presence indicators, and seamless multi-user collaboration.

## Features

### Real-time Collaboration
- **Multiple simultaneous users** editing documents and drawing on whiteboards
- **Live cursor tracking** showing where other users are working
- **Selection indicators** highlighting text selections from other users
- **Operational Transform** for conflict resolution in text editing
- **Presence indicators** showing who's online, active, idle, or away

### Document Editor
- **Rich text formatting** with bold, italic, underline
- **Font size and color controls**
- **Real-time text synchronization** with conflict resolution
- **Undo/Redo support**
- **Keyboard shortcuts** for common formatting actions

### Whiteboard
- **Drawing tools**: Pen, eraser, shapes (rectangle, circle, arrow), text
- **Customizable stroke** color and width
- **Shape manipulation**: Select, move, resize, delete
- **Real-time drawing synchronization**
- **Undo/Redo with state management**
- **Touch support** for mobile devices

### Collaboration Features
- **User avatars** with custom colors and names
- **Operation history** showing recent changes by all users
- **Room-based collaboration** with shareable room IDs
- **QR code generation** for easy room sharing
- **Connection status indicators**
- **Automatic reconnection** handling

## Technology Stack

- **Backend**: Node.js, Express, Socket.IO
- **Frontend**: Vanilla JavaScript, HTML5 Canvas, CSS3
- **Real-time Communication**: WebSockets via Socket.IO
- **Conflict Resolution**: Operational Transform algorithm
- **State Management**: In-memory storage (extendable to database)

## Installation

### Prerequisites
- Node.js (version 14 or higher)
- npm (comes with Node.js)

### Setup
1. Clone or download the project:
   ```bash
   git clone <repository-url>
   cd "CollabBoard Live"
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

4. Open your browser and navigate to:
   ```
   http://localhost:3000
   ```

### Production Deployment

1. Install dependencies:
   ```bash
   npm install --production
   ```

2. Start the server:
   ```bash
   npm start
   ```

3. The server will run on port 3001 by default. Configure your reverse proxy (nginx/Apache) to serve the client files from the `client` directory.

## Project Structure

```
CollabBoard Live/
├── server/
│   └── index.js              # Express server with Socket.IO
├── client/
│   ├── index.html            # Main HTML file
│   ├── styles/
│   │   └── main.css          # Main stylesheet
│   └── scripts/
│       ├── main.js           # Application controller
│       ├── textEditor.js     # Text editor component
│       ├── whiteboard.js     # Whiteboard component
│       └── collaboration.js  # Collaboration manager
├── package.json              # Dependencies and scripts
└── README.md                 # This file
```

## Architecture

### Server-side Architecture
- **Express.js** serves static files and handles HTTP requests
- **Socket.IO** manages real-time WebSocket connections
- **Room-based organization** for isolated collaboration spaces
- **In-memory storage** for operations, users, and document state
- **Operational Transform** for conflict resolution

### Client-side Architecture
- **Modular design** with separate components for text editing, whiteboard, and collaboration
- **Event-driven architecture** using custom event system
- **Real-time synchronization** of all user actions
- **Responsive design** supporting both desktop and mobile devices

### Conflict Resolution Strategy

#### Text Operations
1. **Operational Transform (OT)** algorithm for handling concurrent text edits
2. **Position adjustment** based on operation timestamps and types
3. **Character-level granularity** for minimal conflicts
4. **Automatic resolution** without user intervention

#### Whiteboard Operations  
1. **Last-writer-wins** for shape properties
2. **Shape-level locking** during editing operations
3. **Immediate propagation** of drawing strokes
4. **Atomic shape operations** (create, modify, delete)

### Presence System
1. **Real-time cursor tracking** with smooth animations
2. **User status detection** (active, idle, away) based on focus and activity
3. **Heartbeat mechanism** for detecting disconnections
4. **Visual indicators** for all collaboration states

## Usage

### Joining a Room
1. Enter your name and optionally choose a color
2. Either create a new room or join an existing one with a room ID
3. Start collaborating immediately

### Text Editing
- Switch to "Document" mode using the mode switcher
- Type normally - all changes sync in real-time
- Use toolbar buttons or keyboard shortcuts for formatting
- See other users' cursors and selections in real-time

### Whiteboard
- Switch to "Whiteboard" mode using the mode switcher  
- Select tools from the toolbar
- Draw, create shapes, or add text
- All drawing actions sync immediately to other users

### Inviting Others
1. Click the "Invite" button in the header
2. Share the room ID or copy the invitation link
3. Use the generated QR code for easy mobile access

## Configuration

### Server Configuration
Edit `server/index.js` to modify:
- Port number (default: 3001)
- CORS settings
- Operation history limits
- Room cleanup intervals

### Client Configuration
Edit client scripts to modify:
- Server connection URL
- UI themes and colors
- Tool settings and defaults
- Notification behavior

## Scaling and Production Considerations

### Database Integration
Replace in-memory storage with:
- **Redis** for real-time data and session storage
- **PostgreSQL/MongoDB** for persistent document storage
- **Message queues** for operation processing

### Performance Optimizations
- Implement **operation batching** for high-frequency updates
- Add **client-side caching** for better responsiveness
- Use **CDN** for static asset delivery
- Implement **connection pooling** for Socket.IO

### Security Enhancements
- Add **user authentication** and authorization
- Implement **rate limiting** for operations
- Add **input validation** and sanitization
- Enable **HTTPS/WSS** for encrypted connections

### Monitoring and Analytics
- Add **operational metrics** tracking
- Implement **error logging** and reporting
- Monitor **connection health** and performance
- Track **user engagement** analytics

## Browser Compatibility

- **Chrome 70+**
- **Firefox 65+** 
- **Safari 12+**
- **Edge 79+**

### Mobile Support
- **iOS Safari 12+**
- **Android Chrome 70+**
- Touch-optimized interface for mobile devices
- Responsive design for various screen sizes

## API Documentation

### Socket.IO Events

#### Client to Server
- `join-room(roomId, userData)` - Join a collaboration room
- `operation(operationData)` - Send an edit operation
- `cursor-move(cursorData)` - Update cursor position
- `selection-change(selectionData)` - Update text selection

#### Server to Client
- `room-state(stateData)` - Initial room state after joining
- `operation(operationData)` - Receive edit operation from other user
- `cursor-update(cursorData)` - Other user's cursor position
- `user-joined(userData)` - New user joined the room
- `user-left(userId)` - User left the room

## Contributing

### Development Setup
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

### Code Standards
- Use **ES6+** features where appropriate
- Follow **consistent indentation** (2 spaces)
- Add **comments** for complex logic
- Maintain **modular architecture**

### Testing
- Test on multiple browsers
- Verify mobile compatibility
- Test with multiple simultaneous users
- Validate conflict resolution scenarios

## License

MIT License - see LICENSE file for details

## Support

For issues and feature requests, please create an issue in the project repository.