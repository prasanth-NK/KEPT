import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
for (const job of jobs) {
  const htmlPath = path.resolve(job.html);
  const pngPath = path.resolve(job.png);
  const scale = job.scale || 1;
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    `--force-device-scale-factor=${scale}`,
    `--window-size=${job.width},${job.height}`,
    `--screenshot=${pngPath}`,
    `file://${htmlPath}`,
  ];
  execFileSync("google-chrome", args, { stdio: "pipe" });
  const stat = fs.statSync(pngPath);
  console.log(`Rendered ${path.basename(pngPath)} (${job.width}x${job.height} @${scale}x) -> ${Math.round(stat.size / 1024)} KB`);
}
