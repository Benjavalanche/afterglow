/* Afterglow GL: full-screen shader runner, feedback simulations, and a small instanced 3D renderer. No dependencies. */
(function () {
  'use strict';
  const AG = window.AG;

  function compile(gl, vs, fs, name) {
    const p = gl.createProgram(), hs = [];
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      gl.attachShader(p, h); hs.push(h);
    }
    gl.linkProgram(p);
    /* the driver may still be busy here; asking for anything but ready() waits for it */
    const par = gl.getExtension('KHR_parallel_shader_compile'); let u = null;
    return { p, ready: () => !!u || !par || gl.isContextLost() || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR), get u() {
      if (u) return u;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) { hs.forEach((h) => { if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error('shader ' + (name || '') + ': ' + gl.getShaderInfoLog(h)); }); console.error('link ' + (name || '') + ': ' + gl.getProgramInfoLog(p)); }
      u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); }
      return u;
    } };
  }
  AG.compile = compile;

  /* shared GLSL library */
  AG.glsl = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 R; uniform float T,DT,SEED; uniform vec4 A; uniform vec3 P[6]; uniform sampler2D B0,B1; uniform int FRAME;
out vec4 O;
#define PI 3.14159265
#define TAU 6.2831853
#define S(a,b,x) smoothstep(a,b,x)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float n=dot(i,vec3(1,57,113));
 return mix(mix(mix(h11(n),h11(n+1.),f.x),mix(h11(n+57.),h11(n+58.),f.x),f.y),mix(mix(h11(n+113.),h11(n+114.),f.x),mix(h11(n+170.),h11(n+171.),f.x),f.y),f.z);}
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=rot(.6)*p*2.03+17.;a*=.5;}return s;}
float fbm3(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn3(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 pal(float t){t=fract(t)*5.;int i=int(t);return mix(P[1+i],P[1+(i+1)%5],S(0.,1.,fract(t)));}
vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.);}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float dither(vec2 f){return (h21(f+fract(T)*61.)-.5)/255.;}
float dither(){return dither(gl_FragCoord.xy);}
`;
  const FSQ = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

  function context(S, extra) {
    const gl = S.c.getContext('webgl2', Object.assign({ alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!(S.env && S.env.capture) }, extra));
    if (!gl) throw new Error('WebGL2 is not available');
    return gl;
  }

  /* AG.shader({id,..., frag, sim?, simScale?}) registers a full-screen shader saver.
     Options become uniforms o_<name>; selects become their index. */
  AG.shader = function (d) {
    d.kind = 'gl';
    const scale = d.scale || 0.75;
    d.renderScale = scale;
    AG.add(d);
    d.make = function (S) {
      const gl = context(S), W = S.W, H = S.H;
      const decl = Object.keys(d.opts).map((k) => (k === 'pal' ? '' : `uniform float o_${k};`)).join('');
      const mainSrc = AG.glsl + decl + d.frag, prog = compile(gl, FSQ, mainSrc, d.id);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      let sim = null, bufs = null, cur = 0, frame = 0;
      if (d.sim) {
        gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
        sim = compile(gl, FSQ, AG.glsl + decl + d.sim, d.id + ' sim');
        const h = Math.min(H, d.simH || 480), w = Math.round((h * W) / H);
        bufs = [0, 1].map(() => {
          const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
          for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, d.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, d.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
          const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
          return { t, f, w, h };
        });
      }
      const palv = new Float32Array(18); AG.palettes[S.P.name].forEach((c, i) => AG.hex(c).forEach((v, j) => (palv[i * 3 + j] = v / 255)));
      const seed = S.R() * 100;
      const set = (pr, w, h, t, dt) => {
        const u = pr.u; gl.useProgram(pr.p);
        gl.uniform2f(u.R, w, h); gl.uniform1f(u.T, t); gl.uniform1f(u.DT, dt); gl.uniform1f(u.SEED, seed); gl.uniform1i(u.FRAME, frame);
        gl.uniform4f(u.A, S.audio.bass, S.audio.mid, S.audio.treble, S.audio.beat); gl.uniform3fv(u.P, palv); gl.uniform1i(u.B0, 0);
        for (const k in d.opts) if (u['o_' + k]) { const p = d.opts[k], v = S.o[k]; gl.uniform1f(u['o_' + k], p.type === 'select' ? p.options.indexOf(v) : p.type === 'bool' ? +v : +v); }
      };
      return {
        gl, ready: () => prog.ready() && (!sim || sim.ready()),
        draw(t, dt) {
          if (sim) {
            const n = frame === 0 ? (d.warm || 1) : d.steps || 1;
            for (let i = 0; i < n; i++) {
              const src = bufs[cur], dst = bufs[1 - cur];
              gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t);
              set(sim, dst.w, dst.h, t, dt); gl.drawArrays(gl.TRIANGLES, 0, 3); cur = 1 - cur; frame++;
            }
            gl.bindTexture(gl.TEXTURE_2D, bufs[cur].t);
          } else frame++;
          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); set(prog, W, H, t, dt); gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        end() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); },
      };
    };
    return d;
  };

  /* ---------- matrices (column-major) ---------- */
  const M = (AG.M = {
    id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
    persp(f, a, n, z) { const t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, (2 * z * n) / (n - z), 0]; },
    ortho(l, r, b, t, n, f) { return [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]; },
    look(e, c, up = [0, 1, 0]) {
      let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], l = Math.hypot(...z) || 1; z = z.map((v) => v / l);
      let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; l = Math.hypot(...x) || 1; x = x.map((v) => v / l);
      const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
      return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1];
    },
    /* translate * rotY * rotX * rotZ * scale */
    trs(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
      const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
      return [(c * e + d * b * f) * sx, a * f * sx, (-d * e + c * b * f) * sx, 0, (-c * f + d * b * e) * sy, a * e * sy, (d * f + c * b * e) * sy, 0, d * a * sz, -b * sz, c * a * sz, 0, x, y, z, 1];
    },
    /* unit cylinder along +Y stretched from p to q */
    seg(p, q, r, r2 = r) {
      let y = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; const L = Math.hypot(...y) || 1e-6; y = y.map((v) => v / L);
      const a = Math.abs(y[1]) < 0.99 ? [0, 1, 0] : [1, 0, 0]; let x = [a[1] * y[2] - a[2] * y[1], a[2] * y[0] - a[0] * y[2], a[0] * y[1] - a[1] * y[0]]; const l = Math.hypot(...x); x = x.map((v) => v / l);
      const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      return [x[0] * r, x[1] * r, x[2] * r, 0, y[0] * L, y[1] * L, y[2] * L, 0, z[0] * r2, z[1] * r2, z[2] * r2, 0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1];
    },
    pt(m, p) { const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]) / w, w]; },
  });

  /* ---------- meshes ---------- */
  const shapes = {
    box() { const v = []; const F = [[0, 1, 2], [1, 2, 0], [2, 0, 1]]; for (const [a, b, c] of F) for (const s of [-1, 1]) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], id = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const i of id) { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = q[i][0] / 2; p[b] = q[i][1] / 2; p[c] = s / 2; n[c] = s; v.push(...p, ...n); } } return v; },
    lathe(prof, n = 24, smooth = true) {
      const v = [], N = [];
      for (let i = 0; i < prof.length - 1; i++) { const dx = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dx, dy) || 1; N.push([dy / l, -dx / l]); }
      const nn = prof.map((_, i) => { if (!smooth) return null; const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i)], x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
      for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < n; j++) {
        const a0 = (j / n) * AG.TAU, a1 = ((j + 1) / n) * AG.TAU, p = (k, a) => { const [r, y] = prof[k], m = smooth ? nn[k] : N[i]; return [r * Math.cos(a), y, r * Math.sin(a), m[0] * Math.cos(a), m[1], m[0] * Math.sin(a)]; };
        v.push(...p(i, a0), ...p(i + 1, a1), ...p(i, a1), ...p(i, a0), ...p(i + 1, a0), ...p(i + 1, a1));
      }
      return v;
    },
    sphere() { return shapes.lathe(Array.from({ length: 17 }, (_, i) => { const a = -Math.PI / 2 + (i / 16) * Math.PI; return [Math.cos(a), Math.sin(a)]; }), 28); },
    ball() { return shapes.lathe(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (i / 8) * Math.PI; return [Math.cos(a), Math.sin(a)]; }), 14); },
    cyl() { return shapes.lathe([[0, -0.5], [1, -0.5], [1, 0.5], [0, 0.5]], 24, false); },
    tube() { return shapes.lathe([[1, -0.5], [1, 0.5]], 14); },
    cone() { return shapes.lathe([[0, -0.5], [1, -0.5], [0, 0.5]], 24, false); },
    hex() { return shapes.lathe([[0, -0.5], [1, -0.5], [1, 0.5], [0, 0.5]], 6, false); },
    torus(r = 0.3, n = 32, m = 14) { const v = []; const p = (i, j) => { const a = (i / n) * AG.TAU, b = (j / m) * AG.TAU, c = Math.cos(b), s = Math.sin(b); return [(1 + r * c) * Math.cos(a), r * s, (1 + r * c) * Math.sin(a), c * Math.cos(a), s, c * Math.sin(a)]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) v.push(...p(i, j), ...p(i, j + 1), ...p(i + 1, j + 1), ...p(i, j), ...p(i + 1, j + 1), ...p(i + 1, j)); return v; },
    ring() { return shapes.torus(0.12, 40, 8); },
    plane() { return [-0.5, 0, -0.5, 0, 1, 0, 0.5, 0, 0.5, 0, 1, 0, 0.5, 0, -0.5, 0, 1, 0, -0.5, 0, -0.5, 0, 1, 0, -0.5, 0, 0.5, 0, 1, 0, 0.5, 0, 0.5, 0, 1, 0]; },
    prism() { const v = [], t = [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]], q = (a, b, n) => { v.push(a[0], a[1], -0.5, ...n, b[0], b[1], 0.5, ...n, b[0], b[1], -0.5, ...n, a[0], a[1], -0.5, ...n, a[0], a[1], 0.5, ...n, b[0], b[1], 0.5, ...n); }; q(t[0], t[1], [0, -1, 0]); q(t[1], t[2], [0.89, 0.45, 0]); q(t[2], t[0], [-0.89, 0.45, 0]); for (const s of [-0.5, 0.5]) { const o = s > 0 ? [0, 1, 2] : [0, 2, 1]; for (const i of o) v.push(t[i][0], t[i][1], s, 0, 0, s * 2); } return v; },
  };
  AG.shapes = shapes;

  const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 m0; layout(location=3) in vec4 m1; layout(location=4) in vec4 m2; layout(location=5) in vec4 m3; layout(location=6) in vec4 col; layout(location=7) in vec4 mat;
uniform mat4 VP,LVP; out vec3 wp,wn; out vec4 c,mt,lp; out vec3 op;
void main(){mat4 m=mat4(m0,m1,m2,m3);vec4 w=m*vec4(p,1);wp=w.xyz;vec3 s=vec3(dot(m0.xyz,m0.xyz),dot(m1.xyz,m1.xyz),dot(m2.xyz,m2.xyz));wn=mat3(m)*(n/max(s,vec3(1e-9)));c=col;mt=mat;op=p;lp=LVP*w;gl_Position=VP*w;}`;
  const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 wp,wn,op; in vec4 c,mt,lp; out vec4 O; uniform vec3 EYE,LD,LC,AMB,GND,FOG; uniform vec2 FR; uniform float SH; uniform sampler2DShadow SM; uniform vec4 PL[6]; uniform vec4 PC[6];
void main(){vec3 N=normalize(wn),V=normalize(EYE-wp);if(!gl_FrontFacing)N=-N;float sh=1.;
if(SH>.5){vec3 q=lp.xyz/lp.w*.5+.5;if(all(greaterThan(q,vec3(0)))&&all(lessThan(q,vec3(1)))){sh=0.;for(int i=0;i<9;i++)sh+=texture(SM,vec3(q.xy+vec2(i%3-1,i/3-1)/2048.*1.4,q.z-.0018));sh/=9.;}}
float d=max(dot(N,LD),0.)*sh;vec3 Hh=normalize(LD+V);float sp=pow(max(dot(N,Hh),0.),8.+mt.x*110.)*mt.x*sh;float rim=pow(1.-max(dot(N,V),0.),3.)*mt.z;
vec3 k=c.rgb*(mix(GND,AMB,N.y*.5+.5)+LC*d)+LC*sp+rim*AMB*1.6;
for(int i=0;i<6;i++){if(PC[i].a<=0.)continue;vec3 L=PL[i].xyz-wp;float r=length(L);L/=r;float at=PC[i].a/(1.+r*r*PL[i].w);k+=PC[i].rgb*at*(c.rgb*max(dot(N,L),0.)+pow(max(dot(N,normalize(L+V)),0.),40.)*mt.x);}
k=mix(k,c.rgb,mt.y);float f=S_FOG;k=mix(k,FOG,f);O=vec4(k,c.a);}`.replace('S_FOG', 'clamp((length(EYE-wp)-FR.x)/(FR.y-FR.x),0.,1.)');
  const VSS = `#version 300 es
layout(location=0) in vec3 p; layout(location=2) in vec4 m0; layout(location=3) in vec4 m1; layout(location=4) in vec4 m2; layout(location=5) in vec4 m3; uniform mat4 LVP; void main(){gl_Position=LVP*mat4(m0,m1,m2,m3)*vec4(p,1);}`;
  const VSP = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec4 c; layout(location=2) in float s; uniform mat4 VP; uniform float PX; out vec4 k; void main(){gl_Position=VP*vec4(p,1);gl_PointSize=clamp(s*PX/gl_Position.w,1.,220.);k=c;}`;
  const FSP = `#version 300 es
precision highp float; in vec4 k; out vec4 O; void main(){float d=length(gl_PointCoord-.5)*2.;float a=exp(-d*d*4.)-.018;if(a<=0.)discard;O=vec4(k.rgb,1)*k.a*a;}`;

  /* AG.g3(S,{shadow}) : tiny instanced renderer.
     begin({eye,at,fov,bg,fog:[near,far],sun,sunCol,amb,gnd,lights}); box/ball/cyl/put...; pts(); end() */
  AG.g3 = function (S, cfg = {}) {
    const gl = context(S, { antialias: true, depth: true }), W = S.W, H = S.H, main = compile(gl, VS, FS, S.def.id), shp = cfg.shadow ? compile(gl, VSS, '#version 300 es\nprecision highp float;out vec4 O;void main(){O=vec4(1);}', 'shadow') : null, ptp = compile(gl, VSP, FSP, 'points');
    const ST = 24, batches = {}; let stack = [M.id()], cam = null, alpha = false;
    function batch(name, data) {
      const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      gl.bindBuffer(gl.ARRAY_BUFFER, ib); for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, ST * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
      return (batches[name] = { vao, ib, count: data.length / 6, buf: new Float32Array(ST * 256), n: 0, abuf: new Float32Array(ST * 64), an: 0 });
    }
    const get = (name) => batches[name] || batch(name, shapes[name]());
    let sfb, stx; const SZ = 2048;
    if (shp) { stx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, stx); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SZ, SZ); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); sfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sfb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, stx, 0); gl.drawBuffers([gl.NONE]); }
    const pv = gl.createVertexArray(), pb = gl.createBuffer(); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
    let pts = new Float32Array(32 * 1024), pn = 0;
    const colc = {}, C = (c) => (typeof c === 'string' ? colc[c] || (colc[c] = AG.hex(c).map((v) => Math.pow(v / 255, 1))) : c);
    const G = {
      gl, M,
      addMesh: (name, data) => { batch(name, data); return name; },
      push(m) { stack.push(M.mul(stack[stack.length - 1], m)); }, pop() { stack.pop(); },
      /* mesh, matrix, colour, options {spec,emit,rim,a} */
      put(name, m, col, e = {}) {
        const b = get(name), top = stack[stack.length - 1]; if (stack.length > 1) m = M.mul(top, m); const c = C(col), al = e.a === undefined ? 1 : e.a, tr = al < 0.999;
        let buf = tr ? b.abuf : b.buf, k = (tr ? b.an++ : b.n++) * ST;
        if (k + ST > buf.length) { const nb = new Float32Array(buf.length * 2); nb.set(buf); buf = nb; if (tr) b.abuf = nb; else b.buf = nb; }
        for (let i = 0; i < 16; i++) buf[k + i] = m[i];
        buf[k + 16] = c[0]; buf[k + 17] = c[1]; buf[k + 18] = c[2]; buf[k + 19] = al; buf[k + 20] = e.spec === undefined ? 0.25 : e.spec; buf[k + 21] = e.emit || 0; buf[k + 22] = e.rim || 0; buf[k + 23] = 0;
      },
      box(x, y, z, sx, sy, sz, col, e = {}) { G.put('box', M.trs(x, y, z, e.rx, e.ry, e.rz, sx, sy, sz), col, e); },
      ball(x, y, z, r, col, e) { G.put(r > (cfg.big || 0.6) ? 'sphere' : 'ball', M.trs(x, y, z, 0, 0, 0, r), col, e); },
      cyl(x, y, z, r, h, col, e = {}) { G.put(e.mesh || 'cyl', M.trs(x, y, z, e.rx, e.ry, e.rz, r, h, e.r2 || r), col, e); },
      seg(p, q, r, col, e = {}) { G.put(e.mesh || 'tube', M.seg(p, q, r), col, e); },
      pt(x, y, z, size, col, a = 1) { if (pn * 8 + 8 > pts.length) { const nb = new Float32Array(pts.length * 2); nb.set(pts); pts = nb; } const c = C(col), k = pn++ * 8; pts[k] = x; pts[k + 1] = y; pts[k + 2] = z; pts[k + 3] = c[0]; pts[k + 4] = c[1]; pts[k + 5] = c[2]; pts[k + 6] = a; pts[k + 7] = size; },
      /* preloaded static point clouds */
      cloud(arr) { const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28); return { v, n: arr.length / 8 }; },
      drawCloud(c, m) { cam.clouds.push([c, m]); },
      begin(c) {
        cam = Object.assign({ eye: [0, 0, 10], at: [0, 0, 0], up: [0, 1, 0], fov: 0.8, bg: '#000000', fog: [1e5, 2e5], sun: [0.4, 0.8, 0.45], sunCol: [0.85, 0.82, 0.76], amb: [0.42, 0.46, 0.55], gnd: [0.18, 0.16, 0.16], near: 0.1, far: 600, lights: [], sr: 14, clouds: [] }, c);
        const l = Math.hypot(...cam.sun); cam.sun = cam.sun.map((v) => v / l);
        cam.P = M.persp(cam.fov, W / H, cam.near, cam.far); cam.V = M.look(cam.eye, cam.at, cam.up); cam.VP = M.mul(cam.P, cam.V);
        const s = cam.sr, ce = cam.sc || cam.at; cam.LVP = M.mul(M.ortho(-s, s, -s, s, 0.1, s * 6), M.look([ce[0] + cam.sun[0] * s * 3, ce[1] + cam.sun[1] * s * 3, ce[2] + cam.sun[2] * s * 3], ce));
        for (const k in batches) { batches[k].n = 0; batches[k].an = 0; } pn = 0; stack.length = 1;
      },
      project(p) { const q = M.pt(cam.VP, p); return [(q[0] * 0.5 + 0.5) * W, (0.5 - q[1] * 0.5) * H, q[3]]; },
      end() {
        const sky2 = Array.isArray(cam.bg) && typeof cam.bg[0] === 'string' ? cam.bg.map(C) : null, bg = sky2 ? sky2[1] : C(cam.bg), fogc = cam.fogCol ? C(cam.fogCol) : bg; /* bg: one colour, or [top, bottom] */
        for (const k in batches) { const b = batches[k]; if (!b.n) continue; gl.bindBuffer(gl.ARRAY_BUFFER, b.ib); gl.bufferData(gl.ARRAY_BUFFER, b.buf.subarray(0, b.n * ST), gl.STREAM_DRAW); }
        gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
        if (shp) { gl.bindFramebuffer(gl.FRAMEBUFFER, sfb); gl.viewport(0, 0, SZ, SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(shp.p); gl.uniformMatrix4fv(shp.u.LVP, false, cam.LVP); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); for (const k in batches) { const b = batches[k]; if (b.n) { gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, b.count, b.n); } } gl.disable(gl.POLYGON_OFFSET_FILL); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (sky2) { gl.enable(gl.SCISSOR_TEST); const nB = 96; for (let i = 0; i < nB; i++) { const f = i / (nB - 1), y0 = Math.floor(H * i / nB), y1 = Math.floor(H * (i + 1) / nB); gl.scissor(0, y0, W, y1 - y0); gl.clearColor(...[0, 1, 2].map((q) => sky2[1][q] + (sky2[0][q] - sky2[1][q]) * f), 1); gl.clear(gl.COLOR_BUFFER_BIT); } gl.disable(gl.SCISSOR_TEST); }
        if (cam.sky) cam.sky(cam);
        const u = main.u; gl.useProgram(main.p); gl.uniformMatrix4fv(u.VP, false, cam.VP); gl.uniformMatrix4fv(u.LVP, false, cam.LVP); gl.uniform3fv(u.EYE, cam.eye); gl.uniform3fv(u.LD, cam.sun); gl.uniform3fv(u.LC, C(cam.sunCol)); gl.uniform3fv(u.AMB, C(cam.amb)); gl.uniform3fv(u.GND, C(cam.gnd)); gl.uniform3fv(u.FOG, fogc); gl.uniform2f(u.FR, cam.fog[0], cam.fog[1]); gl.uniform1f(u.SH, shp ? 1 : 0);
        const pl = new Float32Array(24), pc = new Float32Array(24); cam.lights.slice(0, 6).forEach((l, i) => { pl.set([l.p[0], l.p[1], l.p[2], l.f || 0.1], i * 4); pc.set([...C(l.c).slice(0, 3), l.i || 1], i * 4); }); gl.uniform4fv(u.PL, pl); gl.uniform4fv(u.PC, pc);
        gl.activeTexture(gl.TEXTURE0); if (shp) gl.bindTexture(gl.TEXTURE_2D, stx); gl.uniform1i(u.SM, 0);
        for (const k in batches) { const b = batches[k]; if (b.n) { gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, b.count, b.n); } }
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        for (const k in batches) { const b = batches[k]; if (!b.an) continue; gl.bindBuffer(gl.ARRAY_BUFFER, b.ib); gl.bufferData(gl.ARRAY_BUFFER, b.abuf.subarray(0, b.an * ST), gl.STREAM_DRAW); gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, b.count, b.an); }
        if (pn || cam.clouds.length) {
          gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(ptp.p); gl.uniform1f(ptp.u.PX, H / Math.tan(cam.fov / 2));
          for (const [c, m] of cam.clouds) { gl.uniformMatrix4fv(ptp.u.VP, false, m ? M.mul(cam.VP, m) : cam.VP); gl.bindVertexArray(c.v); gl.drawArrays(gl.POINTS, 0, c.n); }
          if (pn) { gl.uniformMatrix4fv(ptp.u.VP, false, cam.VP); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pts.subarray(0, pn * 8), gl.STREAM_DRAW); gl.drawArrays(gl.POINTS, 0, pn); }
        }
        gl.depthMask(true);
      },
      destroy() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); },
    };
    return G;
  };
  /* helper: register a 3D saver */
  AG.add3 = (d) => { d.kind = 'gl'; return AG.add(d); };
})();
