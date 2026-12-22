import { useEffect, useRef, useState } from "react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { MonacoBinding } from "y-monaco";
import Chat from "./Chat";
import Runner from "./Runner";
import History from "./History";
import Tools from "./Tools";
import Files from "./Files";
import Whiteboard from "./Whiteboard";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

const COLORS = ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#008080"];
const LANGUAGES = { js: "javascript", py: "python", java: "java", cpp: "cpp" };

const getText = (doc, file) => doc.getText(file === "main.js" ? "code" : `file:${file}`);

function getName() {
  let name = sessionStorage.getItem("name");
  if (!name) {
    name = prompt("Enter your name") || "Guest";
    sessionStorage.setItem("name", name);
  }
  return name;
}

export default function Editor() {
  const box = useRef(null);
  const [name, setName] = useState(getName);
  const [users, setUsers] = useState([]);
  const [session, setSession] = useState(null);
  const [file, setFile] = useState("main.js");
  const [view, setView] = useState("code");
  const [status, setStatus] = useState("connecting");
  const room = window.location.hash.slice(1);
  const language = LANGUAGES[file.split(".").pop()];
  const ytext = session && getText(session.doc, file);

  // show the selected file (keep this above the connection effect)
  useEffect(() => {
    if (!session) return;
    const text = getText(session.doc, file);
    const model = monaco.editor.createModel(text.toString(), language);
    session.editor.setModel(model);
    const binding = new MonacoBinding(
      text, model, new Set([session.editor]), session.provider.awareness
    );
    return () => {
      binding.destroy();
      model.dispose();
    };
  }, [session, file, language]);

  // connect to the room
  useEffect(() => {
    const doc = new Y.Doc();
        const server = import.meta.env.VITE_WS_URL || `ws://${window.location.hostname}:1234`;
    const provider = new WebsocketProvider(server, room, doc);
    provider.on("status", (event) => setStatus(event.status));
    const editor = monaco.editor.create(box.current, {
      model: null,
      theme: "vs-dark",
      automaticLayout: true,
    });

    const color = COLORS[doc.clientID % COLORS.length];
    provider.awareness.setLocalStateField("user", { name, color });

    const update = () => {
      const list = [...provider.awareness.getStates()]
        .filter(([, state]) => state.user)
        .map(([id, state]) => ({ id, ...state.user }));
      setUsers(list);
    };
    provider.awareness.on("change", update);
    update();
    setSession({ doc, provider, editor });

    return () => {
      provider.destroy();
      doc.destroy();
      editor.dispose();
    };
  }, [room, name]);

  // colour and name label for each user's cursor
  const css = users.map((u) => `
    .yRemoteSelection-${u.id} { background: ${u.color}55; }
    .yRemoteSelectionHead-${u.id} { position: relative; border-left: 2px solid ${u.color}; }
    .yRemoteSelectionHead-${u.id}::after {
      content: ${JSON.stringify(u.name)}; position: absolute; top: 100%; left: -2px;
      background: ${u.color}; color: white; font-size: 11px; padding: 0 4px;
      white-space: nowrap; z-index: 10;
    }`).join("");

  return (
    <div style={{ height: "100vh", width: "100vw", display: "flex", flexDirection: "column" }}>
      <style>{css}</style>
      <div className="toolbar" style={{ padding: 8, display: "flex", gap: 16 }}>
        <button onClick={() => { window.location.hash = ""; }}>← Leave</button>
        <b>Room: {room}</b>
        <button onClick={() => {
          const next = prompt("New name", name)?.trim();
          if (!next) return;
          sessionStorage.setItem("name", next);
          setName(next);
        }}>{name} ✎</button>
        <span style={{ color: status === "connected" ? "#3cb44b" : "#f58231" }}>
          {status}
        </span>
        <button className={view === "code" ? "primary" : ""} onClick={() => setView("code")}>
          Code
        </button>
        <button className={view === "board" ? "primary" : ""} onClick={() => setView("board")}>
          Board
        </button>
        {ytext && view === "code" && (
          <History ytext={ytext} name={name}
            listName={file === "main.js" ? "versions" : `versions:${file}`} />
        )}
        {ytext && view === "code" && <Tools ytext={ytext} file={file} />}
        {users.map((u) => (
          <span key={u.id} style={{ color: u.color }}>● {u.name}</span>
        ))}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "flex" }}>
        {session && view === "code" && (
          <Files doc={session.doc} active={file} onSelect={setFile} />
        )}
        <div ref={box}
          style={{ flex: 1, minWidth: 0, display: view === "code" ? "block" : "none" }} />
        {session && view === "board" && (
          <Whiteboard doc={session.doc} awareness={session.provider.awareness} />
        )}
        {session && <Chat chat={session.doc.getArray("chat")} name={name} />}
      </div>
      {ytext && view === "code" && (
        <Runner ytext={ytext} language={language} name={name} />
      )}
    </div>
  );
}