import { ImageResponse } from "next/og";
import { IconArt, logoDataUrl } from "@/lib/icon-art";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  return new ImageResponse(<IconArt size={180} scale={0.78} logo={await logoDataUrl()} />, size);
}
