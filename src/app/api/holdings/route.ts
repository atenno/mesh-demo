import { NextRequest, NextResponse } from "next/server";

const BASE = process.env.MESH_BASE_URL!;
const ID = process.env.MESH_CLIENT_ID!;
const SECRET = process.env.MESH_CLIENT_SECRET!;

export async function POST(req: NextRequest) {
  const body = await req.json();
  const type = body?.type ?? "coinbase";
  const token = body?.authToken ?? body?.accessToken;

  if (!token) {
    return NextResponse.json({ error: "Missing authToken/accessToken" }, { status: 400 });
  }

  const res = await fetch(`${BASE}/api/v1/holdings/get`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Client-Id": ID,
      "X-Client-Secret": SECRET,
    },
    body: JSON.stringify({ authToken: token, type, includeMarketValue: true }),
  });

  const json = await res.json();
  if (!res.ok) {
    return NextResponse.json({ error: "Mesh error", detail: json }, { status: 500 });
  }

  return NextResponse.json(json);
}
