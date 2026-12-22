import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";

const W = 1600;
const H = 900;
const TOOLS = [
  ["hand", "Hand"], ["move", "Move"], ["resize", "Resize"], ["pen", "Pen"],
  ["eraser", "Eraser"], ["line", "Line"], ["rect", "Rectangle"], ["ellipse", "Ellipse"],
  ["text", "Text"], ["note", "Note"],
];

// distance from a point to a line segment
function segment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// is the point on this stroke at its original position?
function hitRaw(s, x, y, scale) {
  const tol = (10 + (s.get("size") || 3) / 2) / scale;
  const type = s.get("type") || "pen";
  if (type === "pen") {
    const p = s.get("points").toArray();
    if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]) < tol;
    return p.some((a, i) => i > 0 && segment(x, y, p[i - 1][0], p[i - 1][1], a[0], a[1]) < tol);
  }
  if (type === "note") {
    return x > s.get("x") && x < s.get("x") + 200 && y > s.get("y") && y < s.get("y") + 140;
  }
  if (type === "text") {
    const fs = s.get("fontSize");
    const tx = s.get("x"), ty = s.get("y");
    return x > tx - 4 && x < tx + s.get("text").length * fs * 0.6 && y > ty - fs && y < ty + 4;
  }
  const x1 = s.get("x1"), y1 = s.get("y1"), x2 = s.get("x2"), y2 = s.get("y2");
  if (type === "line") return segment(x, y, x1, y1, x2, y2) < tol;
  if (type === "rect" && s.get("fill") &&
      x > Math.min(x1, x2) && x < Math.max(x1, x2) &&
      y > Math.min(y1, y2) && y < Math.max(y1, y2)) return true;
  if (type === "rect") {
    return segment(x, y, x1, y1, x2, y1) < tol || segment(x, y, x2, y1, x2, y2) < tol ||
      segment(x, y, x2, y2, x1, y2) < tol || segment(x, y, x1, y2, x1, y1) < tol;
  }
  const rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2;
  if (!rx || !ry) return false;
  const r = Math.hypot((x - (x1 + x2) / 2) / rx, (y - (y1 + y2) / 2) / ry);
  if (s.get("fill") && r < 1) return true;
  return Math.abs(r - 1) * Math.min(rx, ry) < tol;
}

// moved strokes keep their shape and store an offset (dx, dy)
function hit(s, x, y, scale) {
  return hitRaw(s, x - (s.get("dx") || 0), y - (s.get("dy") || 0), scale);
}

function drawOne(ctx, s) {
  const type = s.get("type") || "pen";
  ctx.strokeStyle = ctx.fillStyle = s.get("color");
  ctx.lineWidth = s.get("size");
  ctx.beginPath();
  if (type === "pen") {
    const p = s.get("points").toArray();
    if (!p.length) return;
    ctx.moveTo(p[0][0], p[0][1]);
    p.forEach((a) => ctx.lineTo(a[0] + 0.01, a[1]));
  } else if (type === "note") {
    const nx = s.get("x"), ny = s.get("y");
    ctx.save();
    ctx.beginPath();
    ctx.rect(nx, ny, 200, 140);
    ctx.clip();
    ctx.fillStyle = s.get("color");
    ctx.fillRect(nx, ny, 200, 140);
    ctx.fillStyle = "#222";
    ctx.font = "18px sans-serif";
    let line = "", row = 0;
    s.get("text").split(" ").forEach((word) => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > 180 && line) {
        ctx.fillText(line, nx + 10, ny + 28 + row * 24);
        row++;
        line = word;
      } else line = test;
    });
    ctx.fillText(line, nx + 10, ny + 28 + row * 24);
    ctx.restore();
    return;
  } else if (type === "text") {
    ctx.font = `${s.get("fontSize")}px sans-serif`;
    ctx.fillText(s.get("text"), s.get("x"), s.get("y"));
    return;
  } else {
    const x1 = s.get("x1"), y1 = s.get("y1"), x2 = s.get("x2"), y2 = s.get("y2");
    if (type === "line") { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    if (type === "rect") ctx.rect(x1, y1, x2 - x1, y2 - y1);
    if (type === "ellipse") {
      ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2 || 0.1,
        Math.abs(y2 - y1) / 2 || 0.1, 0, 0, Math.PI * 2);
    }
  }
  if (s.get("fill") && (type === "rect" || type === "ellipse")) ctx.fill();
  ctx.stroke();
}

export default function Whiteboard({ doc, awareness }) {
  const canvas = useRef(null);
  const active = useRef(null);
  const undo = useRef(null);
  const view = useRef({ x: 0, y: 0, scale: 1 }); // your own view, not shared
  const [, refresh] = useState(0);
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState("#ffffff");
  const [size, setSize] = useState(3);
  const [fill, setFill] = useState(false);
  const [others, setOthers] = useState([]);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const strokes = doc.getArray(page === 1 ? "strokes" : `strokes:${page}`);

  const draw = () => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const v = view.current;
    ctx.setTransform(v.scale, 0, 0, v.scale, v.x, v.y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokes.forEach((s) => {
      ctx.save();
      ctx.translate(s.get("dx") || 0, s.get("dy") || 0);
      drawOne(ctx, s);
      ctx.restore();
    });
  };

  const setView = (next) => {
    view.current = next;
    draw();
    refresh((n) => n + 1);
  };

  // redraw when anyone draws
  useEffect(() => {
    strokes.observeDeep(draw);
    draw();
    return () => strokes.unobserveDeep(draw);
  }, [doc, page]);

  // undo and redo that only affect your own changes
  useEffect(() => {
    const manager = new Y.UndoManager(strokes);
    undo.current = manager;
    return () => manager.destroy();
  }, [doc, page]);

  // shared number of pages
  useEffect(() => {
    const map = doc.getMap("board");
    const update = () => setPageCount(map.get("pages") || 1);
    map.observe(update);
    update();
    return () => map.unobserve(update);
  }, [doc]);

  // zoom with the mouse wheel, around the pointer
  useEffect(() => {
    const c = canvas.current;
    const onWheel = (e) => {
      e.preventDefault();
      const box = c.getBoundingClientRect();
      const cx = ((e.clientX - box.left) / box.width) * W;
      const cy = ((e.clientY - box.top) / box.height) * H;
      const v = view.current;
      const scale = Math.min(5, Math.max(0.2, v.scale * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
      const wx = (cx - v.x) / v.scale;
      const wy = (cy - v.y) / v.scale;
      setView({ x: cx - wx * scale, y: cy - wy * scale, scale });
    };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }, []);

  // show pointers of people on the same page
  useEffect(() => {
    const update = () => {
      const list = [];
      awareness.getStates().forEach((state, id) => {
        const c = state.cursor;
        if (id !== awareness.clientID && c && c.page === page && state.user) {
          list.push({ id, cursor: c.point, ...state.user });
        }
      });
      setOthers(list);
    };
    awareness.on("change", update);
    update();
    return () => {
      awareness.off("change", update);
      awareness.setLocalStateField("cursor", null);
    };
  }, [awareness, page]);

  // position on the canvas picture, and position on the board itself
  const screenPos = (e) => {
    const box = canvas.current.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H];
  };
  const boardPos = (e) => {
    const [cx, cy] = screenPos(e);
    const v = view.current;
    return [(cx - v.x) / v.scale, (cy - v.y) / v.scale];
  };

  // the top-most stroke under a point
  const find = ([x, y]) => {
    for (let i = strokes.length - 1; i >= 0; i--) {
      if (hit(strokes.get(i), x, y, view.current.scale)) return i;
    }
    return -1;
  };

  const erase = (point) => {
    const i = find(point);
    if (i >= 0) strokes.delete(i, 1);
  };

  const start = (e) => {
    undo.current?.stopCapturing();
    const [x, y] = boardPos(e);

    if (tool === "note") {
      const text = prompt("Note text")?.trim();
      if (!text) return;
      const s = new Y.Map();
      s.set("type", "note");
      s.set("color", "#ffe066");
      s.set("size", 1);
      s.set("x", x);
      s.set("y", y);
      s.set("text", text.slice(0, 100));
      strokes.push([s]);
      return;
    }

    if (tool === "text") {
      const text = prompt("Text")?.trim();
      if (!text) return;
      const s = new Y.Map();
      s.set("type", "text");
      s.set("color", color);
      s.set("size", size);
      s.set("fontSize", 14 + size * 3);
      s.set("x", x);
      s.set("y", y);
      s.set("text", text.slice(0, 200));
      strokes.push([s]);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === "hand") {
      active.current = { kind: "pan", last: screenPos(e) };
      return;
    }
    if (tool === "move") {
      const i = find([x, y]);
      if (i >= 0) active.current = { kind: "move", s: strokes.get(i), last: [x, y] };
      return;
    }
    if (tool === "resize") {
      const i = find([x, y]);
      if (i < 0) return;
      const s = strokes.get(i);
      const type = s.get("type");
      const lx = x - (s.get("dx") || 0);
      const ly = y - (s.get("dy") || 0);
      if (type === "text") {
        active.current = { kind: "fontsize", s, startY: y, startSize: s.get("fontSize") };
      } else if (type === "line") {
        const first = Math.hypot(lx - s.get("x1"), ly - s.get("y1")) <
          Math.hypot(lx - s.get("x2"), ly - s.get("y2"));
        active.current = { kind: "resize", s, kx: first ? "x1" : "x2", ky: first ? "y1" : "y2" };
      } else if (type === "rect" || type === "ellipse") {
        // drag the corner nearest to where you clicked
        const kx = Math.abs(lx - s.get("x1")) < Math.abs(lx - s.get("x2")) ? "x1" : "x2";
        const ky = Math.abs(ly - s.get("y1")) < Math.abs(ly - s.get("y2")) ? "y1" : "y2";
        active.current = { kind: "resize", s, kx, ky };
      }
      return;
    }
    if (tool === "eraser") {
      active.current = { kind: "erase" };
      erase([x, y]);
      return;
    }

    const s = new Y.Map();
    s.set("type", tool);
    s.set("color", color);
    s.set("size", size);
    if (tool === "pen") {
      s.set("points", new Y.Array());
      strokes.push([s]);
      const points = s.get("points");
      points.push([[x, y]]);
      active.current = { kind: "pen", points };
    } else {
      s.set("fill", fill);
      s.set("x1", x); s.set("y1", y); s.set("x2", x); s.set("y2", y);
      strokes.push([s]);
      active.current = { kind: "shape", s };
    }
  };

  const move = (e) => {
    const point = boardPos(e);
    awareness.setLocalStateField("cursor", { point, page });
    const a = active.current;
    if (!a) return;
    if (a.kind === "pan") {
      const now = screenPos(e);
      const v = view.current;
      setView({ ...v, x: v.x + now[0] - a.last[0], y: v.y + now[1] - a.last[1] });
      a.last = now;
    }
    if (a.kind === "move") {
      const ox = (a.s.get("dx") || 0) + point[0] - a.last[0];
      const oy = (a.s.get("dy") || 0) + point[1] - a.last[1];
      doc.transact(() => { a.s.set("dx", ox); a.s.set("dy", oy); });
      a.last = point;
    }
    if (a.kind === "resize") {
      doc.transact(() => {
        a.s.set(a.kx, point[0] - (a.s.get("dx") || 0));
        a.s.set(a.ky, point[1] - (a.s.get("dy") || 0));
      });
    }
    if (a.kind === "fontsize") {
      const next = Math.min(150, Math.max(10, a.startSize + (point[1] - a.startY) / 2));
      a.s.set("fontSize", Math.round(next));
    }
    if (a.kind === "pen") a.points.push([point]);
    if (a.kind === "shape") {
      doc.transact(() => { a.s.set("x2", point[0]); a.s.set("y2", point[1]); });
    }
    if (a.kind === "erase") erase(point);
  };

  const stop = () => {
    active.current = null;
    undo.current?.stopCapturing();
  };

  const leave = () => {
    if (!active.current) awareness.setLocalStateField("cursor", null);
  };

  const goToPage = (n) => {
    active.current = null;
    awareness.setLocalStateField("cursor", null);
    setPage(n);
  };

  const zoomBy = (factor) => {
    const v = view.current;
    const scale = Math.min(5, Math.max(0.2, v.scale * factor));
    // zoom around the middle of the screen
    const wx = (W / 2 - v.x) / v.scale;
    const wy = (H / 2 - v.y) / v.scale;
    setView({ x: W / 2 - wx * scale, y: H / 2 - wy * scale, scale });
  };

  const download = () => {
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#1e1e28";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(canvas.current, 0, 0);
    const link = document.createElement("a");
    link.href = out.toDataURL("image/png");
    link.download = `whiteboard-page-${page}.png`;
    link.click();
  };

  const v = view.current;
  const cursor = tool === "hand" ? "grab" : tool === "move" ? "move"
    : tool === "resize" ? "nwse-resize"
    : tool === "text" || tool === "note" ? "text" : "crosshair";

  return (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
      <div className="toolbar" style={{ padding: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select value={page} onChange={(e) => goToPage(Number(e.target.value))}>
          {Array.from({ length: pageCount }, (_, i) => (
            <option key={i} value={i + 1}>Page {i + 1}</option>
          ))}
        </select>
        <button onClick={() => {
          doc.getMap("board").set("pages", pageCount + 1);
          goToPage(pageCount + 1);
        }}>+ Page</button>
        {TOOLS.map(([id, label]) => (
          <button key={id} className={tool === id ? "primary" : ""} onClick={() => setTool(id)}>
            {label}
          </button>
        ))}
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <input type="checkbox" checked={fill} onChange={(e) => setFill(e.target.checked)} />
          Fill
        </label>
        <input type="range" min="1" max="20" value={size}
          onChange={(e) => setSize(Number(e.target.value))} />
        <button onClick={() => undo.current?.undo()}>Undo</button>
        <button onClick={() => undo.current?.redo()}>Redo</button>
        <button onClick={() => confirm("Clear this page for everyone?") &&
          strokes.delete(0, strokes.length)}>
          Clear
        </button>
        <button onClick={() => zoomBy(1 / 1.25)}>−</button>
        <span>{Math.round(v.scale * 100)}%</span>
        <button onClick={() => zoomBy(1.25)}>+</button>
        <button onClick={() => setView({ x: 0, y: 0, scale: 1 })}>Reset view</button>
        <button onClick={download}>Download image</button>
      </div>
      <div style={{ flex: 1, overflow: "auto" }}>
        <div style={{ position: "relative", overflow: "hidden" }}>
          <canvas ref={canvas} width={W} height={H}
            style={{ width: "100%", display: "block", background: "#1e1e28",
              touchAction: "none", cursor }}
            onPointerDown={start} onPointerMove={move}
            onPointerUp={stop} onPointerCancel={stop} onPointerLeave={leave} />
          {others.map((o) => (
            <div key={o.id} style={{
              position: "absolute", pointerEvents: "none",
              left: `${((o.cursor[0] * v.scale + v.x) / W) * 100}%`,
              top: `${((o.cursor[1] * v.scale + v.y) / H) * 100}%`,
            }}>
              <div style={{ width: 10, height: 10, borderRadius: "50%", background: o.color }} />
              <span style={{ background: o.color, color: "white", fontSize: 11,
                padding: "0 4px", borderRadius: 3, whiteSpace: "nowrap" }}>
                {o.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}