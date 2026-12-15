import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

// On app.<domain>, unauthenticated requests are normally redirected to /signin
// and paths are rewritten under /app. Legal pages must bypass both.
describe("middleware: legal pages are public on every host", () => {
  for (const host of ["app.example.com", "www.example.com"]) {
    for (const path of ["/privacy", "/terms"]) {
      it(`${host}${path} is neither redirected nor rewritten`, async () => {
        const res = await middleware(new NextRequest(`https://${host}${path}`, { headers: { host } }));
        expect(res.headers.get("location")).toBeNull();
        expect(res.headers.get("x-middleware-rewrite")).toBeNull();
      });
    }
  }

  it("still redirects an unauthenticated app.<domain> library request", async () => {
    const res = await middleware(new NextRequest("https://app.example.com/library", { headers: { host: "app.example.com" } }));
    expect(res.headers.get("location")).toContain("/signin");
  });
});
