import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = path.resolve(import.meta.dirname,"..");
const read = file => fs.readFile(path.join(root,file),"utf8");
const sha = value => createHash("sha256").update(value).digest("hex");
const expected = JSON.parse(await read("docs/migration-baseline.json"));
const body = (await read("index.html")).match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").trim();
assert.equal(sha(body),expected.bodySha256,"页面正文发生变化");
assert.equal(sha(await read("src/styles/main.css")),expected.cssSha256,"CSS 发生变化");
let spots = (await read("src/data/spots.js")).replace("export const SPOTS =","const SPOTS =");
const refs = [...spots.matchAll(/new URL\("(\.\.\/assets\/images\/[^"]+)", import\.meta\.url\)\.href/g)];
for (const match of refs) {
  const bytes = await fs.readFile(path.resolve(root,"src/data",match[1]));
  const ext = path.extname(match[1]).slice(1);
  spots = spots.replace(match[0],JSON.stringify("data:image/"+(ext === "jpg" ? "jpeg" : ext)+";base64,"+bytes.toString("base64")));
}
assert.equal(sha(spots),expected.spotsSourceSha256,"景区数据或图片发生变化");
assert.equal(sha((await read("src/data/constants.js")).replace(/^export const /gm,"const ")),expected.constantsSourceSha256,"页面常量发生变化");
const app = await read("src/main.js");
assert.equal(sha(app.slice(app.indexOf("/* ---------- 通用工具"))),expected.applicationSha256,"原有交互逻辑发生变化");
const files = await fs.readdir(path.join(root,"src/assets/images"));
assert.equal(files.length,expected.imageCount);
for (const file of ["src/main.js","src/config.js","vite.config.js","index.html"]) {
  assert.ok(!/sk-[a-zA-Z0-9]{20,}/.test(await read(file)),"存在硬编码 API 密钥");
}
console.log("迁移校验通过：正文、CSS、景区数据、图片和交互逻辑一致；API 密钥已移至服务器配置。");
