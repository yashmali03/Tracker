import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
export const payload = (host: string, code: string) =>
  host === "relay" ? "ARK2|" + code : "ARK1|" + host + "|" + code;
export function parsePair(value: string) {
  if (/^ARK2\|[A-Za-z0-9+/]{107}=$/.test(value))
    return { host: "relay", code: value.slice(5) };
  const parts = value.split("|");
  if (
    parts.length !== 3 ||
    parts[0] !== "ARK1" ||
    !/^([A-F0-9]{20})-[0-9]{8}$/.test(parts[2])
  )
    return;
  const ip = parts[1].split(".");
  if (
    ip.length !== 4 ||
    ip.some((n) => !/^\d{1,3}$/.test(n) || +n > 255 || String(+n) !== n)
  )
    return;
  const [a, b] = ip.map(Number);
  if (!(
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  ))
    return;
  return { host: parts[1], code: parts[2] };
}
export function PairQR({ host, code }: { host: string; code: string }) {
  return (
    <div className="pairQR">
      <QRCodeSVG
        value={payload(host, code)}
        size={host === "relay" ? 288 : 232}
        level="M"
        marginSize={4}
        title="Scan in ARK OS on your phone"
      />
      <small>One use · expires in 5 minutes</small>
      {host === "relay" ? (
        <small>Scan in ARK OS on Android. Mobile data works.</small>
      ) : (
        <details>
          <summary>Enter manually</summary>
          <p>{host}</p>
          <code>{code}</code>
        </details>
      )}
    </div>
  );
}
export function Scanner({
  found,
  cancel,
}: {
  found: (host: string, code: string) => void;
  cancel: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState("Starting camera…");
  const callback = useRef(found);
  callback.current = found;
  useEffect(() => {
    let live = true,
      stream: MediaStream | undefined,
      timeout = 0;
    const stop = () => {
      live = false;
      clearTimeout(timeout);
      stream?.getTracks().forEach((t) => t.stop());
    };
    async function start() {
      const { default: read } = await import("jsqr");
      if (!live) return;
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
      });
      const v = video.current;
      if (!live || !v) {
        stop();
        return;
      }
      v.srcObject = stream;
      await v.play();
      if (!live) return;
      const canvas = document.createElement("canvas"),
        ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      function frame() {
        if (!live || !v) return;
        if (v.videoWidth && v.videoHeight) {
          const side = Math.min(v.videoWidth, v.videoHeight),
            w = Math.min(720, side);
          canvas.width = canvas.height = w;
          ctx.drawImage(
            v,
            (v.videoWidth - side) / 2,
            (v.videoHeight - side) / 2,
            side,
            side,
            0,
            0,
            w,
            w,
          );
          const qr = read(ctx.getImageData(0, 0, w, w).data, w, w, {
            inversionAttempts: "dontInvert",
          });
          if (qr) {
            const pair = parsePair(qr.data);
            if (pair) {
              stop();
              callback.current(pair.host, pair.code);
              return;
            }
            setStatus("Use the QR code shown by ARK OS on your PC.");
          }
        }
        timeout = window.setTimeout(frame, 220);
      }
      setStatus("Center the desktop QR code in the square.");
      frame();
    }
    start().catch(() => {
      if (live)
        setStatus(
          "Camera unavailable. Allow camera access or use manual entry.",
        );
      stop();
    });
    return stop;
  }, []);
  return (
    <div className="pairQR">
      <video ref={video} muted playsInline />
      <p role="status">{status}</p>
      <button onClick={cancel}>Close scanner</button>
    </div>
  );
}
