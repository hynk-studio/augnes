#!/usr/bin/env node

import { timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { closeSync, fstatSync } from "node:fs";
import { createServer } from "node:http";

const LOOPBACK_HOST = "127.0.0.1";
const childArguments = process.argv.slice(2);
const coordinated = childArguments[0] === "--codex-coordinated-start-v1";
const enrolledStart = coordinated || childArguments[0] === "--codex-enrolled-start-v1";
const retirementRelay = enrolledStart || childArguments[0] === "--codex-retirement-ipc-v1";
if (retirementRelay) childArguments.shift();
let finishing = false;

if (childArguments.length === 0 || (retirementRelay && !process.connected) ||
    (enrolledStart && !fstatSync(0).isSocket()) || (coordinated && !fstatSync(4).isSocket())) {
  process.exitCode = 2;
} else {
  const ownershipServer = createServer((request, response) => {
    if (request.method !== "GET" || request.url !== "/v1/ownership") {
      respond(response, 404, { error: "not_found" });
      return;
    }
    const supplied = Array.isArray(request.headers["x-augnes-child-ownership"])
      ? request.headers["x-augnes-child-ownership"][0]
      : request.headers["x-augnes-child-ownership"];
    if (!constantTimeEqual(supplied, process.env.AUGNES_RUNTIME_OWNERSHIP_TOKEN)) {
      respond(response, 403, {
        ownership_verified: false,
        reason: "ownership_unverified",
      });
      return;
    }
    respond(response, 200, {
      ownership_verified: true,
      schema_version: integerEnvironment("AUGNES_RUNTIME_SCHEMA_VERSION"),
      contract: process.env.AUGNES_RUNTIME_CONTRACT ?? null,
      generation_version: integerEnvironment(
        "AUGNES_RUNTIME_GENERATION_VERSION",
      ),
      generation_id: process.env.AUGNES_RUNTIME_GENERATION_ID ?? null,
      repository_fingerprint:
        process.env.AUGNES_RUNTIME_REPOSITORY_FINGERPRINT ?? null,
      instance_id: process.env.AUGNES_RUNTIME_INSTANCE_ID ?? null,
      role: process.env.AUGNES_RUNTIME_CHILD_ROLE ?? null,
      child_root_pid: process.pid,
      process_pid: process.pid,
      loopback_port: integerEnvironment("AUGNES_RUNTIME_CHILD_PORT"),
    });
  });
  ownershipServer.keepAliveTimeout = 500;
  ownershipServer.headersTimeout = 1_000;
  await new Promise((resolve, reject) => {
    ownershipServer.once("error", reject);
    ownershipServer.listen(
      { host: LOOPBACK_HOST, port: 0, exclusive: true },
      resolve,
    );
  });
  try {
    const ready = {
      type: "augnes-runtime-child-ownership-ready",
      port: ownershipServer.address().port,
      pid: process.pid,
    };
    if (retirementRelay) process.send?.(ready, () => {});
    else process.send?.(ready);
  } catch {
    // The parent may already have exited; the private listener remains usable.
  }

  const child = spawn(process.execPath, childArguments, {
    env: {
      ...process.env,
      AUGNES_RUNTIME_CHILD_ROOT_PID: String(process.pid),
    },
    // In gated mode the supervisor owns the only writer. The launcher
    // passes the socket through without reading or generating a permit.
    // The extra socket bypasses the read-only observation relay entirely.
    stdio: coordinated ? [0, "pipe", "pipe", "ipc", 4] : retirementRelay ? [enrolledStart ? 0 : "ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  if (enrolledStart) {
    closeSync(0);
    if (coordinated) closeSync(4);
    const lost = () => { if (child.connected) child.disconnect(); };
    if (process.connected) process.once("disconnect", lost);
    else lost();
  }
  if (retirementRelay) relayRetirementObservations(child);
  forwardWithoutOwningLifetime(child.stdout, process.stdout);
  forwardWithoutOwningLifetime(child.stderr, process.stderr);
  child.once("error", () => finish(ownershipServer, 1));
  child.once("exit", (code) => finish(ownershipServer, code ?? 1));
}

// The ownership listener describes this launcher only. The optional second
// hop can return evidence solely from the directly launched service.
function relayRetirementObservations(child) {
  const protocol = "augnes.codex.retirement.v1";
  const nonce = value => typeof value === "string" && /^[0-9a-f-]{36}$/u.test(value);
  const digest = value => typeof value === "string" && /^sha256:[0-9a-f]{64}$/u.test(value);
  const exact = (value, keys) => value && typeof value === "object" &&
    !Array.isArray(value) && Object.keys(value).sort().join(",") === keys;
  const pending = new Map();
  function detach() {
    process.off("message", request);
    child.off("message", reply);
    for (const entry of pending.values()) clearTimeout(entry.timer);
    pending.clear();
  }
  function unavailable() {
    detach();
    if (process.connected) process.disconnect();
  }
  function send(endpoint, message) {
    if (!endpoint.connected) return unavailable();
    try {
      endpoint.send(message, error => { if (error) unavailable(); });
    } catch {
      unavailable();
    }
  }
  function request(message, handle) {
    if (handle || message?.protocol !== protocol ||
        !exact(message, "challenge,generation,protocol,target")) return;
    const { generation, challenge, target } = message;
    if (!nonce(generation) || !nonce(challenge) || pending.size >= 16 || pending.has(challenge)) return;
    if (target === "readiness" && !enrolledStart) return;
    if (target !== null && target !== "readiness" && (!exact(target, "fingerprint,version") || !digest(target.fingerprint) ||
        typeof target.version !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,63}$/u.test(target.version))) return;
    // The supervisor enforces each request's (possibly shorter) deadline.
    const timer = setTimeout(() => pending.delete(challenge), 10_000);
    timer.unref();
    pending.set(challenge, { generation, target, timer });
    send(child, { protocol, generation, challenge, target });
  }
  function reply(message, handle) {
    if (handle || message?.protocol !== protocol || message.pid !== child.pid ||
        !exact(message, "challenge,generation,host,pid,protocol,result")) return;
    const { generation, challenge, host, result } = message;
    const entry = pending.get(challenge);
    if (!entry || entry.generation !== generation || !digest(host)) return;
    clearTimeout(entry.timer);
    pending.delete(challenge);
    if (entry.target === "readiness") {
      if (typeof result !== "boolean") return;
    } else if (entry.target === null) {
      if (result !== null) return;
    } else {
      const pinned = result?.state === "withdrawn" || result?.state === "assignable";
      if (!exact(result, pinned ? "admissions,challenge,host,pin,state,target" :
          "admissions,challenge,host,state,target") ||
          (pinned ? !digest(result.pin) : !["in_use", "unknown"].includes(result.state)) ||
          result.host !== host || result.challenge !== challenge || result.target !== entry.target.fingerprint ||
          !Number.isSafeInteger(result.admissions) || result.admissions < 0) return;
    }
    send(process, { protocol, generation, challenge, host, result, pid: child.pid, launcher_pid: process.pid });
  }
  process.on("message", request);
  process.once("disconnect", detach);
  child.on("message", reply);
  child.once("disconnect", unavailable);
  child.once("exit", unavailable);
  child.once("error", unavailable);
}

function finish(server, exitCode) {
  if (finishing) return;
  finishing = true;
  if (!server.listening) {
    process.exitCode = exitCode;
    return;
  }
  server.close(() => {
    process.exitCode = exitCode;
  });
  server.closeAllConnections?.();
}

function forwardWithoutOwningLifetime(source, destination) {
  let forwarding = true;
  const stopForwardingOnClosedParent = () => {
    forwarding = false;
  };
  destination.on("error", stopForwardingOnClosedParent);
  source.on("data", (chunk) => {
    if (!forwarding) return;
    try {
      destination.write(chunk, (error) => {
        if (error) stopForwardingOnClosedParent();
      });
    } catch {
      stopForwardingOnClosedParent();
    }
  });
}

function respond(response, statusCode, body) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function integerEnvironment(name) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) ? value : null;
}

function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}
