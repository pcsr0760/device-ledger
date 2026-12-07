/* 设备登记管理系统 · 持久化测试
 * 用同一个浏览器配置连续启动三次，验证「关闭浏览器再打开数据仍在」。
 * 用法：node tests/persist-test.mjs [--browser=edge]
 */
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { existsSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const APP = path.join(ROOT, "index.html");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EDGE = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const args = process.argv.slice(2);
const browserArg = (args.find((a) => a.startsWith("--browser=")) || "--browser=chrome").split("=")[1];
const browser = browserArg === "edge" ? EDGE : CHROME;

if (!existsSync(browser) || !existsSync(APP)) {
  console.error("找不到浏览器或应用文件");
  process.exit(2);
}

const profile = path.join(os.tmpdir(), "ledger-persist-" + Date.now());
const base = pathToFileURL(APP).href;

function launch(url) {
  return new Promise((resolve) => {
    execFile(
      browser,
      [
        "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run",
        "--no-default-browser-check", "--disable-extensions",
        "--allow-file-access-from-files",
        "--user-data-dir=" + profile,
        "--window-size=1280,900",
        "--virtual-time-budget=6000",
        "--dump-dom", url
      ],
      { maxBuffer: 1024 * 1024 * 32, timeout: 60000 },
      (err, stdout) => resolve(String(stdout || ""))
    );
  });
}

const steps = [];
function check(name, cond, detail) {
  steps.push({ name, ok: !!cond, detail: detail || "" });
}

const stamp = Date.now();
const seedDom = await launch(`${base}?ptest=seed&cb=${stamp}`);
check("第一次启动：写入测试设备", /SEEDED:/.test(seedDom), (seedDom.match(/SEEDED:\d+/) || [""])[0]);

const secondDom = await launch(`${base}#/manage`);
check("第二次启动（关闭后重开）：管理页仍能看到该设备", secondDom.includes("持久化测试机"));

const thirdDom = await launch(`${base}#/home`);
check("第三次启动：首页总数仍为 1 台", /共\s*1\s*台/.test(thirdDom), (thirdDom.match(/共\s*\d+\s*台/) || [""])[0]);

try { rmSync(profile, { recursive: true, force: true }); } catch {}

console.log("");
console.log(`设备登记管理系统 · 持久化测试（${path.basename(browser, ".exe")}）`);
console.log("─".repeat(64));
for (const s of steps) console.log(`${s.ok ? "✓" : "✗"} ${s.name}${s.ok ? "" : "  → " + s.detail}`);
console.log("─".repeat(64));
const failed = steps.filter((s) => !s.ok).length;
console.log(`通过 ${steps.length - failed}/${steps.length}`);
if (failed) process.exit(1);
console.log("✓ 全部通过");
