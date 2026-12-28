# Live Casino Streaming - Iframe Embedding Guide

## Overview
This guide explains how to embed live casino streams using the chimneysolutions.info API. The process involves:

1. **API Call**: Get stream info (token + WebSocket URL) via POST `/api/stream/proxy-ping`
2. **WebSocket Connection**: Connect to the stream via WebSocket
3. **Iframe Embedding**: Display the stream in an HTML iframe

## Step 1: Get Stream Information

### API Endpoint
```
POST https://cstv.chimneysolutions.info/api/stream/proxy-ping
```

### Required Parameters
| Parameter | Description | Example |
|-----------|-------------|---------|
| `target` | The stream target URL (URL-encoded) | `https%3A%2F%2Flive.livecdnplatin.com%2Fw%2FjxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU%2Fping` |
| `watchUrl` | The URL to display in iframe | `https%3A%2F%2Flive.livecdnplatin.com%2Fw%2FjxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU` |
| `eventId` | Dynamic casino event ID | `99.0010` |
| `origin` | Your website origin | `https://casino.shan444.com` |
| `session` | Session identifier | `10001` |

### Response Example
```json
{
    "ok": true,
    "state": "live",
    "streamId": "GAME10",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdHJlYW1JZCI6IkdBTUUxMCIsInR5cGUiOiJwbGF5IiwiZXhwIjoxNzk4MTQyMjA2fQ.kFFQMH2cd00DvcnFcli_BbXOu72cCrf1haQss20W5d8",
    "wsUrl": "/api/stream/ws?target=wss%3A%2F%2Flivecdnplatin.com%2FUNIVERSE-GE%2Fwebsocket",
    "maintenance": null,
    "stop": false
}
```

## Step 2: WebSocket Connection

### Upgrade Request
```
GET /api/stream/ws?target=wss%3A%2F%2Flivecdnplatin.com%2FUNIVERSE-GE%2Fwebsocket
```

### Required Headers
| Header | Value |
|--------|-------|
| `Upgrade` | `websocket` |
| `Connection` | `Upgrade` |
| `Sec-WebSocket-Key` | Base64-encoded random key |
| `Sec-WebSocket-Version` | `13` |
| `Origin` | `https://cstv.chimneysolutions.info` |

### Response
```
101 Switching Protocols
```

The WebSocket connects to: `wss://livecdnplatin.com/UNIVERSE-GE/websocket`

**Important**: Pass the JWT token as a query parameter when connecting. The token is obtained from the proxy-ping response.

## Step 3: Iframe Embedding

### HTML Structure
```html
<iframe 
    id="casino-stream"
    width="100%"
    height="100%"
    style="border: none; margin: 0; padding: 0;">
</iframe>
```

### JavaScript Integration
```javascript
async function embedStream(eventId, origin, watchUrl, sessionId) {
    // 1. Get stream info from API
    const response = await fetch('https://cstv.chimneysolutions.info/api/stream/proxy-ping', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Origin': origin,
            'Referer': `${origin}/api/stream/player/${eventId}`
        },
        body: JSON.stringify({
            target: watchUrl,
            watchUrl: watchUrl,
            eventId: eventId,
            origin: origin,
            session: sessionId
        })
    });
    
    const data = await response.json();
    
    if (!data.ok) {
        throw new Error('Stream not available');
    }
    
    // 2. Construct WebSocket connection (handled internally by the player)
    // 3. Set iframe source with required parameters
    
    // The watchUrl with proper encoding goes into the iframe
    const iframe = document.getElementById('casino-stream');
    iframe.src = data.watchUrl || watchUrl;
    
    // 4. Handle message events from the stream
    iframe.contentWindow.addEventListener('message', (e) => {
        // Handle streaming events, errors, etc.
        console.log('Stream message:', e.data);
    });
    
    return data;
}
```

## Step 4: Origin & Header Configuration

### For the API POST Request
- **Origin header**: Must match your domain (`https://casino.shan444.com`)
- **Referer header**: Should point to your stream player page
- **Content-Type**: `application/json`

### For the WebSocket Upgrade
- **Origin header**: `https://cstv.chimneysolutions.info` (for the upgrade request)
- **Sec-WebSocket-Key**: Generated randomly for each connection
- **Sec-WebSocket-Accept**: Calculated by the server (automatic with WebSocket library)

### CORS Headers (automatically provided)
- `access-control-allow-origin: *`
- `access-control-allow-methods: GET, POST, OPTIONS`
- `access-control-allow-headers: *`

## Dynamic Event ID Workflow

### Complete Pipeline
1. User selects a casino event on your site
2. Your backend determines the `eventId` (e.g., `99.0030`, `99.0010`, etc.)
3. Call `POST /api/stream/proxy-ping` with the dynamic `eventId`
4. Receive `token` and `wsUrl` in response
5. Establish WebSocket connection with the token
6. Load the `watchUrl` in an iframe
7. Stream plays live in the iframe

### Example: Multiple Event IDs
```javascript
const eventIds = ["99.0010", "99.0020", "99.0030", "99.0040"];

async function playEvent(eventId) {
    const result = await getStreamInfo(eventId, origin, watchUrl, sessionId);
    // Connect WebSocket, embed iframe, etc.
    console.log(`Now playing event: ${eventId}`);
}

// Play first event
playEvent(eventIds[0]);
```

## Troubleshooting

### Common Issues

1. **"Origin mismatch" errors**
   - Ensure the `Origin` header matches exactly
   - The `origin` parameter in the POST body must match your domain

2. **WebSocket connection fails**
   - Verify the token is included in the WebSocket URL
   - Check that the `target` parameter is properly URL-encoded
   - Ensure your IP/range is not rate-limited

3. **Iframe shows blank/empty**
   - Verify the WebSocket connection is established
   - Check browser console for CORS or WebSocket errors
   - Ensure the `watchUrl` is correct and accessible

4. **Token expiration**
   - Tokens appear to have expiration (check `expiresInSec` in some responses)
   - Refresh stream info by re-calling the proxy-ping endpoint
   - Typical timeout: 300 seconds (5 minutes) based on `expiresInSec` field

### Debugging Tips
- Use browser devtools to inspect WebSocket connections
- Check that all required headers are sent
- Verify URL encoding is correct (especially for `&`, `=`, `%2F`)
- Monitor the `state` field (`live`, `maintenance`, `offline`)

## Language Examples

### Python (aiohttp + websockets)
Already created: `python_streaming.py`

### Node.js (https + ws)
Already created: `node_streaming.js`

### Python Requests (sync)
```python
import requests

resp = requests.post(
    "https://cstv.chimneysolutions.info/api/stream/proxy-ping",
    json={
        "target": url_encoded,
        "watchUrl": watch_url,
        "eventId": "99.0010",
        "origin": "https://your-site.com",
        "session": "10001"
    },
    headers={"Origin": "https://your-site.com"}
)
data = resp.json()
print(f"Token: {data['token']}")
print(f"WS URL: {data['wsUrl']}")
```

### cURL
```bash
curl -X POST "https://cstv.chimneysolutions.info/api/stream/proxy-ping" \
  -H "Content-Type: application/json" \
  -H "Origin: https://your-site.com" \
  -d '{
    "target": "https%3A%2F%2Flive.livecdnplatin.com%2Fw%2FjxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU%2Fping",
    "watchUrl": "https%3A%2F%2Flive.livecdnplatin.com%2Fw%2FjxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU",
    "eventId": "99.0010",
    "origin": "https://your-site.com",
    "session": "10001"
  }'
```