import { useEffect, useRef, useState } from "react";

export default function Chat({ chat, name, awareness }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [typers, setTypers] = useState([]);
  const end = useRef(null);
  const stopTimer = useRef(null);

  useEffect(() => {
    const update = () => setMessages(chat.toArray());
    chat.observe(update);
    update();
    return () => chat.unobserve(update);
  }, [chat]);

  // scroll to the newest message
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  // who else is typing
  useEffect(() => {
    const update = () => {
      const list = [];
      awareness.getStates().forEach((state, id) => {
        if (id !== awareness.clientID && state.typing && state.user) list.push(state.user.name);
      });
      setTypers((old) => (old.join() === list.join() ? old : list));
    };
    awareness.on("change", update);
    update();
    return () => {
      awareness.off("change", update);
      clearTimeout(stopTimer.current);
      awareness.setLocalStateField("typing", false);
    };
  }, [awareness]);

  const typing = (value) => {
    setText(value);
    awareness.setLocalStateField("typing", true);
    clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(() => awareness.setLocalStateField("typing", false), 2500);
  };

  const send = () => {
    if (!text.trim()) return;
    chat.push([{ name, text: text.trim().slice(0, 500), time: Date.now() }]);
    setText("");
    clearTimeout(stopTimer.current);
    awareness.setLocalStateField("typing", false);
  };

  return (
    <div style={{ width: 280, display: "flex", flexDirection: "column", padding: 8,
      borderLeft: "1px solid #2e2e3a" }}>
      <div style={{ flex: 1, overflowY: "auto", textAlign: "left" }}>
        {messages.map((m, i) => (
          <div key={i} style={{ marginBottom: 8, wordBreak: "break-word" }}>
            <div style={{ fontSize: 12, opacity: 0.6 }}>
              <b style={{ color: m.name === name ? "#7c6cf0" : "#3cb44b" }}>{m.name}</b>
              {m.time && " · " + new Date(m.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </div>
            <div>{m.text}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div style={{ fontSize: 12, opacity: 0.6, height: 18, textAlign: "left" }}>
        {typers.length > 0 &&
          `${typers.join(", ")} ${typers.length > 1 ? "are" : "is"} typing...`}
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        <input style={{ flex: 1, minWidth: 0 }} value={text} placeholder="Message"
          onChange={(e) => typing(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()} />
        <button onClick={send}>Send</button>
      </div>
    </div>
  );
}