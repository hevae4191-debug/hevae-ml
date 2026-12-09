/**
 * HEVAE ML — fonds animés (WebGL), écrits en TypeScript.
 *
 * Un voile de lumière bleue (aurore + rayons + poussières) est dessiné au-dessus des photos.
 * Garde-fous pour rester léger sur téléphone :
 *  - rendu à basse résolution (jamais plus de 960×540 pixels), 30 images/s au maximum ;
 *  - le fond n'existe que lorsque la section est visible (le contexte WebGL est libéré ensuite) ;
 *  - rien n'est lancé si l'appareil demande moins de mouvement, ou s'il est modeste ;
 *  - bouton « Figer le fond » : l'utilisateur peut tout arrêter, son choix est mémorisé.
 */

const STORAGE_KEY = "hv-fx-frozen";
const MAX_LIVE = 2;

const VERTEX = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAGMENT = `
precision mediump float;
uniform vec2 r; uniform float t; uniform vec2 m; uniform float k;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
void main(){
  vec2 uv=gl_FragCoord.xy/r; float asp=r.x/r.y;
  vec2 q=vec2(uv.x*asp,uv.y)*1.8+(m-.5)*.25*k;
  float w=fbm(q+vec2(t*.035,-t*.025));
  float v=fbm(q*1.4+w*1.6+vec2(-t*.03,t*.02));
  float ribbon=smoothstep(.38,.92,v)*(.35+.65*smoothstep(.0,.9,uv.y));
  vec3 deep=vec3(.06,.26,.78), sky=vec3(.50,.78,1.), vio=vec3(.36,.28,.88);
  vec3 col=mix(deep,sky,v)+vio*pow(v,3.)*.55;
  vec2 d=(uv-vec2(.86,1.08))*vec2(1.,.55);
  float shaft=pow(max(0.,1.-length(d)*1.15),2.6);
  float rays=shaft*(.55+.45*sin(atan(d.y,d.x)*9.+t*.35+w*3.));
  float dust=step(.9972,h(floor((uv*vec2(asp,1.)+vec2(t*.004,0.))*210.)))*(.35+.65*n(uv*40.+t*.3));
  float a=clamp(ribbon*.5+rays*.34+dust*.55,0.,.82)*(1.-uv.y*.18);
  gl_FragColor=vec4(col*a+vec3(dust*.6),a);
}`;

interface Live {
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  uniforms: { r: WebGLUniformLocation | null; t: WebGLUniformLocation | null; m: WebGLUniformLocation | null; k: WebGLUniformLocation | null };
  start: number;
}

const live = new Map<HTMLElement, Live>();
const pointer = { x: 0.5, y: 0.5 };
let frozen = false;
let rafId = 0;
let lastFrame = 0;

function lowPower(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) || (navigator.hardwareConcurrency !== undefined && navigator.hardwareConcurrency <= 2);
}

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
  return s;
}

function create(host: HTMLElement): Live | null {
  const canvas = document.createElement("canvas");
  canvas.className = "fx";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX), fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tint = host.querySelector(".tint");
  if (tint && tint.parentElement === host) tint.after(canvas); else host.prepend(canvas);
  return { host, canvas, gl, start: performance.now(), uniforms: { r: gl.getUniformLocation(prog, "r"), t: gl.getUniformLocation(prog, "t"), m: gl.getUniformLocation(prog, "m"), k: gl.getUniformLocation(prog, "k") } };
}

function resize(l: Live): void {
  const w = Math.max(2, Math.min(960, Math.round(l.host.clientWidth * 0.5)));
  const h = Math.max(2, Math.min(540, Math.round(l.host.clientHeight * 0.5)));
  if (l.canvas.width !== w || l.canvas.height !== h) { l.canvas.width = w; l.canvas.height = h; l.gl.viewport(0, 0, w, h); }
}

function draw(l: Live, now: number): void {
  resize(l);
  const { gl, uniforms } = l;
  gl.uniform2f(uniforms.r, l.canvas.width, l.canvas.height);
  gl.uniform1f(uniforms.t, (now - l.start) / 1000);
  gl.uniform2f(uniforms.m, pointer.x, 1 - pointer.y);
  gl.uniform1f(uniforms.k, matchMedia("(pointer:fine)").matches ? 1 : 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function loop(now: number): void {
  rafId = 0;
  if (frozen || document.hidden || live.size === 0) return;
  if (now - lastFrame >= 33) { lastFrame = now; live.forEach((l) => draw(l, now)); }
  rafId = requestAnimationFrame(loop);
}

function kick(): void { if (!rafId && !frozen) rafId = requestAnimationFrame(loop); }

function release(host: HTMLElement): void {
  const l = live.get(host);
  if (!l) return;
  l.gl.getExtension("WEBGL_lose_context")?.loseContext();
  l.canvas.remove();
  live.delete(host);
}

function setFrozen(value: boolean, button?: HTMLButtonElement): void {
  frozen = value;
  document.documentElement.classList.toggle("fx-frozen", value);
  try { localStorage.setItem(STORAGE_KEY, value ? "1" : "0"); } catch { /* stockage indisponible : le choix vaut pour cette visite */ }
  if (button) { button.setAttribute("aria-pressed", String(value)); button.textContent = value ? "Animer le fond" : "Figer le fond"; }
  if (value) live.forEach((l) => draw(l, performance.now())); else kick();
}

export function initBackgrounds(selector = ".stage,.phero,.cta"): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || lowPower() || !("IntersectionObserver" in window)) return;
  const hosts = Array.from(document.querySelectorAll<HTMLElement>(selector));
  if (hosts.length === 0) return;

  let saved = false;
  try { saved = localStorage.getItem(STORAGE_KEY) === "1"; } catch { /* ignoré */ }
  frozen = saved;
  document.documentElement.classList.toggle("fx-frozen", frozen);

  const button = document.createElement("button");
  button.type = "button"; button.className = "fx-toggle";
  button.setAttribute("aria-pressed", String(frozen));
  button.textContent = frozen ? "Animer le fond" : "Figer le fond";
  button.addEventListener("click", () => setFrozen(!frozen, button));
  document.body.appendChild(button);

  addEventListener("pointermove", (e: PointerEvent) => { pointer.x = e.clientX / innerWidth; pointer.y = e.clientY / innerHeight; }, { passive: true });
  document.addEventListener("visibilitychange", kick);

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const host = e.target as HTMLElement;
      if (e.isIntersecting && !live.has(host) && live.size < MAX_LIVE) {
        const l = create(host);
        if (l) { live.set(host, l); draw(l, performance.now()); kick(); }
      } else if (!e.isIntersecting && live.has(host)) release(host);
    }
  }, { threshold: 0.05 });
  hosts.forEach((h) => io.observe(h));
}

initBackgrounds();
