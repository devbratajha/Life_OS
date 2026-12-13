import { describe, expect, it } from "vitest";
import { sniffAudioType, sniffImageType, textFingerprint } from "@/lib/utils/files";
import { createTaskSchema, taskQuerySchema, textCaptureSchema, updateTaskSchema } from "@/lib/validation/schemas";

describe("request validation", () => {
  it("requires non-empty capture text", () => {
    expect(textCaptureSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(textCaptureSchema.parse({ text: " Pay rent " })).toEqual({ text: "Pay rent", source: "text", extract: true });
  });

  it("applies task defaults and rejects a time without a date", () => {
    expect(createTaskSchema.parse({ title: "Buy milk" })).toMatchObject({
      category: "Other",
      priority: "Medium",
      due_date: null,
    });
    expect(createTaskSchema.safeParse({ title: "x", due_time: "10:00" }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: "x", priority: "Urgent" }).success).toBe(false);
  });

  it("only allows complete/reopen statuses via PATCH", () => {
    expect(updateTaskSchema.safeParse({ status: "completed" }).success).toBe(true);
    expect(updateTaskSchema.safeParse({ status: "approved" }).success).toBe(true);
    expect(updateTaskSchema.safeParse({ status: "rejected" }).success).toBe(false);
    expect(updateTaskSchema.safeParse({}).success).toBe(false);
  });

  it("parses list query params", () => {
    expect(taskQuerySchema.parse({ category: "Finance", limit: "20" })).toMatchObject({
      view: "active",
      category: "Finance",
      limit: 20,
    });
    expect(taskQuerySchema.safeParse({ limit: "5000" }).success).toBe(false);
  });
});

describe("uploads", () => {
  it("detects real image types from magic bytes", () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const pdf = new TextEncoder().encode("%PDF-1.7 fake...");
    expect(sniffImageType(png)).toBe("image/png");
    expect(sniffImageType(jpg)).toBe("image/jpeg");
    expect(sniffImageType(pdf)).toBeNull();
  });

  it("detects real audio types from magic bytes", () => {
    const webm = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0, 0, 0, 0]);
    const ogg = new TextEncoder().encode("OggS\0\x02\0\0\0\0\0\0");
    const wav = new TextEncoder().encode("RIFF\x24\0\0\0WAVE");
    const mp4 = new TextEncoder().encode("\0\0\0\x1cftypM4A ");
    const txt = new TextEncoder().encode("not audio at all");
    expect(sniffAudioType(webm)).toBe("audio/webm");
    expect(sniffAudioType(ogg)).toBe("audio/ogg");
    expect(sniffAudioType(wav)).toBe("audio/wav");
    expect(sniffAudioType(mp4)).toBe("audio/mp4");
    expect(sniffAudioType(txt)).toBeNull();
  });

  it("fingerprints text insensitive to case and spacing", () => {
    expect(textFingerprint("Pay  Rent\n")).toBe(textFingerprint("pay rent"));
  });
});
