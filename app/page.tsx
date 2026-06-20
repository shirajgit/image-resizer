"use client";

import { useRef, useState } from "react";

type ExactPreset = {
  id: string; tag: string; label: string; spec: string; kb: number;
  mode: "exact"; w: number; h: number;
};
type NonePreset = {
  id: string; tag: string; label: string; spec: string; kb: number;
  mode: "none";
};
type Preset = ExactPreset | NonePreset;

type LoadedImg = { url: string; bytes: number; name: string; width: number; height: number };
type ResizeResult = { url: string; size: number; w: number; h: number; fit: boolean; savedPct: number; name: string };

const PRESETS: Preset[] = [
  { id: "photo",  tag: "Photo",     label: "Passport / form photo", spec: "200×230 px · ≤50 KB",  kb: 50,  mode: "exact", w: 200, h: 230 },
  { id: "sign",   tag: "Signature", label: "Signature",             spec: "140×60 px · ≤20 KB",   kb: 20,  mode: "exact", w: 140, h: 60  },
  { id: "photoL", tag: "Photo",     label: "Photo, larger",         spec: "350×450 px · ≤100 KB", kb: 100, mode: "exact", w: 350, h: 450 },
  { id: "k50",    tag: "Any image", label: "Keep shape",            spec: "≤50 KB · same size",   kb: 50,  mode: "none" },
  { id: "k100",   tag: "Any image", label: "Keep shape",            spec: "≤100 KB · same size",  kb: 100, mode: "none" },
  { id: "k200",   tag: "Document",  label: "Scan / document",       spec: "≤200 KB",              kb: 200, mode: "none" },
];

const kb = (b: number) => (b / 1024).toFixed(1) + " KB";

export default function Page() {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [img, setImg] = useState<LoadedImg | null>(null);
  const [active, setActive] = useState<Preset | null>(null);
  const [customKb, setCustomKb] = useState("");
  const [maxDim, setMaxDim] = useState("");
  const [over, setOver] = useState(false);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<ResizeResult | null>(null);

  function loadFile(file?: File | null) {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    const im = new window.Image();
    im.onload = () => {
      imgRef.current = im;
      setImg({ url, bytes: file.size, name: file.name.replace(/\.[^.]+$/, "") || "image", width: im.naturalWidth, height: im.naturalHeight });
      setResult(null);
    };
    im.src = url;
  }

  function selectPreset(p: Preset) {
    setActive(p);
    setCustomKb(String(p.kb));
    setMaxDim("");
  }
  function onCustomKb(v: string) { setActive(null); setCustomKb(v); }
  function onMaxDim(v: string) { setActive(null); setMaxDim(v); }

  function makeCanvas(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h); // flatten for JPEG
    paint(ctx);
    return c;
  }

  function drawExact(im: HTMLImageElement, tw: number, th: number): HTMLCanvasElement {
    return makeCanvas(tw, th, (ctx) => {
      const iw = im.naturalWidth, ih = im.naturalHeight;
      const s = Math.max(tw / iw, th / ih);
      const dw = iw * s, dh = ih * s;
      ctx.drawImage(im, (tw - dw) / 2, (th - dh) / 2, dw, dh);
    });
  }

  const toBlob = (canvas: HTMLCanvasElement, q: number): Promise<Blob> =>
    new Promise((res) => canvas.toBlob((b) => res(b as Blob), "image/jpeg", q));

  async function bestUnder(canvas: HTMLCanvasElement, targetBytes: number): Promise<Blob> {
    let lo = 0.05, hi = 0.95, best: Blob | null = null;
    for (let i = 0; i < 8; i++) {
      const q = (lo + hi) / 2;
      const blob = await toBlob(canvas, q);
      if (blob.size <= targetBytes) { best = blob; lo = q; } else { hi = q; }
    }
    if (best) return best;
    return await toBlob(canvas, 0.05);
  }

  const canRun = !!img && (!!active || Number(customKb) >= 5) && !working;

  async function run() {
    const im = imgRef.current;
    if (!im) return;
    setWorking(true);
    const targetBytes = (active ? active.kb : Number(customKb)) * 1024;
    let blob: Blob, outW: number, outH: number, fit: boolean;

    if (active && active.mode === "exact") {
      const canvas = drawExact(im, active.w, active.h);
      outW = active.w; outH = active.h;
      blob = await bestUnder(canvas, targetBytes); fit = blob.size <= targetBytes;
    } else {
      const cap = active ? 0 : (Number(maxDim) || 0);
      let w = im.naturalWidth, h = im.naturalHeight;
      if (cap && Math.max(w, h) > cap) { const r = cap / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r); }
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const canvas = makeCanvas(w, h, (ctx) => ctx.drawImage(im, 0, 0, w, h));
        const b = await bestUnder(canvas, targetBytes);
        if (b.size <= targetBytes || Math.max(w, h) <= 60) { blob = b; outW = w; outH = h; fit = b.size <= targetBytes; break; }
        w = Math.round(w * 0.85); h = Math.round(h * 0.85);
      }
    }

    const url = URL.createObjectURL(blob);
    const savedPct = img && img.bytes > 0 ? Math.max(0, (1 - blob.size / img.bytes) * 100) : 0;
    const suffix = active ? active.id : Number(customKb) + "kb";
    const baseName = img ? img.name : "image";
    setResult({ url, size: blob.size, w: outW, h: outH, fit, savedPct, name: baseName + "-" + suffix + ".jpg" });
    setWorking(false);
  }

  function reset() {
    imgRef.current = null;
    setImg(null); setActive(null); setCustomKb(""); setMaxDim(""); setResult(null);
  }

  return (
    <div className="wrap">
      <header className="top">
        <div className="brand"><span className="mark" /> Form Upload Kit</div>
        {/* ===== REQUIRED BUTTON — do not remove or rename ===== */}
        <a className="dh-btn" href="https://digitalheroesco.com" target="_blank" rel="noopener noreferrer">
          Built for Digital Heroes ↗
        </a>
      </header>

      <section className="hero">
        <h1>Photo &amp; signature, sized exactly for your form.</h1>
        <p>
          Pick what you&apos;re uploading, drop your image, and get a JPEG at the right pixel size <em>and</em> under the
          KB limit — photos auto-cropped to the correct shape, not stretched. All in your browser, nothing uploaded.
        </p>
      </section>

      <div className="card">
        {!img && (
          <>
            <label
              className={"drop" + (over ? " over" : "")}
              htmlFor="picker"
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) loadFile(e.dataTransfer.files[0]); }}
            >
              <div className="icon">＋</div>
              <strong>Drop your image here</strong>
              <span>or click to choose · JPG, PNG or WEBP</span>
            </label>
            <input id="picker" className="vh" type="file" accept="image/*" onChange={(e) => loadFile(e.target.files?.[0])} />
          </>
        )}

        {img && !result && (
          <div className="controls">
            <div className="label">What are you uploading?</div>
            <div className="preset-grid">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={"preset" + (active && active.id === p.id ? " active" : "")}
                  onClick={() => selectPreset(p)}
                >
                  <div className="tag">{p.tag}</div>
                  <div className="pl">{p.label}</div>
                  <div className="ps">{p.spec}</div>
                </button>
              ))}
            </div>

            <div className="row2">
              <div className="group">
                <div className="label">Or set KB limit</div>
                <input type="number" min="5" step="1" placeholder="e.g. 50" value={customKb} onChange={(e) => onCustomKb(e.target.value)} />
              </div>
              <div className="group">
                <div className="label">Max side (px) — optional</div>
                <input type="number" min="50" step="10" placeholder="keep original" value={maxDim} disabled={!!(active && active.mode === "exact")} onChange={(e) => onMaxDim(e.target.value)} />
                <div className="hint">Only used in custom mode. Presets set their own exact size.</div>
              </div>
            </div>

            <div className="specnote">Specs shown are common defaults — always double-check the exact numbers your form asks for.</div>
            <button className="go" disabled={!canRun} onClick={run}>
              {working ? "Working…" : canRun ? "Make it form-ready" : "Pick an option above"}
            </button>
          </div>
        )}

        {img && result && (
          <div className="result">
            <div className="compare">
              <div className="pane">
                <div className="ptitle">Original</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="original preview" />
                <div><span className="sizepill over">{kb(img.bytes)}</span></div>
                <div className="dims">{img.width} × {img.height} px</div>
              </div>
              <div className="pane">
                <div className="ptitle">Form-ready</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={result.url} alt="resized preview" />
                <div><span className={"sizepill " + (result.fit ? "under" : "over")}>{kb(result.size)}</span></div>
                <div className="dims">{result.w} × {result.h} px</div>
              </div>
            </div>
            <div className="savings">
              From <b>{kb(img.bytes)}</b> → <b>{kb(result.size)}</b> · <b>{result.savedPct.toFixed(0)}% smaller</b>
            </div>
            <a className="download" href={result.url} download={result.name}>Download JPEG</a>
            <button className="reset" onClick={reset}>↺ Resize another image</button>
            {result.fit ? (
              <div className="note">Saved as JPEG. Transparent areas flattened to white (forms require JPEG).</div>
            ) : (
              <div className="note warn">Couldn&apos;t get under the limit at the required dimensions. Raise the KB a little, or pick a smaller-dimension option.</div>
            )}
          </div>
        )}
      </div>

      {/* ===== REQUIRED: your real name + email ===== */}
      <footer className="contact">
        Built by <span className="name">Shiraj Mujawar</span> ·{" "}
        <a href="mailto:shirajmujawar03@gmail.com">Shirajmujawar03@gmail.com</a>
      </footer>
    </div>
  );
}
