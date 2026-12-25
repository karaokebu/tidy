const VERTEX_SHADER = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `
precision highp float;
uniform vec2 resolution;
uniform float time;
uniform vec3 ground;
uniform vec3 colorA;
uniform vec3 colorB;
uniform vec3 colorC;
uniform vec3 colorD;

vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 p) {
  return 0.8 * snoise(p) + 0.2 * snoise(p * 2.03 + 11.7);
}

void main() {
  vec2 p = gl_FragCoord.xy / max(resolution.x, resolution.y) * 0.8;
  float t = time * 0.04;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3 - t)));
  vec2 r = vec2(
    fbm(p + 1.1 * q + vec2(1.7, 9.2) + 0.6 * t),
    fbm(p + 1.1 * q + vec2(8.3, 2.8) - 0.5 * t)
  );
  vec2 w = p + 0.9 * r;
  float n1 = fbm(w * 0.9) * 0.5 + 0.5;
  float n2 = fbm(w * 0.8 + vec2(21.3, 4.1)) * 0.5 + 0.5;
  float n3 = fbm(w * 1.1 + vec2(3.7, 33.9)) * 0.5 + 0.5;
  vec3 color = mix(colorA, colorB, smoothstep(0.25, 0.75, n1));
  color = mix(color, colorD, smoothstep(0.5, 0.82, n2));
  color = mix(color, colorC, smoothstep(0.58, 0.88, n3));
  color = mix(color, ground, 0.35 * smoothstep(0.2, 1.0, length(q)));
  gl_FragColor = vec4(color, 1.0);
}`;

const LONG_SIDE_PX = 360;
const FRAME_INTERVAL_MS = 1000 / 30;
const TIME_OFFSET = Math.random() * 1000;

const createFluidProgram = (gl: WebGLRenderingContext) => {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  return program;
};

export const attachFluidCanvas = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext("webgl", { antialias: false, powerPreference: "low-power" });
  if (!gl) {
    return () => {};
  }
  let program = createFluidProgram(gl);

  const style = getComputedStyle(canvas);
  const applyColors = (target: WebGLProgram) => {
    for (const [uniform, token] of [
      ["ground", "--color-ground"],
      ["colorA", "--color-fluid-a"],
      ["colorB", "--color-fluid-b"],
      ["colorC", "--color-fluid-c"],
      ["colorD", "--color-fluid-d"],
    ] as const) {
      const hex = style.getPropertyValue(token).trim();
      if (hex === "") {
        return false;
      }
      gl.uniform3f(
        gl.getUniformLocation(target, uniform),
        Number.parseInt(hex.slice(1, 3), 16) / 255,
        Number.parseInt(hex.slice(3, 5), 16) / 255,
        Number.parseInt(hex.slice(5, 7), 16) / 255,
      );
    }
    return true;
  };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let resizeFrame = 0;
  let drawnAt = 0;
  let time: WebGLUniformLocation | null = null;

  const draw = (now: number) => {
    frame = reducedMotion.matches ? 0 : requestAnimationFrame(draw);
    if (frame !== 0 && now - drawnAt < FRAME_INTERVAL_MS) {
      return;
    }
    drawnAt = now;
    gl.uniform1f(time, TIME_OFFSET + (reducedMotion.matches ? 0 : now / 1000));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const restart = () => {
    cancelAnimationFrame(frame);
    if (program && applyColors(program)) {
      time = gl.getUniformLocation(program, "time");
      gl.uniform2f(gl.getUniformLocation(program, "resolution"), canvas.width, canvas.height);
      draw(performance.now());
    }
  };
  const resize = () => {
    const scale = LONG_SIDE_PX / Math.max(canvas.clientWidth, canvas.clientHeight, 1);
    canvas.width = Math.max(Math.round(canvas.clientWidth * scale), 1);
    canvas.height = Math.max(Math.round(canvas.clientHeight * scale), 1);
    gl.viewport(0, 0, canvas.width, canvas.height);
    restart();
  };
  const onContextLost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    program = null;
    canvas.style.visibility = "hidden";
  };
  const onContextRestored = () => {
    program = createFluidProgram(gl);
    canvas.style.visibility = "";
    resize();
  };
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(resize);
  });
  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  reducedMotion.addEventListener("change", restart);

  return () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(resizeFrame);
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    reducedMotion.removeEventListener("change", restart);
  };
};
