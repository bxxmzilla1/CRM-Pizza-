import { ImageResponse } from "next/og";
import { IconArt, logoDataUrl } from "@/lib/icon-art";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default async function Icon() {
  return new ImageResponse(<IconArt size={64} scale={1} background="transparent" logo={await logoDataUrl()} />, size);
}
