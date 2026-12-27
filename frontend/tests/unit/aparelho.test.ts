import { describe, expect, it } from "vitest";
import { detectarPlataforma } from "@/lib/aparelho";

describe("plataforma", () => {
  it("identifica Android, iPhone e iPad", () => {
    expect(detectarPlataforma("Mozilla/5.0 (Linux; Android 14; Pixel 7)")).toBe("android");
    expect(detectarPlataforma("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)")).toBe("ios");
    expect(detectarPlataforma("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe("ios");
    expect(detectarPlataforma("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe("outro");
  });
});
