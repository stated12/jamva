"use client";
import { useState } from "react";
import LiveRiderMap from "@/components/LiveRiderMap";
type P = { lat: number; lng: number };
/** Vendor and admin: opens the live map only when asked, so a dashboard with many orders never loads many maps. */
export default function TrackRider({ orderId, dest, shop, phase, label }: { orderId: string; dest: P | null; shop: P | null; phase: "pickup" | "delivery"; label: string }) {
  const [open, setOpen] = useState(false);
  return (<div className="mt-2"><button type="button" onClick={() => setOpen(!open)} className="btn btn-line !py-2 text-sm">{open ? "▲" : "📍"} {label}</button>{open && <LiveRiderMap orderId={orderId} dest={dest} shop={shop} phase={phase} labels={{ title: label, waiting: "", updated: "Updated {s} s ago", paused: "" }} />}</div>);
}
