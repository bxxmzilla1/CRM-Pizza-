import { ImageResponse } from "next/og";
import { IconArt, logoDataUrl } from "@/lib/icon-art";

const ICONS: Record<string, { size: number; scale: number }> = {
  "192": { size: 192, scale: 0.82 },
  "512": { size: 512, scale: 0.82 },
  maskable: { size: 512, scale: 0.58 },
};

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(ICONS).map((size) => ({ size }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const icon = ICONS[(await params).size];
  if (!icon) return new Response("Not found", { status: 404 });
  return new ImageResponse(<IconArt size={icon.size} scale={icon.scale} logo={await logoDataUrl()} />, {
    width: icon.size,
    height: icon.size,
  });
}
