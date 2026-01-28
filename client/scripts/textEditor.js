// Text Editor with real-time collaboration
class TextEditor {
    constructor(socket, collaboration) {
        this.socket = socket;
        this.collaboration = collaboration;
        this.editor = document.getElementById('editor');
        this.cursorsOverlay = document.getElementById('cursors-overlay');
        this.selectionsOverlay = document.getElementById('selections-overlay');
        
        this.content = '';
        this.localOperations = [];
        this.remoteOperations = [];
        this.operationQueue = [];
        this.lastPosition = 0;
        this.isComposing = false;
        this.suppressEvents = false;
        
        this.remoteCursors = new Map();
        this.remoteSelections = new Map();
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setupToolbar();
        this.collaboration.on('operation', (operation) => this.handleRemoteOperation(operation));
        this.collaboration.on('cursor-update', (data) => this.updateRemoteCursor(data));
        this.collaboration.on('selection-update', (data) => this.updateRemoteSelection(data));
        this.collaboration.on('room-state', (state) => this.loadInitialState(state));
    }

    setupEventListeners() {
        // Text input events
        this.editor.addEventListener('input', (e) => this.handleInput(e));
        this.editor.addEventListener('keydown', (e) => this.handleKeydown(e));
        this.editor.addEventListener('paste', (e) => this.handlePaste(e));
        this.editor.addEventListener('cut', (e) => this.handleCut(e));
        
        // Selection and cursor events
        this.editor.addEventListener('selectionchange', utils.debounce(() => this.handleSelectionChange(), 100));
        document.addEventListener('selectionchange', utils.debounce(() => this.handleSelectionChange(), 100));
        
        // Composition events (for IME support)
        this.editor.addEventListener('compositionstart', () => this.isComposing = true);
        this.editor.addEventListener('compositionend', () => {
            this.isComposing = false;
            this.handleInput({ inputType: 'insertCompositionText' });
        });

        // Focus events
        this.editor.addEventListener('focus', () => this.handleFocus());
        this.editor.addEventListener('blur', () => this.handleBlur());
    }

    setupToolbar() {
        // Text formatting buttons
        document.querySelectorAll('#text-tools .tool-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const action = btn.dataset.action;
                if (action) {
                    this.applyFormat(action);
                }
            });
        });

        // Font size change
        document.getElementById('font-size').addEventListener('change', (e) => {
            this.applyFormat('fontSize', e.target.value + 'px');
        });

        // Text color change
        document.getElementById('text-color').addEventListener('change', (e) => {
            this.applyFormat('foreColor', e.target.value);
        });
    }

    handleInput(e) {
        if (this.suppressEvents || this.isComposing) return;

        const currentContent = this.getEditorText();
        const position = utils.getCaretPosition(this.editor);

        // Determine operation type based on input
        let operation;
        
        if (currentContent.length > this.content.length) {
            // Text insertion
            const insertPosition = this.findInsertPosition(this.content, currentContent);
            const insertedText = currentContent.substring(insertPosition, insertPosition + (currentContent.length - this.content.length));
            
            operation = {
                type: 'text-insert',
                data: insertedText,
                position: insertPosition,
                timestamp: Date.now()
            };
        } else if (currentContent.length < this.content.length) {
            // Text deletion
            const deletePosition = this.findDeletePosition(this.content, currentContent);
            const deletedText = this.content.substring(deletePosition, deletePosition + (this.content.length - currentContent.length));
            
            operation = {
                type: 'text-delete',
                data: deletedText,
                position: deletePosition,
                timestamp: Date.now()
            };
        }

        if (operation) {
            this.content = currentContent;
            this.lastPosition = position;
            
            // Add to local operations
            this.localOperations.push(operation);
            
            // Send to server
            this.socket.emit('operation', operation);
        }
    }

    handleKeydown(e) {
        // Handle special key combinations
        if (e.ctrlKey || e.metaKey) {
            switch (e.key) {
                case 'b':
                    e.preventDefault();
                    this.applyFormat('bold');
                    break;
                case 'i':
                    e.preventDefault();
                    this.applyFormat('italic');
                    break;
                case 'u':
                    e.preventDefault();
                    this.applyFormat('underline');
                    break;
                case 'z':
                    e.preventDefault();
                    this.handleUndo();
                    break;
                case 'y':
                    e.preventDefault();
                    this.handleRedo();
                    break;
            }
        }

        // Update cursor position
        setTimeout(() => this.sendCursorUpdate(), 10);
    }

    handlePaste(e) {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text/plain');
        this.insertText(text);
    }

    handleCut(e) {
        setTimeout(() => this.handleInput({ inputType: 'deleteByCut' }), 10);
    }

    handleSelectionChange() {
        if (this.suppressEvents) return;
        
        this.sendCursorUpdate();
        this.sendSelectionUpdate();
    }

    handleFocus() {
        this.sendCursorUpdate();
    }

    handleBlur() {
        // Hide cursor
        this.socket.emit('cursor-move', null);
    }

    applyFormat(command, value = null) {
        document.execCommand(command, false, value);
        this.editor.focus();
        
        // Record formatting operation
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const operation = {
                type: 'format',
                data: {
                    command,
                    value,
                    start: this.getOffsetFromNode(range.startContainer, range.startOffset),
                    end: this.getOffsetFromNode(range.endContainer, range.endOffset)
                },
                position: this.getOffsetFromNode(range.startContainer, range.startOffset),
                timestamp: Date.now()
            };
            
            this.socket.emit('operation', operation);
        }
    }

    insertText(text) {
        const position = utils.getCaretPosition(this.editor);
        document.execCommand('insertText', false, text);
        
        const operation = {
            type: 'text-insert',
            data: text,
            position: position,
            timestamp: Date.now()
        };
        
        this.socket.emit('operation', operation);
    }

    sendCursorUpdate() {
        const position = utils.getCaretPosition(this.editor);
        const rect = this.getCaretRect();
        
        if (rect) {
            this.socket.emit('cursor-move', {
                position,
                x: rect.left,
                y: rect.top,
                height: rect.height
            });
        }
    }

    sendSelectionUpdate() {
        const selection = window.getSelection();
        if (selection.rangeCount > 0 && !selection.isCollapsed) {
            const range = selection.getRangeAt(0);
            const start = this.getOffsetFromNode(range.startContainer, range.startOffset);
            const end = this.getOffsetFromNode(range.endContainer, range.endOffset);
            
            this.socket.emit('selection-change', {
                start,
                end,
                text: range.toString()
            });
        } else {
            this.socket.emit('selection-change', null);
        }
    }

    handleRemoteOperation(operation) {
        if (operation.userId === this.socket.id) return; // Ignore own operations
        
        this.suppressEvents = true;
        
        try {
            // Transform operation against local operations
            const transformedOp = this.transformOperation(operation, this.localOperations);
            
            // Apply operation to editor
            this.applyOperationToEditor(transformedOp);
            
            // Add to history
            this.remoteOperations.push(transformedOp);
            
            // Update content
            this.content = this.getEditorText();
            
        } finally {
            this.suppressEvents = false;
        }
    }

    applyOperationToEditor(operation) {
        const currentPosition = utils.getCaretPosition(this.editor);
        
        switch (operation.type) {
            case 'text-insert':
                this.insertTextAtPosition(operation.data, operation.position);
                break;
                
            case 'text-delete':
                this.deleteTextAtPosition(operation.position, operation.data.length);
                break;
                
            case 'format':
                this.applyFormatOperation(operation.data);
                break;
        }
        
        // Restore cursor position
        const newPosition = this.adjustCursorPosition(currentPosition, operation);
        utils.setCaretPosition(this.editor, newPosition);
    }

    insertTextAtPosition(text, position) {
        const textNode = this.getTextNodeAtOffset(position);
        if (textNode) {
            const localOffset = position - this.getOffsetToNode(textNode);
            textNode.insertData(localOffset, text);
        }
    }

    deleteTextAtPosition(position, length) {
        const textNode = this.getTextNodeAtOffset(position);
        if (textNode) {
            const localOffset = position - this.getOffsetToNode(textNode);
            textNode.deleteData(localOffset, Math.min(length, textNode.length - localOffset));
        }
    }

    updateRemoteCursor(data) {
        if (data.userId === this.socket.id) return;
        
        if (!data.cursor) {
            // Remove cursor
            this.removeCursor(data.userId);
            return;
        }
        
        let cursorElement = this.remoteCursors.get(data.userId);
        if (!cursorElement) {
            cursorElement = document.createElement('div');
            cursorElement.className = 'remote-cursor';
            this.cursorsOverlay.appendChild(cursorElement);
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
        cursorElement.style.height = data.cursor.height + 'px';
    }

    updateRemoteSelection(data) {
        if (data.userId === this.socket.id) return;
        
        this.removeSelection(data.userId);
        
        if (!data.selection || data.selection.start === data.selection.end) {
            return;
        }
        
        const selectionElement = document.createElement('div');
        selectionElement.className = 'remote-selection';
        
        // Get user info
        const user = this.collaboration.getUser(data.userId);
        if (user) {
            selectionElement.style.backgroundColor = user.color + '40'; // Semi-transparent
        }
        
        // Calculate selection bounds
        const startRect = this.getCaretRectAtPosition(data.selection.start);
        const endRect = this.getCaretRectAtPosition(data.selection.end);
        
        if (startRect && endRect) {
            selectionElement.style.left = Math.min(startRect.left, endRect.left) + 'px';
            selectionElement.style.top = Math.min(startRect.top, endRect.top) + 'px';
            selectionElement.style.width = Math.abs(endRect.left - startRect.left) + 'px';
            selectionElement.style.height = Math.max(startRect.height, endRect.height) + 'px';
            
            this.selectionsOverlay.appendChild(selectionElement);
            this.remoteSelections.set(data.userId, selectionElement);
        }
    }

    removeCursor(userId) {
        const cursorElement = this.remoteCursors.get(userId);
        if (cursorElement) {
            cursorElement.remove();
            this.remoteCursors.delete(userId);
        }
    }

    removeSelection(userId) {
        const selectionElement = this.remoteSelections.get(userId);
        if (selectionElement) {
            selectionElement.remove();
            this.remoteSelections.delete(userId);
        }
    }

    loadInitialState(state) {
        if (state.document && state.document.content) {
            this.suppressEvents = true;
            this.editor.innerHTML = state.document.content;
            this.content = this.getEditorText();
            this.suppressEvents = false;
        }
    }

    // Utility methods
    getEditorText() {
        return this.editor.textContent || '';
    }

    getCaretRect() {
        const selection = window.getSelection();
        if (selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            const rect = range.getBoundingClientRect();
            const editorRect = this.editor.getBoundingClientRect();
            
            return {
                left: rect.left - editorRect.left,
                top: rect.top - editorRect.top,
                width: rect.width,
                height: rect.height || 20
            };
        }
        return null;
    }

    getCaretRectAtPosition(position) {
        // Create a temporary range at the specified position
        const range = document.createRange();
        const textNode = this.getTextNodeAtOffset(position);
        
        if (textNode) {
            const localOffset = position - this.getOffsetToNode(textNode);
            range.setStart(textNode, Math.min(localOffset, textNode.length));
            range.setEnd(textNode, Math.min(localOffset, textNode.length));
            
            const rect = range.getBoundingClientRect();
            const editorRect = this.editor.getBoundingClientRect();
            
            return {
                left: rect.left - editorRect.left,
                top: rect.top - editorRect.top,
                width: 1,
                height: 20
            };
        }
        return null;
    }

    getTextNodeAtOffset(offset) {
        let currentOffset = 0;
        const walker = document.createTreeWalker(
            this.editor,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );
        
        let node;
        while (node = walker.nextNode()) {
            if (currentOffset + node.length >= offset) {
                return node;
            }
            currentOffset += node.length;
        }
        
        return null;
    }

    getOffsetToNode(targetNode) {
        let offset = 0;
        const walker = document.createTreeWalker(
            this.editor,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );
        
        let node;
        while (node = walker.nextNode()) {
            if (node === targetNode) {
                return offset;
            }
            offset += node.length;
        }
        
        return offset;
    }

    getOffsetFromNode(node, localOffset) {
        if (node.nodeType === Node.TEXT_NODE) {
            return this.getOffsetToNode(node) + localOffset;
        } else {
            // Handle element nodes
            let offset = this.getOffsetToNode(node);
            for (let i = 0; i < localOffset && i < node.childNodes.length; i++) {
                const child = node.childNodes[i];
                if (child.nodeType === Node.TEXT_NODE) {
                    offset += child.length;
                }
            }
            return offset;
        }
    }

    findInsertPosition(oldText, newText) {
        for (let i = 0; i < Math.min(oldText.length, newText.length); i++) {
            if (oldText[i] !== newText[i]) {
                return i;
            }
        }
        return oldText.length;
    }

    findDeletePosition(oldText, newText) {
        for (let i = 0; i < Math.min(oldText.length, newText.length); i++) {
            if (oldText[i] !== newText[i]) {
                return i;
            }
        }
        return newText.length;
    }

    transformOperation(operation, localOps) {
        // Simple operational transform - transform operation against local operations
        let transformedOp = { ...operation };
        
        for (const localOp of localOps) {
            if (localOp.timestamp < operation.timestamp) {
                transformedOp = this.transformTwoOperations(transformedOp, localOp);
            }
        }
        
        return transformedOp;
    }

    transformTwoOperations(op1, op2) {
        // Transform op1 against op2
        if (op1.type === 'text-insert' && op2.type === 'text-insert') {
            if (op2.position <= op1.position) {
                op1.position += op2.data.length;
            }
        } else if (op1.type === 'text-insert' && op2.type === 'text-delete') {
            if (op2.position < op1.position) {
                op1.position -= op2.data.length;
            }
        } else if (op1.type === 'text-delete' && op2.type === 'text-insert') {
            if (op2.position <= op1.position) {
                op1.position += op2.data.length;
            }
        } else if (op1.type === 'text-delete' && op2.type === 'text-delete') {
            if (op2.position < op1.position) {
                op1.position -= op2.data.length;
            }
        }
        
        return op1;
    }

    adjustCursorPosition(currentPosition, operation) {
        switch (operation.type) {
            case 'text-insert':
                if (operation.position <= currentPosition) {
                    return currentPosition + operation.data.length;
                }
                break;
                
            case 'text-delete':
                if (operation.position < currentPosition) {
                    return Math.max(operation.position, currentPosition - operation.data.length);
                }
                break;
        }
        
        return currentPosition;
    }

    handleUndo() {
        // Simple undo implementation
        document.execCommand('undo');
        this.handleInput({ inputType: 'historyUndo' });
    }

    handleRedo() {
        // Simple redo implementation
        document.execCommand('redo');
        this.handleInput({ inputType: 'historyRedo' });
    }

    focus() {
        this.editor.focus();
    }
}