import { readFile } from "node:fs/promises";
import { join } from "node:path";

const LOGO_ASPECT = 208 / 230;

export async function logoDataUrl() {
  const file = await readFile(join(process.cwd(), "public", "logo.png"));
  return `data:image/png;base64,${file.toString("base64")}`;
}

/**
 * App icon artwork rendered by next/og ImageResponse.
 * `scale` is the logo height as a fraction of the icon; maskable icons need <= 0.6 to survive circle crops.
 */
export function IconArt({
  size,
  logo,
  scale = 0.8,
  background = "#ffffff",
}: {
  size: number;
  logo: string;
  scale?: number;
  background?: string;
}) {
  const height = Math.round(size * scale);
  return (
    <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} width={Math.round(height * LOGO_ASPECT)} height={height} alt="" />
    </div>
  );
}
