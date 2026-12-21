import { useEffect, useState } from "react";

export default function Chat({ chat, name }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");

  useEffect(() => {
    const update = () => setMessages(chat.toArray());
    chat.observe(update);
    update();
    return () => chat.unobserve(update);
  }, [chat]);

  const send = () => {
    if (!text.trim()) return;
    chat.push([{ name, text: text.trim() }]);
    setText("");
  };

  return (
    <div style={{ width: 280, display: "flex", flexDirection: "column", padding: 8 }}>
      <div style={{ flex: 1, overflowY: "auto", textAlign: "left" }}>
        {messages.map((m, i) => (
          <p key={i}><b>{m.name}:</b> {m.text}</p>
        ))}
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        <input style={{ flex: 1, minWidth: 0 }} value={text} placeholder="Message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()} />
        <button onClick={send}>Send</button>
      </div>
    </div>
  );
}