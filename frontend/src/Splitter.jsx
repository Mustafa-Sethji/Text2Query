import { useRef } from "react";

// The enclosing grid owns the size. Pointer and keyboard users share the limits.
export default function Splitter({
  vertical = false,
  label,
  value,
  onChange,
  min,
  max,
  initial,
}) {
  const drag = useRef(null);
  const axis = vertical ? "clientX" : "clientY";
  const clamp = (n) => Math.min(max, Math.max(min, Math.round(n)));
  return (
    <div
      className="splitter"
      role="separator"
      aria-label={label}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      tabIndex={0}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={value + "%"}
      title="Drag to resize or double-click to reset"
      onDoubleClick={() => onChange(initial)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        drag.current = {
          position: e[axis],
          value,
          length: vertical
            ? el.parentElement.clientWidth
            : el.parentElement.clientHeight,
        };
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (start && e.currentTarget.hasPointerCapture(e.pointerId))
          onChange(
            clamp(
              start.value + (100 * (e[axis] - start.position)) / start.length,
            ),
          );
      }}
      onKeyDown={(e) => {
        const [less, more] = vertical
          ? ["ArrowLeft", "ArrowRight"]
          : ["ArrowUp", "ArrowDown"];
        const next = {
          [less]: value - 3,
          [more]: value + 3,
          Home: min,
          End: max,
          Enter: initial,
        }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        onChange(clamp(next));
      }}
    />
  );
}
