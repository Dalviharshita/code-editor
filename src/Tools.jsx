import { useState } from "react";

export default function Tools({ ytext, file }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([ytext.toString()], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <span style={{ display: "flex", gap: 4 }}>
      <button onClick={copy}>{copied ? "Copied!" : "Copy invite link"}</button>
      <button onClick={download}>Download</button>
    </span>
  );
}