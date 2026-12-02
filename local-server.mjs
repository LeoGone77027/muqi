import http from "node:http";
import { execFile } from "node:child_process";
const { default: worker } = await import(new URL("./dist/server/index.js", import.meta.url));
const port = Number(process.env.PORT || 8787);

const server = http.createServer(async (req, res) => {
  const url = `http://${req.headers.host || `127.0.0.1:${port}`}${req.url || "/"}`;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: chunks.length && req.method !== "GET" && req.method !== "HEAD" ? Buffer.concat(chunks) : undefined,
  });
  const response = await worker.fetch(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});

server.on("error", (error) => {
  console.error(`启动失败（端口 ${port}）：${error.message}`);
  process.exitCode = 1;
});

server.listen(port, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  console.log(`幕起已启动：${url}`);
  if (process.argv.includes("--open") && process.platform === "win32") {
    execFile("explorer.exe", [url]);
  }
});
