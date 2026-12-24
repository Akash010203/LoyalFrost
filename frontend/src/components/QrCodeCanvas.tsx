"use client";
import { useEffect, useRef } from "react";
import QRCode from "qrcode";

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  downloadName?: string;
}

export function QrCodeCanvas({ value, size = 180, downloadName }: QrCodeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, value, {
      width: size,
      margin: 2,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    }).catch(() => {});
  }, [value, size]);

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${downloadName || "loyalfrost-qr"}.png`;
    a.click();
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="rounded-2xl border-2 border-[#0F172A] bg-white p-3">
        <canvas ref={canvasRef} />
      </div>
      {downloadName && (
        <button
          type="button"
          onClick={handleDownload}
          className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#0B63F6] hover:text-[#0B63F6] transition"
        >
          Download Unique QR (PNG)
        </button>
      )}
    </div>
  );
}
