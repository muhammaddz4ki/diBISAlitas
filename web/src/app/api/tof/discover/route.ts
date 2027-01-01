import dgram from "node:dgram";
import os from "node:os";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DISCOVERY_UDP_PORT = 4210;

async function probeEspStatus(ip: string, timeoutMs = 420): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`http://${ip}/status`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; device?: string };
    if (data?.ok && data?.device === "BiJALAN-ESP8266") {
      return ip;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function listenForUdpBeacon(timeoutMs = 1150): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });

    const finish = (ip: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
        // Ignore close errors
      }
      resolve(ip);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);

    socket.on("error", () => finish(null));
    socket.on("message", (msg, rinfo) => {
      const text = msg.toString("utf8").trim();
      if (text.startsWith("BIJALAN_ESP8266")) {
        finish(rinfo.address);
      }
    });

    try {
      socket.bind(DISCOVERY_UDP_PORT);
    } catch {
      finish(null);
    }
  });
}

function getLocalSubnets(): { prefix: string; selfLastOctet: number }[] {
  const interfaces = os.networkInterfaces();
  const subnets: { prefix: string; selfLastOctet: number }[] = [];
  const seen = new Set<string>();

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    const lowerName = name.toLowerCase();
    // Skip virtual/loopback adapters to keep scanning fast on the active Wi-Fi/Hotspot
    if (lowerName.includes("loopback") || lowerName.includes("vethernet") || lowerName.includes("docker")) {
      continue;
    }
    for (const addr of addrs) {
      if (addr.family !== "IPv4" || addr.internal) continue;
      const parts = addr.address.split(".");
      if (parts.length !== 4) continue;
      const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
      if (seen.has(prefix)) continue;
      seen.add(prefix);
      subnets.push({ prefix, selfLastOctet: Number(parts[3]) });
    }
  }

  return subnets;
}

async function scanSubnetsForEsp(): Promise<string | null> {
  const subnets = getLocalSubnets();
  for (const { prefix, selfLastOctet } of subnets) {
    const candidates: string[] = [];
    for (let i = 2; i <= 254; i++) {
      if (i === selfLastOctet) continue;
      candidates.push(`${prefix}.${i}`);
    }

    const batchSize = 48;
    for (let idx = 0; idx < candidates.length; idx += batchSize) {
      const batch = candidates.slice(idx, idx + batchSize);
      const results = await Promise.all(batch.map((ip) => probeEspStatus(ip, 380)));
      const found = results.find((ip): ip is string => Boolean(ip));
      if (found) return found;
    }
  }
  return null;
}

export async function GET() {
  const udpIp = await listenForUdpBeacon(1150);
  if (udpIp) {
    const verified = await probeEspStatus(udpIp, 600);
    if (verified) {
      return NextResponse.json({ ok: true, ip: verified, method: "udp" });
    }
  }

  const scannedIp = await scanSubnetsForEsp();
  if (scannedIp) {
    return NextResponse.json({ ok: true, ip: scannedIp, method: "scan" });
  }

  return NextResponse.json({ ok: false, ip: null }, { status: 404 });
}
