# Hero resizer

A free, privacy-first tool to resize a **photo or signature** to the exact pixel size **and** KB limit that government, exam, and passport forms demand — all in your browser. Nothing is ever uploaded to a server.

Built with **Next.js** (App Router) and deployed on **Vercel**.

## Features
- One-tap presets for passport photo, signature, and documents (sets pixel size + KB limit together)
- Smart center-crop so photos come out the right shape, never stretched
- Target-size compression: binary-searches JPEG quality to land just under your KB limit
- 100% client-side — private, instant, free, zero external libraries for the image work

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000

## Build
```bash
npm run build
npm start
```

## Deploy
Push to GitHub, import the repo on [Vercel](https://vercel.com), and deploy on the free Hobby plan. Next.js is auto-detected — no configuration needed.

---
Built for Digital Heroes — https://digitalheroesco.com
