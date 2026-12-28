#!/usr/bin/env python3
"""
Live Casino Streaming - Python Implementation
Uses the chimneysolutions.info API to establish WebSocket streaming
"""

import requests
import websockets
import asyncio
import json
import time

STREAM_API = "https://cstv.chimneysolutions.info/api/stream/proxy-ping"
WS_BASE = "wss://cstv.chimneysolutions.info/api/stream/ws"

async def get_stream_info(event_id, origin, watch_url, session_id):
    """
    Step 1: Hit the proxy-ping endpoint to get stream info and token
    """
    params = {
        "target": watch_url,
        "watchUrl": watch_url,
        "eventId": event_id,
        "origin": origin,
        "session": session_id,
    }
    
    headers = {
        "accept": "application/json",
        "content-type": "application/json",
        "origin": origin,
        "referer": f"{origin}/api/stream/player/{event_id}",
    }
    
    response = requests.post(STREAM_API, json=params, headers=headers)
    data = response.json()
    
    if not data.get("ok"):
        raise Exception(f"Stream not available: {data}")
    
    return {
        "token": data["token"],
        "ws_url": data["wsUrl"],
        "stream_id": data["streamId"],
        "state": data["state"],
    }

async def connect_websocket(token, ws_url_path):
    """
    Step 2: Connect to WebSocket with JWT token
    The full WebSocket URL needs the token as query parameter
    """
    # Construct the full WebSocket URL
    # Based on the pattern: wss://livecdnplatin.com/UNIVERSE-GE/websocket
    # But we need to add the token for authentication
    
    # Parse the wsUrl path and add token
    full_ws_url = f"{ws_url_path}&token={token}" if "?" in ws_url_path else f"{ws_url_path}?token={token}"
    
    async with websockets.connect(full_ws_url) as ws:
        print("WebSocket connected!")
        
        # Wait for initial messages
        async def receive_messages():
            async for message in ws:
                data = json.loads(message)
                print(f"<- {data}")
                return data
        
        # Send initial connection message
        init_msg = {"type": "init", "init": True}
        await ws.send(json.dumps(init_msg))
        print("-> Sent init message")
        
        # Receive response
        response = await receive_messages()
        
        # Keep connection alive and handle streaming
        try:
            while True:
                message = await ws.recv()
                data = json.loads(message)
                # Process streaming data here
                print(f"Stream data: {json.dumps(data, indent=2)[:200]}...")
        except websockets.exceptions.ConnectionClosed:
            print("WebSocket connection closed")

async def main():
    # Configuration - these would be dynamic
    event_id = "99.0010"  # Dynamic event ID
    origin = "https://casino.shan444.com"  # Your origin
    watch_url = "https://live.livecdnplatin.com/w/jxG4PpFjyP69mHGLTMRp60fVmW4S5kDjlkPLFUitCxU"
    session_id = "10001"
    
    print(f"=== Getting stream info for event {event_id} ===")
    stream_info = await get_stream_info(event_id, origin, watch_url, session_id)
    
    print(f"\nStream info:")
    print(f"  Stream ID: {stream_info['stream_id']}")
    print(f"  State: {stream_info['state']}")
    print(f"  Token: {stream_info['token'][:50]}...")
    print(f"  WS URL: {stream_info['ws_url']}")
    
    print(f"\n=== Connecting to WebSocket ===")
    await connect_websocket(stream_info["token"], stream_info["ws_url"])

if __name__ == "__main__":
    asyncio.run(main())