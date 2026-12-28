import { afterEach, describe, expect, it, vi } from "vitest";
import { authLogger, sanitizeLogMessage } from "./log";

// テストのアドレスは @example.com などのダミーだけ（HNS-043 (5)）。

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-AU-049: sanitizeLogMessage", () => {
  it("replaces an email address with <email>", () => {
    expect(sanitizeLogMessage("user A.b+c@example.com not allowed")).toBe(
      "user <email> not allowed",
    );
  });

  it("replaces every email address in the message", () => {
    expect(sanitizeLogMessage("a@example.com,b@example.com and (c@example.com)")).toBe(
      "<email> and <email>",
    );
  });

  it("leaves a message without @ unchanged", () => {
    expect(sanitizeLogMessage("state mismatch")).toBe("state mismatch");
  });

  it("cuts a message longer than 200 characters to 200", () => {
    const long = "x".repeat(250);

    expect(sanitizeLogMessage(long)).toBe("x".repeat(200));
  });

  it("keeps a message of exactly 200 characters (boundary)", () => {
    const exact = "y".repeat(200);

    expect(sanitizeLogMessage(exact)).toBe(exact);
  });

  it("replaces the address before cutting, so no part of it remains", () => {
    const message = `${"z".repeat(195)} member@example.com`;
    const result = sanitizeLogMessage(message);

    expect(result).toBe(`${"z".repeat(195)} <ema`);
    expect(result).not.toContain("member");
    expect(result).not.toContain("example.com");
  });

  it("keeps the whitespace between parts as it is", () => {
    expect(sanitizeLogMessage("a\t b@example.com\n\nc")).toBe("a\t <email>\n\nc");
  });

  it.each([
    ["lowercase address", "callback?email=member%40example.com failed"],
    ["uppercase domain", "callback?email=member%40EXAMPLE.COM failed"],
    ["uppercase local part", "callback?email=MEMBER%40example.com failed"],
  ])(
    "replaces a part containing URL-encoded %%40 whatever the address case (%s)",
    (_label, message) => {
      const result = sanitizeLogMessage(message);

      expect(result).toBe("<email> failed");
      expect(result.toLowerCase()).not.toContain("member");
    },
  );

  it("does not treat %4 or %41 as an email address", () => {
    expect(sanitizeLogMessage("rate %4 and %41 ok")).toBe("rate %4 and %41 ok");
  });

  // 閾値は 1000ms。長さの 2 乗の処理なら 10 万文字で約 11 秒かかるので検出でき、CI の遅さで誤って失敗しにくい
  it("handles 100,000 characters without whitespace or @ quickly (linear time)", () => {
    const long = "a".repeat(100_000);
    const start = performance.now();
    const result = sanitizeLogMessage(long);
    const elapsed = performance.now() - start;

    expect(result).toBe("a".repeat(200));
    expect(elapsed).toBeLessThan(1000);
  });

  it("handles 100,000 characters of many short parts quickly (linear time)", () => {
    const long = "ab ".repeat(33_333);
    const start = performance.now();
    const result = sanitizeLogMessage(long);
    const elapsed = performance.now() - start;

    expect(result).toBe("ab ".repeat(67).slice(0, 200));
    expect(elapsed).toBeLessThan(1000);
  });

  it("counts characters by code point (does not split a surrogate pair)", () => {
    const result = sanitizeLogMessage("🐟".repeat(201));

    expect(Array.from(result)).toHaveLength(200);
    expect(result).toBe("🐟".repeat(200));
  });
});

describe("UT-AU-054: authLogger", () => {
  function spyConsole() {
    return {
      log: vi.spyOn(console, "log").mockImplementation(() => undefined),
      info: vi.spyOn(console, "info").mockImplementation(() => undefined),
      warn: vi.spyOn(console, "warn").mockImplementation(() => undefined),
      error: vi.spyOn(console, "error").mockImplementation(() => undefined),
      debug: vi.spyOn(console, "debug").mockImplementation(() => undefined),
    };
  }

  it("is configured to the error level", () => {
    expect(authLogger.level).toBe("error");
  });

  it("on error, calls console.error once with only the sanitized message", () => {
    const spies = spyConsole();

    authLogger.log(
      "error",
      "sign in failed for member@example.com",
      { email: "member@example.com" },
      new Error("member@example.com is not allowed"),
    );

    expect(spies.error).toHaveBeenCalledTimes(1);
    expect(spies.error).toHaveBeenCalledWith("sign in failed for <email>");
    expect(JSON.stringify(spies.error.mock.calls)).not.toContain("member@example.com");
    expect(spies.log).not.toHaveBeenCalled();
    expect(spies.info).not.toHaveBeenCalled();
    expect(spies.warn).not.toHaveBeenCalled();
    expect(spies.debug).not.toHaveBeenCalled();
  });

  it.each(["warn", "info", "debug"])("on %s, calls no console function", (level) => {
    const spies = spyConsole();

    authLogger.log(level, "member@example.com", { email: "member@example.com" });

    for (const spy of Object.values(spies)) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
