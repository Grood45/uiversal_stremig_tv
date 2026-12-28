/**
 * Live Casino WebSocket Streaming - Fixed Implementation
 * Connects using proper origin and sends token in init message
 */

const WebSocket = require('ws');

// ==========================================
// CONFIGURATION
// ==========================================

// Event ID (dynamic - change per casino event)
const EVENT_ID = "99.0010";

// Watch URL from proxy-ping response
const WATCH_URL = "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU";

// WebSocket URL (NO token in URL - token sent in init message)
// Based on the working capture from user
const WS_URL = "wss://cstv.chimneysolutions.info/api/stream/ws?target=wss%3A%2F%2Flivecdnplatin.com%2FUNIVERSE-GE%2Fwebsocket";

// Using the API's own domain as origin (proven to work in earlier tests)
const ORIGIN = "https://cstv.chimneysolutions.info";

// JWT Token (obtained from proxy-ping response)
const JWT_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdHJlYW1JZCI6IkdBTUUxMCIsInR5cGUiOiJwbGF5IiwiZXhwIjoxNzk4MTQyMjA2fQ.kFFQMH2cd00DvcnFcli_BbXOu72cCrf1haQss20W5d8";

// ==========================================
// WebSocket Connection Options
// ==========================================

const ws = new WebSocket(WS_URL, {
    origin: ORIGIN
});

// ==========================================
// Event: Connection Open
// ==========================================
ws.on('open', () => {
    console.log("\n✅ WebSocket Connected!");
    console.log("📡 Sending 'init' message WITH token...");
    
    // Send init message immediately after connection
    // Send token in the init payload (based on API design)
    const initMsg = JSON.stringify({ 
        type: "init", 
        init: true,
        token: JWT_TOKEN
    });
    ws.send(initMsg);
    console.log("📤 Sent init message with token");
    console.log("   Payload:", initMsg.substring(0, 100) + (initMsg.length > 100 ? "..." : ""));
});

// ==========================================
// Event: Receive Messages (Live Stream Data)
// ==========================================
ws.on('message', (data) => {
    const message = data.toString();
    
    // Try to parse as JSON
    let parsed;
    try {
        parsed = JSON.parse(message);
    } catch (e) {
        parsed = { raw: message };
    }
    
    // Log the message (limit length for readability)
    const logData = JSON.stringify(parsed).substring(0, 200) + (JSON.stringify(parsed).length > 200 ? "..." : "");
    console.log("📥 Received:", logData);
    
    // Handle different message types
    if (parsed.type) {
        handleMessageType(parsed);
    }
});

// ==========================================
// Event: Connection Error
// ==========================================
ws.on('error', (error) => {
    console.error("❌ WebSocket Error:", error.message);
});

// ==========================================
// Event: Connection Closed
// ==========================================
ws.on('close', (event) => {
    console.log(`\n⚠️ WebSocket Closed`);
    console.log(`   Code: ${event.code}`);
    console.log(`   Reason: ${event.reason || 'None'}`);
    console.log("   Will attempt reconnection...");
    
    // Auto-reconnect after 3 seconds
    setTimeout(() => {
        console.log("🔄 Reconnecting...");
        // Create new WebSocket connection
        // Note: In a real app, you'd recreate the ws object
    }, 3000);
});

// ==========================================
// Message Type Handler
// ==========================================
function handleMessageType(msg) {
    const type = msg.type;
    
    switch (type) {
        case "init":
            console.log("✅ Init acknowledgment received from server");
            if (msg.status) {
                console.log("   Status:", msg.status);
            }
            break;
            
        case "state":
            console.log(`📊 Stream State: ${msg.state || 'unknown'}`);
            if (msg.players) {
                console.log(`   Players: ${msg.players.length}`);
            }
            break;
            
        case "gameInfo":
            console.log(`🎰 Game Info:`);
            console.log(`   Name: ${msg.gameName || 'Unknown'}`);
            console.log(`   ID: ${msg.streamId || 'No ID'}`);
            console.log(`   Table: ${msg.tableId || 'N/A'}`);
            break;
            
        case "betUpdate":
            console.log(`💰 Bet Update:`);
            console.log(`   Amount: ${msg.amount || 0}`);
            console.log(`   Type: ${msg.betType || 'unknown'}`);
            console.log(`   Player: ${msg.playerId || 'unknown'}`);
            break;
            
        case "liveResult":
            console.log(`🏆 Live Result:`);
            console.log(`   Result: ${msg.result || 'pending'}`);
            console.log(`   Winner: ${msg.winner || 'no winner'}`);
            console.log(`   Payout: ${msg.payout || 0}`);
            break;
            
        case "ping":
            // Respond to server ping with pong
            ws.send(JSON.stringify({ type: "pong" }));
            console.log("🏓 Sent pong response");
            break;
            
        case "error":
            console.error(`❌ Server Error: ${msg.message || 'Unknown error'}`);
            break;
            
        default:
            // Silent default - too many message types to list
            // console.log("ℹ️ Unknown message type:", type, "- data:", JSON.stringify(msg).substring(0, 50));
            break;
    }
}

// ==========================================
// Auto-Reconnect Logic
// ==========================================
let reconnectAttempts = 0;
const maxReconnectAttempts = 5;

function attemptReconnect() {
    if (reconnectAttempts >= maxReconnectAttempts) {
        console.log(`❌ Max reconnection attempts (${maxReconnectAttempts}) reached`);
        console.log("   Please check your connection and try again.");
        return;
    }
    
    reconnectAttempts++;
    console.log(`🔄 Reconnection attempt #${reconnectAttempts}/${maxReconnectAttempts}...`);
    
    // Close current and create new
    ws.close();
    setTimeout(() => {
        // Recreate websocket - but this is tricky in Node.js
        // For now, just log
        console.log("   Waiting for existing connection to resolve...");
    }, 2000);
}

// Set up a ping/pong keepalive every 30 seconds
const KEEPALIVE_INTERVAL = 30000;
let keepaliveTimeout = setTimeout(sendKeepAlive, KEEPALIVE_INTERVAL);

function sendKeepAlive() {
    if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
        console.log("⏰ Sent keepalive ping");
    }
    keepaliveTimeout = setTimeout(sendKeepAlive, KEEPALIVE_INTERVAL);
}

// ==========================================
// Start Connection
// ==========================================

console.log("=== Live Casino WebSocket Stream ===");
console.log(`Event: ${EVENT_ID}`);
console.log(`Origin: ${ORIGIN}`);
console.log(`WebSocket: ${WS_URL}`);
console.log("\nWaiting for connection...\n");

// Set a timeout to stop after 60 seconds if no messages
setTimeout(() => {
    if (ws.readyState !== WebSocket.CLOSED) {
        ws.close();
    }
    console.log("\n⏱ 60-second test complete. Exiting.");
    process.exit(0);
}, 60000);