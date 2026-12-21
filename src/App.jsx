import { useEffect, useState } from "react";
import Editor from "./Editor";

export default function App() {
  const [room, setRoom] = useState(window.location.hash.slice(1));
  const [code, setCode] = useState("");

  useEffect(() => {
    const update = () => setRoom(window.location.hash.slice(1));
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  if (room) return <Editor key={room} />;

  const join = (id) => { window.location.hash = id; };

  return (
    <div style={{ padding: 40, textAlign: "center" }}>
      <h1>Code Together</h1>
      <button onClick={() => join(Math.random().toString(36).slice(2, 8))}>
        Create Room
      </button>
      <p>or</p>
      <input placeholder="Room code" value={code}
        onChange={(e) => setCode(e.target.value)} />
      <button onClick={() => code.trim() && join(code.trim())}>Join Room</button>
    </div>
  );
}