import { describe, expect, it } from "vitest";
import { printsThroughShare } from "./label-print";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile";

describe("impression des étiquettes par le partage iOS", () => {
  it("seulement dans l'app installée sur iPhone / iPad", () => {
    expect(printsThroughShare({ standalone: true, userAgent: IPHONE })).toBe(true);
    // iPad récent : se présente comme un Mac, mais tactile.
    expect(printsThroughShare({ standalone: true, userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 })).toBe(true);
    expect(printsThroughShare({ standalone: false, userAgent: IPHONE })).toBe(false);
    expect(printsThroughShare({ standalone: true, userAgent: ANDROID })).toBe(false);
    expect(printsThroughShare({ standalone: true, userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 })).toBe(false);
    expect(printsThroughShare(null)).toBe(false);
  });
});
