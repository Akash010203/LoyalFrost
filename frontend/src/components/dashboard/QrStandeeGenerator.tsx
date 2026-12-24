"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer } from "lucide-react";

import { StoreSettings } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

interface Props {
  settings: StoreSettings;
}

export function QrStandeeGenerator({ settings }: Props) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const appOrigin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const captureUrl = `${appOrigin}/c/${settings.slug}`;

  useEffect(() => {
    QRCode.toDataURL(captureUrl, {
      errorCorrectionLevel: "H",
      width: 480,
      margin: 2,
      color: { dark: "#162536", light: "#FFFFFF" },
    }).then(setQrDataUrl);
  }, [captureUrl]);

  const downloadHighResPng = async () => {
    const canvas = document.createElement("canvas");
    // A5 @ 300 DPI: 1748 x 2480 px
    canvas.width = 1748;
    canvas.height = 2480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#DCE9F1");
    grad.addColorStop(0.55, "#BDD5E4");
    grad.addColorStop(1, "#8FB1C8");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Giant watermark
    ctx.fillStyle = "rgba(255,255,255,0.34)";
    ctx.font = "300 220px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("VIP REWARD", canvas.width / 2, 340);

    // Frosted center card
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.beginPath();
    ctx.roundRect(180, 420, canvas.width - 360, 1780, 84);
    ctx.fill();

    ctx.fillStyle = "#0B7CFF";
    ctx.font = "600 44px sans-serif";
    ctx.fillText(settings.name.toUpperCase(), canvas.width / 2, 570);

    ctx.fillStyle = "#162536";
    ctx.font = "700 84px sans-serif";
    ctx.fillText(`Scan to Win up to ${settings.max_discount}% OFF`, canvas.width / 2, 700);

    ctx.fillStyle = "#52687A";
    ctx.font = "400 40px sans-serif";
    ctx.fillText("Instant WhatsApp Voucher · Takes 10 Seconds", canvas.width / 2, 780);

    if (qrDataUrl) {
      const img = new Image();
      img.src = qrDataUrl;
      await new Promise((resolve) => {
        img.onload = resolve;
      });
      ctx.drawImage(img, canvas.width / 2 - 430, 880, 860, 860);
    }

    ctx.fillStyle = "#0B7CFF";
    ctx.font = "600 42px sans-serif";
    ctx.fillText("Point your phone camera here", canvas.width / 2, 1860);

    ctx.fillStyle = "#52687A";
    ctx.font = "400 32px monospace";
    ctx.fillText(captureUrl, canvas.width / 2, 2060);

    const link = document.createElement("a");
    link.download = `${settings.slug}-a5-standee-300dpi.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <div className="mx-auto max-w-md overflow-hidden rounded-[32px] border border-white/80 bg-gradient-to-b from-[#DCE9F1] via-[#BDD5E4] to-[#8FB1C8] p-6 text-center shadow-ice-white">
          <p className="font-serif text-4xl font-light tracking-[0.14em] text-white/45">
            LOYALTY
          </p>
          <div className="ice-glass-white -mt-4 rounded-[28px] p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cobalt">
              {settings.name}
            </p>
            <h3 className="mt-2 text-2xl font-semibold text-ice-slate">
              Scan to Win up to {settings.max_discount}% OFF
            </h3>
            <p className="mt-1 text-xs text-ice-slate/65">
              Unlock your instant WhatsApp voucher &amp; birthday VIP treats
            </p>

            <div className="mx-auto my-5 inline-flex rounded-3xl border border-ice-slate/10 bg-white p-4 shadow-sm">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR code for ${settings.name}`}
                  className="h-52 w-52"
                />
              )}
            </div>

            <p className="text-xs font-medium text-cobalt">
              1. Scan QR · 2. Enter WhatsApp · 3. Scratch &amp; Save
            </p>
            <p className="mt-2 font-mono text-[10px] text-ice-slate/50">{captureUrl}</p>
          </div>
        </div>
      </div>

      <FrostedGlassCard variant="white" className="p-6 sm:p-8 lg:col-span-6" hoverLift={false}>
        <h3 className="text-xl font-medium text-ice-slate">
          1-Click Printable A5 Table Standee
        </h3>
        <p className="mt-2 text-sm text-ice-slate/65">
          Place this Ice-Blue Editorial standee at your billing counter or cafe tables. High error-correction (ECC-H) QR scans instantly even under dim restaurant lighting.
        </p>

        <div className="mt-6 rounded-2xl border border-ice-slate/10 bg-ice-top/35 p-4 text-xs text-ice-slate/75">
          <p className="font-semibold text-ice-slate">Direct Customer Capture Link:</p>
          <p className="mt-1 break-all font-mono text-cobalt">{captureUrl}</p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3 no-print">
          <CobaltPillButton onClick={downloadHighResPng}>
            <span className="inline-flex items-center gap-2">
              <Download className="h-4 w-4" />
              Download 300-DPI PNG
            </span>
          </CobaltPillButton>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full border border-ice-slate/15 bg-white px-5 py-2.5 text-sm font-medium text-ice-slate transition hover:border-cobalt hover:text-cobalt"
          >
            <Printer className="h-4 w-4" />
            Print PDF
          </button>
        </div>
      </FrostedGlassCard>
    </div>
  );
}
