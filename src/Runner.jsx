import { useState } from "react";

export default function Runner({ ytext, language }) {
  const [output, setOutput] = useState("");

  const run = () => {
    setOutput("");
    // runs in a separate thread, so an endless loop won't freeze the page
    const source = `
      console.log = console.error = (...args) => postMessage(args.join(" "));
      onmessage = async (e) => {
        try {
          const AsyncFunction = (async () => {}).constructor;
          await new AsyncFunction(e.data)();
        } catch (err) {
          postMessage(String(err));
        }
      };
    `;
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = (e) => setOutput((old) => old + e.data + "\n");
    worker.postMessage(ytext.toString());

    // stop after 3 seconds
    setTimeout(() => {
      worker.terminate();
      URL.revokeObjectURL(url);
    }, 3000);
  };

  return (
    <div style={{ height: 160, overflow: "auto", padding: 8, textAlign: "left" }}>
      <button onClick={run} disabled={language !== "javascript"}>▶ Run</button>
      <pre>{output}</pre>
    </div>
  );
}