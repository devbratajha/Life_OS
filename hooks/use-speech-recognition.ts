"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, errorMessage } from "@/lib/api-client";

// Minimal typings: the Web Speech API is not in TypeScript's DOM lib.
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type Ctor = new () => SpeechRecognitionLike;

function getCtor(): Ctor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function canRecordAudio(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

const FALLBACK_STORAGE_KEY = "lifeos_voice_recorder_fallback";

function getStoredFallback(): boolean {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem(FALLBACK_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function setStoredFallback() {
  try {
    if (typeof sessionStorage !== "undefined") sessionStorage.setItem(FALLBACK_STORAGE_KEY, "1");
  } catch {}
}

function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
}

const subscribe = () => () => {};

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow it in your browser's site settings, or type instead.",
  "service-not-allowed": "Browser speech service isn't available here. Type your note instead.",
  "no-speech": "Didn't catch anything. Try again a little closer to the mic.",
  "audio-capture": "No microphone was found.",
  network: "Browser speech service couldn't connect, and audio recording isn't available here. Type instead.",
};

/**
 * Browser speech-to-text with automatic MediaRecorder + server-side Gemini
 * transcription fallback when Web Speech is unavailable (e.g. Firefox) or
 * blocked by the browser/network (e.g. "network" errors in Brave/Edge/proxies).
 */
export function useSpeechRecognition(onFinal: (phrase: string) => void, lang?: string) {
  const supported = useSyncExternalStore(
    subscribe,
    () => getCtor() !== null || canRecordAudio(),
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [mode, setMode] = useState<"speech" | "recorder">("speech");
  const [interim, setInterim] = useState("");
  const onFinalRef = useRef(onFinal);
  useEffect(() => {
    onFinalRef.current = onFinal;
  });
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<SpeechRecognitionLike | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortedRef = useRef(false);
  const preferRecorderRef = useRef(false);

  const stopTracks = useCallback(() => {
    if (maxTimer.current) {
      clearTimeout(maxTimer.current);
      maxTimer.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const stop = useCallback(() => {
    rec.current?.stop();
    if (recorder.current && recorder.current.state !== "inactive") {
      recorder.current.stop();
    }
  }, []);

  const startRecorder = useCallback(async () => {
    if (!canRecordAudio()) {
      setListening(false);
      setError("Audio recording isn't available in this browser. Type your note instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (abortedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const mimeType = pickRecorderMimeType();
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mr.onerror = () => {
        stopTracks();
        recorder.current = null;
        setListening(false);
        setError("Couldn't record audio from your microphone.");
      };
      mr.onstop = async () => {
        stopTracks();
        recorder.current = null;
        setListening(false);
        if (abortedRef.current) return;

        const blob = new Blob(chunks, { type: mr.mimeType || mimeType || "audio/webm" });
        if (blob.size === 0) {
          setError("Didn't catch anything. Try speaking a little closer to the mic.");
          return;
        }

        setTranscribing(true);
        try {
          const form = new FormData();
          const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
          form.set("audio", blob, `voice.${ext}`);
          const { transcript } = await api<{ transcript: string }>("/api/transcribe", { method: "POST", body: form });
          if (transcript.trim()) onFinalRef.current(transcript.trim());
          else setError("Didn't catch anything. Try speaking a little closer to the mic.");
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setTranscribing(false);
        }
      };

      recorder.current = mr;
      setMode("recorder");
      setInterim("");
      setListening(true);
      mr.start(250);
      // Keep recordings well under the 4 MB upload limit.
      maxTimer.current = setTimeout(() => {
        if (mr.state !== "inactive") mr.stop();
      }, 90_000);
    } catch (err) {
      stopTracks();
      setListening(false);
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError(ERRORS["not-allowed"]);
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError(ERRORS["audio-capture"]);
      } else {
        setError("Couldn't start the microphone.");
      }
    }
  }, [stopTracks]);

  const start = useCallback(() => {
    if (listening || transcribing) return;
    abortedRef.current = false;
    setError(null);
    setInterim("");

    const SR = getCtor();
    const shouldUseRecorder = !SR || preferRecorderRef.current || getStoredFallback();
    if (shouldUseRecorder) {
      void startRecorder();
      return;
    }

    const r = new SR();
    let switchedToFallback = false;
    r.lang = lang ?? navigator.language ?? "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let committed = "";
      let pending = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) committed += res[0].transcript;
        else pending += res[0].transcript;
      }
      if (committed.trim()) onFinalRef.current(committed.trim());
      setInterim(pending);
    };
    r.onerror = (e) => {
      if ((e.error === "network" || e.error === "service-not-allowed") && canRecordAudio()) {
        // Browser speech endpoint is blocked/unreachable; switch seamlessly to mic recording + Gemini.
        switchedToFallback = true;
        preferRecorderRef.current = true;
        setStoredFallback();
        rec.current = null;
        void startRecorder();
        return;
      }
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? "Speech recognition stopped unexpectedly.");
    };
    r.onend = () => {
      if (switchedToFallback) return;
      setListening(false);
      setInterim("");
    };
    rec.current = r;
    setMode("speech");
    try {
      r.start();
      setListening(true);
    } catch {
      if (canRecordAudio()) void startRecorder();
      else setError("Couldn't start the microphone.");
    }
  }, [lang, listening, startRecorder, transcribing]);

  useEffect(
    () => () => {
      abortedRef.current = true;
      rec.current?.abort();
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      stopTracks();
    },
    [stopTracks],
  );

  return { supported, listening, transcribing, mode, interim, error, start, stop };
}
