// Collaboration Manager - handles real-time collaboration features
class CollaborationManager {
    constructor(socket) {
        this.socket = socket;
        this.eventHandlers = new Map();
        this.users = new Map();
        this.operationHistory = [];
        this.presenceHeartbeat = null;
        
        this.setupSocketListeners();
        this.startPresenceHeartbeat();
    }

    setupSocketListeners() {
        // Room state
        this.socket.on('room-state', (state) => {
            this.emit('room-state', state);
        });

        // User management
        this.socket.on('user-joined', (user) => {
            this.users.set(user.id, user);
            this.updateUsersUI();
            this.showNotification(`${user.name} joined the room`, 'success');
        });

        this.socket.on('user-left', (userId) => {
            const user = this.users.get(userId);
            if (user) {
                this.users.delete(userId);
                this.updateUsersUI();
                this.showNotification(`${user.name} left the room`, 'info');
            }
        });

        this.socket.on('users-list', (usersList) => {
            this.users.clear();
            usersList.forEach(user => {
                this.users.set(user.id, user);
            });
            this.updateUsersUI();
        });

        // Operations
        this.socket.on('operation', (operation) => {
            this.operationHistory.push(operation);
            this.updateOperationHistory();
            this.emit('operation', operation);
        });

        // Cursor and selection updates
        this.socket.on('cursor-update', (data) => {
            this.emit('cursor-update', data);
        });

        this.socket.on('selection-update', (data) => {
            this.emit('selection-update', data);
        });

        // Presence updates
        this.socket.on('presence-update', (data) => {
            if (data.userId !== this.socket.id) {
                const user = this.users.get(data.userId);
                if (user) {
                    user.lastSeen = data.timestamp;
                    user.status = data.status;
                    this.updateUsersUI();
                }
            }
        });

        // Connection events
        this.socket.on('connect', () => {
            this.showNotification('Connected to collaboration server', 'success');
        });

        this.socket.on('disconnect', (reason) => {
            this.showNotification('Disconnected from server', 'error');
            this.stopPresenceHeartbeat();
        });

        this.socket.on('reconnect', (attemptNumber) => {
            this.showNotification('Reconnected to server', 'success');
            this.startPresenceHeartbeat();
        });

        this.socket.on('connect_error', (error) => {
            this.showNotification('Connection error', 'error');
        });
    }

    // Event system
    on(event, handler) {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, []);
        }
        this.eventHandlers.get(event).push(handler);
    }

    emit(event, data) {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.forEach(handler => handler(data));
        }
    }

    // User management
    getUser(userId) {
        return this.users.get(userId);
    }

    getCurrentUser() {
        return this.users.get(this.socket.id);
    }

    getAllUsers() {
        return Array.from(this.users.values());
    }

    updateUsersUI() {
        this.updateUsersList();
        this.updateUserAvatars();
    }

    updateUsersList() {
        const usersList = document.querySelector('.users-list');
        if (!usersList) return;

        usersList.innerHTML = '';
        
        this.users.forEach(user => {
            const avatar = document.createElement('div');
            avatar.className = 'user-avatar';
            avatar.style.backgroundColor = user.color;
            avatar.setAttribute('data-name', user.name);
            avatar.textContent = user.name.charAt(0).toUpperCase();
            
            if (user.id === this.socket.id) {
                avatar.style.border = '2px solid #3b82f6';
                avatar.title = `${user.name} (You)`;
            } else {
                avatar.title = user.name;
            }
            
            usersList.appendChild(avatar);
        });
    }

    updateUserAvatars() {
        const avatarsContainer = document.getElementById('user-avatars');
        if (!avatarsContainer) return;

        avatarsContainer.innerHTML = '';
        
        this.users.forEach(user => {
            const userItem = document.createElement('div');
            userItem.className = 'user-item';
            
            const avatar = document.createElement('div');
            avatar.className = 'user-avatar';
            avatar.style.backgroundColor = user.color;
            avatar.textContent = user.name.charAt(0).toUpperCase();
            
            const name = document.createElement('span');
            name.className = 'user-name';
            name.textContent = user.name;
            if (user.id === this.socket.id) {
                name.textContent += ' (You)';
            }
            
            const status = document.createElement('span');
            status.className = 'user-status';
            status.textContent = this.getUserStatus(user);
            
            userItem.appendChild(avatar);
            userItem.appendChild(name);
            userItem.appendChild(status);
            
            avatarsContainer.appendChild(userItem);
        });
    }

    getUserStatus(user) {
        if (user.id === this.socket.id) {
            return 'Online';
        }
        
        const now = Date.now();
        const lastSeen = user.lastSeen || now;
        const timeDiff = now - lastSeen;
        
        if (timeDiff < 5000) {
            return 'Active';
        } else if (timeDiff < 30000) {
            return 'Idle';
        } else {
            return 'Away';
        }
    }

    // Operation history
    updateOperationHistory() {
        const historyContainer = document.getElementById('operation-history');
        if (!historyContainer) return;

        // Keep only last 20 operations
        const recentOperations = this.operationHistory.slice(-20);
        
        historyContainer.innerHTML = '';
        
        recentOperations.reverse().forEach(operation => {
            const item = document.createElement('div');
            item.className = 'operation-item';
            
            const user = this.users.get(operation.userId);
            const userName = user ? user.name : 'Unknown';
            
            const description = this.getOperationDescription(operation);
            const time = new Date(operation.timestamp).toLocaleTimeString();
            
            item.innerHTML = `
                <div>${userName}: ${description}</div>
                <div class="operation-time">${time}</div>
            `;
            
            historyContainer.appendChild(item);
        });
    }

    getOperationDescription(operation) {
        switch (operation.type) {
            case 'text-insert':
                return `inserted "${operation.data.substring(0, 20)}${operation.data.length > 20 ? '...' : ''}"`;
            case 'text-delete':
                return `deleted "${operation.data.substring(0, 20)}${operation.data.length > 20 ? '...' : ''}"`;
            case 'draw-start':
                return 'started drawing';
            case 'draw-move':
                return 'continued drawing';
            case 'draw-end':
                return 'finished drawing';
            case 'shape-add':
                return `added ${operation.data.type}`;
            case 'shape-remove':
                return 'removed shape';
            case 'clear-board':
                return 'cleared the board';
            case 'format':
                return `applied ${operation.data.command} formatting`;
            default:
                return operation.type.replace('-', ' ');
        }
    }

    // Presence management
    startPresenceHeartbeat() {
        this.presenceHeartbeat = setInterval(() => {
            this.socket.emit('presence-heartbeat', {
                timestamp: Date.now(),
                status: document.hasFocus() ? 'active' : 'idle'
            });
        }, 10000); // Every 10 seconds
    }

    stopPresenceHeartbeat() {
        if (this.presenceHeartbeat) {
            clearInterval(this.presenceHeartbeat);
            this.presenceHeartbeat = null;
        }
    }

    // Conflict resolution
    resolveConflicts(localOperations, remoteOperations) {
        // Simple operational transform implementation
        const allOperations = [...localOperations, ...remoteOperations];
        
        // Sort by timestamp
        allOperations.sort((a, b) => a.timestamp - b.timestamp);
        
        // Apply transformation rules
        for (let i = 0; i < allOperations.length - 1; i++) {
            for (let j = i + 1; j < allOperations.length; j++) {
                const [transformed1, transformed2] = this.transformOperations(allOperations[i], allOperations[j]);
                allOperations[i] = transformed1;
                allOperations[j] = transformed2;
            }
        }
        
        return allOperations;
    }

    transformOperations(op1, op2) {
        // Basic operational transform for text operations
        if (op1.type === 'text-insert' && op2.type === 'text-insert') {
            if (op1.position <= op2.position) {
                op2.position += op1.data.length;
            } else {
                op1.position += op2.data.length;
            }
        } else if (op1.type === 'text-delete' && op2.type === 'text-delete') {
            if (op1.position < op2.position) {
                op2.position -= Math.min(op1.data.length, op2.position - op1.position);
            } else if (op2.position < op1.position) {
                op1.position -= Math.min(op2.data.length, op1.position - op2.position);
            }
        } else if (op1.type === 'text-insert' && op2.type === 'text-delete') {
            if (op1.position <= op2.position) {
                op2.position += op1.data.length;
            } else if (op1.position < op2.position + op2.data.length) {
                // Handle overlap
                const overlap = (op2.position + op2.data.length) - op1.position;
                op2.data = op2.data.substring(0, op2.data.length - overlap);
                op1.position = op2.position + op2.data.length;
            }
        } else if (op1.type === 'text-delete' && op2.type === 'text-insert') {
            if (op2.position <= op1.position) {
                op1.position += op2.data.length;
            } else if (op2.position < op1.position + op1.data.length) {
                // Handle overlap
                op1.data = op1.data.substring(0, op2.position - op1.position) + 
                          op2.data + 
                          op1.data.substring(op2.position - op1.position);
            }
        }
        
        return [op1, op2];
    }

    // Notifications
    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        
        // Add to page
        document.body.appendChild(notification);
        
        // Animate in
        requestAnimationFrame(() => {
            notification.style.opacity = '1';
            notification.style.transform = 'translateY(0)';
        });
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translateY(-20px)';
            setTimeout(() => {
                if (notification.parentElement) {
                    notification.parentElement.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }

    // Utility methods
    generateColor() {
        const colors = [
            '#3b82f6', '#ef4444', '#10b981', '#f59e0b',
            '#8b5cf6', '#06b6d4', '#84cc16', '#f97316',
            '#6366f1', '#ec4899', '#14b8a6', '#eab308'
        ];
        return colors[Math.floor(Math.random() * colors.length)];
    }

    cleanup() {
        this.stopPresenceHeartbeat();
        this.eventHandlers.clear();
        this.users.clear();
        this.operationHistory = [];
    }
}

// Add notification styles
const notificationCSS = `
.notification {
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 20px;
    border-radius: 8px;
    color: white;
    font-weight: 500;
    opacity: 0;
    transform: translateY(-20px);
    transition: all 0.3s ease;
    z-index: 1001;
    max-width: 300px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.notification-success {
    background-color: #10b981;
}

.notification-error {
    background-color: #ef4444;
}

.notification-warning {
    background-color: #f59e0b;
}

.notification-info {
    background-color: #3b82f6;
}
`;

// Add styles to head
const notificationStyleSheet = document.createElement('style');
notificationStyleSheet.textContent = notificationCSS;
document.head.appendChild(notificationStyleSheet);