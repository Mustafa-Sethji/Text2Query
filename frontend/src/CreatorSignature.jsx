import { useRef } from "react";
import { m, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import "./signature.css";

// Sample the portrait once per load. Each CRT dot has its own size and intensity.
const columns = 62;
const rows = 48;
// Avoid resampling a high-resolution dot pattern into stripes on 1× screens.
const pitch = Math.min(8, Math.max(3, Math.round(window.devicePixelRatio * 3)));

function PortraitScreen() {
  const display = useRef(null);

  function lightScreen({ currentTarget: photo }) {
    const ctx = display.current?.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, columns * pitch, rows * pitch);
    ctx.imageSmoothingQuality = "high";
    // Frame the face and collar within the curved glass.
    ctx.drawImage(photo, 74, 0, 600, 465, 0, 0, columns, rows);
    const { data } = ctx.getImageData(0, 0, columns, rows);
    ctx.fillStyle = "#1c1918";
    ctx.fillRect(0, 0, columns * pitch, rows * pitch);
    for (let i = 0; i < columns * rows; i++) {
      const offset = i * 4;
      const luma =
        0.3 * data[offset] + 0.6 * data[offset + 1] + 0.1 * data[offset + 2];
      const glow = (data[offset + 3] / 255) * Math.min(1, luma / 207);
      const x = (i % columns) * pitch;
      const y = Math.floor(i / columns) * pitch;
      // A little light between dots keeps facial detail at small sizes.
      ctx.fillStyle = `rgb(255 176 109 / ${glow * 0.32})`;
      ctx.fillRect(x, y, pitch, pitch);
      ctx.fillStyle = `rgb(255 ${126 + glow * 111} ${60 + glow * 138} / ${0.1 + glow * 0.9})`;
      ctx.beginPath();
      ctx.arc(
        x + pitch / 2,
        y + pitch / 2,
        pitch * (0.31 + 0.17 * glow),
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
    display.current.dataset.ready = "true";
  }

  return (
    <div className="portrait-screen">
      <canvas ref={display} width={columns * pitch} height={rows * pitch} />
      <img
        className="creator-sticker"
        src="/mustafa.webp"
        alt=""
        loading="lazy"
        decoding="async"
        onLoad={lightScreen}
      />
    </div>
  );
}

export default function CreatorSignature() {
  const still = useReducedMotion();
  return (
    <section className="signature measure" aria-labelledby="creator">
      <m.div
        className="signature-art"
        aria-hidden="true"
        initial={false}
        whileInView={still ? undefined : { y: [8, -2, 0] }}
        viewport={{ once: true, amount: 0.55 }}
        transition={{ duration: 0.62, ease: "easeOut" }}
      >
        <div className="signature-machine">
          <img
            src="/machine.webp"
            alt=""
            loading="lazy"
            decoding="async"
            width="1440"
            height="1124"
          />
          <PortraitScreen />
        </div>
      </m.div>
      <div className="signature-credit">
        <h2 id="creator">
          Designed and developed by <strong>Mustafa Sethjiwala</strong>
        </h2>
        <p>MCA '28 | NIT Tiruchirappalli</p>
        <div className="creator-links">
          <a
            href="https://github.com/Mustafa-Sethji"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub <ArrowUpRight aria-hidden="true" />
          </a>
          <a
            href="https://www.linkedin.com/in/mustafasethji/"
            target="_blank"
            rel="noopener noreferrer"
          >
            LinkedIn <ArrowUpRight aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
