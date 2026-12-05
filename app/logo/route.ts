import { db } from "@/lib/db";

export async function GET() {
  const sql = await db();
  const [asset] = await sql<{ content_type: string; data: Buffer }[]>`
    select content_type, data from assets where name = 'logo'
  `;
  if (!asset) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(asset.data), {
    headers: {
      "Content-Type": asset.content_type,
      // Uploads get a new ?v= URL, so each version can be cached forever.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
