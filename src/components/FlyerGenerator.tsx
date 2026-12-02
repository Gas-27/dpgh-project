import { useRef, useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Download, Loader2, Share2, Save, RotateCcw, Image, QrCode, ExternalLink,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { toPng } from "html-to-image";
import { SHOW_USSD } from "@/lib/ussdVisibility";
import { USSD_CODES, USSD_SECONDARY_NOTE } from "@/lib/ussdCodes";

interface DataPackage {
    id: string;
    network: string;
    size_gb: number;
    price: number;
    agent_price: number;
    active: boolean;
}

interface FlyerGeneratorProps {
    storeName: string;
    storeUrl: string;
    whatsappNumber: string;
    supportNumber: string;
    packages: DataPackage[];
    agentPrices: Record<string, number>;
    basePrices?: Record<string, number>;
    topupReference?: string;
}

// Default colors matching the agent flyer
const DEFAULT_FLYER_COLORS = {
    mtnColor: "#fbbf24",
    airtelColor: "#3b82f6",
    telecelColor: "#dc2626",
    buttonBg: "#2563eb",
};

// Flyer dimensions - 1080x1920 (standard mobile portrait)
const FLYER_W = 1080;
const FLYER_H = 1920;

const FlyerGenerator = ({
    storeName,
    storeUrl,
    whatsappNumber,
    supportNumber,
    packages,
    agentPrices,
    basePrices,
    topupReference,
}: FlyerGeneratorProps) => {
    const { toast } = useToast();
    const flyerRef = useRef<HTMLDivElement>(null);
    const flyerContainerRef = useRef<HTMLDivElement>(null);
    const [generating, setGenerating] = useState(false);
    const [flyerScale, setFlyerScale] = useState(1);
    const [flyerColors, setFlyerColors] = useState(() => {
        const saved = localStorage.getItem("subagentFlyerColors");
        return saved ? JSON.parse(saved) : DEFAULT_FLYER_COLORS;
    });
    const [shareText, setShareText] = useState("");

    useEffect(() => {
        const ussdText = !SHOW_USSD ? "" : `\n\n📲 USSD: ${USSD_CODES.primary} or ${USSD_CODES.secondary} (${USSD_CODES.secondary} ${USSD_SECONDARY_NOTE})${topupReference ? `\n🔑 Access Code: ${topupReference}` : ""}`;
        setShareText(`🎉 Get the best data deals from ${storeName}!\n\n📱 MTN • AirtelTigo • Telecel\n💨 Instant delivery • 24/7 Support${ussdText}\n\nVisit: ${storeUrl}\nWhatsApp: ${whatsappNumber}`);
    }, [storeName, storeUrl, whatsappNumber, topupReference]);

    // Calculate scale to fit container
    useEffect(() => {
        const calcScale = () => {
            if (flyerContainerRef.current) {
                const containerWidth = flyerContainerRef.current.offsetWidth;
                setFlyerScale(Math.min(containerWidth / FLYER_W, 1));
            }
        };
        calcScale();
        window.addEventListener("resize", calcScale);
        return () => window.removeEventListener("resize", calcScale);
    }, []);

    const getPrice = useCallback((pkg: DataPackage) => agentPrices[pkg.id] ?? basePrices?.[pkg.id] ?? pkg.price, [agentPrices, basePrices]);

    // Get packages by network
    const mtnPackages = packages.filter(p => p.network === "mtn" && p.active !== false);
    const airtelPackages = packages.filter(p => (p.network === "airteltigo" || p.network === "atbigtime" || p.network === "atbigshare") && p.active !== false);
    const telecelPackages = packages.filter(p => p.network === "telecel" && p.active !== false);

    // Get sorted packages for flyer
    const getMtnPkgs = () => mtnPackages.sort((a, b) => a.size_gb - b.size_gb).map(p => ({ size: p.size_gb, price: getPrice(p) }));
    const getAirtelPkgs = () => airtelPackages.sort((a, b) => a.size_gb - b.size_gb).map(p => ({ size: p.size_gb, price: getPrice(p) }));
    const getTelecelPkgs = () => telecelPackages.sort((a, b) => a.size_gb - b.size_gb).map(p => ({ size: p.size_gb, price: getPrice(p) }));

    const mtnPkgs = getMtnPkgs();
    const airtelPkgs = getAirtelPkgs();
    const telecelPkgs = getTelecelPkgs();

    const saveFlyerColors = (colors: typeof flyerColors) => {
        setFlyerColors(colors);
        localStorage.setItem("subagentFlyerColors", JSON.stringify(colors));
        toast({ title: "Flyer colours saved!" });
    };

    const storefrontUrl = storeUrl || (typeof window !== "undefined" ? window.location.origin : "");
    const qrImageUrl = storefrontUrl
        ? `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(storefrontUrl)}`
        : "";

    const downloadStoreQr = async () => {
        if (!qrImageUrl) return;
        try {
            const response = await fetch(qrImageUrl);
            if (!response.ok) throw new Error("QR image request failed");
            const blob = await response.blob();
            const link = document.createElement("a");
            link.download = `${storeName.replace(/\\s+/g, "-") || "store"}-qr-code.png`;
            link.href = URL.createObjectURL(blob);
            link.click();
            URL.revokeObjectURL(link.href);
        } catch {
            window.open(qrImageUrl, "_blank", "noopener,noreferrer");
            toast({ title: "QR code opened", description: "Save the image from the new tab." });
        }
    };

    const downloadFlyer = async () => {
        if (!flyerRef.current) return;
        setGenerating(true);
        try {
            const dataUrl = await toPng(flyerRef.current, {
                quality: 1,
                pixelRatio: 1,
                width: FLYER_W,
                height: FLYER_H,
                style: {
                    transform: 'none',
                    transformOrigin: 'top left',
                },
                canvasWidth: FLYER_W,
                canvasHeight: FLYER_H,
            });
            const link = document.createElement("a");
            link.download = `${storeName.replace(/\s+/g, "-")}-flyer.png`;
            link.href = dataUrl;
            link.click();
            toast({ title: "Flyer downloaded!", description: "Saved as PNG." });
        } catch (error) {
            console.error("Error generating flyer:", error);
            toast({ title: "Error", description: "Could not generate flyer.", variant: "destructive" });
        } finally {
            setGenerating(false);
        }
    };

    const previewAsImage = async () => {
        if (!flyerRef.current) return;
        setGenerating(true);
        try {
            const dataUrl = await toPng(flyerRef.current, { 
                quality: 1, 
                pixelRatio: 1, 
                width: FLYER_W, 
                height: FLYER_H,
                style: {
                    transform: 'none',
                    transformOrigin: 'top left',
                },
                canvasWidth: FLYER_W,
                canvasHeight: FLYER_H,
            });
            // Open in new window with full-screen display
            const newWindow = window.open("", "_blank");
            if (newWindow) {
                newWindow.document.write(`
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <title>${storeName} - Flyer</title>
                        <style>
                            * { margin: 0; padding: 0; box-sizing: border-box; }
                            body { 
                                background: #000; 
                                min-height: 100vh; 
                                display: flex; 
                                justify-content: center; 
                                align-items: center;
                                padding: 10px;
                            }
                            img { 
                                max-width: 100%; 
                                max-height: 100vh; 
                                width: auto;
                                height: auto;
                                object-fit: contain;
                            }
                        </style>
                    </head>
                    <body>
                        <img src="${dataUrl}" alt="${storeName} Flyer" />
                    </body>
                    </html>
                `);
                newWindow.document.close();
            }
        } catch (error) {
            toast({ title: "Error", description: "Could not generate preview.", variant: "destructive" });
        } finally {
            setGenerating(false);
        }
    };

    const shareFlyer = async () => {
        if (!flyerRef.current) return;
        setGenerating(true);
        try {
            // Clone the node to avoid scaling issues
            const node = flyerRef.current;
            
            // Generate at full resolution
            const dataUrl = await toPng(node, {
                quality: 1,
                pixelRatio: 1, // Use 1 since we're already at full size (1080x1920)
                width: FLYER_W,
                height: FLYER_H,
                style: {
                    transform: 'none', // Remove any scaling transform
                    transformOrigin: 'top left',
                },
                canvasWidth: FLYER_W,
                canvasHeight: FLYER_H,
            });
            const blob = await (await fetch(dataUrl)).blob();
            const file = new File([blob], "flyer.png", { type: "image/png" });
            const fullShareText = `${shareText}\n\nWhatsApp: ${whatsappNumber}\n\nStore: ${storeUrl}`;

            if (navigator.share && navigator.canShare?.({ files: [file] })) {
                try {
                    await navigator.share({
                        title: "Data Price Flyer",
                        text: fullShareText,
                        files: [file],
                    });
                    toast({ title: "Shared successfully!" });
                } catch (shareError: any) {
                    // If share fails (user cancelled, permission denied, etc.), fall back to manual share
                    if (shareError.name === "AbortError") {
                        // User cancelled - silently return
                        return;
                    }
                    // For other errors, fall back to download + copy text
                    await navigator.clipboard.writeText(fullShareText).catch(() => {});
                    const link = document.createElement("a");
                    link.download = "flyer.png";
                    link.href = dataUrl;
                    link.click();
                    toast({
                        title: "Flyer downloaded!",
                        description: "Attach to WhatsApp manually or use the text below.",
                    });
                }
            } else {
                // Device doesn't support Web Share API - download + copy text
                await navigator.clipboard.writeText(fullShareText).catch(() => {});
                toast({
                    title: "Text copied!",
                    description: "Share text copied. You can now share the image manually.",
                });
                const link = document.createElement("a");
                link.download = "flyer.png";
                link.href = dataUrl;
                link.click();
            }
        } catch (error: any) {
            console.error("[v0] Share error:", error);
            // Generic fallback - just download
            downloadFlyer();
        } finally {
            setGenerating(false);
        }
    };

    // Package card component matching the agent's flyer
    const PkgCard = ({ size, price, network, accent, textColor }: { size: number; price: number; network: string; accent: string; textColor: string }) => (
        <div style={{ background: "#151515", border: `1.5px solid ${accent}50`, borderRadius: 8, padding: "8px 4px", textAlign: "center" }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: "#fff" }}>{size}GB</div>
            <div style={{ fontSize: 11, color: accent, fontWeight: 700, marginTop: 2, textTransform: "uppercase" }}>{network}</div>
            <div style={{ fontSize: 14, fontWeight: 800, color: "#ccc", marginTop: 4 }}>GHC{price.toFixed(2)}</div>
            <div style={{ marginTop: 6, background: accent, borderRadius: 6, padding: "4px 0", fontSize: 11, fontWeight: 800, color: textColor }}>BUY NOW</div>
        </div>
    );

    return (
        <div className="space-y-4">
            <Card className="border-border">
                <CardHeader className="pb-3">
                    <CardTitle className="font-display flex items-center gap-2">
                        <Image className="h-5 w-5 text-primary" /> Flyer Generator
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                        Live prices auto-populate. Customise colours, edit share message, then download or share directly to WhatsApp.
                    </p>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-wrap gap-4 items-center justify-between">
                        <div className="flex flex-wrap gap-3 items-center">
                            {([
                                { label: "MTN", key: "mtnColor" },
                                { label: "Airtel", key: "airtelColor" },
                                { label: "Telecel", key: "telecelColor" },
                                { label: "Brand", key: "buttonBg" },
                            ] as { label: string; key: keyof typeof flyerColors }[]).map(({ label, key }) => (
                                <div key={key} className="flex items-center gap-2">
                                    <Label className="text-xs">{label}</Label>
                                    <Input
                                        type="color"
                                        value={flyerColors[key]}
                                        onChange={e => setFlyerColors({ ...flyerColors, [key]: e.target.value })}
                                        className="w-10 h-8 p-0 cursor-pointer"
                                    />
                                </div>
                            ))}
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" onClick={() => saveFlyerColors(flyerColors)}>
                                <Save className="h-3 w-3 mr-1" /> Save
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => saveFlyerColors(DEFAULT_FLYER_COLORS)}>
                                <RotateCcw className="h-3 w-3 mr-1" /> Reset
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <Label className="text-sm font-medium">
                            Share Message <span className="text-muted-foreground font-normal text-xs">(editable)</span>
                        </Label>
                        <Textarea value={shareText} onChange={e => setShareText(e.target.value)} rows={4} className="text-sm font-mono" />
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <Button variant="outline" onClick={downloadFlyer} disabled={generating} className="gap-2 flex-1 sm:flex-none">
                            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download PNG
                        </Button>
                        <Button variant="hero" onClick={previewAsImage} disabled={generating} className="gap-2 flex-1 sm:flex-none">
                            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Image className="h-4 w-4" />} Preview as Image
                        </Button>
                        <Button variant="secondary" onClick={shareFlyer} disabled={generating} className="gap-2 flex-1 sm:flex-none">
                            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Share Flyer
                        </Button>
                    </div>

                    <div className="bg-primary/10 border border-primary/30 rounded-lg p-3 text-sm">
                        <p className="font-semibold flex items-center gap-1"><Image className="h-4 w-4" /> How to save & share</p>
                        <p className="text-xs text-muted-foreground mt-1">
                            📱 <strong>Mobile:</strong> Tap &quot;Share Flyer&quot; to send the image directly via WhatsApp (native share sheet).<br />
                            💻 <strong>Desktop:</strong> The image will be downloaded, then WhatsApp opens with your message – attach the downloaded image manually.<br />
                            💾 <strong>Download PNG:</strong> Saves the image to your device.
                        </p>
                    </div>
                </CardContent>
            </Card>

            <Card className="border-border">
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2"><QrCode className="h-5 w-5 text-primary" /> Store QR Code</CardTitle>
                    <p className="text-sm text-muted-foreground">Customers who scan this code go directly to this store&apos;s storefront.</p>
                </CardHeader>
                <CardContent className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                    {qrImageUrl ? <img src={qrImageUrl} alt={`QR code for ${storeName} storefront`} className="h-48 w-48 rounded-lg border border-border bg-white p-2" /> : <div className="flex h-48 w-48 items-center justify-center rounded-lg border border-dashed border-border text-center text-sm text-muted-foreground">Storefront URL unavailable</div>}
                    <div className="min-w-0 flex-1 space-y-3">
                        <p className="break-all rounded-md bg-muted/40 p-3 text-sm" aria-label="Storefront URL">{storefrontUrl || "Add a storefront URL to generate a QR code."}</p>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={downloadStoreQr} disabled={!qrImageUrl}><Download className="mr-2 h-4 w-4" />Download QR</Button>
                            {storefrontUrl && <Button variant="ghost" asChild><a href={storefrontUrl} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Open storefront</a></Button>}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Flyer Preview */}
            <div
                ref={flyerContainerRef}
                className="w-full overflow-hidden rounded-lg border border-border"
                style={{ aspectRatio: `${FLYER_W} / ${FLYER_H}`, position: "relative", background: "#000" }}
            >
                <div
                    ref={flyerRef}
                    style={{
                        width: FLYER_W,
                        height: FLYER_H,
                        transform: `scale(${flyerScale})`,
                        transformOrigin: "top left",
                        position: "absolute",
                        top: 0,
                        left: 0,
                        backgroundColor: "#000000",
                        fontFamily: "'Inter','Helvetica Neue',Arial,sans-serif",
                        overflow: "hidden",
                    }}
                >
                    <img src="/images/data-plug-flyer-template.png?v=2" alt="Data Plug flyer template" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 0 }} />
                    <div style={{ position: "absolute", inset: 0, zIndex: 1, pointerEvents: "none" }}>
                        <div style={{ position: "absolute", top: 95, left: 235, width: 610, textAlign: "center", color: "#fff", fontSize: 38, fontWeight: 900, textShadow: "0 3px 5px #000", letterSpacing: 1 }}>{storeName}</div>
                        <div style={{ position: "absolute", top: 980, left: 330, width: 420, textAlign: "center", color: "#fff", fontSize: 34, fontWeight: 900, fontFamily: "monospace", textShadow: "0 2px 4px #000" }}>{topupReference || "—"}</div>
                        <div style={{ position: "absolute", top: 395, left: 48, width: 235, color: "#fff", fontSize: 19, lineHeight: 1.42, fontWeight: 800, textShadow: "0 2px 3px #000" }}>{mtnPkgs.slice(0, 10).map(({ size, price }) => <div key={size} style={{ display: "flex", justifyContent: "space-between" }}><span>{size}GB</span><span>{price.toFixed(2)}</span></div>)}</div>
                        <div style={{ position: "absolute", top: 395, left: 310, width: 235, color: "#fff", fontSize: 19, lineHeight: 1.42, fontWeight: 800, textShadow: "0 2px 3px #000" }}>{telecelPkgs.slice(0, 10).map(({ size, price }) => <div key={size} style={{ display: "flex", justifyContent: "space-between" }}><span>{size}GB</span><span>{price.toFixed(2)}</span></div>)}</div>
                        <div style={{ position: "absolute", top: 395, left: 575, width: 235, color: "#fff", fontSize: 19, lineHeight: 1.42, fontWeight: 800, textShadow: "0 2px 3px #000" }}>{airtelPkgs.slice(0, 10).map(({ size, price }) => <div key={size} style={{ display: "flex", justifyContent: "space-between" }}><span>{size}GB</span><span>{price.toFixed(2)}</span></div>)}</div>
                        <div style={{ position: "absolute", top: 1515, left: 250, width: 580, textAlign: "center", color: "#fff", fontSize: 24, fontWeight: 900, textShadow: "0 2px 4px #000" }}>{storeUrl}</div>
                    </div>
                    <div style={{ display: "none" }}>
                    {/* TOP HEADER - Store Name and Navigation */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 32px", backgroundColor: "#0a0a0a", borderBottom: "1px solid #1e1e1e" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <div style={{ width: 36, height: 36, background: flyerColors.buttonBg, borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center" }}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                            </div>
                            <span style={{ fontSize: 20, fontWeight: 900, color: "#fff", letterSpacing: 0.5 }}>{storeName.toUpperCase()}</span>
                        </div>
                        <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
                            {["Packages", "Services", "Become an Agent"].map(l => (
                                <span key={l} style={{ fontSize: 14, color: "#666", fontWeight: 500 }}>{l}</span>
                            ))}
                            <span style={{ fontSize: 13, color: flyerColors.buttonBg, fontWeight: 700, padding: "5px 14px", background: `${flyerColors.buttonBg}20`, borderRadius: 7, border: `1px solid ${flyerColors.buttonBg}40` }}>Agent Dashboard</span>
                            <span style={{ fontSize: 14, color: "#888" }}>Sign Out</span>
                        </div>
                    </div>

                    {/* INFO HEADER - USSD Code, Access Code, Help, Phone */}
                    <div style={{ display: "flex", alignItems: "stretch", padding: "16px 32px", gap: 16, backgroundColor: "#0a0a0a" }}>
                        {SHOW_USSD && (<>
                        {/* USSD Code Box */}
                        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", background: "#111", border: "1.5px solid #333", borderRadius: 12 }}>
                            <div style={{ width: 48, height: 48, background: "#222", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #444" }}>
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: flyerColors.buttonBg, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>USSD CODE</div>
                                <div style={{ fontSize: 28, fontWeight: 900, color: "#fff", marginTop: 2, fontFamily: "monospace" }}>{USSD_CODES.primary}</div>
                                <div style={{ fontSize: 16, fontWeight: 800, color: "#fff", marginTop: 2, fontFamily: "monospace" }}>or {USSD_CODES.secondary}</div>
                                <div style={{ fontSize: 11, color: "#666", marginTop: 2 }}>Dial to purchase instantly.</div>
                            </div>
                        </div>

                        {/* Access Code Box */}
                        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", background: "#111", border: "1.5px solid #333", borderRadius: 12 }}>
                            <div style={{ width: 48, height: 48, background: "#222", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid #444" }}>
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                            </div>
                            <div>
                                <div style={{ fontSize: 11, color: flyerColors.airtelColor, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>ACCESS CODE</div>
                                <div style={{ fontSize: 36, fontWeight: 900, color: "#fff", marginTop: 0, fontFamily: "monospace" }}>{topupReference || "0"}</div>
                                <div style={{ fontSize: 11, color: "#666", marginTop: 0 }}>Required for all purchases.</div>
                            </div>
                        </div>
                        </>)}

                        {/* Help Box */}
                        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", background: "#111", border: "1.5px solid #333", borderRadius: 12 }}>
                            <div style={{ width: 48, height: 48, background: "#fbbf24", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="#000"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z"/></svg>
                            </div>
                            <div>
                                <div style={{ fontSize: 13, color: flyerColors.mtnColor, fontWeight: 800, textTransform: "uppercase" }}>NEED HELP OR HAVE</div>
                                <div style={{ fontSize: 13, color: flyerColors.mtnColor, fontWeight: 800, textTransform: "uppercase" }}>QUESTIONS?</div>
                                <div style={{ fontSize: 11, color: "#666", marginTop: 4 }}>Contact us directly on WhatsApp or Call.</div>
                            </div>
                        </div>

                        {/* Phone Number Box */}
                        <div style={{ flex: 1.2, display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "center", padding: "16px 20px", background: "#111", border: "1.5px solid #333", borderRadius: 12 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
                                <div style={{ width: 40, height: 40, background: "#16a34a", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="white"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
                                </div>
                                <span style={{ fontSize: 26, fontWeight: 900, color: "#fff", fontFamily: "monospace" }}>{supportNumber || whatsappNumber}</span>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#25D366", borderRadius: 20, padding: "8px 18px" }}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
                                <span style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>Chat on WhatsApp</span>
                            </div>
                        </div>
                    </div>

                    {/* Title */}
                    <div style={{ textAlign: "center", padding: "30px 20px 14px" }}>
                        <div style={{ fontSize: 46, fontWeight: 900, color: "#fff", letterSpacing: -1, textTransform: "uppercase" }}>DATA BUNDLES – ALL NETWORKS</div>
                        <div style={{ fontSize: 18, color: "#777", marginTop: 6 }}>Affordable. Instant. Reliable.</div>
                    </div>

                    {/* Network tabs */}
                    <div style={{ display: "flex", justifyContent: "center", margin: "0 auto 20px", width: "fit-content" }}>
                        {[
                            { label: "MTN", bg: flyerColors.mtnColor, txt: "#000" },
                            { label: "AirtelTigo", bg: flyerColors.airtelColor, txt: "#fff" },
                            { label: "Telecel", bg: flyerColors.telecelColor, txt: "#fff" },
                        ].map((tab, i) => (
                            <div key={tab.label} style={{ padding: "13px 52px", background: tab.bg, color: tab.txt, fontSize: 17, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5, borderRadius: i === 0 ? "9px 0 0 9px" : i === 2 ? "0 9px 9px 0" : "0", border: `2px solid ${tab.bg}` }}>{tab.label}</div>
                        ))}
                    </div>

                    {/* MTN Section */}
                    <div style={{ margin: "0 20px 16px", border: `2px solid ${flyerColors.mtnColor}50`, borderRadius: 14, overflow: "hidden" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 22px", backgroundColor: "#0e0b00", borderBottom: `1px solid ${flyerColors.mtnColor}30` }}>
                            <span style={{ fontSize: 22, fontWeight: 900, color: flyerColors.mtnColor, letterSpacing: 1, textTransform: "uppercase" }}>MTN DATA BUNDLES</span>
                            <span style={{ fontSize: 14, fontWeight: 800, color: flyerColors.mtnColor, border: `2px solid ${flyerColors.mtnColor}`, borderRadius: 20, padding: "4px 16px" }}>MTN</span>
                        </div>
                        <div style={{ backgroundColor: "#0a0800", padding: "10px 10px 12px", display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 7 }}>
                            {mtnPkgs.map(({ size, price }) => <PkgCard key={size} size={size} price={price} network="MTN" accent={flyerColors.mtnColor} textColor="#000" />)}
                        </div>
                    </div>

                    {/* AirtelTigo Section */}
                    <div style={{ margin: "0 20px 16px", border: `2px solid ${flyerColors.airtelColor}50`, borderRadius: 14, overflow: "hidden" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 22px", backgroundColor: "#06041a", borderBottom: `1px solid ${flyerColors.airtelColor}30` }}>
                            <span style={{ fontSize: 22, fontWeight: 900, color: flyerColors.airtelColor, letterSpacing: 1, textTransform: "uppercase" }}>AIRTELTIGO DATA BUNDLES</span>
                            <span style={{ fontSize: 14, fontWeight: 800, color: flyerColors.airtelColor, border: `2px solid ${flyerColors.airtelColor}`, borderRadius: 20, padding: "4px 16px" }}>airtel tigo</span>
                        </div>
                        <div style={{ backgroundColor: "#050314", padding: "10px 10px 12px", display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 7 }}>
                            {airtelPkgs.map(({ size, price }) => <PkgCard key={size} size={size} price={price} network="AIRTELTIGO" accent={flyerColors.airtelColor} textColor="#fff" />)}
                        </div>
                    </div>

                    {/* Telecel Section */}
                    <div style={{ margin: "0 20px 16px", border: `2px solid ${flyerColors.telecelColor}50`, borderRadius: 14, overflow: "hidden" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 22px", backgroundColor: "#120000", borderBottom: `1px solid ${flyerColors.telecelColor}30` }}>
                            <span style={{ fontSize: 22, fontWeight: 900, color: flyerColors.telecelColor, letterSpacing: 1, textTransform: "uppercase" }}>TELECEL DATA BUNDLES</span>
                            <span style={{ fontSize: 14, fontWeight: 800, color: flyerColors.telecelColor, border: `2px solid ${flyerColors.telecelColor}`, borderRadius: 20, padding: "4px 16px" }}>telecel</span>
                        </div>
                        <div style={{ backgroundColor: "#0e0000", padding: "10px 10px 12px", display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 7 }}>
                            {telecelPkgs.map(({ size, price }) => <PkgCard key={size} size={size} price={price} network="TELECEL" accent={flyerColors.telecelColor} textColor="#fff" />)}
                        </div>
                    </div>

                    {/* Store URL Footer */}
                    <div style={{ textAlign: "center", paddingBottom: 24, paddingTop: 10, fontSize: 18, color: "#666" }}>
                        <span style={{ color: flyerColors.buttonBg, fontWeight: 600 }}>{storeUrl}</span>
                    </div>
                    </div>
                </div>
            </div>

            <p className="text-xs text-muted-foreground text-center">
                Output: {FLYER_W} × {FLYER_H} px. Contact shown: <strong>{supportNumber || whatsappNumber || "— set in Settings"}</strong>
            </p>
        </div>
    );
};

export default FlyerGenerator;
