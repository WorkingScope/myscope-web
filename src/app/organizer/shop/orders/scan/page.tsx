"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowLeft, Camera, CheckCircle, Loader, Package, RefreshCw, XCircle } from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { Button } from "@/components/ui/button"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

type ScanState = "idle" | "scanning" | "loading" | "success" | "error"

interface ScanOrderResult {
  order_reference: string
  fulfilled_at: string
}

interface ScanItem {
  title: string
  quantity: number
}

interface ScanBuyer {
  name: string | null
  phone: string | null
}

// Pickup-order scanner for an organizer's own shop — deliberately lives
// under the general /organizer/shop/orders section, not inside any event's
// management page. Works for ANY organizer with pickup orders, including
// one with zero events (a pure-merchandise/standalone storefront) — the
// backend endpoint this hits is role-gated only, with no event dependency.
// Same html5-qrcode flow as the event-ticket scanner (src/app/scanner).
export default function ShopOrderScanPage() {
  useOrganizerGuard("/organizer/shop/orders/scan")

  const [scanState, setScanState] = React.useState<ScanState>("idle")
  const [order, setOrder] = React.useState<ScanOrderResult | null>(null)
  const [items, setItems] = React.useState<ScanItem[]>([])
  const [buyer, setBuyer] = React.useState<ScanBuyer | null>(null)
  const [errorMsg, setErrorMsg] = React.useState("")
  const [cameraError, setCameraError] = React.useState("")

  const scannerRef = React.useRef<import("html5-qrcode").Html5Qrcode | null>(null)
  const isScanningRef = React.useRef(false)

  React.useEffect(() => {
    if (scanState === "scanning") startCamera()
    else stopCamera()
    return () => { stopCamera() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanState])

  const startCamera = async () => {
    if (isScanningRef.current) return
    isScanningRef.current = true
    setCameraError("")

    try {
      const { Html5Qrcode } = await import("html5-qrcode")
      const qr = new Html5Qrcode("shop-qr-reader")
      scannerRef.current = qr

      await qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        handleQrSuccess,
        () => { /* suppress per-frame decode failures */ },
      )
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      setCameraError(msg.includes("permission") ? "Camera permission denied." : "Could not start camera.")
      setScanState("idle")
      isScanningRef.current = false
    }
  }

  const stopCamera = async () => {
    if (!scannerRef.current) return
    try {
      if (scannerRef.current.isScanning) await scannerRef.current.stop()
    } catch { /* ignore stop errors */ }
    scannerRef.current = null
    isScanningRef.current = false
  }

  const handleQrSuccess = async (token: string) => {
    if (scanState !== "scanning") return
    setScanState("loading")
    await stopCamera()

    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/orders/scan`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      })
      const body = await res.json()

      if (body?.success) {
        setOrder(body.data.order as ScanOrderResult)
        setItems((body.data.items ?? []) as ScanItem[])
        setBuyer((body.data.buyer ?? null) as ScanBuyer | null)
        setScanState("success")
      } else {
        setErrorMsg(body?.message || "Scan failed.")
        setScanState("error")
      }
    } catch {
      setErrorMsg("Network error. Please try again.")
      setScanState("error")
    }
  }

  const reset = () => {
    setOrder(null)
    setItems([])
    setBuyer(null)
    setErrorMsg("")
    setScanState("scanning")
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <Link
        href="/organizer/shop/orders"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to orders
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Scan pickup</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Point the camera at a buyer&apos;s pickup QR to confirm their order.
        </p>
      </div>

      {cameraError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          {cameraError}
        </div>
      )}

      {scanState === "idle" && (
        <button
          type="button"
          onClick={() => setScanState("scanning")}
          className="flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-primary/40 py-5 text-primary transition-colors hover:border-primary hover:text-primary/80"
        >
          <Camera className="h-6 w-6" />
          <span className="font-semibold">Start scanning</span>
        </button>
      )}

      {(scanState === "scanning" || scanState === "loading") && (
        <div className="relative">
          <div id="shop-qr-reader" className="w-full overflow-hidden rounded-2xl" style={{ minHeight: 300 }} />

          {scanState === "loading" && (
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/60">
              <Loader className="h-10 w-10 animate-spin text-primary" />
            </div>
          )}

          <p className="mt-3 text-center text-xs text-muted-foreground">
            Scanning… hold the QR code steady inside the frame.
          </p>

          <Button variant="outline" className="mt-4 w-full" onClick={() => setScanState("idle")}>
            Cancel
          </Button>
        </div>
      )}

      {scanState === "success" && order && (
        <div className="space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle className="h-7 w-7" />
            </div>
            <div>
              <p className="text-lg font-bold text-foreground">Picked up!</p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                {new Date(order.fulfilled_at).toLocaleTimeString()}
              </p>
            </div>
          </div>

          <div className="space-y-2 border-t border-emerald-500/20 pt-4 text-sm">
            <Row label="Order" value={order.order_reference} />
            {buyer?.name && <Row label="Collected by" value={buyer.name} />}
            {buyer?.phone && <Row label="Phone" value={buyer.phone} />}
          </div>

          {items.length > 0 && (
            <div className="space-y-2 border-t border-emerald-500/20 pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Package className="h-3.5 w-3.5" />
                Hand over
              </p>
              {items.map((it, i) => (
                <div key={i} className="flex items-center justify-between text-sm text-foreground">
                  <span>{it.title}</span>
                  <span className="text-muted-foreground">× {it.quantity}</span>
                </div>
              ))}
            </div>
          )}

          <Button onClick={reset} className="mt-2 w-full">
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Scan next
          </Button>
        </div>
      )}

      {scanState === "error" && (
        <div className="space-y-4 rounded-2xl border border-destructive/30 bg-destructive/10 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <XCircle className="h-7 w-7" />
            </div>
            <div>
              <p className="text-lg font-bold text-foreground">Scan failed</p>
              <p className="mt-0.5 text-sm text-destructive">{errorMsg}</p>
            </div>
          </div>

          <Button variant="outline" onClick={reset} className="w-full">
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Try again
          </Button>
        </div>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  )
}
