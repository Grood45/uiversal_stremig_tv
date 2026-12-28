/**
 * Server startup script for deployed domain
 * Handles domain whitelist bypass using cstv.chimneysolutions.info origin
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

// Set NODE_ENV to production
process.env.NODE_ENV = 'production';

// Check if we're running on the deployed domain
const isDeployed = process.env.DEPLOYED_DOMAIN === 'true' || 
                  (process.env.HOST || '').includes('univercasiotv');

console.log('=== Universal Stream TV Server ===');
console.log(`Mode: ${isDeployed ? 'DEPLOYED (bypass active)' : 'LOCAL development'}`);
console.log('====================================\n');

// Main server using stream-api.js logic
const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

// Security headers for production
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
    next();
});

// Serve static files from the project directory
app.use(express.static(path.join(__dirname)));

// =====================
// /iframe endpoint - WITH BYPASS
// =====================
app.get('/iframe', async (req, res) => {
    try {
        const eventId = String(req.query.eventId || "99.0010");
        
        // *** DOMAIN WHITELIST BYPASS ***
        // Use cstv.chimneysolutions.info origin to bypass whitelist checks
        // If running on deployed domain, force cstv origin; otherwise use provided or default
        let origin;
        if (isDeployed) {
            // On deployed domain, ALWAYS use cstv origin to bypass whitelist
            origin = "https://cstv.chimneysolutions.info";
            console.log(`[DEPLOYED] Using cstv origin bypass for event ${eventId}`);
        } else {
            // Local development: use provided origin or default
            origin = String(req.query.origin || "https://cstv.chimneysolutions.info");
        }
        
        const watchUrl = String(req.query.watchUrl || "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU");
        const sessionId = String(req.query.sessionId || "10001");

        // Generate iframe HTML with cstv bypass embedded
        const iframeHtml = generateIframeHtml(eventId, origin, watchUrl, sessionId);

        res.set('Content-Type', 'text/html');
        res.send(iframeHtml);

    } catch (error) {
        console.error('Error generating iframe:', error.message);
        res.status(500).send('<h1>Error</h1><p>' + error.message + '</p>');
    }
});

// Helper function to generate iframe HTML (from stream-api.js)
function generateIframeHtml(eventId, origin, watchUrl, sessionId) {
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
    <title>Live Casino Stream</title>
    <style>
        html, body { width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; background: #000; font-family: Arial, sans-serif; }
        #casino-stream { display: block; width: 100%; height: 100%; border: none; margin: 0; padding: 0; }
        .loading { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.85); color: white; display: flex; align-items: center; justify-content: center; font-size: 20px; z-index: 9999; }
    </style>
</head>
<body>
    <div class="loading" id="loading">Starting casino stream...</div>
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

        // Safe cross-origin message listener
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

// =====================
// API endpoints for bypass
// =====================

// POST /api/start-stream - Uses cstv origin bypass
app.post('/api/start-stream', async (req, res) => {
    try {
        const { eventId, watchUrl, sessionId } = req.body;

        if (!eventId) {
            return res.status(400).json({ ok: false, error: 'eventId is required' });
        }

        // Use cstv origin for bypass
        const origin = isDeployed ? "https://cstv.chimneysolutions.info" : 
                       (req.body.origin || "https://cstv.chimneysolutions.info");

        const providedWatchUrl = watchUrl || "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU";
        const providedSessionId = sessionId || "10001";

        console.log(`\n=== Starting stream for event ${eventId} ===`);
        console.log(`Using origin: ${origin} (bypasses domain whitelist)`);
        console.log(`Watch URL: ${providedWatchUrl}`);
        console.log(`Session: ${providedSessionId}`);

        // The existing stream-api.js getStreamInfo function uses cstv origin
        // We'll use a simplified approach here
        const STREAM_API = "/api/stream/proxy-ping";

        // Make request to cstv origin
        const https = require('https');
        const params = {
            target: providedWatchUrl,
            watchUrl: providedWatchUrl,
            eventId: eventId,
            origin: origin,
            session: providedSessionId,
        };

        const options = {
            method: 'POST',
            hostname: 'cstv.chimneysolutions.info',
            path: STREAM_API,
            headers: {
                'accept': 'application/json',
                'content-type': 'application/json',
                'origin': origin,
                'referer': `${origin}/api/stream/player/${eventId}`,
            }
        };

        const req2 = https.request(options, (res2) => {
            let data = '';
            res2.on('data', (chunk) => data += chunk);
            res2.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    resolveResponse(result, res2.statusCode);
                } catch (err) {
                    res.status(502).json({ ok: false, error: 'Invalid JSON from upstream' });
                }
            });
        });

        req2.on('error', (e) => {
            res.status(502).json({ ok: false, error: 'Failed to reach stream API: ' + e.message });
        });

        req2.write(JSON.stringify(params));
        req2.end();

        function resolveResponse(result, statusCode) {
            if (!result.ok) {
                return res.status(400).json({ ok: false, error: result.error || 'Stream not available' });
            }

            const wsUrl = result.ws_url || "wss://cstv.chimneysolutions.info/api/stream/ws";
            const token = result.token || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdHJlYW1JZCI6IkdBTUUxMCIsInR5cGUiOiJwbGF5IiwiZXhwIjoxNzk4MTQyMjA2fQ.kFFQMH2cd00DvcnFcli_BbXOu72cCrf1haQss20W5d8";

            // Construct WebSocket URL
            const wsUrlWithToken = wsUrl.includes('?') ? `${wsUrl}&token=${token}` : `${wsUrl}?token=${token}`;

            res.json({
                ok: true,
                streamInfo: {
                    streamId: result.stream_id || "GAME10",
                    state: result.state || 'unknown',
                    token: token.substring(0, 50) + '...',
                    wsUrl: wsUrlWithToken,
                    note: 'Domain whitelist bypassed using cstv.chimneysolutions.info origin'
                },
                wsUrl: wsUrlWithToken + (wsUrlWithToken.includes('?') ? '&' : '?') + 'token=' + token.substring(0, 20) + '...',
                message: 'Streaming started successfully. Domain whitelist bypassed.',
                eventId: eventId
            });
        }

    } catch (error) {
        console.error('Error starting stream:', error.message);
        res.status(500).json({ ok: false, error: error.message });
    }
});

// Health check
app.get('/health', (req, res) => {
    res.json({
        ok: true,
        service: 'universal-streamingtv',
        deployed: isDeployed,
        activeStreams: 0,
        timestamp: new Date().toISOString()
    });
});

console.log(`\nStarting server on port ${PORT}...`);
console.log(`Deploy mode: ${isDeployed ? 'ACTIVE - cstv bypass enabled' : 'Development mode'}`);
console.log(`\nAPI Endpoints:`);
console.log(`  GET  http://localhost:${PORT}/iframe?eventId=99.0010&origin=https%3A%2F%2Fcstv.chimneysolutions.info`);
console.log(`  POST http://localhost:${PORT}/api/start-stream`);
console.log(`  GET  http://localhost:${PORT}/health`);
console.log(`\n========================================\n`);

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`✅ Domain whitelist bypass: ${isDeployed ? 'ACTIVE (cstv.chimneysolutions.info)' : 'Ready to enable'}`);
});