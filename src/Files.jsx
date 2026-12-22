import { useEffect, useState } from "react";

export default function Files({ doc, active, onSelect }) {
  const [files, setFiles] = useState(["main.js"]);

  useEffect(() => {
    const map = doc.getMap("files");
    const update = () => setFiles(["main.js", ...[...map.keys()].sort()]);
    map.observe(update);
    update();
    return () => map.unobserve(update);
  }, [doc]);

  // if the open file gets deleted, go back to main.js
  useEffect(() => {
    if (active !== "main.js" && !doc.getMap("files").has(active)) onSelect("main.js");
  }, [doc, files, active, onSelect]);

  const add = () => {
    const name = prompt("File name, for example app.py")?.trim();
    if (!name) return;
    if (!/^[\w-]+\.(js|py|java|cpp)$/.test(name)) {
      alert("Use a name ending in .js, .py, .java or .cpp");
      return;
    }
    if (name !== "main.js") doc.getMap("files").set(name, true);
    onSelect(name);
  };

  const remove = (name) => {
    if (!confirm(`Delete ${name} for everyone?`)) return;
    doc.transact(() => {
      const text = doc.getText(`file:${name}`);
      text.delete(0, text.length);
      const versions = doc.getArray(`versions:${name}`);
      versions.delete(0, versions.length);
      doc.getMap("files").delete(name);
    });
  };

  return (
    <div style={{ width: 160, padding: 8, display: "flex", flexDirection: "column", gap: 4 }}>
      <button onClick={add}>+ New file</button>
      {files.map((f) => (
        <div key={f} style={{ display: "flex", gap: 4 }}>
          <button style={{ flex: 1, minWidth: 0 }}
            className={f === active ? "primary" : ""} onClick={() => onSelect(f)}>
            {f}
          </button>
          {f !== "main.js" && <button title="Delete" onClick={() => remove(f)}>✕</button>}
        </div>
      ))}
    </div>
  );
}