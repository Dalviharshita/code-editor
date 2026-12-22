# Code Together

A real-time collaborative code editor where several people write and run code in the same room.

## Features

- Create or join rooms
- Live editing with named cursors (conflict-free using Yjs, a CRDT)
- Multiple files, version history and download
- Room chat
- Run JavaScript and Python in the browser, Java and C++ with Wandbox
- Shared run output

## Tech stack

React, Vite, Monaco Editor, Yjs, WebSockets, LevelDB, Pyodide

## Run locally

1. `npm install`
2. Start the sync server: `npx y-websocket`
3. In a second terminal: `npm run dev`

To keep data after restarts, set `YPERSISTENCE=./db` before starting the server.

## Limitations

- Anyone with the room code can join
- The browser code runner is not a fully secure sandbox
- Java and C++ code is sent to an external service
