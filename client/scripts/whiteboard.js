// Whiteboard with real-time collaboration
class Whiteboard {
    constructor(socket, collaboration) {
        this.socket = socket;
        this.collaboration = collaboration;
        this.canvas = document.getElementById('whiteboard');
        this.ctx = this.canvas.getContext('2d');
        this.cursorsContainer = document.getElementById('whiteboard-cursors');
        
        this.currentTool = 'pen';
        this.strokeColor = '#000000';
        this.strokeWidth = 2;
        this.isDrawing = false;
        this.lastPoint = null;
        this.currentPath = [];
        
        this.shapes = [];
        this.selectedShape = null;
        this.dragStart = null;
        this.resizeHandle = null;
        
        this.remoteCursors = new Map();
        this.undoStack = [];
        this.redoStack = [];
        
        this.init();
    }

    init() {
        this.setupCanvas();
        this.setupEventListeners();
        this.setupToolbar();
        
        // Set up collaboration
        this.collaboration.on('operation', (operation) => this.handleRemoteOperation(operation));
        this.collaboration.on('cursor-update', (data) => this.updateRemoteCursor(data));
        this.collaboration.on('room-state', (state) => this.loadInitialState(state));
    }

    setupCanvas() {
        this.resize();
        
        // Set up canvas properties
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.imageSmoothingEnabled = true;
        
        // Handle high DPI displays
        const rect = this.canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.ctx.scale(dpr, dpr);
        
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';
    }

    setupEventListeners() {
        // Mouse events
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        this.canvas.addEventListener('mouseleave', (e) => this.handleMouseUp(e));
        
        // Touch events
        this.canvas.addEventListener('touchstart', (e) => this.handleTouchStart(e));
        this.canvas.addEventListener('touchmove', (e) => this.handleTouchMove(e));
        this.canvas.addEventListener('touchend', (e) => this.handleTouchEnd(e));
        
        // Keyboard events
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        
        // Window resize
        window.addEventListener('resize', utils.debounce(() => this.resize(), 250));
        
        // Prevent default touch behaviors
        this.canvas.addEventListener('touchstart', (e) => e.preventDefault());
        this.canvas.addEventListener('touchmove', (e) => e.preventDefault());
    }

    setupToolbar() {
        // Tool selection
        document.querySelectorAll('#whiteboard-tools .tool-btn[data-tool]').forEach(btn => {
            btn.addEventListener('click', () => this.selectTool(btn.dataset.tool));
        });
        
        // Color picker
        document.getElementById('stroke-color').addEventListener('change', (e) => {
            this.strokeColor = e.target.value;
        });
        
        // Stroke width
        const strokeWidthSlider = document.getElementById('stroke-width');
        const strokeWidthDisplay = document.querySelector('.stroke-width-display');
        
        strokeWidthSlider.addEventListener('input', (e) => {
            this.strokeWidth = parseInt(e.target.value);
            strokeWidthDisplay.textContent = this.strokeWidth + 'px';
        });
        
        // Clear board
        document.getElementById('clear-board').addEventListener('click', () => {
            this.clearBoard();
        });
    }

    selectTool(tool) {
        this.currentTool = tool;
        
        // Update UI
        document.querySelectorAll('#whiteboard-tools .tool-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tool="${tool}"]`).classList.add('active');
        
        // Update cursor
        this.updateCursor();
        
        // Clear selection when switching tools
        this.selectedShape = null;
        this.redraw();
    }

    updateCursor() {
        const cursors = {
            pen: 'crosshair',
            eraser: 'grab',
            rectangle: 'crosshair',
            circle: 'crosshair',
            arrow: 'crosshair',
            text: 'text'
        };
        
        this.canvas.style.cursor = cursors[this.currentTool] || 'default';
    }

    getCanvasPoint(e) {
        const rect = this.canvas.getBoundingClientRect();
        const clientX = e.clientX || (e.touches && e.touches[0].clientX);
        const clientY = e.clientY || (e.touches && e.touches[0].clientY);
        
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    }

    handleMouseDown(e) {
        const point = this.getCanvasPoint(e);
        this.startDrawing(point);
        this.sendCursorUpdate(point);
    }

    handleMouseMove(e) {
        const point = this.getCanvasPoint(e);
        
        if (this.isDrawing) {
            this.continueDrawing(point);
        }
        
        this.sendCursorUpdate(point);
    }

    handleMouseUp(e) {
        if (this.isDrawing) {
            const point = this.getCanvasPoint(e);
            this.finishDrawing(point);
        }
    }

    handleTouchStart(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            this.handleMouseDown(e.touches[0]);
        }
    }

    handleTouchMove(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            this.handleMouseMove(e.touches[0]);
        }
    }

    handleTouchEnd(e) {
        e.preventDefault();
        this.handleMouseUp(e);
    }

    handleKeyDown(e) {
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case 'z':
                    e.preventDefault();
                    this.undo();
                    break;
                case 'y':
                    e.preventDefault();
                    this.redo();
                    break;
            }
        }
        
        if (e.key === 'Delete' && this.selectedShape) {
            this.deleteShape(this.selectedShape);
        }
    }

    startDrawing(point) {
        this.isDrawing = true;
        this.lastPoint = point;
        this.currentPath = [point];
        
        switch (this.currentTool) {
            case 'pen':
                this.startPen(point);
                break;
            case 'eraser':
                this.startEraser(point);
                break;
            case 'rectangle':
            case 'circle':
            case 'arrow':
                this.startShape(point);
                break;
            case 'text':
                this.startText(point);
                break;
        }
    }

    continueDrawing(point) {
        if (!this.isDrawing || !this.lastPoint) return;
        
        this.currentPath.push(point);
        
        switch (this.currentTool) {
            case 'pen':
                this.continuePen(point);
                break;
            case 'eraser':
                this.continueEraser(point);
                break;
            case 'rectangle':
            case 'circle':
            case 'arrow':
                this.continueShape(point);
                break;
        }
        
        this.lastPoint = point;
    }

    finishDrawing(point) {
        if (!this.isDrawing) return;
        
        this.isDrawing = false;
        
        switch (this.currentTool) {
            case 'pen':
                this.finishPen();
                break;
            case 'eraser':
                this.finishEraser();
                break;
            case 'rectangle':
            case 'circle':
            case 'arrow':
                this.finishShape(point);
                break;
        }
        
        this.currentPath = [];
        this.lastPoint = null;
        
        // Save state for undo
        this.saveState();
    }

    startPen(point) {
        const operation = {
            type: 'draw-start',
            data: {
                tool: 'pen',
                color: this.strokeColor,
                width: this.strokeWidth,
                point: point
            },
            timestamp: Date.now()
        };
        
        this.socket.emit('operation', operation);
        this.drawPoint(point);
    }

    continuePen(point) {
        const operation = {
            type: 'draw-move',
            data: {
                tool: 'pen',
                color: this.strokeColor,
                width: this.strokeWidth,
                from: this.lastPoint,
                to: point
            },
            timestamp: Date.now()
        };
        
        this.socket.emit('operation', operation);
        this.drawLine(this.lastPoint, point);
    }

    finishPen() {
        const operation = {
            type: 'draw-end',
            data: {
                tool: 'pen',
                path: this.currentPath,
                color: this.strokeColor,
                width: this.strokeWidth
            },
            timestamp: Date.now()
        };
        
        this.socket.emit('operation', operation);
    }

    startEraser(point) {
        this.eraseAt(point);
    }

    continueEraser(point) {
        this.eraseAt(point);
    }

    finishEraser() {
        // Eraser operations are handled per point
    }

    startShape(point) {
        this.shapeStartPoint = point;
    }

    continueShape(point) {
        // Clear canvas and redraw with preview
        this.redraw();
        this.drawShapePreview(this.shapeStartPoint, point);
    }

    finishShape(point) {
        const shape = this.createShape(this.shapeStartPoint, point);
        if (shape) {
            const operation = {
                type: 'shape-add',
                data: shape,
                timestamp: Date.now()
            };
            
            this.socket.emit('operation', operation);
            this.shapes.push(shape);
            this.redraw();
        }
    }

    startText(point) {
        const text = prompt('Enter text:');
        if (text) {
            const textShape = {
                id: utils.generateId(),
                type: 'text',
                text: text,
                x: point.x,
                y: point.y,
                color: this.strokeColor,
                fontSize: 16,
                fontFamily: 'Arial'
            };
            
            const operation = {
                type: 'shape-add',
                data: textShape,
                timestamp: Date.now()
            };
            
            this.socket.emit('operation', operation);
            this.shapes.push(textShape);
            this.redraw();
        }
        
        this.isDrawing = false;
    }

    createShape(start, end) {
        const shape = {
            id: utils.generateId(),
            type: this.currentTool,
            startX: start.x,
            startY: start.y,
            endX: end.x,
            endY: end.y,
            color: this.strokeColor,
            width: this.strokeWidth
        };
        
        return shape;
    }

    drawPoint(point) {
        this.ctx.beginPath();
        this.ctx.fillStyle = this.strokeColor;
        this.ctx.arc(point.x, point.y, this.strokeWidth / 2, 0, 2 * Math.PI);
        this.ctx.fill();
    }

    drawLine(from, to) {
        this.ctx.beginPath();
        this.ctx.strokeStyle = this.strokeColor;
        this.ctx.lineWidth = this.strokeWidth;
        this.ctx.moveTo(from.x, from.y);
        this.ctx.lineTo(to.x, to.y);
        this.ctx.stroke();
    }

    drawShapePreview(start, end) {
        this.ctx.beginPath();
        this.ctx.strokeStyle = this.strokeColor;
        this.ctx.lineWidth = this.strokeWidth;
        this.ctx.setLineDash([5, 5]); // Dashed line for preview
        
        switch (this.currentTool) {
            case 'rectangle':
                this.ctx.rect(start.x, start.y, end.x - start.x, end.y - start.y);
                break;
            case 'circle':
                const radius = Math.sqrt(Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2));
                this.ctx.arc(start.x, start.y, radius, 0, 2 * Math.PI);
                break;
            case 'arrow':
                this.drawArrow(start, end);
                break;
        }
        
        this.ctx.stroke();
        this.ctx.setLineDash([]); // Reset dash
    }

    drawShape(shape) {
        this.ctx.beginPath();
        this.ctx.strokeStyle = shape.color;
        this.ctx.lineWidth = shape.width;
        
        switch (shape.type) {
            case 'rectangle':
                this.ctx.rect(shape.startX, shape.startY, shape.endX - shape.startX, shape.endY - shape.startY);
                break;
            case 'circle':
                const radius = Math.sqrt(Math.pow(shape.endX - shape.startX, 2) + Math.pow(shape.endY - shape.startY, 2));
                this.ctx.arc(shape.startX, shape.startY, radius, 0, 2 * Math.PI);
                break;
            case 'arrow':
                this.drawArrow({ x: shape.startX, y: shape.startY }, { x: shape.endX, y: shape.endY });
                break;
            case 'text':
                this.ctx.fillStyle = shape.color;
                this.ctx.font = `${shape.fontSize}px ${shape.fontFamily}`;
                this.ctx.fillText(shape.text, shape.x, shape.y);
                return; // Text doesn't need stroke
        }
        
        this.ctx.stroke();
    }

    drawArrow(start, end) {
        const headlen = 10;
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const angle = Math.atan2(dy, dx);
        
        // Draw line
        this.ctx.moveTo(start.x, start.y);
        this.ctx.lineTo(end.x, end.y);
        
        // Draw arrowhead
        this.ctx.lineTo(
            end.x - headlen * Math.cos(angle - Math.PI / 6),
            end.y - headlen * Math.sin(angle - Math.PI / 6)
        );
        this.ctx.moveTo(end.x, end.y);
        this.ctx.lineTo(
            end.x - headlen * Math.cos(angle + Math.PI / 6),
            end.y - headlen * Math.sin(angle + Math.PI / 6)
        );
    }

    eraseAt(point) {
        const eraseRadius = this.strokeWidth * 2;
        
        // Find and remove shapes that intersect with erase point
        const shapesToRemove = [];
        
        for (let i = this.shapes.length - 1; i >= 0; i--) {
            const shape = this.shapes[i];
            if (this.isPointInShape(point, shape, eraseRadius)) {
                shapesToRemove.push(i);
            }
        }
        
        if (shapesToRemove.length > 0) {
            // Remove shapes
            shapesToRemove.forEach(index => {
                const shape = this.shapes[index];
                const operation = {
                    type: 'shape-remove',
                    data: { id: shape.id },
                    timestamp: Date.now()
                };
                this.socket.emit('operation', operation);
                this.shapes.splice(index, 1);
            });
            
            this.redraw();
        }
    }

    isPointInShape(point, shape, threshold = 5) {
        switch (shape.type) {
            case 'rectangle':
                return point.x >= Math.min(shape.startX, shape.endX) - threshold &&
                       point.x <= Math.max(shape.startX, shape.endX) + threshold &&
                       point.y >= Math.min(shape.startY, shape.endY) - threshold &&
                       point.y <= Math.max(shape.startY, shape.endY) + threshold;
            
            case 'circle':
                const centerX = shape.startX;
                const centerY = shape.startY;
                const radius = Math.sqrt(Math.pow(shape.endX - shape.startX, 2) + Math.pow(shape.endY - shape.startY, 2));
                const distance = Math.sqrt(Math.pow(point.x - centerX, 2) + Math.pow(point.y - centerY, 2));
                return Math.abs(distance - radius) <= threshold;
            
            case 'text':
                // Simple bounding box check for text
                return point.x >= shape.x - threshold &&
                       point.x <= shape.x + shape.text.length * 8 + threshold &&
                       point.y >= shape.y - 16 - threshold &&
                       point.y <= shape.y + threshold;
            
            default:
                return false;
        }
    }

    redraw() {
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw all shapes
        this.shapes.forEach(shape => this.drawShape(shape));
        
        // Draw selection if any
        if (this.selectedShape) {
            this.drawSelection(this.selectedShape);
        }
    }

    drawSelection(shape) {
        this.ctx.beginPath();
        this.ctx.strokeStyle = '#0066ff';
        this.ctx.lineWidth = 1;
        this.ctx.setLineDash([5, 5]);
        
        // Draw selection box around shape
        const bounds = this.getShapeBounds(shape);
        this.ctx.rect(bounds.x - 5, bounds.y - 5, bounds.width + 10, bounds.height + 10);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
    }

    getShapeBounds(shape) {
        switch (shape.type) {
            case 'rectangle':
                return {
                    x: Math.min(shape.startX, shape.endX),
                    y: Math.min(shape.startY, shape.endY),
                    width: Math.abs(shape.endX - shape.startX),
                    height: Math.abs(shape.endY - shape.startY)
                };
            case 'circle':
                const radius = Math.sqrt(Math.pow(shape.endX - shape.startX, 2) + Math.pow(shape.endY - shape.startY, 2));
                return {
                    x: shape.startX - radius,
                    y: shape.startY - radius,
                    width: radius * 2,
                    height: radius * 2
                };
            default:
                return { x: 0, y: 0, width: 0, height: 0 };
        }
    }

    clearBoard() {
        if (confirm('Are you sure you want to clear the board?')) {
            const operation = {
                type: 'clear-board',
                data: {},
                timestamp: Date.now()
            };
            
            this.socket.emit('operation', operation);
            this.shapes = [];
            this.redraw();
            this.saveState();
        }
    }

    deleteShape(shape) {
        const index = this.shapes.indexOf(shape);
        if (index > -1) {
            const operation = {
                type: 'shape-remove',
                data: { id: shape.id },
                timestamp: Date.now()
            };
            
            this.socket.emit('operation', operation);
            this.shapes.splice(index, 1);
            this.selectedShape = null;
            this.redraw();
            this.saveState();
        }
    }

    handleRemoteOperation(operation) {
        if (operation.userId === this.socket.id) return;
        
        switch (operation.type) {
            case 'draw-start':
            case 'draw-move':
                this.handleRemoteDrawing(operation);
                break;
            case 'shape-add':
                this.shapes.push(operation.data);
                this.redraw();
                break;
            case 'shape-remove':
                this.shapes = this.shapes.filter(s => s.id !== operation.data.id);
                this.redraw();
                break;
            case 'clear-board':
                this.shapes = [];
                this.redraw();
                break;
        }
    }

    handleRemoteDrawing(operation) {
        const data = operation.data;
        
        // Temporarily switch to remote user's settings
        const oldColor = this.ctx.strokeStyle;
        const oldWidth = this.ctx.lineWidth;
        
        this.ctx.strokeStyle = data.color;
        this.ctx.lineWidth = data.width;
        
        if (operation.type === 'draw-start') {
            this.drawPoint(data.point);
        } else if (operation.type === 'draw-move') {
            this.drawLine(data.from, data.to);
        }
        
        // Restore settings
        this.ctx.strokeStyle = oldColor;
        this.ctx.lineWidth = oldWidth;
    }

    updateRemoteCursor(data) {
        if (data.userId === this.socket.id) return;
        
        if (!data.cursor) {
            this.removeRemoteCursor(data.userId);
            return;
        }
        
        let cursorElement = this.remoteCursors.get(data.userId);
        if (!cursorElement) {
            cursorElement = document.createElement('div');
            cursorElement.className = 'whiteboard-cursor';
            this.cursorsContainer.appendChild(cursorElement);
            this.remoteCursors.set(data.userId, cursorElement);
        }
        
        // Get user info
        const user = this.collaboration.getUser(data.userId);
        if (user) {
            cursorElement.style.backgroundColor = user.color;
            cursorElement.setAttribute('data-user', user.name);
        }
        
        // Position cursor
        cursorElement.style.left = data.cursor.x + 'px';
        cursorElement.style.top = data.cursor.y + 'px';
    }

    removeRemoteCursor(userId) {
        const cursorElement = this.remoteCursors.get(userId);
        if (cursorElement) {
            cursorElement.remove();
            this.remoteCursors.delete(userId);
        }
    }

    sendCursorUpdate(point) {
        this.socket.emit('cursor-move', point);
    }

    loadInitialState(state) {
        if (state.document && state.document.whiteboard) {
            // Load whiteboard shapes
            this.shapes = state.document.whiteboard
                .filter(item => item.type === 'shape')
                .map(item => item.data);
            
            this.redraw();
        }
    }

    saveState() {
        // Simple undo/redo implementation
        this.undoStack.push(JSON.stringify(this.shapes));
        if (this.undoStack.length > 50) {
            this.undoStack.shift();
        }
        this.redoStack = [];
    }

    undo() {
        if (this.undoStack.length > 1) {
            const currentState = this.undoStack.pop();
            this.redoStack.push(currentState);
            
            const previousState = this.undoStack[this.undoStack.length - 1];
            this.shapes = JSON.parse(previousState);
            this.redraw();
            
            // Send undo operation
            const operation = {
                type: 'undo',
                data: { shapes: this.shapes },
                timestamp: Date.now()
            };
            this.socket.emit('operation', operation);
        }
    }

    redo() {
        if (this.redoStack.length > 0) {
            const nextState = this.redoStack.pop();
            this.undoStack.push(nextState);
            
            this.shapes = JSON.parse(nextState);
            this.redraw();
            
            // Send redo operation
            const operation = {
                type: 'redo',
                data: { shapes: this.shapes },
                timestamp: Date.now()
            };
            this.socket.emit('operation', operation);
        }
    }

    resize() {
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;
        
        // Redraw after resize
        this.redraw();
    }
}