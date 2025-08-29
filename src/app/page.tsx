"use client";

import { useEffect, useRef, useState } from "react";
import type { LinkPayload } from "@meshconnect/web-link-sdk";

/** ---------- types ---------- */
type MeshLink = { openLink: (token: string) => void; closeLink?: () => void };
type Auth = { authToken: string };
type Order = {
  status: "idle" | "pending" | "paid" | "failed";
  txId?: string;
  amount?: number;
  symbol?: string;
  toAddress?: string;
};

type Row = {
  name?: string;
  symbol?: string;
  quantity?: number;
  lastPrice?: number;
  marketValue?: number;
  costPerUnit?: number; 
};

/** ---------- config ---------- */
const PUBLIC_CLIENT_ID = process.env.NEXT_PUBLIC_MESH_CLIENT_ID as string | undefined;

/** ---------- helpers ---------- */
const mask = (s?: string, head = 6, tail = 4) => {
  if (!s) return "";
  if (s.length <= head + tail) return s;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
};

const th: React.CSSProperties = { textAlign: "left", borderBottom: "1px solid #eee", padding: "8px 6px" };
const td: React.CSSProperties = { borderBottom: "1px solid #f4f4f4", padding: "8px 6px" };
const num = (v: any) => (typeof v === "number" ? v : v ? Number(v) : undefined);
const fmtNum = (n?: number) =>
  typeof n === "number" ? n.toLocaleString(undefined, { maximumFractionDigits: 8 }) : "-";
const fmtUsd = (n?: number) =>
  typeof n === "number" ? n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 }) : "-";

function extractTokenFromLinkPayload(payload: LinkPayload): {
  token?: string;
  expiresAtMs?: number;
} {
  const at: any = (payload as any)?.accessToken;

  // Coinbase sandbox returns per-account tokens; we take the first one.
  const token: string | undefined =
    Array.isArray(at?.accountTokens) ? at.accountTokens[0]?.accessToken : undefined;

  const expiresAtMs =
    typeof at?.expiresInSeconds === "number"
      ? Date.now() + at.expiresInSeconds * 1000
      : undefined;

  return { token, expiresAtMs };
}

function toRows(json: any): Row[] {
  if (!json) return [];
  const c = json?.content ?? json;
  const rows: Row[] = [];

  if (Array.isArray(c?.cryptocurrencyPositions)) {
    for (const p of c.cryptocurrencyPositions) {
      rows.push({
        name: p?.name,
        symbol: p?.symbol,
        quantity: num(p?.amount),
        lastPrice: num(p?.lastPrice),
        marketValue: num(p?.marketValue),
        costPerUnit: num(p?.costBasis),
      });
    }
  }

  if (Array.isArray(c?.holdings)) {
    for (const h of c.holdings) {
      rows.push({
        name: h?.name ?? h?.assetName,
        symbol: h?.symbol,
        quantity: num(h?.quantity ?? h?.amount ?? h?.balance),
        marketValue: num(h?.marketValue ?? h?.usdValue),
        lastPrice: num((h as any)?.lastPrice),
      });
    }
  }
  if (Array.isArray(c?.accounts)) {
    for (const acc of c.accounts) {
      const positions = acc?.positions ?? acc?.holdings ?? [];
      for (const p of positions) {
        rows.push({
          name: p?.name ?? p?.assetName,
          symbol: p?.symbol,
          quantity: num(p?.quantity ?? p?.amount ?? p?.balance),
          marketValue: num(p?.marketValue ?? p?.usdValue),
          lastPrice: num((p as any)?.lastPrice),
        });
      }
    }
  }

  rows.sort((a, b) => (b.marketValue ?? 0) - (a.marketValue ?? 0));
  return rows;
}

function tryStringify(x: any): string {
  try { return JSON.stringify(x, null, 2); } catch { return String(x); }
}

/** ---------- component ---------- */
export default function Home() {
  const meshRef = useRef<MeshLink | null>(null);

  const [log, setLog] = useState<string[]>([]);
  const [sdkReady, setSdkReady] = useState(false);
  const [linking, setLinking] = useState(false);

  // auth + expiry (so we can tell if token is still valid)
  const [auth, setAuth] = useState<Auth | null>(null);
  const [authExpMs, setAuthExpMs] = useState<number | null>(null);

  // app data
  const [order, setOrder] = useState<Order>({ status: "idle" });
  const [holdings, setHoldings] = useState<any | null>(null);

  const push = (s: string) => setLog((prev) => [s, ...prev]);

  // Hydrate token + expiry from localStorage
  useEffect(() => {
    try {
      const cached = typeof window !== "undefined" ? localStorage.getItem("mesh_auth_token") : null;
      const expStr = typeof window !== "undefined" ? localStorage.getItem("mesh_auth_exp") : null;
      if (cached) {
        setAuth({ authToken: cached });
        if (expStr) setAuthExpMs(Number(expStr));
        push(`Loaded cached access token (len=${cached.length}, ${mask(cached)})`);
      } else {
        push("No cached access token found in localStorage.");
      }
    } catch (e) {
      push(`localStorage read error: ${(e as Error).message}`);
    }
  }, []);

  // Load SDK on client only
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (typeof window === "undefined") return;
      try {
        const { createLink } = await import("@meshconnect/web-link-sdk");
        const link = createLink({
          ...(PUBLIC_CLIENT_ID ? { clientId: PUBLIC_CLIENT_ID } : {}),
          onIntegrationConnected: (payload: LinkPayload) => {
            const { token, expiresAtMs } = extractTokenFromLinkPayload(payload);

            if (token) {
              setAuth({ authToken: token });
              if (typeof expiresAtMs === "number") setAuthExpMs(expiresAtMs);
              try {
                localStorage.setItem("mesh_auth_token", token);
                if (typeof expiresAtMs === "number") {
                  localStorage.setItem("mesh_auth_exp", String(expiresAtMs));
                }
              } catch {}
              const when = expiresAtMs ? ` (exp ${new Date(expiresAtMs).toLocaleTimeString()})` : "";
              push(`Connected. Access token captured (len=${token.length})${when}`);
            } else {
              push("Connected but token not found in payload.");
            }
          },
          onTransferFinished: (p: any) => {
            if (p?.status === "success") {
              setOrder({ status: "paid", txId: p.txId, amount: p.amount, symbol: p.symbol, toAddress: p.toAddress });
              push(`Transfer success: ${p.amount} ${p.symbol} -> ${p.toAddress} (txId: ${p.txId})`);
            } else {
              setOrder({ status: "failed" });
              push(`Transfer error: ${p?.errorMessage ?? "unknown"}`);
            }
          },
          onExit: (err?: string) => push(err ? `Link closed: ${err}` : "Link closed."),
          onEvent: (ev: any) => push(`Event: ${tryStringify(ev)}`),
          accessTokens: [],
          transferDestinationTokens: [],
        });
        if (!cancelled) {
          meshRef.current = link;
          setSdkReady(true);
          push("Mesh SDK ready.");
        }
      } catch (e: any) {
        push(`SDK load error: ${e?.message ?? e}`);
      }
    })();
    return () => {
      cancelled = true;
      try { meshRef.current?.closeLink?.(); } catch {}
    };
  }, []);

  // ESC to force-close overlay if it ever gets stuck
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        try { meshRef.current?.closeLink?.(); push("Link closed via Escape"); } catch {}
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasValidToken = () => {
    if (!auth?.authToken) return false;
    if (!authExpMs) return true; // if no expiry provided, treat as valid for demo
    return Date.now() < authExpMs;
  };

  // Open link (mode: connect | pay) — skips connect if we already have a valid token
  const openLink = async (mode: "connect" | "pay") => {
    if (!sdkReady || !meshRef.current) return push("SDK not ready yet.");

    if (mode === "connect" && hasValidToken()) {
      push("Already connected with a valid token. Skipping Link.");
      return;
    }

    setLinking(true);
    try {
      const res = await fetch("/api/linktoken", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: "demo-user-1", mode }),
      });
      const { linkToken, error, detail } = await res.json();
      if (error) throw new Error(detail ?? error);
      push(`linkToken length: ${linkToken?.length ?? 0} (mode=${mode})`);
      meshRef.current.openLink(linkToken);
      if (mode === "pay") setOrder({ status: "pending" });
    } catch (e: any) {
      push(`Failed to open link: ${e.message}`);
    } finally {
      setLinking(false);
    }
  };

  // Server-side portfolio read
  const fetchPortfolio = async () => {
    if (!auth?.authToken) return push("No access token yet.");
    const res = await fetch("/api/holdings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authToken: auth.authToken, type: "coinbase" }),
    });
    const json = await res.json();
    if (res.ok) {
      setHoldings(json);
      push("Loaded portfolio.");
    } else {
      push(`Portfolio error: ${JSON.stringify(json)}`);
    }
  };

  const rows: Row[] = toRows(holdings);

  return (
    <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", gap: 16, alignItems: "center", padding: 32 }}>
      <h1 style={{ fontSize: 24, fontWeight: 600 }}>aTenno Mesh + Coinbase Demo</h1>

      {/* Product card: $50 Shoes */}
      <section style={{ width: "100%", maxWidth: 900, border: "1px solid #eee", borderRadius: 12, padding: 16 }}>
        <h2 style={{ fontWeight: 600, marginBottom: 8 }}>Pay for Shoes</h2>

        <div style={{ display: "grid", gridTemplateColumns: "180px 1fr auto", gap: 16, alignItems: "center" }}>
          {/* Shoes image */}
          <img
            src="https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=360&q=60"
            alt="Classic sneakers"
            width={180}
            height={120}
            style={{ width: "180px", height: "120px", objectFit: "cover", borderRadius: 12, border: "1px solid #eee" }}
          />
          <div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>Classic Sneakers</div>
            <div style={{ color: "#555" }}>Price: <strong>$50.00</strong></div>
          </div>
          <button
            onClick={() => openLink("pay")}
            disabled={!sdkReady || linking}
            style={{ borderRadius: 12, padding: "10px 16px", background: "black", color: "white", height: 44 }}
            title="Pay $50 in USDC from Coinbase via Mesh Link"
          >
            {sdkReady ? "Pay $50 (USDC, Coinbase)" : "Loading SDK..."}
          </button>
        </div>

        {/* Receipt */}
        {order.status !== "idle" && (
          <div style={{ marginTop: 12, padding: 12, border: "1px solid #ddd", borderRadius: 8 }}>
            <div>Status: <strong style={{ textTransform: "capitalize" }}>{order.status}</strong></div>
            {order.txId && (
              <>
                <div>Amount: {order.amount} {order.symbol}</div>
                <div>To: <code>{order.toAddress}</code></div>
                <div>TxId: <code>{order.txId}</code></div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Connect + Portfolio actions */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button
          onClick={() => openLink("connect")}
          disabled={!sdkReady || linking || hasValidToken()}
          style={{ borderRadius: 12, padding: "8px 16px", border: "1px solid #ddd" }}
          title={hasValidToken() ? "Already connected" : "Connect your Coinbase account"}
        >
          {hasValidToken() ? "Coinbase Connected" : (sdkReady ? "Connect Coinbase" : "Loading SDK...")}
        </button>

        <button
          onClick={fetchPortfolio}
          disabled={!auth?.authToken}
          style={{ borderRadius: 12, padding: "8px 16px", border: "1px solid #ddd" }}
          title={auth?.authToken ? "Read current portfolio" : "Connect first to get an access token"}
        >
          Read Portfolio
        </button>
      </div>

      <p style={{ fontSize: 12, color: "#555" }}>Sandbox MFA for connect & transfer: <code>123456</code></p>

      {/* Portfolio table */}
      {rows.length > 0 && (
        <section style={{ width: "100%", maxWidth: 980, border: "1px solid #eee", borderRadius: 12, padding: 16 }}>
          <h2 style={{ fontWeight: 600, marginBottom: 8 }}>Portfolio (Coinbase)</h2>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>
                <th style={th}>Asset</th>
                <th style={th}>Symbol</th>
                <th style={th}>Qty</th>
                <th style={th}>Last Price</th>
                <th style={th}>Value</th>
                <th style={th}>Cost Basis</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td style={td}>{r.name ?? "-"}</td>
                  <td style={td}>{r.symbol ?? "-"}</td>
                  <td style={td}>{fmtNum(r.quantity)}</td>
                  <td style={td}>{fmtUsd(r.lastPrice)}</td>
                  <td style={td}>{fmtUsd(r.marketValue)}</td>
                  <td style={td}>{fmtUsd(r.costPerUnit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Collapsible: Raw portfolio JSON */}
      {holdings && (
        <details style={{ width: "100%", maxWidth: 980, border: "1px solid #eee", borderRadius: 12, padding: 12 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>Raw portfolio JSON</summary>
          <pre style={{ fontSize: 12, overflow: "auto", marginTop: 8 }}>{JSON.stringify(holdings, null, 2)}</pre>
        </details>
      )}

      {/* Collapsible: Log */}
      <details style={{ width: "100%", maxWidth: 980, border: "1px solid #eee", borderRadius: 12, padding: 12 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Log</summary>
        <ul style={{ fontSize: 12, margin: "8px 0 0 16px", padding: 0 }}>
          {log.map((l, i) => <li key={i}>• {l}</li>)}
        </ul>
      </details>
    </main>
  );
}
