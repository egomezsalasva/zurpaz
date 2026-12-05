import { afterEach, describe, expect, it } from "vitest";
import {
  assertCheckoutAmountUsd,
  parseCheckoutAmountUsd,
  requestOrigin,
} from "@/lib/credits/credits-checkout";

describe("parseCheckoutAmountUsd", () => {
  it("parses positive numbers and numeric strings", () => {
    expect(parseCheckoutAmountUsd(7)).toBe(7);
    expect(parseCheckoutAmountUsd("2.5")).toBe(2.5);
    expect(parseCheckoutAmountUsd(" 10 ")).toBe(10);
  });

  it("rejects non-positive and non-numeric values", () => {
    expect(parseCheckoutAmountUsd(0)).toBeNull();
    expect(parseCheckoutAmountUsd(-1)).toBeNull();
    expect(parseCheckoutAmountUsd("")).toBeNull();
    expect(parseCheckoutAmountUsd("abc")).toBeNull();
    expect(parseCheckoutAmountUsd(null)).toBeNull();
    expect(parseCheckoutAmountUsd(undefined)).toBeNull();
  });
});

describe("assertCheckoutAmountUsd", () => {
  it("accepts amounts in range", () => {
    expect(assertCheckoutAmountUsd(1)).toBe(1);
    expect(assertCheckoutAmountUsd(10_000)).toBe(10_000);
  });

  it("rejects amounts outside range", () => {
    expect(() => assertCheckoutAmountUsd(0.5)).toThrow(
      /between \$1 and \$10000/,
    );
    expect(() => assertCheckoutAmountUsd(10_001)).toThrow(
      /between \$1 and \$10000/,
    );
  });
});

describe("requestOrigin", () => {
  const previousPublic = process.env.NEXT_PUBLIC_APP_URL;
  const previousApp = process.env.APP_URL;

  afterEach(() => {
    if (previousPublic === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previousPublic;
    if (previousApp === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previousApp;
  });

  it("prefers configured app URL", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://app.example.com/";
    delete process.env.APP_URL;
    expect(requestOrigin(new Request("http://localhost:3000"))).toBe(
      "https://app.example.com",
    );
  });

  it("falls back to request host headers", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.APP_URL;
    const request = new Request("http://localhost:3000", {
      headers: {
        host: "localhost:3000",
        "x-forwarded-proto": "https",
      },
    });
    expect(requestOrigin(request)).toBe("https://localhost:3000");
  });
});
