// Each strand is a closed curve on a tilted, breathing torus. The same
// camera drives the orbit, its dust cloud and the flight through the center.
const vertex = `
attribute vec4 seed;
uniform vec2 size, mouse;
uniform float clock, flight, mode, pixel;
varying vec4 tint;
void main(){
 float a=seed.x, k=seed.y, j=seed.z, kind=seed.w;
 float t=clock, f=flight, tau=6.2831853;
 float aspect=size.x/size.y;
 float mobile=1.-smoothstep(.55,1.25,aspect);
 float orbit=1.-smoothstep(.0,1.,mode);
 float wave=smoothstep(1.,2.,mode);
 float helix=1.-orbit-wave;
 float angle=a+t*(.09+.022*k)+j*.03;
 float q=angle*3.+k*2.4+t*.41;
 float v=angle*2.-t*.34;
 float w=.44*sin(q)+.23*sin(v-k*3.)+.24*cos(angle*5.+k*3.+t*.44);
 float rad=1.+.13*k+.16*w+.038*j;
 float z=.38*sin(angle+.6)+.13*cos(q)+.055*j;
 float x=cos(angle)*rad;
 float y=sin(angle)*rad*(.77+.1*sin(v))+.10*w+.20*x;
 float sweep=a/tau*2.-1.;
 float strand=sweep*5.5+t*.69+k*.9;
 x=mix(x,1.42*sweep,1.-orbit);
 y=mix(y,sin(strand)*.58+.17*k+.29*sweep+.027*j,helix);
 y=mix(y,.46*sin(sweep*3.+k*2.+t*.4)+.21*cos(strand*1.8)+.35*k+.045*j,wave);
 z=mix(z,.44*cos(strand),helix+wave);
 float brightness=pow(.5+.5*cos(angle*3.-t*.54+k*1.3),3.);
 float scale=1./(1.-.29*z);
 vec2 p=vec2(x*.51,y*.54)*scale;
 p.x*=1.+.19*mobile;
 p.y+=x*(.07+.06*mobile)+.025;
 p+=mouse*(.04+z*.084);
 float travel=smoothstep(.0,.63,f);
 float rotation=travel*.93;
 p=mat2(cos(rotation),sin(rotation),-sin(rotation),cos(rotation))*p;
 p*=1.+travel*2.7;
 vec3 emerald=mix(vec3(.035,.79,.38),vec3(.14,.94,.79),.5+.5*sin(angle*2.+k));
 vec3 hot=mix(emerald,vec3(.78,1.,.83),brightness*.63);
 float glow=.32+.68*brightness;
 float alpha=glow*(.31+.36*abs(k))*(1.-smoothstep(.36,.62,f));
 float point=1.;
 if(kind<.5) {
   alpha=glow*.235*(1.-smoothstep(.3,.62,f));
   if (abs(k)<.009 || abs(k-.58)<.009) alpha*=6.;
   if (orbit<.99) alpha*=(1.-smoothstep(.78,1.0,abs(sweep)));
 } else if(kind<1.5){
   point=(1.38+2.9*pow(abs(k),4.))*pixel*scale;
   alpha*=1.72;
 } else if(kind<2.5){
   // Logarithmic depth gives a continuous stream of stars through the lens.
   float d=fract(abs(j)*.13-t*.022-f*1.45);
   float r=.042*exp(3.49*(1.-d));
   p=vec2(cos(a),sin(a))*r*vec2(1.,aspect)+mouse*(1.-d)*.08;
   point=pixel*(1.25+pow(abs(k),6.)*3.8)*(1.0+travel);
   hot=mix(vec3(.18,.94,.49),vec3(.94,1.,.94),abs(k));
   alpha=(.2+.63*abs(k))*(1.-d)*(.65+.35*sin(j*5.+t*1.4))*(1.-.8*smoothstep(.53,1.,f));
 } else {
   point=pixel*(42.+34.*abs(k));
   alpha=.034*glow*(1.-smoothstep(.32,.6,f));
   hot=emerald;
 }
 gl_Position=vec4(p*2.,0.,1.);
 gl_PointSize=max(1.,point);
 tint=vec4(hot*alpha,alpha);
}`;
const fragment = `
precision mediump float;
uniform float dots;
varying vec4 tint;
void main() {
 float w=1.;
 if(dots>.5){
    vec2 xy=gl_PointCoord*2.-1.;
    w=max(0.,1.-dot(xy,xy));
    w*=w;
 }
 gl_FragColor=tint*w;
}`;

type Draw = (
  time: number,
  flight: number,
  mode: number,
  x: number,
  y: number,
  pixel: number,
) => void;
export function createOrbit(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const u = (key: string) => gl.getUniformLocation(program, key);
  const uniforms = [
    "size",
    "mouse",
    "clock",
    "flight",
    "mode",
    "pixel",
    "dots",
  ].map(u);
  let state = 1736;
  const rand = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const small = canvas.clientWidth < 800;
  const samples = small ? 200 : 330,
    lines = small ? 54 : 84,
    dust = small ? 15800 : 37000,
    stars = small ? 1800 : 3600,
    bloom = small ? 930 : 1950;
  const data = new Float32Array(
    4 * (lines * (samples + 1) + dust + stars + bloom),
  );
  let index = 0;
  function seed(a: number, k: number, j: number, kind: number) {
    data[index++] = a;
    data[index++] = k;
    data[index++] = j;
    data[index++] = kind;
  }
  const tau = 2 * Math.PI;
  for (let i = 0; i < lines; i++) {
    for (let s = 0; s <= samples; s++)
      seed((s / samples) * tau, (i / lines) * 2 - 1, 0, 0);
  }
  const start = index / 4;
  for (let i = 0; i < dust; i++)
    seed(
      rand() * tau,
      rand() * 2 - 1,
      (rand() + rand() + rand() - 1.5) * (i % 7 ? 1.45 : 6),
      1,
    );
  for (let i = 0; i < stars; i++)
    seed(rand() * tau, rand() * 2 - 1, rand() * 100, 2);
  for (let i = 0; i < bloom; i++)
    seed(rand() * tau, rand() * 2 - 1, rand() * 2 - 1, 3);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, "seed");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  const draw: Draw = (time, flight, mode, x, y, pixel) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms[0], canvas.width, canvas.height);
    gl.uniform2f(uniforms[1], x, y);
    [time, flight, mode, pixel, 0].forEach((v, i) =>
      gl.uniform1f(uniforms[i + 2], v),
    );
    if (flight < 0.62)
      for (let i = 0; i < lines; i++)
        gl.drawArrays(gl.LINE_STRIP, i * (samples + 1), samples + 1);
    gl.uniform1f(uniforms[6], 1);
    gl.drawArrays(
      gl.POINTS,
      flight < 0.62 ? start : start + dust,
      flight < 0.62 ? dust + stars + bloom : stars,
    );
  };
  return {
    draw,
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

// A canvas renderer also works on browsers with GPU acceleration disabled.
export function createFallback(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const draw: Draw = (t, f, m, x, y, pixel) => {
    const w = canvas.width,
      h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * (0.5 + x * 0.05), h * (0.48 - y * 0.05));
    ctx.rotate(-0.18 - f);
    ctx.globalCompositeOperation = "lighter";
    const zoom = 1 + f * f * 8;
    for (let i = 0; i < 54 && f < 0.7; i++) {
      const k = i / 27 - 1;
      ctx.beginPath();
      for (let s = 0; s <= 200; s++) {
        const a = s * 0.01 * Math.PI;
        const v =
          Math.sin(a * 3 + k * 2 + t * 0.53) * 0.09 +
          Math.cos(a * 2 - t * 0.41) * 0.06;
        const r = 1 + v + 0.14 * k;
        const u = s / 100 - 1;
        const px =
          (Math.cos(a) * r * 0.54 * (1 - Math.min(1, m)) +
            0.74 * u * Math.min(1, m)) *
          w *
          zoom;
        const py =
          (Math.sin(a) * r * 0.43 * (1 - Math.min(1, m)) +
            Math.min(1, m) *
              (0.29 * Math.sin(u * 5 + t * 0.69 + m * k * 1.25) + k * 0.09)) *
          h *
          zoom;
        ctx.lineTo(px, py);
        if (s % 3 === 0) {
          ctx.fillStyle = "rgba(80,255,158,.45)";
          const j = Math.sin(i * 328 + s * 104) * pixel;
          ctx.fillRect(px + j * 18, py + j * 22, 1.8 * j, 1.8 * j);
        }
      }
      ctx.strokeStyle =
        i % 11 ? "rgba(36,247,139,.13)" : "rgba(121,255,218,.58)";
      ctx.lineWidth = pixel * (i % 11 ? 0.65 : 1.1);
      ctx.stroke();
    }
    for (let s = 0; s < 1050; s++) {
      const a = s * 2.39,
        r = (((s * 0.317 + t * 0.009 + f) % 1) ** 1.6 + 0.05) * Math.max(w, h);
      ctx.fillStyle =
        "rgba(170,255,214," + (0.35 + 0.27 * Math.sin(s + t)) + ")";
      ctx.fillRect(r * Math.cos(a), r * Math.sin(a), pixel * 1.4, pixel * 1.4);
    }
    ctx.restore();
  };
  return { draw, dispose() {} };
}
