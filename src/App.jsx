import { useEffect, useState } from "react";
import Editor from "./Editor";

const KEY = "recentRooms";

function loadRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [room, setRoom] = useState(window.location.hash.slice(1));
  const [code, setCode] = useState("");
  const [recent, setRecent] = useState(loadRecent);

  useEffect(() => {
    const update = () => setRoom(window.location.hash.slice(1));
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  // remember every room you open
  useEffect(() => {
    if (!room) return;
    const list = [{ id: room, time: Date.now() }, ...loadRecent().filter((r) => r.id !== room)]
      .slice(0, 6);
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // storage can be blocked, the app still works
    }
    setRecent(list);
  }, [room]);

  if (room) return <Editor key={room} />;

  const join = (id) => { if (id) window.location.hash = id; };

  const clear = () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // ignore
    }
    setRecent([]);
  };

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
        {recent.length > 0 && (
          <div style={{ marginTop: 24, textAlign: "left" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, opacity: 0.7 }}>
              <span>Recent rooms</span>
              <a href="#" onClick={(e) => { e.preventDefault(); clear(); }}
                style={{ color: "inherit" }}>Clear</a>
            </div>
            {recent.map((r) => (
              <button key={r.id} onClick={() => join(r.id)}
                style={{ display: "flex", justifyContent: "space-between", width: "100%", marginTop: 6 }}>
                <span>{r.id}</span>
                <span style={{ opacity: 0.6, fontSize: 12 }}>
                  {new Date(r.time).toLocaleDateString([], { day: "numeric", month: "short" })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}