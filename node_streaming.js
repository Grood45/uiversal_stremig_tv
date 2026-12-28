#!/usr/bin/env node
/**
 * Live Casino Streaming - Node.js Implementation
 * Uses the chimneysolutions.info API to establish WebSocket streaming
 */

const https = require('https');
const WebSocket = require('ws');

const STREAM_API = "https://cstv.chimneysolutions.info/api/stream/proxy-ping";
const WS_BASE = "wss://cstv.chimneysolutions.info/api/stream/ws";

function getStreamInfo(eventId, origin, watchUrl, sessionId) {
    return new Promise((resolve, reject) => {
        const params = {
            target: watchUrl,
            watchUrl: watchUrl,
            eventId: eventId,
            origin: origin,
            session: sessionId,
        };

        const options = {
            method: 'POST',
            hostname: 'cstv.chimneysolutions.info',
            path: '/api/stream/proxy-ping',
            headers: {
                'accept': 'application/json',
                'content-type': 'application/json',
                'origin': origin,
                'referer': `${origin}/api/stream/player/${eventId}`,
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    if (!result.ok) {
                        reject(new Error(`Stream not available: ${data}`));
                        return;
                    }
                    resolve({
                        token: result.token,
                        ws_url: result.wsUrl,
                        stream_id: result.streamId,
                        state: result.state,
                    });
                } catch (e) {
                    reject(e);
                }
            });
        });

        req.on('error', reject);
        req.write(JSON.stringify(params));
        req.end();
    });
}

async function connectWebSocket(token, wsUrlPath) {
    return new Promise((resolve, reject) => {
        // Construct full WebSocket URL with token
        const fullWsUrl = wsUrlPath.includes('?') 
            ? `${wsUrlPath}&token=${token}` 
            : `${wsUrlPath}?token=${token}`;

        console.log(`Connecting to: ${fullWsUrl}`);

        const ws = new WebSocket(fullWsUrl);

        ws.on('open', () => {
            console.log('WebSocket connected!');

            // Send init message
            const initMsg = JSON.stringify({ type: 'init', init: true });
            ws.send(initMsg);
            console.log('-> Sent init message');
        });

        ws.on('message', (data) => {
            const message = data.toString();
            console.log(`<- ${message}`);

            if (message.includes('ok') || message.includes('state')) {
                // Connection established, keep alive
                resolve(ws);
            }
        });

        ws.on('error', (err) => {
            console.error('WebSocket error:', err);
            reject(err);
        });

        ws.on('close', () => {
            console.log('WebSocket connection closed');
        });
    });
}

async function main() {
    // Configuration - these would be dynamic from your system
    const eventId = "99.0010";  // Dynamic event ID
    const origin = "https://casino.shan444.com";  // Your website origin
    const watchUrl = "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU";
    const sessionId = "10001";

    console.log(`=== Getting stream info for event ${eventId} ===`);

    try {
        const streamInfo = await getStreamInfo(eventId, origin, watchUrl, sessionId);

        console.log('\nStream info:');
        console.log(`  Stream ID: ${streamInfo.stream_id}`);
        console.log(`  State: ${streamInfo.state}`);
        console.log(`  Token: ${streamInfo.token.substring(0, 50)}...`);
        console.log(`  WS URL: ${streamInfo.ws_url}`);

        console.log('\n=== Connecting to WebSocket ===');
        const ws = await connectWebSocket(streamInfo.token, streamInfo.ws_url);

        // Keep running - in production you'd handle messages properly
        console.log('Streaming session active. Press Ctrl+C to stop.');
        // Wait a bit then close
        await new Promise(r => setTimeout(r, 30000));
        ws.close();
        console.log('Streaming session ended.');

    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

main();