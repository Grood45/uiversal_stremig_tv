/**
 * Standalone /nav-iframe proxy route
 * Fetches the player URL from http://20.174.17.33:3000/iframe?eventId=...
 * and wraps it in a dedicated iframe page with a smooth custom GIF loader.
 *
 * Completely isolated from existing /iframe and other API routes.
 */

const express = require('express');
const http = require('http');
const path = require('path');

const router = express.Router();

const UPSTREAM_HOST = '20.174.17.33';
const UPSTREAM_PORT = 3000;
const UPSTREAM_TIMEOUT_MS = 10000;
const LOADER_GIF_PATH = path.join(__dirname, 'assets', 'nav-loader.gif');
const LOADER_GIF_URL = '/nav-iframe/loader.gif';
const DEFAULT_EVENT_ID = '99.0010';

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isValidHttpUrl(raw) {
    try {
        const parsed = new URL(raw);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_) {
        return false;
    }
}

function fetchUpstreamHtml(eventId) {
    return new Promise((resolve, reject) => {
        const req = http.request({
            method: 'GET',
            hostname: UPSTREAM_HOST,
            port: UPSTREAM_PORT,
            path: '/iframe?eventId=' + encodeURIComponent(eventId),
            headers: {
                accept: 'text/html'
            },
            timeout: UPSTREAM_TIMEOUT_MS
        }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
                body += chunk;
            });
            res.on('end', () => {
                if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                    resolve(body);
                } else {
                    reject(new Error(`Upstream responded with status ${res.statusCode || 502}`));
                }
            });
        });

        req.on('timeout', () => {
            req.destroy(new Error('Upstream request timeout'));
        });

        req.on('error', reject);
        req.end();
    });
}

function extractPlayerUrl(html) {
    // Primary: const playerUrl = "https://...";
    const jsMatch = html.match(/\bplayerUrl\s*=\s*("([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)')/);
    if (jsMatch) {
        const rawLiteral = jsMatch[2] !== undefined ? jsMatch[2] : jsMatch[3];
        try {
            const unescaped = jsMatch[2] !== undefined
                ? JSON.parse(`"${rawLiteral}"`)
                : rawLiteral.replace(/\\'/g, "'");
            if (isValidHttpUrl(unescaped)) {
                return unescaped;
            }
        } catch (_) {
            if (isValidHttpUrl(rawLiteral)) {
                return rawLiteral;
            }
        }
    }

    // Fallback: <iframe ... src="https://...">
    const srcMatch = html.match(/<iframe[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (srcMatch && isValidHttpUrl(srcMatch[1])) {
        return srcMatch[1];
    }

    return null;
}

function renderNavIframeHtml(eventId, playerUrl) {
    const safeTitle = escapeHtml(eventId);
    const safeLoaderUrl = escapeHtml(LOADER_GIF_URL);

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Live Stream - Event ${safeTitle}</title>
    <style>
        html, body {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            overflow: hidden;
            background: #000;
        }
        #nav-stream {
            display: block;
            width: 100%;
            height: 100%;
            border: 0;
            margin: 0;
            padding: 0;
            background: #000;
        }
        #nav-loader {
            position: fixed;
            inset: 0;
            z-index: 9999;
            background: #000;
            display: flex;
            align-items: center;
            justify-content: center;
            opacity: 1;
            visibility: visible;
            transition: opacity 0.45s ease, visibility 0.45s ease;
        }
        #nav-loader.is-hidden {
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
        }
        #nav-loader img {
            max-width: min(260px, 60vw);
            max-height: min(260px, 60vh);
            width: auto;
            height: auto;
            object-fit: contain;
            display: block;
        }
        @media (prefers-reduced-motion: reduce) {
            #nav-loader {
                transition: none;
            }
        }
    </style>
</head>
<body>
    <div id="nav-loader" aria-label="Loading stream" role="status">
        <img src="${safeLoaderUrl}" alt="Loading stream...">
    </div>
    <iframe
        id="nav-stream"
        name="nav-stream"
        title="Live Stream"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowfullscreen>
    </iframe>
    <script>
        (function () {
            const playerUrl = ${JSON.stringify(playerUrl)};
            const iframe = document.getElementById('nav-stream');
            const loader = document.getElementById('nav-loader');
            let loaderHidden = false;

            function hideLoaderSmoothly() {
                if (loaderHidden || !loader) return;
                loaderHidden = true;
                loader.classList.add('is-hidden');
                setTimeout(() => {
                    if (loader && loader.parentNode) {
                        loader.style.display = 'none';
                    }
                }, 500);
            }

            // Hide loader only when the player signals playback is ready / active
            window.addEventListener('message', (event) => {
                if (event.source !== iframe.contentWindow) return;
                const data = event.data;

                if (data && typeof data === 'object') {
                    const msgType = String(data.type || data.event || '').toLowerCase();
                    const msgState = String(data.state || '').toLowerCase();
                    if (
                        data.hideLoader === true ||
                        data.playing === true ||
                        msgType === 'playing' ||
                        msgState === 'playing'
                    ) {
                        hideLoaderSmoothly();
                    }
                    return;
                }

                if (typeof data === 'string') {
                    const lower = data.toLowerCase();
                    if (lower.includes('hideloader') || lower.includes('playing')) {
                        hideLoaderSmoothly();
                    }
                }
            });

            iframe.src = playerUrl;
        })();
    </script>
</body>
</html>`;
}

router.get('/loader.gif', (req, res) => {
    res.set('Cache-Control', 'public, max-age=604800, immutable');
    res.sendFile(LOADER_GIF_PATH);
});

router.get('/', async (req, res) => {
    const rawEventId = req.query.eventId !== undefined ? String(req.query.eventId).trim() : DEFAULT_EVENT_ID;
    const eventId = rawEventId || DEFAULT_EVENT_ID;

    if (!/^[A-Za-z0-9._-]+$/.test(eventId)) {
        return res.status(400).set('Cache-Control', 'no-store').send('<h1>Error</h1><p>Invalid eventId</p>');
    }

    try {
        const upstreamHtml = await fetchUpstreamHtml(eventId);
        const playerUrl = extractPlayerUrl(upstreamHtml);

        if (!playerUrl) {
            return res.status(502).set('Cache-Control', 'no-store').send('<h1>Error</h1><p>Could not extract player URL from upstream</p>');
        }

        res.set({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store'
        });
        return res.send(renderNavIframeHtml(eventId, playerUrl));
    } catch (error) {
        console.error('[nav-iframe] Error:', error.message);
        return res.status(502).set('Cache-Control', 'no-store').send('<h1>Error</h1><p>' + escapeHtml(error.message) + '</p>');
    }
});

module.exports = router;
