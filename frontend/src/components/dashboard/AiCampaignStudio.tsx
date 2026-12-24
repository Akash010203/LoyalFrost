"use client";

import React, { useEffect, useState } from "react";
import { Send, Sparkles } from "lucide-react";

import { apiClient } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

interface Props {
  token: string;
}

export function AiCampaignStudio({ token }: Props) {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [occasion, setOccasion] = useState("Diwali Festive Sale");
  const [tone, setTone] = useState("festive");
  const [includeDiscount, setIncludeDiscount] = useState(true);
  const [extraNotes, setExtraNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [broadcastingId, setBroadcastingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      const list = await apiClient.getCampaigns(token);
      setCampaigns(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setStatusMsg(null);
    try {
      const created = await apiClient.generateCampaign(
        {
          occasion,
          tone,
          include_discount: includeDiscount,
          extra_notes: extraNotes || null,
        },
        token
      );
      setCampaigns((prev) => [created, ...prev]);
      setStatusMsg(`Meta-safe draft "${created.meta_template_name}" generated.`);
    } catch (err: any) {
      setStatusMsg(err.message || "Failed to generate campaign.");
    } finally {
      setGenerating(false);
    }
  };

  const handleBroadcast = async (id: string) => {
    setBroadcastingId(id);
    setStatusMsg(null);
    try {
      const res = await apiClient.broadcastCampaign(id, "all_opted_in", token);
      setStatusMsg(
        `Broadcast sent to ${res.sent_count} customers (${res.skipped_antispam_count} skipped by anti-spam). Est cost: ₹${res.estimated_cost_inr}`
      );
      await load();
    } catch (err: any) {
      setStatusMsg(err.message || "Broadcast failed.");
    } finally {
      setBroadcastingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <FrostedGlassCard variant="white" className="p-6 lg:col-span-5" hoverLift={false}>
        <h3 className="text-lg font-medium text-ice-slate">AI Meta Template Generator</h3>
        <p className="mt-1 text-xs text-ice-slate/60">
          Creates Meta-compliant templates (&le; 350 chars with {"{{1}}"}, {"{{2}}"}, {"{{3}}"} variables).
        </p>

        <form onSubmit={handleGenerate} className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-medium text-ice-slate">Occasion / Festival</label>
            <input
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-4 py-2.5 text-sm outline-none focus:border-cobalt"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-ice-slate">Tone</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-cobalt"
              >
                <option value="warm">Warm</option>
                <option value="festive">Festive</option>
                <option value="luxury">Luxury</option>
                <option value="playful">Playful</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-medium text-ice-slate">
                <input
                  type="checkbox"
                  checked={includeDiscount}
                  onChange={(e) => setIncludeDiscount(e.target.checked)}
                  className="h-4 w-4 accent-cobalt"
                />
                Attach weighted discount
              </label>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-ice-slate">Extra Notes (optional)</label>
            <textarea
              rows={2}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              placeholder="e.g., Valid on new winter collection & iced coffees"
              className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-4 py-2.5 text-sm outline-none focus:border-cobalt"
            />
          </div>

          <CobaltPillButton type="submit" disabled={generating} className="w-full">
            <span className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              {generating ? "Generating..." : "Generate AI Template"}
            </span>
          </CobaltPillButton>
        </form>
        {statusMsg && <p className="mt-4 text-xs font-medium text-cobalt">{statusMsg}</p>}
      </FrostedGlassCard>

      <FrostedGlassCard variant="white" className="p-6 lg:col-span-7" hoverLift={false}>
        <h3 className="text-lg font-medium text-ice-slate">Campaign Drafts & Broadcasts</h3>
        <div className="mt-4 space-y-3">
          {campaigns.length === 0 && (
            <p className="py-8 text-center text-xs text-ice-slate/55">
              No AI campaigns yet. Generate your first Meta-safe template on the left.
            </p>
          )}
          {campaigns.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-ice-slate/10 bg-white/80 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-ice-slate">{c.occasion}</span>
                  <code className="ml-2 rounded bg-ice-top/70 px-2 py-0.5 text-[11px] text-ice-slate/75">
                    {c.meta_template_name}
                  </code>
                </div>
                <span className="rounded-full bg-cobalt/10 px-2.5 py-0.5 text-[11px] font-medium capitalize text-cobalt">
                  {c.status}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ice-slate/75">
                {c.generated_body}
              </p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-ice-slate/55">
                <span>Recipients sent: {c.recipient_count}</span>
                {c.status !== "sent" && (
                  <button
                    type="button"
                    onClick={() => handleBroadcast(c.id)}
                    disabled={broadcastingId === c.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-cobalt px-3.5 py-1.5 text-xs font-medium text-white hover:bg-cobalt-hover"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {broadcastingId === c.id ? "Sending..." : "Broadcast to Opted-In"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </FrostedGlassCard>
    </div>
  );
}
