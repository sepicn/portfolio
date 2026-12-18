import { describe, expect, it } from "vitest";
import { OPTIONS, POST } from "@/app/api/contact/route";
import { apiOrigin, pagesOrigin } from "./contact-endpoint";

function request(origin: string, method: string, host = apiOrigin) {
  return new Request(host + "/api/contact", { method, headers: { origin } });
}

describe("Portfolio contact form", () => {
  it("accepts the Pages preflight on the production endpoint", () => {
    const response = OPTIONS(request(pagesOrigin, "OPTIONS"));
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(pagesOrigin);
    expect(response.headers.get("Access-Control-Allow-Methods")).toBe("POST");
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
