import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, OPTIONS, POST } from "@/app/api/contact/route";
import { apiOrigin, pagesOrigin } from "./contact-endpoint";

function request(origin: string, method: string, host = apiOrigin) {
  return new Request(host + "/api/contact", { method, headers: { origin } });
}

describe("Portfolio contact form", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("issues a short-lived challenge without sharing the server credentials", async () => {
    vi.stubEnv("RESEND_API_KEY", "local-test-credential");
    const response = await GET(request(pagesOrigin, "GET"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(pagesOrigin);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("local-test-credential");
    expect(body.signature).toBeTruthy();
    const remaining = body.parameters.expiresAt - Math.floor(Date.now() / 1000);
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(301);
    expect((await GET(request("https://example.org", "GET"))).status).toBe(403);
  });

  it.each(["", "invalid", btoa(JSON.stringify({ test: true }))])(
    "rejects unverified messages (%s)",
    async (altcha) => {
      vi.stubEnv("RESEND_API_KEY", "local-test-credential");
      const response = await POST(
        new Request(apiOrigin + "/api/contact", {
          method: "POST",
          headers: { origin: pagesOrigin, "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Test",
            email: "form@example.invalid",
            message: "A validation request",
            altcha,
          }),
        }),
      );
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ error: "captcha" });
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe(pagesOrigin);
    },
  );

  it("accepts the Pages preflight on the production endpoint", () => {
    const response = OPTIONS(request(pagesOrigin, "OPTIONS"));
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(pagesOrigin);
    expect(response.headers.get("Access-Control-Allow-Methods")).toBe("GET, POST");
  });

  it("keeps validation errors readable on Pages without sending mail", async () => {
    const response = await POST(request(pagesOrigin, "POST"));
    expect(response.status).toBe(415);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(pagesOrigin);
  });

  it("preserves same-origin submissions and excludes other origins", async () => {
    expect((await POST(request(apiOrigin, "POST"))).status).toBe(415);
    expect((await POST(request("https://example.org", "POST"))).status).toBe(403);
    expect(
      OPTIONS(request(pagesOrigin, "OPTIONS", "https://preview.example.org")).status,
    ).toBe(403);
  });
});
