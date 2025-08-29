This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Mesh + Coinbase Demo (Quick Start)

A minimal Next.js app that uses the Mesh Connect Web Link SDK to:
- Connect a Coinbase sandbox account
- Pay $50 in USDC to a test wallet via Link UI
- Read portfolio (holdings) via Mesh API

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## What you need

- Node.js 18 or 20 (LTS recommended)
- Mesh Client ID and Sandbox API Key 

## Get the code
```
git clone https://github.com/atenno/mesh-demo.git
cd mesh-demo
```

## Install Dependencies
```
npm install
```

## Setup Local Enviroment

```
# macOS/Linux
cp .env.example .env.local
# Windows (PowerShell)
copy .env.example .env.local
```

Next, open the `.env.local` file and add in your Mesh Client ID and Sandbox API keys. 

## Run the app

Use `npm run dev` to start the app and visit [http://localhost:3000](http://localhost:3000) to view.

