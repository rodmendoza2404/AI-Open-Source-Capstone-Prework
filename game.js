class Avatar {
    constructor(playerData, avatarData) {
        this.id = playerData.id;
        this.username = playerData.username;
        this.x = playerData.x;
        this.y = playerData.y;
        this.facing = playerData.facing;
        this.isMoving = playerData.isMoving;
        this.animationFrame = playerData.animationFrame;
        this.avatar = playerData.avatar;
        
        // Load avatar images
        this.images = {};
        this.imagesLoaded = 0;
        this.totalImages = 0;
        
        if (avatarData && avatarData.frames) {
            this.loadAvatarImages(avatarData.frames);
        }
    }
    
    loadAvatarImages(frames) {
        const directions = ['north', 'south', 'east'];
        this.totalImages = directions.length * 3; // 3 frames per direction
        
        directions.forEach(direction => {
            this.images[direction] = [];
            frames[direction].forEach((frameData, index) => {
                const img = new Image();
                img.onload = () => {
                    this.imagesLoaded++;
                    if (this.imagesLoaded === this.totalImages) {
                        this.onAllImagesLoaded();
                    }
                };
                img.src = frameData;
                this.images[direction].push(img);
            });
        });
    }
    
    onAllImagesLoaded() {
        // Callback when all avatar images are loaded
        if (this.onReady) this.onReady();
    }
    
    update(playerData) {
        this.x = playerData.x;
        this.y = playerData.y;
        this.facing = playerData.facing;
        this.isMoving = playerData.isMoving;
        this.animationFrame = playerData.animationFrame;
    }
    
    getCurrentImage() {
        let direction = this.facing;
        let flipHorizontal = false;
        
        // Handle west direction by using east frames and flipping
        if (direction === 'west') {
            direction = 'east';
            flipHorizontal = true;
        }
        
        if (!this.images[direction] || !this.images[direction][this.animationFrame]) {
            return null;
        }
        
        return {
            image: this.images[direction][this.animationFrame],
            flipHorizontal: flipHorizontal
        };
    }
    
    render(ctx, viewportX, viewportY, jumpOffset = 0, sprintEffects = { isSprinting: false, sprintPulse: 0 }) {
        const imageData = this.getCurrentImage();
        if (!imageData) return;
        
        // Calculate screen position
        const screenX = this.x - viewportX;
        const screenY = this.y - viewportY + jumpOffset;
        
        // Draw avatar with proper aspect ratio
        const avatarWidth = 32;
        const avatarHeight = 32;
        
        // Save context state for transformations
        ctx.save();
        
        // Apply sprint effects
        if (sprintEffects.isSprinting) {
            // Color tinting effect
            const pulseIntensity = Math.sin(sprintEffects.sprintPulse) * 0.3 + 0.7;
            ctx.globalAlpha = pulseIntensity;
            
            // Add orange/red tint
            ctx.fillStyle = `rgba(255, 100, 0, 0.3)`;
            ctx.fillRect(screenX - avatarWidth/2, screenY - avatarHeight, avatarWidth, avatarHeight);
            
            // Slight size increase for sprint effect
            const sizeMultiplier = 1 + Math.sin(sprintEffects.sprintPulse * 2) * 0.1;
            const newWidth = avatarWidth * sizeMultiplier;
            const newHeight = avatarHeight * sizeMultiplier;
            const offsetX = (newWidth - avatarWidth) / 2;
            const offsetY = (newHeight - avatarHeight) / 2;
            
            // Apply horizontal flip for west direction with sprint sizing
            if (imageData.flipHorizontal) {
                ctx.scale(-1, 1);
                ctx.drawImage(imageData.image, 
                    -(screenX + newWidth/2), 
                    screenY - avatarHeight - offsetY, 
                    newWidth, 
                    newHeight
                );
            } else {
                ctx.drawImage(imageData.image, 
                    screenX - newWidth/2, 
                    screenY - avatarHeight - offsetY, 
                    newWidth, 
                    newHeight
                );
            }
        } else {
            // Normal rendering without sprint effects
            // Apply horizontal flip for west direction
            if (imageData.flipHorizontal) {
                ctx.scale(-1, 1);
                ctx.drawImage(imageData.image, 
                    -(screenX + avatarWidth/2), 
                    screenY - avatarHeight, 
                    avatarWidth, 
                    avatarHeight
                );
            } else {
                ctx.drawImage(imageData.image, 
                    screenX - avatarWidth/2, 
                    screenY - avatarHeight, 
                    avatarWidth, 
                    avatarHeight
                );
            }
        }
        
        // Restore context state
        ctx.restore();
        
        // Draw username label
        ctx.fillStyle = 'white';
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 2;
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        
        const labelX = screenX;
        const labelY = screenY - avatarHeight - 5;
        
        // Draw text outline
        ctx.strokeText(this.username, labelX, labelY);
        // Draw text fill
        ctx.fillText(this.username, labelX, labelY);
    }
}

class GameClient {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.worldImage = null;
        this.worldWidth = 2048;
        this.worldHeight = 2048;
        
        // Game state
        this.myPlayerId = null;
        this.players = new Map();
        this.avatars = new Map();
        this.viewportX = 0;
        this.viewportY = 0;
        
        // Movement state
        this.activeKeys = new Set();
        this.keyDirectionMap = {
            'ArrowUp': 'up',
            'ArrowDown': 'down',
            'ArrowLeft': 'left',
            'ArrowRight': 'right'
        };
        
        // Movement features
        this.isSprinting = false;
        this.isJumping = false;
        this.jumpHeight = 0;
        this.maxJumpHeight = 20;
        this.jumpSpeed = 2;
        
        // Sprint animation
        this.sprintPulse = 0;
        this.sprintPulseSpeed = 0.3;
        
        // WebSocket
        this.socket = null;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        
        this.init();
    }
    
    init() {
        this.setupCanvas();
        this.loadWorldMap();
        this.setupKeyboardControls();
        this.connectToServer();
    }
    
    setupCanvas() {
        // Set canvas size to world dimensions for scrollbar navigation
        this.canvas.width = this.worldWidth;
        this.canvas.height = this.worldHeight;
        
        // Handle window resize
        window.addEventListener('resize', () => {
            this.render();
        });
    }
    
    loadWorldMap() {
        this.worldImage = new Image();
        this.worldImage.onload = () => {
            this.render();
        };
        this.worldImage.onerror = () => {
            console.error('Failed to load world map image');
        };
        this.worldImage.src = 'world.jpg';
    }
    
    setupKeyboardControls() {
        // Add keyboard event listeners
        document.addEventListener('keydown', (event) => {
            this.handleKeyDown(event);
        });
        
        document.addEventListener('keyup', (event) => {
            this.handleKeyUp(event);
        });
        
        // Prevent default browser behavior for movement keys
        document.addEventListener('keydown', (event) => {
            if (this.isMovementKey(event.key) || event.key === ' ' || event.key === 'Shift') {
                event.preventDefault();
            }
        });
    }
    
    isMovementKey(key) {
        return this.keyDirectionMap.hasOwnProperty(key);
    }
    
    handleKeyDown(event) {
        // Handle sprint key
        if (event.key === 'Shift') {
            this.isSprinting = true;
            this.updateMovementSpeed();
            return;
        }
        
        // Handle jump key
        if (event.key === ' ') {
            this.handleJump();
            return;
        }
        
        // Handle movement keys
        if (!this.isMovementKey(event.key)) return;
        
        const direction = this.keyDirectionMap[event.key];
        
        // Add to active keys if not already there
        if (!this.activeKeys.has(direction)) {
            this.activeKeys.add(direction);
            this.sendMoveCommand(direction);
        }
    }
    
    handleKeyUp(event) {
        // Handle sprint key release
        if (event.key === 'Shift') {
            this.isSprinting = false;
            this.updateMovementSpeed();
            return;
        }
        
        // Handle movement keys
        if (!this.isMovementKey(event.key)) return;
        
        const direction = this.keyDirectionMap[event.key];
        
        // Remove from active keys
        this.activeKeys.delete(direction);
        
        // Send stop command
        this.sendStopCommand();
    }
    
    sendMoveCommand(direction) {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            console.log('Cannot send move command - not connected to server');
            return;
        }
        
        const message = {
            action: 'move',
            direction: direction
        };
        
        this.sendMessage(message);
        console.log(`Sending move command: ${direction}`);
    }
    
    sendStopCommand() {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
            console.log('Cannot send stop command - not connected to server');
            return;
        }
        
        const message = {
            action: 'stop'
        };
        
        this.sendMessage(message);
        console.log('Sending stop command');
    }
    
    handleJump() {
        if (this.isJumping) return; // Already jumping
        
        this.isJumping = true;
        this.jumpHeight = 0;
        console.log('Jumping!');
        
        // Animate jump
        this.animateJump();
    }
    
    animateJump() {
        if (!this.isJumping) return;
        
        this.jumpHeight += this.jumpSpeed;
        
        if (this.jumpHeight >= this.maxJumpHeight) {
            // Start falling
            this.jumpSpeed = -this.jumpSpeed;
        }
        
        if (this.jumpHeight <= 0) {
            // Jump complete
            this.isJumping = false;
            this.jumpHeight = 0;
            this.jumpSpeed = 2; // Reset for next jump
            return;
        }
        
        // Continue animation
        requestAnimationFrame(() => this.animateJump());
        this.render();
    }
    
    updateMovementSpeed() {
        // This would be used to modify movement speed
        // For now, we'll just log the sprint state
        console.log(`Sprinting: ${this.isSprinting}`);
        
        // Start/stop sprint animation
        if (this.isSprinting) {
            this.animateSprint();
        }
    }
    
    animateSprint() {
        if (!this.isSprinting) return;
        
        // Update sprint pulse for animation
        this.sprintPulse += this.sprintPulseSpeed;
        
        // Continue animation while sprinting
        requestAnimationFrame(() => this.animateSprint());
        this.render();
    }
    
    connectToServer() {
        try {
            this.socket = new WebSocket('wss://codepath-mmorg.onrender.com');
            
            this.socket.onopen = () => {
                console.log('Connected to game server');
                this.reconnectAttempts = 0;
                this.joinGame();
            };
            
            this.socket.onmessage = (event) => {
                this.handleMessage(JSON.parse(event.data));
            };
            
            this.socket.onclose = () => {
                console.log('Disconnected from game server');
                this.attemptReconnect();
            };
            
            this.socket.onerror = (error) => {
                console.error('WebSocket error:', error);
            };
            
        } catch (error) {
            console.error('Failed to connect to server:', error);
        }
    }
    
    attemptReconnect() {
        if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            console.log(`Attempting to reconnect... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
            setTimeout(() => {
                this.connectToServer();
            }, 2000 * this.reconnectAttempts);
        } else {
            console.error('Max reconnection attempts reached');
        }
    }
    
    joinGame() {
        const message = {
            action: 'join_game',
            username: 'Tim'
        };
        this.sendMessage(message);
    }
    
    sendMessage(message) {
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(message));
        }
    }
    
    handleMessage(data) {
        console.log('Received message:', data);
        
        switch (data.action) {
            case 'join_game':
                if (data.success) {
                    this.handleJoinGame(data);
                } else {
                    console.error('Join game failed:', data.error);
                }
                break;
                
            case 'player_joined':
                this.handlePlayerJoined(data);
                break;
                
            case 'players_moved':
                this.handlePlayersMoved(data);
                break;
                
            case 'player_left':
                this.handlePlayerLeft(data);
                break;
                
            default:
                console.log('Unknown message type:', data.action);
        }
    }
    
    handleJoinGame(data) {
        this.myPlayerId = data.playerId;
        
        // Store all players
        Object.values(data.players).forEach(player => {
            this.players.set(player.id, player);
        });
        
        // Store all avatars
        Object.values(data.avatars).forEach(avatar => {
            this.avatars.set(avatar.name, avatar);
        });
        
        // Create avatar objects for all players
        this.players.forEach((player, playerId) => {
            const avatarData = this.avatars.get(player.avatar);
            if (avatarData) {
                const avatar = new Avatar(player, avatarData);
                avatar.onReady = () => {
                    this.render();
                };
                this.players.set(playerId, { ...player, avatarObject: avatar });
            }
        });
        
        // Center viewport on my avatar
        const myPlayer = this.players.get(this.myPlayerId);
        if (myPlayer) {
            this.centerViewportOnPlayer(myPlayer);
        }
        
        this.render();
    }
    
    handlePlayerJoined(data) {
        const player = data.player;
        const avatarData = data.avatar;
        
        this.players.set(player.id, player);
        this.avatars.set(avatarData.name, avatarData);
        
        const avatar = new Avatar(player, avatarData);
        avatar.onReady = () => {
            this.render();
        };
        this.players.set(player.id, { ...player, avatarObject: avatar });
    }
    
    handlePlayersMoved(data) {
        Object.entries(data.players).forEach(([playerId, playerData]) => {
            const player = this.players.get(playerId);
            if (player && player.avatarObject) {
                player.avatarObject.update(playerData);
                this.players.set(playerId, { ...player, ...playerData });
            }
        });
        this.render();
    }
    
    handlePlayerLeft(data) {
        this.players.delete(data.playerId);
        this.render();
    }
    
    centerViewportOnPlayer(player) {
        // Center the viewport on the player's position
        this.viewportX = player.x - this.canvas.width / 2;
        this.viewportY = player.y - this.canvas.height / 2;
        
        // Clamp viewport to world bounds to prevent showing past the edge
        this.viewportX = Math.max(0, Math.min(this.viewportX, this.worldWidth - this.canvas.width));
        this.viewportY = Math.max(0, Math.min(this.viewportY, this.worldHeight - this.canvas.height));
        
        console.log(`Centering viewport on player at (${player.x}, ${player.y})`);
        console.log(`Viewport: (${this.viewportX}, ${this.viewportY})`);
    }
    
    updateViewport() {
        if (this.myPlayerId) {
            const myPlayer = this.players.get(this.myPlayerId);
            if (myPlayer) {
                this.centerViewportOnPlayer(myPlayer);
            }
        }
    }
    
    render() {
        if (!this.worldImage) return;
        
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw world map at full size (no viewport offset needed with scrollbars)
        this.ctx.drawImage(
            this.worldImage,
            0, 0, this.worldWidth, this.worldHeight,  // source rectangle
            0, 0, this.worldWidth, this.worldHeight  // destination rectangle
        );
        
        // Draw all avatars (including NPCs and other players)
        this.players.forEach((player) => {
            if (player.avatarObject) {
                // Apply jump offset for my character
                let jumpOffset = 0;
                if (player.id === this.myPlayerId && this.isJumping) {
                    jumpOffset = -this.jumpHeight;
                }
                
                // Apply sprint effects for my character
                let sprintEffects = { isSprinting: false, sprintPulse: 0 };
                if (player.id === this.myPlayerId && this.isSprinting) {
                    sprintEffects = { 
                        isSprinting: true, 
                        sprintPulse: this.sprintPulse 
                    };
                }
                
                player.avatarObject.render(this.ctx, 0, 0, jumpOffset, sprintEffects);
            }
        });
    }
}

// Initialize the game when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new GameClient();
});
