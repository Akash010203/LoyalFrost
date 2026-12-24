"use client";

import React, { useEffect, useState } from "react";
import { Download, Search } from "lucide-react";

import { apiClient } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";

interface Props {
  token: string;
}

export function CustomerCrmTable({ token }: Props) {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState("all");
  const [loading, setLoading] = useState(true);

  const fetchList = async () => {
    setLoading(true);
    try {
      const res = await apiClient.getCustomers({ search, segment, page: 1, page_size: 40 }, token);
      setItems(res.items);
      setTotal(res.total);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchList, 220);
    return () => clearTimeout(t);
  }, [search, segment, token]);

  const exportCsv = async () => {
    const res = await fetch(`${apiClient.baseUrl}/api/v1/dashboard/customers/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "customers.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <FrostedGlassCard variant="white" className="p-6" hoverLift={false}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-medium text-ice-slate">
            Customer CRM ({total})
          </h3>
          <p className="text-xs text-ice-slate/60">
            Verified +91 WhatsApp profiles captured via QR standees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ice-slate/45" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="rounded-full border border-ice-slate/15 bg-white py-2 pl-9 pr-4 text-xs outline-none focus:border-cobalt"
            />
          </div>

          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
            className="rounded-full border border-ice-slate/15 bg-white px-3.5 py-2 text-xs outline-none focus:border-cobalt"
          >
            <option value="all">All Customers</option>
            <option value="vip">VIP (3+ Visits)</option>
            <option value="birthdays">Birthdays This Month</option>
            <option value="inactive">Inactive</option>
          </select>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-full bg-cobalt px-4 py-2 text-xs font-medium text-white hover:bg-cobalt-hover"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-ice-slate/10 text-ice-slate/55">
              <th className="py-2.5 pr-4 font-medium">Name</th>
              <th className="py-2.5 pr-4 font-medium">WhatsApp</th>
              <th className="py-2.5 pr-4 font-medium">Birthday</th>
              <th className="py-2.5 pr-4 font-medium">Visits</th>
              <th className="py-2.5 pr-4 font-medium">Last Visit</th>
              <th className="py-2.5 font-medium">Opt-In</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-ice-slate/55">
                  Loading customers...
                </td>
              </tr>
            )}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-ice-slate/55">
                  No customers found for this filter.
                </td>
              </tr>
            )}
            {items.map((c) => (
              <tr key={c.id} className="border-b border-ice-slate/5">
                <td className="py-3 pr-4 font-medium text-ice-slate">{c.name}</td>
                <td className="py-3 pr-4 font-mono text-ice-slate/75">{c.phone}</td>
                <td className="py-3 pr-4 text-ice-slate/70">
                  {c.birth_day && c.birth_month ? `${c.birth_day}/${c.birth_month}` : "—"}
                </td>
                <td className="py-3 pr-4 font-semibold text-cobalt">{c.visit_count}</td>
                <td className="py-3 pr-4 text-ice-slate/65">
                  {new Date(c.last_visit_at).toLocaleDateString("en-IN")}
                </td>
                <td className="py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      c.opted_in
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {c.opted_in ? "Opted-In" : "STOP"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </FrostedGlassCard>
  );
}
