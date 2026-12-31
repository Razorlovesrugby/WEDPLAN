import { ImageResponse } from "next/og";
import { initialsOf } from "@/lib/day-links/initials";
import { resolveDayLink } from "@/server/day-links/resolve";

/** The wedding's initials on the day links' blue (spec 54 §5.7). */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveDayLink(token);
  if (!resolved.ok) return new Response("Not found", { status: 404 });

  const size = new URL(request.url).searchParams.get("size") === "512" ? 512 : 192;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0071e3",
          color: "#fff",
          fontSize: size * 0.4,
          fontWeight: 700,
          letterSpacing: -2,
        }}
      >
        {initialsOf(resolved.context.wedding.name)}
      </div>
    ),
    { width: size, height: size, headers: { "cache-control": "private, max-age=3600" } },
  );
}
