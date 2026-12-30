import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// The poster is rendered from this same orthographic view.
export function mountMachine(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-3.65, 3.65, 2.85, -2.85, 0.1, 40);
  camera.position.set(5.4, 4.1, 10);
  camera.lookAt(0, 0, 0);
  const studio = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = studio.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.56;
  studio.dispose();
  room.dispose();
  const key = new T.DirectionalLight(0xfff3e5, 2.05);
  key.position.set(-3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    top: 3.4,
    left: -3.4,
    right: 3.4,
    bottom: -3.4,
    near: 1,
    far: 15,
  });
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 3;
  const rim = new T.DirectionalLight(0xffe7cb, 2.1);
  rim.position.set(2, 4, -4);
  scene.add(key, rim);
  const rig = new T.Group();
  scene.add(rig);
  const body = new T.Group();
  rig.add(body);
  body.position.set(0.15, 0.21, -0.38);
  function paint(color, roughness = 0.4, metalness = 0) {
    return new T.MeshStandardMaterial({ color, roughness, metalness });
  }
  const orange = paint(0xff570e, 0.33);
  const lip = paint(0xdb4006);
  const seam = paint(0x8e2804);
  const charcoal = paint(0x242323);
  const black = paint(0x10100f);
  const bone = paint(0xdcd5c8);
  const putty = paint(0xb6ae9f);
  const silver = paint(0xcac7bc, 0.27, 0.7);
  function mesh(parent, geometry, material, x, y, z) {
    const part = new T.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }
  function box(parent, mat, w, h, d, x, y, z, r = 0.04) {
    return mesh(parent, new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y, z);
  }
  // A broad corner profile and a much smaller bevel, like a moulded enclosure.
  function panel(parent, mat, w, h, d, x, y, z, r, b) {
    const a = w / 2 - b,
      c = h / 2 - b;
    const path = new T.Shape();
    path.moveTo(-a + r, -c);
    path.absarc(a - r, -c + r, r, -Math.PI / 2, 0);
    path.absarc(a - r, c - r, r, 0, Math.PI / 2);
    path.absarc(-a + r, c - r, r, Math.PI / 2, Math.PI);
    path.absarc(-a + r, -c + r, r, Math.PI, 1.5 * Math.PI);
    path.closePath();
    return mesh(
      parent,
      new T.ExtrudeGeometry(path, {
        depth: d - 2 * b,
        bevelThickness: b,
        bevelSize: b,
        bevelSegments: 13,
        curveSegments: 18,
      }),
      mat,
      x,
      y,
      z - d / 2 + b,
    );
  }
  function dial(mat, r, d, x, y, z) {
    const part = mesh(body, new T.CylinderGeometry(r, r, d, 48), mat, x, y, z);
    part.rotation.x = Math.PI / 2;
    return part;
  }
  function print(parent, w, h, x, y, z, draw) {
    const paper = document.createElement("canvas");
    paper.width = 512;
    paper.height = Math.round((512 * h) / w);
    draw(paper.getContext("2d"), paper.width, paper.height);
    const map = new T.CanvasTexture(paper);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const decal = mesh(
      parent,
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
      x,
      y,
      z,
    );
    decal.castShadow = decal.receiveShadow = false;
    return decal;
  }

  // Orange CRT, seam, vent slots and stepped graphite bezel.
  panel(body, orange, 3.36, 2.98, 1.53, 0, 0, -0.34, 0.24, 0.14);
  panel(body, seam, 3.31, 2.93, 0.15, 0, 0, 0.41, 0.28, 0.04);
  panel(body, orange, 3.38, 3, 0.7, 0, 0, 0.805, 0.24, 0.135);
  panel(body, lip, 3.045, 2.33, 0.12, 0, 0.175, 1.14, 0.255, 0.045);
  panel(body, charcoal, 2.985, 2.28, 0.14, 0, 0.175, 1.18, 0.235, 0.06);
  panel(body, black, 2.81, 2.105, 0.08, 0, 0.175, 1.235, 0.225, 0.035);
  const glass = paint(0x151716, 0.16, 0.27);
  panel(body, glass, 2.718, 2.01, 0.13, 0, 0.175, 1.265, 0.21, 0.06);
  print(body, 2.62, 1.88, 0, 0.175, 1.331, (ctx, w, h) => {
    const glint = ctx.createLinearGradient(0, 0, w * 0.48, h);
    glint.addColorStop(0, "#fffcf029");
    glint.addColorStop(0.51, "#fffcf005");
    glint.addColorStop(0.52, "#fffcf000");
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 45);
    ctx.clip();
    ctx.fillStyle = glint;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#0003";
    for (let i = 0; i < h; i += 4) ctx.fillRect(0, i, w, 1);
  });
  const glow = (ctx) => {
    ctx.fillStyle = ctx.shadowColor = "#fff1ca";
    ctx.shadowBlur = 17;
  };
  const eyes = print(body, 1.22, 0.52, 0, 0.44, 1.335, (ctx, w, h) => {
    glow(ctx);
    for (const x of [62, 358]) ctx.fillRect(x, 23, 92, h - 46);
  });
  print(body, 1.5, 0.57, 0, -0.22, 1.335, (ctx) => {
    glow(ctx);
    for (const [x, y, w] of [
      [32, 20, 64],
      [96, 76, 64],
      [160, 132, 192],
      [352, 76, 64],
      [416, 20, 64],
    ])
      ctx.fillRect(x, y, w, 56);
  });
  for (let i = 0; i < 10; i++) {
    const z = -0.83 + i * 0.109;
    box(body, seam, 0.025, 0.78, 0.056, 1.676, 0.71, z, 0.012);
    box(body, black, 0.021, 0.741, 0.036, 1.68, 0.72, z + 0.008, 0.01);
  }
  for (let i = 0; i < 6; i++)
    box(body, seam, 0.026, 0.34, 0.048, 1.675, -1.04, -0.85 + i * 0.11, 0.01);
  // Physical controls and disk slot.
  dial(seam, 0.17, 0.025, -1.23, -1.157, 1.165);
  dial(charcoal, 0.144, 0.105, -1.23, -1.157, 1.218);
  dial(silver, 0.122, 0.015, -1.23, -1.157, 1.277);
  box(body, black, 0.019, 0.082, 0.007, -1.23, -1.1, 1.286);
  dial(black, 0.058, 0.018, -0.88, -1.15, 1.16);
  dial(
    new T.MeshBasicMaterial({ color: 0xeaffae }),
    0.037,
    0.016,
    -0.88,
    -1.15,
    1.178,
  );
  box(body, seam, 1.22, 0.14, 0.036, 0.78, -1.155, 1.153);
  box(body, black, 1.15, 0.086, 0.04, 0.78, -1.145, 1.159);
  box(body, bone, 0.23, 0.1, 0.065, 1.25, -1.156, 1.194, 0.022);
  box(body, charcoal, 2.96, 0.17, 1.8, 0, -1.52, 0, 0.08);
  panel(body, bone, 3.17, 0.31, 2.11, 0, -1.71, 0, 0.06, 0.075);
  for (let i = 0; i < 11; i++)
    box(
      body,
      charcoal,
      0.056,
      0.125,
      0.025,
      -1.24 + i * 0.097,
      -1.71,
      1.05,
      0.012,
    );

  const board = new T.Group();
  body.add(board);
  board.position.set(-0.06, -1.73, 2);
  board.rotation.x = 0.115;
  box(board, putty, 3.36, 0.175, 1.21, 0, -0.05, 0, 0.08);
  box(board, bone, 3.4, 0.19, 1.245, 0, 0.036, 0, 0.084);
  box(board, charcoal, 3.13, 0.052, 1.015, 0, 0.121, 0);
  const cap = new RoundedBoxGeometry(0.202, 0.143, 0.202, 2, 0.03);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 13; i++) {
      if (row === 3 && i > 2 && i < 10) continue;
      const mat =
        (i === 0 && row === 0) || (i === 12 && row === 2)
          ? orange
          : i === 0 || i === 12 || row === 3
            ? putty
            : bone;
      mesh(board, cap, mat, (i - 6) * 0.233, 0.205, (row - 1.5) * 0.24);
    }
  }
  box(board, orange, 1.6, 0.143, 0.202, 0, 0.205, 0.36, 0.03);
  const lead = new T.CatmullRomCurve3(
    [
      [1.6, -1.77, -0.4],
      [2.27, -1.72, -0.36],
      [2.56, -1.81, 0.14],
      [2.35, -1.85, 0.55],
      [2.02, -1.79, 0.22],
      [2.5, -1.68, 0.03],
      [2.92, -1.78, 0.67],
      [2.62, -1.83, 1.58],
      [1.58, -1.79, 1.84],
    ].map((p) => new T.Vector3(...p)),
  );
  mesh(
    body,
    new T.TubeGeometry(lead, 100, 0.045, 10, false),
    charcoal,
    0,
    0,
    0,
  );

  // Floating keycaps share the keyboard's material and bevels.
  function keycap(text, mat, ink, width, x, y, z, angle) {
    const group = new T.Group();
    rig.add(group);
    group.position.set(x, y, z);
    group.rotation.set(-0.2, 0.32, angle);
    box(group, mat, width, 0.77, 0.39, 0, 0, 0, 0.11);
    box(group, mat, width - 0.07, 0.7, 0.21, 0, 0, 0.146, 0.09);
    print(group, width - 0.12, 0.52, 0, 0, 0.254, (ctx, w, h) => {
      ctx.fillStyle = ink;
      ctx.font = "bold " + Math.round(h * 0.7) + "px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, h * 0.54);
    });
    return group;
  }
  const braces = keycap("{ }", bone, "#262523", 0.98, -2.72, 0.82, 0.42, 0.23);
  const sql = keycap("SQL", charcoal, "#fff5df", 1.12, 2.68, 2.23, -0.9, -0.24);
  function contact(parent, w, d, x, y, z, strength) {
    const shape = print(parent, w, d, x, y, z, (ctx, width, height) => {
      ctx.scale(width, height);
      const grad = ctx.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, 0.5);
      grad.addColorStop(0, "#281204");
      grad.addColorStop(0.48, "#281204aa");
      grad.addColorStop(1, "#28120400");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1, 1);
    });
    shape.material.opacity = strength;
    shape.rotation.x = -Math.PI / 2;
  }
  contact(body, 6.25, 4.5, 0.2, -1.9, 0, 0.41);
  contact(body, 5, 2.05, 0, -1.902, 2.03, 0.48);
  contact(body, 4.9, 3.3, 0, -1.89, 0, 0.39);
  contact(body, 2.6, 1.45, 2.03, -1.91, 0.9, 0.22);
  let frame,
    x = 0,
    y = 0,
    goalX = 0,
    goalY = 0;
  const start = performance.now();
  function render(now) {
    const t = Math.min(1, Math.max(0, (now - start) / 1300));
    x += (goalX - x) * 0.1;
    y += (goalY - y) * 0.1;
    rig.rotation.y = x * 0.135 + 0.26 * (1 - t) ** 4;
    eyes.position.set(x * 0.14, 0.44 - y * 0.08, 1.335);
    eyes.scale.y = 1 - 0.9 * Math.exp(-(((t - 0.68) / 0.05) ** 2));
    braces.position.y = 0.82 - y * 0.22 + 0.4 * (1 - t) ** 3;
    sql.position.y = 2.23 + y * 0.11 - 0.7 * (1 - t) ** 3;
    sql.rotation.z = -0.24 + x * 0.135;
    braces.rotation.z = 0.23 - x * 0.15;
    renderer.render(scene, camera);
    if (!gl.isContextLost()) canvas.dataset.ready = "true";
    frame =
      t < 1 || Math.abs(x - goalX) + Math.abs(y - goalY) > 0.002
        ? requestAnimationFrame(render)
        : 0;
  }
  function aim(e) {
    goalX =
      e.type === "pointerleave" ? 0 : (e.clientX / window.innerWidth) * 2 - 1;
    goalY =
      e.type === "pointerleave" ? 0 : (e.clientY / window.innerHeight) * 2 - 1;
    if (!frame) frame = requestAnimationFrame(render);
  }
  const size = new ResizeObserver(() => {
    const width = Math.min(
      1440,
      Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio)),
    );
    if (!width) return;
    renderer.setSize(width, Math.round((width * 5.7) / 7.3), false);
    if (!frame) frame = requestAnimationFrame(render);
  });
  size.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) window.addEventListener("pointermove", aim);
    else window.removeEventListener("pointermove", aim);
  });
  visibility.observe(canvas);
  document.documentElement.addEventListener("pointerleave", aim);
  return () => {
    cancelAnimationFrame(frame);
    visibility.disconnect();
    size.disconnect();
    window.removeEventListener("pointermove", aim);
    document.documentElement.removeEventListener("pointerleave", aim);
    scene.traverse((item) => {
      item.geometry?.dispose();
      item.material?.map?.dispose();
      item.material?.dispose();
    });
    environment.dispose();
    key.shadow.dispose();
    renderer.dispose();
  };
}
