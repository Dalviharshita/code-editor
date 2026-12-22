import { useEffect, useRef, useState } from "react";

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/pyodide.mjs";
const WANDBOX = "https://wandbox.org/api";

const JS_WORKER = `
  console.log = console.error = (...args) => postMessage({ text: args.join(" ") });
  onmessage = async (e) => {
    postMessage({ started: true });
    try {
      const AsyncFunction = (async () => {}).constructor;
      await new AsyncFunction(e.data.code)();
    } catch (err) {
      postMessage({ text: String(err) });
    }
    postMessage({ done: true });
  };
`;

const PY_WORKER = `
  import { loadPyodide } from "${PYODIDE}";
  const print = (text) => postMessage({ text });
  const ready = loadPyodide({ stdout: print, stderr: print });
  onmessage = async (e) => {
    try {
      const py = await ready;
      const lines = e.data.input ? e.data.input.split("\\n") : [];
      py.setStdin({ stdin: () => lines.shift() });
      postMessage({ started: true });
      await py.runPythonAsync(e.data.code);
    } catch (err) {
      print(String(err));
    }
    postMessage({ done: true });
  };
`;

async function runOnline(language, code, stdin, signal) {
  const wanted = language === "java" ? "Java" : "C++";
  const list = await (await fetch(`${WANDBOX}/list.json`, { signal })).json();
  const matches = list.filter((c) => c.language === wanted);
  const compiler = matches.find((c) => !c.name.includes("head")) || matches[0];
  const response = await fetch(`${WANDBOX}/compile.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Wandbox saves Java as prog.java, so the class can't be public
    body: JSON.stringify({
      compiler: compiler.name,
      code: language === "java" ? code.replace(/public\s+class/g, "class") : code,
      stdin,
    }),
    signal,
  });
  const r = await response.json();
  return [r.compiler_error, r.program_output, r.program_error].filter(Boolean).join("\n");
}

export default function Runner({ ytext, language, name }) {
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [input, setInput] = useState("");
  const finish = useRef(() => {});
  const doc = ytext.doc;

  useEffect(() => {
    const map = doc.getMap("run");
    const update = () => setResult(map.get("last") || null);
    map.observe(update);
    update();
    return () => map.unobserve(update);
  }, [doc]);

  // stop any running code when leaving the room
  useEffect(() => () => finish.current(), []);

  const run = () => {
    let text = "";
    let done = false;
    let timer;
    let worker;
    const controller = new AbortController();
    setResult({ by: name, text });
    setRunning(true);

    const print = (line) => {
      text = (text + line + "\n").slice(-5000);
      setResult({ by: name, text });
    };

    finish.current = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      worker?.terminate();
      controller.abort();
      setRunning(false);
      if (!doc.isDestroyed) doc.getMap("run").set("last", { by: name, text });
    };

    const code = ytext.toString();

    if (language === "java" || language === "cpp") {
      timer = setTimeout(() => {
        print("Stopped: no reply from the compiler");
        finish.current();
      }, 30000);
      runOnline(language, code, input, controller.signal)
        .then((output) => { if (!done) { print(output); finish.current(); } })
        .catch(() => {
          if (!done) { print("Could not reach the online compiler."); finish.current(); }
        });
      return;
    }

    const source = language === "python" ? PY_WORKER : JS_WORKER;
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    worker = new Worker(url, { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data.started) {
        timer = setTimeout(() => {
          print("Stopped: time limit reached");
          finish.current();
        }, 5000);
      } else if (data.done) finish.current();
      else print(data.text);
    };
    worker.onerror = () => {
      print("Could not start. Check your internet connection.");
      finish.current();
    };
    worker.postMessage({ code, input });
  };

  // Ctrl + Enter runs the code
  const latest = useRef({});
  latest.current = { run, running };
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        if (!latest.current.running) latest.current.run();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  return (
    <div style={{ height: 160, display: "flex", gap: 8, padding: 8, textAlign: "left" }}>
      <div style={{ flex: 1, overflow: "auto" }}>
        <button onClick={run} disabled={running}>▶ Run</button>
        <button onClick={() => finish.current()} disabled={!running}>■ Stop</button>
        {running && <span> Running...</span>}
        {result && <span> Run by {result.by}</span>}
        <pre>{result?.text}</pre>
      </div>
      {language !== "javascript" && (
        <textarea value={input} onChange={(e) => setInput(e.target.value)}
          placeholder="Input for your program, one value per line"
          style={{ width: 260, resize: "none" }} />
      )}
    </div>
  );
}