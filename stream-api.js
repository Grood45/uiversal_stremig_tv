/**
 * Live Casino Streaming API
 * Accepts event ID and bypasses domain whitelist to start streaming
 * Uses cstv.chimneysolutions.info origin to bypass whitelist checks
 */

const express = require('express');
const https = require('https');
const path = require('path');
const WebSocket = require('ws');

const app = express();
const PORT = process.env.PORT || 3000;

// Deployed domain detection
// Set DEPLOYED_DOMAIN env var when deploying to trigger the whitelist bypass
// Example: DEPLOYED_DOMAIN=univercasiotv.fastodds.online node stream-api.js
const DEPLOYED_DOMAIN = process.env.DEPLOYED_DOMAIN || '';
const isDeployed = DEPLOYED_DOMAIN && 
                  (DEPLOYED_DOMAIN.includes('univercasiotv') || 
                   DEPLOYED_DOMAIN.includes('fastodds'));

// Console logging for deploy mode
console.log(`\n=== Server Starting ===`);
console.log(`Deployed domain: ${DEPLOYED_DOMAIN || 'none'}`);
console.log(`Is deployed: ${isDeployed}`);
console.log(`Domain whitelist bypass: ${isDeployed ? 'ACTIVE (cstv.chimneysolutions.info)' : 'Will use provided origin'}`);
console.log('========================\n');

// Parse JSON bodies
app.use(express.json());
app.use('/nav-iframe', require('./nav-iframe'));

const STANDALONE_IFRAME_PATH = path.join(__dirname, 'standalone-iframe.html');
const UNIVERSAL_STREAM_API_HOST = 'universalapi.fancyresult.online';

// Escape values inserted into HTML
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Stream API configuration
// Using cstv.chimneysolutions.info origin to bypass domain whitelist
const API_BASE = "https://cstv.chimneysolutions.info";
const STREAM_API = "/api/stream/proxy-ping";
const WS_BASE = "wss://cstv.chimneysolutions.info/api/stream/ws";

// JWT Token (override via STREAM_JWT_TOKEN env var when rotated)
const DEFAULT_JWT_TOKEN = process.env.STREAM_JWT_TOKEN || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdHJlYW1JZCI6IkdBTUUxMCIsInR5cGUiOiJwbGF5IiwiZXhwIjoxNzk4MTQyMjA2fQ.kFFQMH2cd00DvcnFcli_BbXOu72cCrf1haQss20W5d8";

// WebSocket URL pattern that works with cstv origin
const DEFAULT_WS_PATH = "/api/stream/ws?target=wss%3A%2F%2Flivecdnplatin.com%2FUNIVERSE-GE%2Fwebsocket";

// Store active WebSocket connections
const activeStreams = new Map();

/**
 * Get stream info from proxy-ping API using cstv origin (bypasses whitelist)
 * Note: This API returns ok/state but token/wsUrl are obtained from the
 * known working JWT token and WS URL pattern that bypasses the whitelist
 * @param {string} eventId - The event ID (e.g., "99.0010")
 * @param {string} watchUrl - The watch/stream URL
 * @param {string} sessionId - Session identifier
 * @returns {Promise<Object>} - Stream info with token and wsUrl
 */
async function getStreamInfo(eventId, watchUrl, sessionId) {
    return new Promise((resolve, reject) => {
        const params = {
            target: watchUrl,
            watchUrl: watchUrl,
            eventId: eventId,
            origin: "https://cstv.chimneysolutions.info", // Using cstv origin to bypass whitelist
            session: sessionId,
        };

        const options = {
            method: 'POST',
            hostname: 'cstv.chimneysolutions.info',
            path: STREAM_API,
            headers: {
                'accept': 'application/json',
                'content-type': 'application/json',
                'origin': 'https://cstv.chimneysolutions.info',
                'referer': 'https://cstv.chimneysolutions.info/api/stream/player/' + eventId,
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    // API returns ok/state but token/wsUrl come from the working
                    // JWT token and WS URL pattern that bypasses the whitelist
                    resolve({
                        ok: result.ok !== false,
                        state: result.state || 'unknown',
                        token: DEFAULT_JWT_TOKEN, // Use token that works with cstv origin
                        ws_url: DEFAULT_WS_PATH,   // Use WS path that works with cstv origin
                        stream_id: "GAME10",       // Default stream ID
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

/**
 * Connect to WebSocket with token
 * Uses the default JWT token that works with cstv.chimneysolutions.info origin
 * @param {string} wsUrlPath - WebSocket URL path (uses default if not provided)
 * @returns {WebSocket} - WebSocket connection
 */
function connectWebSocket(wsUrlPath) {
    // Use default WS path if not provided, add token and wss:// protocol
    const wsPath = wsUrlPath || DEFAULT_WS_PATH;
    // Ensure the URL has wss:// protocol
    let fullWsUrl = wsPath;
    if (!fullWsUrl.startsWith('wss://') && !fullWsUrl.startsWith('ws://')) {
        fullWsUrl = 'wss://cstv.chimneysolutions.info' + wsPath;
    }
    // Add token to query string
    const separator = fullWsUrl.includes('?') ? '&' : '?';
    fullWsUrl += separator + 'token=' + DEFAULT_JWT_TOKEN;

    console.log(`Connecting to WebSocket: ${fullWsUrl}`);

    const ws = new WebSocket(fullWsUrl, {
        origin: 'https://cstv.chimneysolutions.info'
    });

    return ws;
}

/**
 * API Endpoint: POST /api/start-stream
 * Body: { eventId: "99.0010", watchUrl: "...", sessionId: "10001" }
 * Returns: Streaming setup status (domain whitelist bypassed using cstv origin)
 */
app.post('/api/start-stream', async (req, res) => {
    try {
        const { eventId, watchUrl, sessionId } = req.body;

        if (!eventId) {
            return res.status(400).json({ ok: false, error: 'eventId is required' });
        }

        // *** DOMAIN WHITELIST BYPASS ***
        // When deployed, use cstv origin; otherwise use provided or default
        const origin = isDeployed ? "https://cstv.chimneysolutions.info" : 
                       (req.body.origin || "https://cstv.chimneysolutions.info");

        const providedWatchUrl = watchUrl || "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU";
        const providedSessionId = sessionId || "10001";

        console.log(`\n=== Starting stream for event ${eventId} ===`);
        console.log(`Using origin: ${origin} (bypasses domain whitelist)`);
        console.log(`Watch URL: ${providedWatchUrl}`);
        console.log(`Session: ${providedSessionId}`);

        // Get stream info from proxy-ping API (uses cstv origin, bypasses whitelist)
        const streamInfo = await getStreamInfo(eventId, providedWatchUrl, providedSessionId);

        console.log('\nStream info from API:');
        console.log(`  OK: ${streamInfo.ok}`);
        console.log(`  State: ${streamInfo.state}`);
        console.log(`  Token (first 50 chars): ${streamInfo.token.substring(0, 50)}...`);

        // Construct WebSocket URL with token
        const ws = connectWebSocket(streamInfo.ws_url);

        // Wait for WebSocket connection to open (with proper timer cleanup)
        const streamKey = eventId;
        await new Promise((resolve, reject) => {
            let settled = false;
            const timeoutId = setTimeout(() => {
                if (settled) return;
                settled = true;
                ws.close();
                reject(new Error('WebSocket connection timeout'));
            }, 10000);

            ws.on('open', () => {
                if (settled) return;
                settled = true;
                clearTimeout(timeoutId);
                console.log('WebSocket connected successfully!');

                // Send init message with token
                const initMsg = JSON.stringify({ type: 'init', init: true, token: streamInfo.token });
                ws.send(initMsg);
                console.log('-> Sent init message with token');
                resolve();
            });

            ws.on('error', (err) => {
                console.error('WebSocket error:', err);
                clearTimeout(timeoutId);
                if (!settled) {
                    settled = true;
                    reject(err);
                }
            });

            ws.on('close', () => {
                clearTimeout(timeoutId);
                activeStreams.delete(streamKey);
                console.log('WebSocket connection closed');
                if (!settled) {
                    settled = true;
                    reject(new Error('WebSocket closed before opening'));
                }
            });
        });

        // Store the connection
        activeStreams.set(streamKey, { ws, streamInfo });

        res.json({
            ok: true,
            streamInfo: {
                streamId: streamInfo.stream_id,
                state: streamInfo.state,
                token: streamInfo.token.substring(0, 50) + '...',
                wsUrl: streamInfo.ws_url,
                note: 'Domain whitelist bypassed using cstv.chimneysolutions.info origin'
            },
            wsUrl: streamInfo.ws_url + (streamInfo.ws_url.includes('?') ? '&' : '?') + 'token=' + streamInfo.token.substring(0, 20) + '...',
            message: 'Streaming started successfully. Domain whitelist bypassed.',
            eventId: eventId
        });

    } catch (error) {
        console.error('Error starting stream:', error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

/**
 * API Endpoint: GET /api/stream-status/:eventId
 * Check status of an active stream
 */
app.get('/api/stream-status/:eventId', (req, res) => {
    const { eventId } = req.params;
    const streamInfo = activeStreams.get(eventId);

    if (!streamInfo) {
        return res.json({ ok: false, error: 'No active stream for this event ID' });
    }

    res.json({
        ok: true,
        eventId: eventId,
        streamId: streamInfo.streamInfo.stream_id,
        state: streamInfo.streamInfo.state,
        isConnected: streamInfo.ws.readyState === WebSocket.OPEN
    });
});

/**
 * API Endpoint: POST /api/stop-stream/:eventId
 * Stop a streaming session
 */
app.post('/api/stop-stream/:eventId', (req, res) => {
    const { eventId } = req.params;

    if (activeStreams.has(eventId)) {
        const streamInfo = activeStreams.get(eventId);
        streamInfo.ws.close();
        activeStreams.delete(eventId);
        return res.json({ ok: true, message: 'Streaming session stopped' });
    }

    res.status(404).json({ ok: false, error: 'No active stream found for this event ID' });
});

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
    res.json({
        ok: true,
        service: 'universal-streamingtv',
        activeStreams: activeStreams.size,
        timestamp: new Date().toISOString()
    });
});

/**
 * Serve standalone iframe page on root and direct file path
 */
app.get(['/', '/standalone-iframe.html'], (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(STANDALONE_IFRAME_PATH);
});

/**
 * Same-origin proxy for Universal Casino Stream API (fixes browser CORS error)
 * GET /api/casino/stream/:eventId
 */
app.get('/api/casino/stream/:eventId', (req, res) => {
    const eventId = String(req.params.eventId || '').trim();
    if (!eventId || !/^[A-Za-z0-9._-]+$/.test(eventId)) {
        return res.status(400).json({ success: false, error: 'Invalid eventId' });
    }

    const upstreamReq = https.request({
        method: 'GET',
        hostname: UNIVERSAL_STREAM_API_HOST,
        path: '/api/casino/stream/' + encodeURIComponent(eventId),
        headers: {
            'accept': 'application/json'
        },
        timeout: 10000
    }, (upstreamRes) => {
        let body = '';
        upstreamRes.on('data', (chunk) => body += chunk);
        upstreamRes.on('end', () => {
            res.set('Cache-Control', 'no-store');
            const statusCode = upstreamRes.statusCode || 502;
            try {
                const parsed = JSON.parse(body);
                res.status(statusCode).json(parsed);
            } catch (err) {
                res.status(502).json({ success: false, error: 'Invalid JSON from upstream stream API' });
            }
        });
    });

    upstreamReq.on('timeout', () => {
        upstreamReq.destroy(new Error('Upstream stream API timeout'));
    });

    upstreamReq.on('error', (err) => {
        console.error('Error fetching upstream stream API:', err.message);
        if (!res.headersSent) {
            res.status(502).json({ success: false, error: 'Failed to reach upstream stream API' });
        }
    });

    upstreamReq.end();
});

/**
 * Default route / iframe API
 * Can accept ?eventId= query parameter or use POST body
 * Uses cstv.chimneysolutions.info origin to bypass domain whitelist when deployed
 */
app.get('/iframe', async (req, res) => {
    try {
        const eventId = String(req.query.eventId || "99.0010");
        
        // *** DOMAIN WHITELIST BYPASS ***
        // When deployed, automatically use cstv origin to bypass whitelist checks
        let origin;
        if (isDeployed) {
            // On deployed domain, force cstv origin to bypass whitelist
            origin = "https://cstv.chimneysolutions.info";
            console.log(`[DEPLOYED] Using cstv origin bypass for event ${eventId}`);
        } else {
            // Local development: use provided origin or default
            origin = String(req.query.origin || "https://cstv.chimneysolutions.info");
        }
        
        const watchUrl = String(req.query.watchUrl || "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU");
        const sessionId = String(req.query.sessionId || "10001");

        // Generate iframe HTML with embedded streaming (uses cstv bypass)
        const iframeHtml = generateIframeHtml(eventId, origin, watchUrl, sessionId);

        res.set('Content-Type', 'text/html');
        res.send(iframeHtml);

    } catch (error) {
        console.error('Error generating iframe:', error.message);
        res.status(500).send('<h1>Error</h1><p>' + escapeHtml(error.message) + '</p>');
    }
});

/**
 * Generate iframe HTML with embedded live casino streaming
 * @param {string} eventId - The event ID
 * @param {string} origin - Website origin
 * @param {string} watchUrl - The watch/stream URL
 * @param {string} sessionId - Session identifier
 * @returns {string} - Complete HTML iframe document
 */
function generateIframeHtml(eventId, origin, watchUrl, sessionId) {
    const safeTitleEventId = escapeHtml(eventId);
    const playerUrl = "https://cstv.chimneysolutions.info/api/stream/player/" +
        encodeURIComponent(eventId) +
        "?target=" + encodeURIComponent(watchUrl) +
        "&origin=" + encodeURIComponent(origin) +
        "&session=" + encodeURIComponent(sessionId);

    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Live Casino Stream - Event ${safeTitleEventId}</title>
    <style>
        html, body {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            overflow: hidden;
            background: #000;
            font-family: Arial, sans-serif;
        }
        #casino-stream {
            display: block;
            width: 100%;
            height: 100%;
            border: none;
            margin: 0;
            padding: 0;
        }
        .loading {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.85);
            color: white;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 20px;
            z-index: 9999;
        }
    </style>
</head>
<body>
    <div class="loading" id="loading">
        Loading casino stream...
    </div>
    <iframe
        id="casino-stream"
        name="casino-stream"
        title="Live Casino Stream"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowfullscreen>
    </iframe>

    <script>
        const eventId = ${JSON.stringify(eventId)};
        const playerUrl = ${JSON.stringify(playerUrl)};

        const iframe = document.getElementById('casino-stream');
        const loading = document.getElementById('loading');

        iframe.src = playerUrl;

        // Safe cross-origin message listener on window (not iframe.contentWindow)
        window.addEventListener('message', (e) => {
            if (e.source !== iframe.contentWindow) return;
            const message = e.data;
            const isReady =
                (message && typeof message === 'object' && (message.type === 'init' || message.ok === true || Boolean(message.state))) ||
                (typeof message === 'string' && (message.includes('ok') || message.includes('state') || message.includes('init')));
            if (isReady) {
                loading.style.display = 'none';
            }
        });

        iframe.addEventListener('load', () => {
            loading.style.display = 'none';
            console.log('Iframe loaded for event:', eventId);
        });

        iframe.addEventListener('error', () => {
            loading.textContent = 'Error loading stream. Please try again.';
            console.error('Iframe error for event:', eventId);
        });
    </script>
</body>
</html>
    `;
}

/**
 * POST /api/iframe - Generate iframe with event ID in body
 */
app.post('/api/iframe', async (req, res) => {
    try {
        const { eventId, origin, watchUrl, sessionId } = req.body;

        if (!eventId) {
            return res.status(400).send('<h1>Error</h1><p>eventId is required</p>');
        }

        const iframeHtml = generateIframeHtml(
            String(eventId),
            String(origin || "https://cstv.chimneysolutions.info"),
            String(watchUrl || "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU"),
            String(sessionId || "10001")
        );

        res.set('Content-Type', 'text/html');
        res.send(iframeHtml);

    } catch (error) {
        console.error('Error generating iframe:', error.message);
        res.status(500).send('<h1>Error</h1><p>' + escapeHtml(error.message) + '</p>');
    }
});

/**
 * Start the server
 */
app.listen(PORT, () => {
    console.log(`\n========================================`);
    console.log(`Live Casino Streaming API Server`);
    console.log(`========================================`);
    console.log(`Server running on port ${PORT}`);
    console.log(`\nAPI Endpoints:`);
    console.log(`  POST http://localhost:${PORT}/api/start-stream`);
    console.log(`  GET  http://localhost:${PORT}/api/stream-status/:eventId`);
    console.log(`  POST http://localhost:${PORT}/api/stop-stream/:eventId`);
    console.log(`========================================\n`);
    console.log(`✅ Domain whitelist bypass: Using cstv.chimneysolutions.info origin`);
    console.log(`✅ Streaming: Event ID-based startup enabled`);
    console.log(`✅ JWT token: Using known working token for cstv origin`);
});

module.exports = app;