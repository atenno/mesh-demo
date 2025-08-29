import { NextRequest, NextResponse } from "next/server";

const BASE = process.env.MESH_BASE_URL!;
const ID = process.env.MESH_CLIENT_ID!;
const SECRET = process.env.MESH_CLIENT_SECRET!;

// Ethereum mainnet (Mesh network id) + test destination
const ETHEREUM_NETWORK_ID = "e3c7fdd8-b1fc-4e51-85ae-bb276e075611";
const DEST = "0x0Ff0000f0A0f0000F0F000000000ffFf00f0F0f0";

export async function POST(req: NextRequest) {
  const { userId = "demo-user-1", mode = "connect" } = await req.json().catch(() => ({}));

  const baseBody: Record<string, unknown> = {
    userId,
    restrictMultipleAccounts: true,
    disableApiKeyGeneration: false,
  };

  const body =
    mode === "pay"
      ? {
          ...baseBody,
          transferOptions: {
            toAddresses: [{ networkId: ETHEREUM_NETWORK_ID, symbol: "USDC", address: DEST }],
            amountInFiat: 50,
            isInclusiveFeeEnabled: false,
            generatePayLink: false,
          },
        }
      : baseBody;

  const res = await fetch(`${BASE}/api/v1/linktoken`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Client-Id": ID,
      "X-Client-Secret": SECRET,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    return NextResponse.json({ error: "Mesh error", detail: text }, { status: 500 });
  }

  const data = await res.json();
  return NextResponse.json({ linkToken: data?.content?.linkToken });
}
