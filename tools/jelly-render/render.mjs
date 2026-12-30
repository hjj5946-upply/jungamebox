// 젤리공장 그림을 3D(광선 행진 셰이더)로 렌더링해 WebP 로 저장한다. Chrome 이 필요하다.
//   node tools/jelly-render/render.mjs hero            주인공 전체
//   node tools/jelly-render/render.mjs machine '^m3$'  기계 하나
// 목록: hero, machine, misc(동전·캡슐·케이크 등), dex(도감), tile(홈 타일)
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const here = import.meta.dirname;
const [, , listName = "hero", filter = "."] = process.argv;
const base = readFileSync(join(here, "base.glsl"), "utf8");
const { default: list } = await import(`./${listName}.mjs`);

const dir = mkdtempSync(join(tmpdir(), "jelly-render-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
const closed = new Promise((done) => chrome.on("exit", done));
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await new Promise((done) => setTimeout(done, 100));
    try {
      port = readFileSync(join(dir, "DevToolsActivePort"), "utf8").split("\n")[0];
    } catch {
      // 아직 켜지는 중
    }
  }
  const [target] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === "page");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));
  let id = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    waiting.get(message.id)?.(message.result);
  };
  const run = async (expression) => {
    const result = await new Promise((done) => {
      waiting.set(++id, done);
      socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };

  // 64px 조각으로 나눠 그려 그래픽 카드가 오래 멈추지 않게 한다
  await run(`window.R=async(src,W,H,view,q)=>{const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('webgl2',{premultipliedAlpha:true,preserveDrawingBuffer:true,antialias:false});
const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));return o};
const P=g.createProgram();g.attachShader(P,sh(g.VERTEX_SHADER,'#version 300 es\\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}'));g.attachShader(P,sh(g.FRAGMENT_SHADER,src));g.linkProgram(P);if(!g.getProgramParameter(P,g.LINK_STATUS))throw Error(g.getProgramInfoLog(P));g.useProgram(P);
g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);
g.viewport(0,0,W,H);g.uniform2f(g.getUniformLocation(P,'uRes'),W,W);g.uniform2f(g.getUniformLocation(P,'uOff'),0,(W-H)/2);g.uniform4f(g.getUniformLocation(P,'uView'),...view);g.enable(g.SCISSOR_TEST);
const T=64;for(let y=0;y<H;y+=T)for(let x=0;x<W;x+=T){g.scissor(x,y,T,T);g.drawArrays(g.TRIANGLES,0,3);g.finish();if((x/T)%4===3)await new Promise(r=>setTimeout(r))}
const u=cv.toDataURL('image/webp',q);g.getExtension('WEBGL_lose_context').loseContext();return u};0`);

  for (const item of list.filter((entry) => new RegExp(filter).test(entry.name))) {
    const source = base.replace("//SCENE", () => `void scene(vec3 p,inout H h){${item.scene}}`);
    const size = item.w ?? 384;
    const url = await run(`R(${JSON.stringify(source)},${size},${item.h ?? size},${JSON.stringify(item.view)},${item.q ?? 0.88})`);
    const file = item.name === "tile" ? "jelly.webp" : `factory/${item.name}.webp`;
    writeFileSync(join(here, "../../src/assets", file), Buffer.from(url.split(",")[1], "base64"));
    console.log(file);
  }
} finally {
  chrome.kill();
  await closed;
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
