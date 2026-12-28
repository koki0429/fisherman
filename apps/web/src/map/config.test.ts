import { describe, expect, it } from "vitest";
import headers from "../../public/_headers?raw";
import { MAP_INITIAL_VIEW, MAP_STYLE_URL } from "./config";

// 地図の決まった値（詳細設計 features.md §2.1 #41）と、HTTP ヘッダー（#46・§4.7.3）が地図に合っていること

// "/*" の下の「名前: 値」の行
function headerValues(): Map<string, string> {
  const values = new Map<string, string>();
  for (const line of headers.split("\n")) {
    const match = /^ {2}([A-Za-z-]+): (.+)$/u.exec(line);
    if (match?.[1] && match[2]) {
      values.set(match[1], match[2]);
    }
  }
  return values;
}

// CSP の指示ごとの値（"img-src" → ["'self'", "data:", …]）
function cspDirectives(): Map<string, string[]> {
  const csp = headerValues().get("Content-Security-Policy") ?? "";
  return new Map(
    csp.split(";").map((part) => {
      const [name = "", ...sources] = part.trim().split(/\s+/u);
      return [name, sources];
    }),
  );
}

describe("map config", () => {
  it("uses the OpenFreeMap style over https and starts on Cebu", () => {
    expect(MAP_STYLE_URL).toBe("https://tiles.openfreemap.org/styles/liberty");
    // [経度, 緯度]。セブ島（北緯 9.4〜11.3 度・東経 123.3〜124.1 度ほど）の中
    expect(MAP_INITIAL_VIEW).toEqual({ center: [123.75, 10.35], zoom: 8 });
  });
});

describe("public/_headers", () => {
  it("applies the headers to every path", () => {
    expect(headers.split("\n").find((line) => !line.startsWith("#"))).toBe("/*");
  });

  it("allows the map style host for images and connections, and nothing else outside", () => {
    const origin = new URL(MAP_STYLE_URL).origin;
    const csp = cspDirectives();

    expect(csp.get("img-src")).toEqual(["'self'", "data:", "blob:", origin]);
    expect(csp.get("connect-src")).toEqual(["'self'", origin]);
    expect(csp.get("script-src")).toEqual(["'self'"]);
    expect(csp.get("style-src")).toEqual(["'self'"]);
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
  });

  it("allows MapLibre's worker from the same origin and blob:", () => {
    expect(cspDirectives().get("worker-src")).toEqual(["'self'", "blob:"]);
    expect(cspDirectives().get("child-src")).toEqual(["blob:"]);
  });

  it("does not let the page use the location, camera or microphone (NFR-005)", () => {
    expect(headerValues().get("Permissions-Policy")).toBe(
      "geolocation=(), camera=(), microphone=()",
    );
  });

  it("sets the other security headers", () => {
    const values = headerValues();
    expect(values.get("Strict-Transport-Security")).toBe("max-age=31536000");
    expect(values.get("X-Content-Type-Options")).toBe("nosniff");
    expect(values.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });
});
