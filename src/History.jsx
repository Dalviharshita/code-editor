import { useEffect, useState } from "react";

export default function History({ ytext, name, listName }) {
  const [versions, setVersions] = useState([]);

  useEffect(() => {
    const list = ytext.doc.getArray(listName);
    const update = () => setVersions(list.toArray());
    list.observe(update);
    update();
    return () => list.unobserve(update);
  }, [ytext, listName]);

  const save = () => {
    ytext.doc.getArray(listName).push([
      { by: name, time: new Date().toLocaleString(), code: ytext.toString() },
    ]);
  };

  const restore = (index) => {
    const version = versions[index];
    if (!version || !confirm("Replace the current code for everyone?")) return;
    ytext.doc.transact(() => {
      ytext.delete(0, ytext.length);
      ytext.insert(0, version.code);
    });
  };

  return (
    <span style={{ display: "flex", gap: 4 }}>
      <button onClick={save}>Save version</button>
      <select value="" onChange={(e) => restore(Number(e.target.value))}>
        <option value="" disabled>History ({versions.length})</option>
        {versions.map((v, i) => (
          <option key={i} value={i}>{i + 1}. {v.by}, {v.time}</option>
        ))}
      </select>
    </span>
  );
}