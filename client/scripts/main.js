// Main application controller
class CollabApp {
    constructor() {
        this.socket = null;
        this.currentRoom = null;
        this.currentUser = null;
        this.currentMode = 'text';
        this.isConnected = false;
        
        // Initialize components
        this.textEditor = null;
        this.whiteboard = null;
        this.collaboration = null;
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.showJoinModal();
    }

    setupEventListeners() {
        // Mode switching
        document.getElementById('text-mode').addEventListener('click', () => this.switchMode('text'));
        document.getElementById('whiteboard-mode').addEventListener('click', () => this.switchMode('whiteboard'));
        
        // Join form
        document.getElementById('join-form').addEventListener('submit', (e) => this.handleJoinRoom(e));
        
        // Invite functionality
        document.getElementById('invite-btn').addEventListener('click', () => this.showInviteModal());
        document.getElementById('close-invite').addEventListener('click', () => this.hideInviteModal());
        document.getElementById('copy-invite').addEventListener('click', () => this.copyInviteLink());
        document.getElementById('copy-room-id').addEventListener('click', () => this.copyRoomId());
        
        // Modal clicks
        document.getElementById('join-modal').addEventListener('click', (e) => {
            if (e.target.id === 'join-modal') this.hideJoinModal();
        });
        document.getElementById('invite-modal').addEventListener('click', (e) => {
            if (e.target.id === 'invite-modal') this.hideInviteModal();
        });

        // Handle browser back/forward
        window.addEventListener('popstate', (e) => {
            if (e.state && e.state.roomId) {
                this.joinRoom(e.state.roomId, this.currentUser);
            }
        });

        // Handle page unload
        window.addEventListener('beforeunload', () => {
            if (this.socket) {
                this.socket.disconnect();
            }
        });
    }

    switchMode(mode) {
        if (this.currentMode === mode) return;
        
        this.currentMode = mode;
        
        // Update UI
        document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`${mode}-mode`).classList.add('active');
        
        document.querySelectorAll('.tool-group').forEach(group => group.classList.remove('active'));
        document.getElementById(`${mode}-tools`).classList.add('active');
        
        document.querySelectorAll('.editor-container').forEach(container => container.classList.remove('active'));
        
        if (mode === 'text') {
            document.getElementById('text-editor').classList.add('active');
            if (this.textEditor) {
                this.textEditor.focus();
            }
        } else {
            document.getElementById('whiteboard-container').classList.add('active');
            if (this.whiteboard) {
                this.whiteboard.resize();
            }
        }
    }

    showJoinModal() {
        const modal = document.getElementById('join-modal');
        modal.classList.add('active');
        document.getElementById('username').focus();
        
        // Check URL for room ID
        const urlParams = new URLSearchParams(window.location.search);
        const roomId = urlParams.get('room');
        if (roomId) {
            document.getElementById('room-input').value = roomId;
        }
    }

    hideJoinModal() {
        document.getElementById('join-modal').classList.remove('active');
    }

    showInviteModal() {
        const modal = document.getElementById('invite-modal');
        modal.classList.add('active');
        
        const baseUrl = window.location.origin + window.location.pathname;
        const inviteLink = `${baseUrl}?room=${this.currentRoom}`;
        document.getElementById('invite-link-input').value = inviteLink;
        
        // Generate QR code (simple implementation)
        this.generateQRCode(inviteLink);
    }

    hideInviteModal() {
        document.getElementById('invite-modal').classList.remove('active');
    }

    generateQRCode(text) {
        // Simple QR code placeholder - in production use a proper QR library
        const canvas = document.getElementById('qr-canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = 150;
        canvas.height = 150;
        
        // Draw a simple pattern representing QR code
        ctx.fillStyle = '#000';
        for (let i = 0; i < 15; i++) {
            for (let j = 0; j < 15; j++) {
                if (Math.random() > 0.5) {
                    ctx.fillRect(i * 10, j * 10, 10, 10);
                }
            }
        }
        
        // Add corners
        ctx.fillRect(0, 0, 30, 30);
        ctx.fillRect(120, 0, 30, 30);
        ctx.fillRect(0, 120, 30, 30);
        
        ctx.fillStyle = '#fff';
        ctx.fillRect(5, 5, 20, 20);
        ctx.fillRect(125, 5, 20, 20);
        ctx.fillRect(5, 125, 20, 20);
    }

    async copyInviteLink() {
        const link = document.getElementById('invite-link-input').value;
        try {
            await navigator.clipboard.writeText(link);
            const btn = document.getElementById('copy-invite');
            const originalText = btn.textContent;
            btn.textContent = 'Copied!';
            setTimeout(() => btn.textContent = originalText, 2000);
        } catch (err) {
            // Fallback for older browsers
            alert('Copy failed. Please copy manually.');
        }
    }

    async copyRoomId() {
        try {
            await navigator.clipboard.writeText(this.currentRoom);
            const btn = document.getElementById('copy-room-id');
            const originalText = btn.textContent;
            btn.textContent = 'Copied!';
            setTimeout(() => btn.textContent = originalText, 2000);
        } catch (err) {
            // Fallback for older browsers
            alert('Copy failed. Please copy manually.');
        }
    }

    handleJoinRoom(e) {
        e.preventDefault();
        
        const username = document.getElementById('username').value.trim();
        const roomId = document.getElementById('room-input').value.trim();
        const color = document.getElementById('user-color').value;
        
        if (!username) {
            alert('Please enter your name');
            return;
        }
        
        const user = {
            name: username,
            color: color
        };
        
        this.currentUser = user;
        
        // Generate room ID if not provided
        const targetRoom = roomId || this.generateRoomId();
        
        this.joinRoom(targetRoom, user);
    }

    generateRoomId() {
        return Math.random().toString(36).substring(2, 8).toUpperCase();
    }

    joinRoom(roomId, user) {
        this.currentRoom = roomId;
        
        // Update URL without refresh
        const newUrl = `${window.location.pathname}?room=${roomId}`;
        history.pushState({ roomId }, '', newUrl);
        
        // Update UI
        document.getElementById('room-id').textContent = roomId;
        this.hideJoinModal();
        
        // Connect to server
        this.connectToServer(roomId, user);
        
        // Initialize components
        this.initializeComponents();
    }

    connectToServer(roomId, user) {
        this.socket = io(config.socketUrl);
        
        this.socket.on('connect', () => {
            this.isConnected = true;
            this.updateConnectionStatus('connected', 'Connected');
            
            // Join room
            this.socket.emit('join-room', roomId, user);
        });

        this.socket.on('disconnect', () => {
            this.isConnected = false;
            this.updateConnectionStatus('disconnected', 'Disconnected');
        });

        this.socket.on('connect_error', (error) => {
            this.updateConnectionStatus('error', 'Connection Error');
        });

        // Initialize collaboration
        this.collaboration = new CollaborationManager(this.socket);
    }

    initializeComponents() {
        // Initialize text editor
        this.textEditor = new TextEditor(this.socket, this.collaboration);
        
        // Initialize whiteboard
        this.whiteboard = new Whiteboard(this.socket, this.collaboration);
        
        // Set initial focus
        if (this.currentMode === 'text') {
            this.textEditor.focus();
        }
    }

    updateConnectionStatus(status, text) {
        const statusIndicator = document.getElementById('connection-status');
        const statusDot = statusIndicator.querySelector('.status-dot');
        const statusText = statusIndicator.querySelector('.status-text');
        
        statusDot.className = `status-dot ${status}`;
        statusText.textContent = text;
        
        if (status === 'connected') {
            statusDot.classList.add('connected');
        } else {
            statusDot.classList.remove('connected');
        }
    }
}

// Utility functions
const utils = {
    debounce(func, wait, immediate = false) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                timeout = null;
                if (!immediate) func(...args);
            };
            const callNow = immediate && !timeout;
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
            if (callNow) func(...args);
        };
    },

    throttle(func, limit) {
        let inThrottle;
        return function(...args) {
            if (!inThrottle) {
                func.apply(this, args);
                inThrottle = true;
                setTimeout(() => inThrottle = false, limit);
            }
        };
    },

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    },

    getCaretPosition(element) {
        let caretOffset = 0;
        const doc = element.ownerDocument || element.document;
        const win = doc.defaultView || doc.parentWindow;
        let sel;
        
        if (typeof win.getSelection !== 'undefined') {
            sel = win.getSelection();
            if (sel.rangeCount > 0) {
                const range = win.getSelection().getRangeAt(0);
                const preCaretRange = range.cloneRange();
                preCaretRange.selectNodeContents(element);
                preCaretRange.setEnd(range.endContainer, range.endOffset);
                caretOffset = preCaretRange.toString().length;
            }
        } else if ((sel = doc.selection) && sel.type !== 'Control') {
            const textRange = sel.createRange();
            const preCaretTextRange = doc.body.createTextRange();
            preCaretTextRange.moveToElementText(element);
            preCaretTextRange.setEndPoint('EndToEnd', textRange);
            caretOffset = preCaretTextRange.text.length;
        }
        
        return caretOffset;
    },

    setCaretPosition(element, offset) {
        const doc = element.ownerDocument || element.document;
        const win = doc.defaultView || doc.parentWindow;
        
        if (typeof win.getSelection !== 'undefined' && typeof doc.createRange !== 'undefined') {
            const range = doc.createRange();
            let sel = win.getSelection();
            let currentOffset = 0;
            
            const walk = (node) => {
                if (node.nodeType === Node.TEXT_NODE) {
                    const nodeLength = node.textContent.length;
                    if (currentOffset + nodeLength >= offset) {
                        range.setStart(node, offset - currentOffset);
                        range.collapse(true);
                        return true;
                    }
                    currentOffset += nodeLength;
                } else {
                    for (let child of node.childNodes) {
                        if (walk(child)) return true;
                    }
                }
                return false;
            };
            
            walk(element);
            sel.removeAllRanges();
            sel.addRange(range);
        }
    }
};

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.collabApp = new CollabApp();
});