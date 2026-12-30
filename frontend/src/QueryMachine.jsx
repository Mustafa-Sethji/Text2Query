import { useEffect, useRef } from "react";
import { useMedia } from "./shared";

export default function QueryMachine() {
  const canvas = useRef(null);
  const still = useMedia("(prefers-reduced-motion: reduce)");
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    let cancelled = false,
      dispose;
    function fallback() {
      delete target.dataset.ready;
    }
    target.addEventListener("webglcontextlost", fallback);
    import("./machine")
      .then(({ mountMachine }) => {
        if (!cancelled) dispose = mountMachine(target);
      })
      .catch(fallback);
    return () => {
      cancelled = true;
      target.removeEventListener("webglcontextlost", fallback);
      dispose?.();
    };
  }, [still]);
  return (
    <div className="machine" aria-hidden="true">
      <img
        src="/machine.webp"
        alt=""
        width="1440"
        height="1124"
        fetchPriority="high"
      />
      {!still && <canvas ref={canvas} />}
    </div>
  );
}
