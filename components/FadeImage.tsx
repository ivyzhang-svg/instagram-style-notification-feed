"use client";

// An <img> that fades in once it has loaded, over a quiet paper-colored
// placeholder, so photos and avatars never "pop" in.
import { useState } from "react";

export function FadeImage({
  className = "",
  style,
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  // "cached": the browser already had it, so show it at once. Fading a photo
  // you've already seen in (say, an avatar that moves within a face stack)
  // reads as a flicker. Only a fresh download fades.
  const [state, setState] = useState<"waiting" | "cached" | "loaded">("waiting");
  return (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img
      {...props}
      // Cached images can finish loading before React attaches onLoad.
      ref={(el) => {
        if (state === "waiting" && el?.complete && el.naturalWidth > 0) setState("cached");
      }}
      onLoad={() => setState((s) => (s === "waiting" ? "loaded" : s))}
      style={{
        ...style,
        opacity: state === "waiting" ? 0 : 1,
        transition: state === "loaded" ? "opacity 420ms ease-out" : undefined,
      }}
      className={`bg-backdrop ${className}`}
    />
  );
}
