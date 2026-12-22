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

  const join = (id) => { if (id) window.location.hash = id; };

  return (
    <div className="home">
      <div className="card">
        <h1>Code Together</h1>
        <p>Write and run code with your friends in real time.</p>
        <button className="primary"
          onClick={() => join(Math.random().toString(36).slice(2, 8))}>
          Create Room
        </button>
        <p>or join one</p>
        <div className="join">
          <input placeholder="Room code" value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && join(code.trim())} />
          <button onClick={() => join(code.trim())}>Join</button>
        </div>
      </div>
    </div>
  );
}