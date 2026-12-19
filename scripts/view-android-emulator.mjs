/**
 * Serves a page that shows the screen of the Android emulator and lets it be operated with the
 * mouse. scripts/start-android-emulator.sh starts it and prints the URL.
 *
 * Usage: node scripts/view-android-emulator.mjs
 *
 * The emulator's own window stays gray in the dev container, so the screen is captured with adb
 * instead. The page shows whatever is on the screen, sign-in pages included, so it is served on the
 * loopback interface only and every request needs the random token in the URL. Input is not logged.
 *
 * Exits by itself once the emulator is gone.
 */

import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import http from "node:http";

const SERIAL = "emulator-5554";
const PORT = 8787;
const ADB_TIMEOUT_MS = 10_000;
const EMULATOR_CHECK_INTERVAL_MS = 5_000;
/** How many checks in a row have to miss the emulator before this exits. */
const MISSED_CHECKS_BEFORE_EXIT = 3;
const MAX_INPUT_BYTES = 1_000;
const MAX_GESTURE_MS = 3_000;
/** A press longer than this is sent as a long press rather than as a tap. */
const LONG_PRESS_MS = 500;
/** A press that moves further than this, in screen pixels, is sent as a swipe. */
const SWIPE_DISTANCE_PX = 20;

const token = randomBytes(16).toString("hex");

const PAGE = `<!DOCTYPE html>
<html lang="ja">
<meta charset="UTF-8">
<title>Android エミュレーター</title>
<style>
  body { margin: 0; background: #222; color: #eee; font: 14px sans-serif; text-align: center; }
  img { height: calc(100vh - 44px); cursor: pointer; touch-action: none; user-select: none; }
  button { margin: 8px; padding: 4px 14px; }
</style>
<div>
  <button data-key="BACK">戻る</button><button data-key="HOME">ホーム</button>
  <span id="status"></span>
</div>
<img id="screen" draggable="false" alt="">
<script>
  const screen = document.getElementById("screen");
  const status = document.getElementById("status");
  let press = null;

  function send(input) {
    return fetch("input", { method: "POST", body: JSON.stringify(input) });
  }

  function positionOf(event) {
    const box = screen.getBoundingClientRect();
    return [
      Math.round(((event.clientX - box.left) / box.width) * screen.naturalWidth),
      Math.round(((event.clientY - box.top) / box.height) * screen.naturalHeight),
    ];
  }

  async function refresh() {
    for (;;) {
      try {
        const response = await fetch("frame");
        if (!response.ok) throw new Error(response.statusText);
        const previous = screen.src;
        screen.src = URL.createObjectURL(await response.blob());
        await screen.decode();
        if (previous) URL.revokeObjectURL(previous);
        status.textContent = "";
      } catch {
        status.textContent = "画面を取得できません";
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  screen.addEventListener("pointerdown", (event) => {
    screen.setPointerCapture(event.pointerId);
    press = { from: positionOf(event), startedAt: Date.now() };
  });
  screen.addEventListener("pointerup", (event) => {
    if (press === null) return;
    const durationMs = Math.min(${MAX_GESTURE_MS}, Math.max(50, Date.now() - press.startedAt));
    void send({ from: press.from, to: positionOf(event), durationMs });
    press = null;
  });
  for (const button of document.querySelectorAll("button")) {
    button.addEventListener("click", () => void send({ key: button.dataset.key }));
  }
  void refresh();
</script>
</html>
`;

/** Runs adb against the emulator and returns its stdout. */
function adb(...args) {
  return new Promise((resolve, reject) => {
    execFile(
      "adb",
      ["-s", SERIAL, ...args.map(String)],
      { encoding: "buffer", maxBuffer: 64 * 1024 * 1024, timeout: ADB_TIMEOUT_MS },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    );
  });
}

let pendingFrame = null;

/** Captures the screen as PNG. Requests made during a capture share its result. */
function captureFrame() {
  pendingFrame ??= adb("exec-out", "screencap", "-p").finally(() => {
    pendingFrame = null;
  });
  return pendingFrame;
}

function isPosition(value) {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((part) => Number.isInteger(part) && part >= 0 && part < 10_000)
  );
}

/**
 * Passes one key press or gesture to the emulator.
 *
 * Everything that reaches the adb command line is checked here to be a known key or an integer.
 *
 * @returns Whether `input` was valid.
 */
async function sendInput(input) {
  if (input.key === "BACK" || input.key === "HOME") {
    await adb("shell", "input", "keyevent", `KEYCODE_${input.key}`);
    return true;
  }
  const { from, to, durationMs } = input;
  if (!isPosition(from) || !isPosition(to)) return false;
  if (!Number.isInteger(durationMs) || durationMs <= 0 || durationMs > MAX_GESTURE_MS) return false;

  const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (distance > SWIPE_DISTANCE_PX || durationMs > LONG_PRESS_MS) {
    await adb("shell", "input", "swipe", ...from, ...to, durationMs);
  } else {
    await adb("shell", "input", "tap", ...from);
  }
  return true;
}

/** Reads the request body, or returns `null` if it is too long. */
async function readBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > MAX_INPUT_BYTES) return null;
  }
  return body;
}

async function handleRequest(request, respond) {
  if (request.url === `/${token}/`) return respond(200, "text/html", PAGE);
  if (request.url === `/${token}/frame`) return respond(200, "image/png", await captureFrame());
  if (request.url === `/${token}/input` && request.method === "POST") {
    const body = await readBody(request);
    if (body === null) return respond(413);
    return respond((await sendInput(JSON.parse(body))) ? 204 : 400);
  }
  return respond(404);
}

const server = http.createServer((request, response) => {
  const respond = (statusCode, contentType = "text/plain", body = "") => {
    response.writeHead(statusCode, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    });
    response.end(body);
  };
  handleRequest(request, respond).catch(() => {
    if (!response.headersSent) respond(500);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`http://127.0.0.1:${PORT}/${token}/`);
});

let missedChecks = 0;
setInterval(async () => {
  try {
    await adb("get-state");
    missedChecks = 0;
  } catch {
    missedChecks += 1;
    if (missedChecks >= MISSED_CHECKS_BEFORE_EXIT) process.exit(0);
  }
}, EMULATOR_CHECK_INTERVAL_MS);
