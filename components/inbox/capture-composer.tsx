"use client";

import { FileText, ImageIcon, Mic, RotateCw, Send, Square, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { ReviewCard, type ReviewTask } from "@/components/approval/review-card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/input";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { api, ApiClientError } from "@/lib/api-client";
import { IMAGE_MIME_TYPES, LIMITS } from "@/lib/constants";
import { cn } from "@/lib/utils/cn";
import { prepareImage, RAW_IMAGE_MAX_BYTES } from "@/lib/utils/compress-image";
import type { Capture } from "@/types/db";

type Mode = "text" | "image" | "voice";
interface CaptureResponse {
  capture: Capture;
  tasks: ReviewTask[];
  duplicate: boolean;
  message: string | null;
}
type Status =
  | { kind: "idle" }
  | { kind: "working"; label: string }
  | { kind: "done"; result: CaptureResponse }
  | { kind: "error"; message: string; captureId?: string };

const MODES: { id: Mode; label: string; icon: typeof FileText }[] = [
  { id: "text", label: "Write", icon: FileText },
  { id: "image", label: "Image", icon: ImageIcon },
  { id: "voice", label: "Voice", icon: Mic },
];

export function CaptureComposer({
  inlineResults = false,
  autoFocus = false,
  initialText = "",
  onDone,
  placeholder = "Paste or type anything: “Submit ML assignment by Friday”, “Electricity bill ₹1450 due Dec 15”…",
}: {
  /** Show the extracted suggestions right here (dashboard / quick capture) instead of only in the inbox queue. */
  inlineResults?: boolean;
  autoFocus?: boolean;
  /** Pre-filled text, e.g. content shared from another app. */
  initialText?: string;
  onDone?: () => void;
  placeholder?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("text");
  const [text, setText] = useState(initialText);
  const [image, setImage] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const speech = useSpeechRecognition((phrase) => setText((t) => (t ? `${t} ${phrase}` : phrase)));
  const fileInput = useRef<HTMLInputElement>(null);
  const textId = useId();

  // Browsers can't preview HEIC, so those show a placeholder icon instead.
  const preview = useMemo(
    () => (image && image.type !== "image/heic" && image.type !== "image/heif" ? URL.createObjectURL(image) : null),
    [image],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const working = status.kind === "working" || speech.transcribing;

  async function pickImage(file: File | undefined | null) {
    if (!file) return;
    if (!IMAGE_MIME_TYPES.includes(file.type as (typeof IMAGE_MIME_TYPES)[number]) && !/\.(heic|heif)$/i.test(file.name)) {
      setStatus({ kind: "error", message: "That file type isn't supported. Use a JPG, PNG, WebP or HEIC image." });
      return;
    }
    if (file.size > RAW_IMAGE_MAX_BYTES) {
      setStatus({ kind: "error", message: "That image is over 30 MB. Try a screenshot or a smaller photo." });
      return;
    }
    setMode("image");
    if (file.size > LIMITS.imageMaxBytes * 0.9) setStatus({ kind: "working", label: "Optimising the image…" });
    try {
      const ready = await prepareImage(file, LIMITS.imageMaxBytes);
      setStatus({ kind: "idle" });
      setImage(ready);
    } catch (err) {
      setStatus({ kind: "error", message: err instanceof Error ? err.message : "Couldn't use that image." });
    }
  }

  function onPaste(e: ClipboardEvent) {
    const file = [...e.clipboardData.items].find((i) => i.kind === "file" && i.type.startsWith("image/"))?.getAsFile();
    if (file) {
      e.preventDefault();
      void pickImage(file);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    void pickImage(e.dataTransfer.files?.[0]);
  }

  async function submit() {
    if (working) return;
    if (speech.listening) speech.stop();
    const isImage = mode === "image";
    if (isImage ? !image : !text.trim()) return;

    setStatus({ kind: "working", label: isImage ? "Reading the image…" : "Finding tasks…" });
    try {
      let result: CaptureResponse;
      if (isImage && image) {
        const form = new FormData();
        form.set("image", image);
        if (text.trim()) form.set("note", text.trim());
        result = await api<CaptureResponse>("/api/captures", { method: "POST", body: form });
      } else {
        result = await api<CaptureResponse>("/api/captures", {
          method: "POST",
          json: { text: text.trim(), source: mode === "voice" ? "voice" : "text" },
        });
      }
      finish(result);
    } catch (err) {
      const captureId =
        err instanceof ApiClientError ? (err.details as { captureId?: string } | undefined)?.captureId : undefined;
      if (captureId) {
        // The capture was saved; only extraction failed.
        setText("");
        setImage(null);
        router.refresh();
      }
      setStatus({ kind: "error", message: err instanceof Error ? err.message : "Something went wrong.", captureId });
    }
  }

  async function retry(captureId: string) {
    setStatus({ kind: "working", label: "Retrying…" });
    try {
      finish(await api<CaptureResponse>("/api/extract", { method: "POST", json: { captureId } }));
    } catch (err) {
      setStatus({ kind: "error", message: err instanceof Error ? err.message : "Retry failed.", captureId });
    }
  }

  function finish(result: CaptureResponse) {
    setStatus({ kind: "done", result });
    setText("");
    setImage(null);
    router.refresh();
    onDone?.();
  }

  const canSubmit = mode === "image" ? !!image : text.trim().length > 0;

  return (
    <div>
      <div
        className="border-line bg-surface focus-within:border-accent focus-within:ring-ring rounded-xl border transition-colors focus-within:ring-2"
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
      >
        <div className="border-line flex items-center gap-1 border-b px-2 pt-2" role="tablist" aria-label="Capture type">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => {
                if (speech.listening) speech.stop();
                setMode(m.id);
              }}
              className={cn(
                "-mb-px flex items-center gap-1.5 border-b-2 px-2.5 pb-2 text-[13px] font-medium transition-colors",
                mode === m.id ? "border-accent text-fg" : "text-muted hover:text-fg border-transparent",
              )}
            >
              <m.icon className="size-3.5" aria-hidden />
              {m.label}
            </button>
          ))}
        </div>

        <div className="p-3">
          {mode === "image" && (
            <div className="mb-3">
              {image ? (
                <div className="bg-subtle flex items-center gap-3 rounded-lg p-2">
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                    <img src={preview} alt="Selected image preview" className="size-16 rounded-md object-cover" />
                  ) : (
                    <div className="bg-surface flex size-16 items-center justify-center rounded-md">
                      <ImageIcon className="text-faint size-6" aria-hidden />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-fg truncate text-sm">{image.name || "Pasted image"}</p>
                    <p className="text-faint text-xs">{(image.size / 1024 / 1024).toFixed(1)} MB</p>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => setImage(null)} aria-label="Remove image">
                    <X className="size-4" />
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className="border-line-strong hover:bg-subtle flex w-full flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 py-7 text-center"
                >
                  <Upload className="text-muted size-5" aria-hidden />
                  <span className="text-fg text-sm font-medium">Upload a screenshot, bill or notice</span>
                  <span className="text-faint text-xs">
                    Drop, paste or browse · JPG, PNG, WebP, HEIC · large photos are optimised automatically
                  </span>
                </button>
              )}
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                className="sr-only"
                tabIndex={-1}
                aria-label="Choose image"
                onChange={(e) => {
                  void pickImage(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          )}

          {mode === "voice" && (
            <div className="mb-3 flex flex-col items-center gap-2 py-2 text-center">
              {speech.supported ? (
                <>
                  <button
                    type="button"
                    disabled={speech.transcribing}
                    onClick={speech.listening ? speech.stop : speech.start}
                    className={cn(
                      "flex size-14 items-center justify-center rounded-full transition-colors disabled:opacity-60",
                      speech.listening ? "bg-danger text-white" : "bg-accent text-accent-fg hover:bg-accent-hover",
                    )}
                    aria-label={speech.listening ? "Stop recording" : "Start recording"}
                  >
                    {speech.transcribing ? (
                      <Spinner className="size-6" />
                    ) : speech.listening ? (
                      <Square className="size-5" fill="currentColor" />
                    ) : (
                      <Mic className="size-6" />
                    )}
                  </button>
                  <p className="text-muted text-[13px]" aria-live="polite">
                    {speech.transcribing
                      ? "Transcribing your voice memo…"
                      : speech.listening
                        ? speech.mode === "recorder"
                          ? "Recording… tap stop when you're done"
                          : speech.interim || "Listening… speak naturally"
                        : text
                          ? "Check the transcript below, then capture it."
                          : "Tap the mic and say something like “Remind me to submit my report next Monday”."}
                  </p>
                </>
              ) : (
                <p className="bg-subtle text-muted rounded-lg px-3 py-2 text-[13px]">
                  Voice input isn&apos;t supported in this browser. You can type below instead.
                </p>
              )}
              {speech.error && <p className="text-danger text-[13px]">{speech.error}</p>}
            </div>
          )}

          <label htmlFor={textId} className="sr-only">
            {mode === "image"
              ? "Optional note about the image"
              : mode === "voice"
                ? "Transcript"
                : "What do you need to remember?"}
          </label>
          <Textarea
            id={textId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={onPaste}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void submit();
              }
            }}
            autoFocus={autoFocus}
            rows={mode === "text" ? 3 : 2}
            maxLength={LIMITS.captureTextMax}
            disabled={working}
            placeholder={
              mode === "image"
                ? "Add a note (optional), e.g. “this is due for my DBMS class”"
                : mode === "voice"
                  ? "Your words will appear here"
                  : placeholder
            }
            className="resize-none border-0 bg-transparent px-1 hover:border-0 focus:ring-0"
          />

          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-faint hidden text-xs sm:block">
              {mode === "text"
                ? "Paste an image here too · ⌘/Ctrl + Enter to capture"
                : "AI suggestions always wait for your approval"}
            </p>
            <Button onClick={submit} disabled={!canSubmit} loading={working} className="ml-auto">
              {!working && <Send className="size-3.5" aria-hidden />}
              Capture
            </Button>
          </div>
        </div>
      </div>

      <div aria-live="polite">
        {status.kind === "working" && (
          <p className="text-muted mt-3 flex items-center gap-2 text-[13px]">
            <Spinner className="size-3.5" /> {status.label}
          </p>
        )}
        {status.kind === "error" && (
          <div className="bg-danger-soft text-danger mt-3 flex items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-[13px]">
            <p>{status.message}</p>
            {status.captureId && (
              <Button size="sm" variant="secondary" onClick={() => retry(status.captureId!)}>
                <RotateCw className="size-3.5" aria-hidden />
                Retry
              </Button>
            )}
          </div>
        )}
        {status.kind === "done" && <CaptureOutcome result={status.result} inline={inlineResults} />}
      </div>
    </div>
  );
}

function CaptureOutcome({ result, inline }: { result: CaptureResponse; inline: boolean }) {
  const pending = result.tasks.filter((t) => t.status === "pending");
  if (result.tasks.length === 0) {
    return (
      <p className="bg-subtle text-muted mt-3 rounded-lg px-3 py-2.5 text-[13px]">
        <span className="text-fg font-medium">No actionable tasks found.</span>{" "}
        {result.message && result.message !== "No actionable tasks found." ? result.message : "Nothing was added."} Your note is
        saved in the inbox.
      </p>
    );
  }
  return (
    <div className="mt-3">
      <p className="text-muted mb-2 text-[13px]">
        {result.duplicate ? "You captured this recently. " : ""}
        {pending.length > 0
          ? `Found ${pending.length} task${pending.length === 1 ? "" : "s"}. Review ${inline ? "below" : "in the queue"}.`
          : "Those tasks have already been reviewed."}
      </p>
      {inline && pending.length > 0 && (
        <div className="space-y-2">
          {pending.map((t) => (
            <ReviewCard key={t.id} task={t} />
          ))}
        </div>
      )}
    </div>
  );
}
