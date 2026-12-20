"use client";

import { useEffect, useState } from "react";

export function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState("Copy URL");
  useEffect(() => {
    if (label === "Copy URL") return;
    const timer = setTimeout(() => setLabel("Copy URL"), 2500);
    return () => clearTimeout(timer);
  }, [label]);
  return (
    <button type="button" aria-live="polite" onClick={() => navigator.clipboard.writeText(text).then(() => setLabel("Copied"), () => setLabel("Select the URL to copy it"))}>
      {label}
    </button>
  );
}
