"use client";

import { useEffect, useRef } from "react";

/**
 * Figma Glass → shader uniforms.
 * Figma samples the real backdrop with thickness normals; we do the same idea:
 * capture the live green grid, then refract / disperse / frost / light it.
 */
const FIGMA = {
  lightDeg: -38,
  light: 0.8,
  refraction: 80,
  depth: 28,
  dispersion: 90,
  frost: 8,
  splay: 16,
  fillOpacity: 0.2,
} as const;

const LIME = [194 / 255, 232 / 255, 18 / 255] as const;
const DARK = [33 / 255, 78 / 255, 52 / 255] as const;

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;

uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uFrost;
uniform float uRefraction;
uniform float uDepth;
uniform float uDispersion;
uniform float uSplay;
uniform float uLightAngle;
uniform float uLight;
uniform float uFillOpacity;
uniform float uRadius;
uniform float uCell;
uniform float uGap;
uniform float uOverlayY;
uniform vec3 uLime;
uniform vec3 uDark;

in vec2 vUv;
out vec4 outColor;

float roundedBoxSDF(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec2 roundedBoxNormal(vec2 p, vec2 b, float r) {
  float e = 0.75;
  float dx = roundedBoxSDF(p + vec2(e, 0.0), b, r) - roundedBoxSDF(p - vec2(e, 0.0), b, r);
  float dy = roundedBoxSDF(p + vec2(0.0, e), b, r) - roundedBoxSDF(p - vec2(0.0, e), b, r);
  return normalize(vec2(dx, dy) + 1e-5);
}

vec4 sampleScene4(vec2 uv) {
  return texture(uScene, clamp(uv, 0.001, 0.999));
}

vec3 sampleScene(vec2 uv, vec3 fallback) {
  vec4 s = sampleScene4(uv);
  // Gaps were cleared to transparent black — never treat that as backdrop.
  return mix(fallback, s.rgb, s.a);
}

// Separable-ish frost: weighted taps along refraction axis + cross
vec3 frostSample(vec2 uv, vec2 axis, float radiusPx, vec3 fallback) {
  vec2 t = axis / uRes * radiusPx;
  vec2 o = vec2(-axis.y, axis.x) / uRes * radiusPx * 0.55;
  vec3 c = sampleScene(uv, fallback) * 0.18;
  c += sampleScene(uv + t * 0.35, fallback) * 0.12;
  c += sampleScene(uv - t * 0.35, fallback) * 0.12;
  c += sampleScene(uv + t * 0.7, fallback) * 0.1;
  c += sampleScene(uv - t * 0.7, fallback) * 0.1;
  c += sampleScene(uv + t, fallback) * 0.08;
  c += sampleScene(uv - t, fallback) * 0.08;
  c += sampleScene(uv + o * 0.5, fallback) * 0.08;
  c += sampleScene(uv - o * 0.5, fallback) * 0.08;
  c += sampleScene(uv + o, fallback) * 0.06;
  c += sampleScene(uv - o, fallback) * 0.06;
  return c;
}

void main() {
  // CSS / canvas top-left space
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  vec2 sceneUv = vec2(vUv.x, 1.0 - vUv.y);

  float stride = uCell + uGap;
  float gridW = 3.0 * uCell + 2.0 * uGap;
  float gridH = 8.0 * uCell + 7.0 * uGap;
  float overlayW = 2.0 * uCell + uGap;
  float overlayH = 7.0 * uCell + 6.0 * uGap;
  float ox = (gridW - overlayW) * 0.5;
  float oy = (gridH - overlayH) * 0.5 + uOverlayY;

  if (px.x < ox || px.x > ox + overlayW || px.y < oy || px.y > oy + overlayH) {
    discard;
  }

  float localX = px.x - ox;
  float localY = px.y - oy;
  float colF = floor(localX / stride);
  float rowF = floor(localY / stride);
  int col = int(colF);
  int row = int(rowF);
  if (col < 0 || col > 1 || row < 0 || row > 6) discard;
  if (localX - colF * stride > uCell || localY - rowF * stride > uCell) discard;

  float cellX = ox + colF * stride;
  float cellY = oy + rowF * stride;
  vec2 center = vec2(cellX + uCell * 0.5, cellY + uCell * 0.5);
  vec2 halfSize = vec2(uCell * 0.5 - 0.5);
  vec2 lp = px - center;
  float sd = roundedBoxSDF(lp, halfSize, uRadius);
  if (sd > 0.5) discard;

  // Thickness normal (Figma depth): stronger near edges
  vec2 n2 = roundedBoxNormal(lp, halfSize, uRadius);
  float thickness = mix(0.15, 1.0, uDepth / 100.0);
  float edge = smoothstep(uCell * 0.42, 0.0, -sd);
  vec3 N = normalize(vec3(n2 * edge * thickness, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);

  // IOR from refraction (80 → ~1.15–1.55 range)
  float ior = mix(1.08, 1.62, clamp(uRefraction / 100.0, 0.0, 1.0));
  // Splay fans the refracted ray
  float splay = mix(0.35, 1.35, clamp(uSplay / 100.0, 0.0, 1.0));

  vec3 Rr = refract(-V, N, 1.0 / ior);
  vec3 Rg = refract(-V, N, 1.0 / (ior * mix(1.0, 1.06, uDispersion / 100.0)));
  vec3 Rb = refract(-V, N, 1.0 / (ior * mix(1.0, 1.12, uDispersion / 100.0)));
  if (Rr.z == 0.0) Rr = -V;
  if (Rg.z == 0.0) Rg = -V;
  if (Rb.z == 0.0) Rb = -V;

  // Project refraction onto UV (backdrop parallax)
  float bend = 0.085 * splay * (uRefraction / 100.0);
  vec2 dR = (Rr.xy / max(0.2, abs(Rr.z))) * bend;
  vec2 dG = (Rg.xy / max(0.2, abs(Rg.z))) * bend;
  vec2 dB = (Rb.xy / max(0.2, abs(Rb.z))) * bend;

  // Fill gradient L→R @ 20% — also used when backdrop samples hit gaps
  float gx = clamp((px.x - cellX) / uCell, 0.0, 1.0);
  vec3 fill = mix(uDark, uLime, gx);

  float frostPx = uFrost * mix(0.65, 1.35, edge);
  vec2 axis = normalize(n2 + vec2(0.0001));
  vec3 scene;
  scene.r = frostSample(sceneUv + dR, axis, frostPx, fill).r;
  scene.g = frostSample(sceneUv + dG, axis, frostPx, fill).g;
  scene.b = frostSample(sceneUv + dB, axis, frostPx, fill).b;

  vec3 color = mix(scene, fill, uFillOpacity);

  // Specular (Figma light angle + intensity)
  vec3 L = normalize(vec3(cos(uLightAngle), sin(uLightAngle), 0.72));
  vec3 H = normalize(L + V);
  float spec = pow(max(0.0, dot(N, H)), mix(24.0, 72.0, uDepth / 100.0));
  float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.2);
  color += vec3(spec * uLight * 0.9);
  color += vec3(fresnel * uLight * 0.22);

  // Bright rim opposite the light for glass edge catch
  float rim = pow(fresnel, 1.2) * (0.35 + 0.65 * max(0.0, -dot(n2, L.xy)));
  color += vec3(rim * uLight * 0.35);

  float alpha = 1.0 - smoothstep(-0.6, 0.6, sd);
  outColor = vec4(color, alpha);
}`;

function createShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || "compile";
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function paintCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  deg: number,
  radius: number,
) {
  const rad = ((90 - deg) * Math.PI) / 180;
  const cx = x + size / 2;
  const cy = y + size / 2;
  const dx = Math.cos(rad) * size;
  const dy = -Math.sin(rad) * size;
  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  grad.addColorStop(0, "#c2e812");
  grad.addColorStop(1, "#214e34");
  ctx.fillStyle = grad;
  const r = Math.min(radius, size / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + size, y, x + size, y + size, r);
  ctx.arcTo(x + size, y + size, x, y + size, r);
  ctx.arcTo(x, y + size, x, y, r);
  ctx.arcTo(x, y, x + size, y, r);
  ctx.closePath();
  ctx.fill();
}

/** Capture the live green grid into a canvas (backdrop for refraction). */
function captureBaseGrid(
  base: HTMLElement,
  stack: HTMLElement,
  dpr: number,
): HTMLCanvasElement | null {
  const stackRect = stack.getBoundingClientRect();
  const w = Math.max(1, Math.round(stackRect.width));
  const h = Math.max(1, Math.round(stackRect.height));
  if (w < 8 || h < 8) return null;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Never leave transparent black in the gaps — that reads as black glass.
  const pageBg =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--color-bg")
      .trim() || "#ffffff";
  ctx.fillStyle = pageBg;
  ctx.fillRect(0, 0, w, h);

  const cells = base.querySelectorAll<HTMLElement>("[data-side-cell]");
  if (cells.length === 0) return null;

  for (const cell of cells) {
    const r = cell.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const x = r.left - stackRect.left;
    const y = r.top - stackRect.top;
    const deg = Number(cell.dataset.tone ?? 180);
    // Expand slightly so refraction doesn't fall into seam gaps.
    const pad = 1;
    paintCell(
      ctx,
      x - pad,
      y - pad,
      Math.max(r.width, r.height) + pad * 2,
      deg,
      4,
    );
  }
  return canvas;
}

export function GlassOverlay({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stack = canvas.parentElement;
    const base = stack?.querySelector<HTMLElement>("[data-side-grid-base]");
    if (!stack || !base) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
    });
    if (!gl) return;

    let disposed = false;
    let raf = 0;

    let vs: WebGLShader;
    let fs: WebGLShader;
    let program: WebGLProgram;
    try {
      vs = createShader(gl, gl.VERTEX_SHADER, VERT);
      fs = createShader(gl, gl.FRAGMENT_SHADER, FRAG);
      const prog = gl.createProgram();
      if (!prog) return;
      program = prog;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    } catch {
      return;
    }

    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const loc = {
      scene: gl.getUniformLocation(program, "uScene"),
      res: gl.getUniformLocation(program, "uRes"),
      frost: gl.getUniformLocation(program, "uFrost"),
      refraction: gl.getUniformLocation(program, "uRefraction"),
      depth: gl.getUniformLocation(program, "uDepth"),
      dispersion: gl.getUniformLocation(program, "uDispersion"),
      splay: gl.getUniformLocation(program, "uSplay"),
      lightAngle: gl.getUniformLocation(program, "uLightAngle"),
      light: gl.getUniformLocation(program, "uLight"),
      fillOpacity: gl.getUniformLocation(program, "uFillOpacity"),
      radius: gl.getUniformLocation(program, "uRadius"),
      cell: gl.getUniformLocation(program, "uCell"),
      gap: gl.getUniformLocation(program, "uGap"),
      overlayY: gl.getUniformLocation(program, "uOverlayY"),
      lime: gl.getUniformLocation(program, "uLime"),
      dark: gl.getUniformLocation(program, "uDark"),
    };

    const render = () => {
      if (disposed) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = stack.getBoundingClientRect();
      const cssW = rect.width;
      const cssH = rect.height;
      const tw = Math.max(1, Math.round(cssW * dpr));
      const th = Math.max(1, Math.round(cssH * dpr));

      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }

      const rem =
        Number.parseFloat(getComputedStyle(document.documentElement).fontSize) ||
        16;
      const cell = 4.5 * rem;
      const gap = 0.5 * rem;

      // Temporarily hide glass so we only encode the green backdrop
      canvas.style.visibility = "hidden";
      const scene = captureBaseGrid(base, stack, dpr);
      canvas.style.visibility = "visible";
      if (!scene) return;

      gl.viewport(0, 0, tw, th);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        scene,
      );

      gl.uniform1i(loc.scene, 0);
      gl.uniform2f(loc.res, tw, th);
      gl.uniform1f(loc.frost, FIGMA.frost * dpr);
      gl.uniform1f(loc.refraction, FIGMA.refraction);
      gl.uniform1f(loc.depth, FIGMA.depth);
      gl.uniform1f(loc.dispersion, FIGMA.dispersion);
      gl.uniform1f(loc.splay, FIGMA.splay);
      gl.uniform1f(loc.lightAngle, (FIGMA.lightDeg * Math.PI) / 180);
      gl.uniform1f(loc.light, FIGMA.light);
      gl.uniform1f(loc.fillOpacity, FIGMA.fillOpacity);
      gl.uniform1f(loc.radius, 4 * dpr);
      gl.uniform1f(loc.cell, cell * dpr);
      gl.uniform1f(loc.gap, gap * dpr);
      gl.uniform1f(loc.overlayY, (-cell / 4) * dpr);
      gl.uniform3f(loc.lime, LIME[0], LIME[1], LIME[2]);
      gl.uniform3f(loc.dark, DARK[0], DARK[1], DARK[2]);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(render);
    };

    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(stack);
    window.addEventListener("resize", schedule);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
      gl.deleteTexture(texture);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden />;
}
