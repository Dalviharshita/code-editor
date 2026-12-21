import { useEffect, useRef, useState } from "react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { MonacoBinding } from "y-monaco";
import Chat from "./Chat";
import Runner from "./Runner";
import History from "./History";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

const COLORS = ["#e6194b", "#3cb44b", "#4363d8", "#f58231", "#911eb4", "#008080"];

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
  const [name] = useState(getName);
  const [users, setUsers] = useState([]);
  const [chat, setChat] = useState(null);
  const [ytext, setYtext] = useState(null);
  const [settings, setSettings] = useState(null);
  const [language, setLanguage] = useState("javascript");
  const room = window.location.hash.slice(1);

  useEffect(() => {
    const doc = new Y.Doc();
    setChat(doc.getArray("chat"));
    setYtext(doc.getText("code"));
    const provider = new WebsocketProvider("ws://localhost:1234", room, doc);
    const editor = monaco.editor.create(box.current, {
      language: "javascript",
      theme: "vs-dark",
      automaticLayout: true,
    });
    const binding = new MonacoBinding(
      doc.getText("code"), editor.getModel(), new Set([editor]), provider.awareness
    );

    // shared language setting
    const map = doc.getMap("settings");
    setSettings(map);
    const applyLanguage = () => {
      const lang = map.get("language") || "javascript";
      monaco.editor.setModelLanguage(editor.getModel(), lang);
      setLanguage(lang);
    };
    map.observe(applyLanguage);
    applyLanguage();

    // tell others who I am
    const color = COLORS[doc.clientID % COLORS.length];
    provider.awareness.setLocalStateField("user", { name, color });

    // update the list when someone joins or leaves
    const update = () => {
      const list = [...provider.awareness.getStates()]
        .filter(([, state]) => state.user)
        .map(([id, state]) => ({ id, ...state.user }));
      setUsers(list);
    };
    provider.awareness.on("change", update);
    update();

    return () => {
      binding.destroy();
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
      <div style={{ padding: 8, display: "flex", gap: 16 }}>
        <b>Room: {room}</b>
        <select value={language}
          onChange={(e) => settings.set("language", e.target.value)}>
          <option value="javascript">JavaScript</option>
          <option value="python">Python</option>
          <option value="java">Java</option>
          <option value="cpp">C++</option>
        </select>
        {ytext && <History ytext={ytext} name={name} />}
        {users.map((u) => (
          <span key={u.id} style={{ color: u.color }}>● {u.name}</span>
        ))}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "flex" }}>
        <div ref={box} style={{ flex: 1, minWidth: 0 }} />
        {chat && <Chat chat={chat} name={name} />}
      </div>
      {ytext && <Runner ytext={ytext} language={language} />}
    </div>
  );
}