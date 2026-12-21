import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/overlays/Modal";
import { cn } from "@/utils/cn";
import { tr } from "@/i18n/live";

const BARS = 28;

function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function wavParts(buffer: AudioBuffer): ArrayBuffer {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytes = frames * channels * 2;
  const out = new ArrayBuffer(44 + bytes);
  const view = new DataView(out);
  const text = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, bytes, true);
  const data = Array.from({ length: channels }, (_, index) =>
    buffer.getChannelData(index),
  );
  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, data[channel][frame]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true,
      );
      offset += 2;
    }
  }
  return out;
}

async function toWav(blob: Blob): Promise<File> {
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) throw new Error("No audio decoder");
  const context = new Ctor();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const data = wavParts(decoded);
    return new File([data], "Recording.wav", { type: "audio/wav" });
  } finally {
    void context.close();
  }
}

export function SoundRecorder({
  open,
  onClose,
  onReady,
}: {
  open: boolean;
  onClose: () => void;
  onReady: (file: File) => void;
}) {
  const [phase, setPhase] = useState<
    "starting" | "recording" | "finishing" | "denied" | "failed"
  >("starting");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const frame = useRef(0);
  const context = useRef<AudioContext | null>(null);
  const close = useRef(onClose);
  const ready = useRef(onReady);

  useEffect(() => {
    close.current = onClose;
    ready.current = onReady;
  }, [onClose, onReady]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPhase("starting");
    setSeconds(0);
    setLevel(0);
    chunks.current = [];

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setPhase("denied");
          return;
        }
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          mic.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = mic;
        const type = [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/mp4",
        ].find((one) => MediaRecorder.isTypeSupported(one));
        const made = new MediaRecorder(mic, type ? { mimeType: type } : undefined);
        recorder.current = made;
        made.ondataavailable = (event) => {
          if (event.data.size) chunks.current.push(event.data);
        };
        made.onstop = () => {
          void (async () => {
            try {
              const file = await toWav(
                new Blob(chunks.current, { type: made.mimeType || "audio/webm" }),
              );
              if (cancelled) return;
              ready.current(file);
              close.current();
            } catch {
              if (!cancelled) setPhase("failed");
            }
          })();
        };
        made.start();
        startedAt.current = Date.now();
        setPhase("recording");

        const decoded = new AudioContext();
        context.current = decoded;
        const analyser = decoded.createAnalyser();
        analyser.fftSize = 512;
        decoded.createMediaStreamSource(mic).connect(analyser);
        const wave = new Uint8Array(analyser.fftSize);
        let drawn = 0;
        const tick = () => {
          if (Date.now() - drawn > 80) {
            drawn = Date.now();
            analyser.getByteTimeDomainData(wave);
            let sum = 0;
            for (const point of wave) {
              const value = (point - 128) / 128;
              sum += value * value;
            }
            setLevel(Math.min(1, Math.sqrt(sum / wave.length) * 4));
            setSeconds((Date.now() - startedAt.current) / 1000);
          }
          frame.current = requestAnimationFrame(tick);
        };
        frame.current = requestAnimationFrame(tick);
      } catch {
        stream.current?.getTracks().forEach((track) => track.stop());
        if (!cancelled) setPhase("denied");
      }
    };

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame.current);
      const made = recorder.current;
      if (made && made.state !== "inactive") {
        made.onstop = null;
        made.stop();
      }
      stream.current?.getTracks().forEach((track) => track.stop());
      void context.current?.close();
      recorder.current = null;
      stream.current = null;
      context.current = null;
    };
  }, [open]);

  const stop = () => {
    const made = recorder.current;
    if (!made || made.state === "inactive") return;
    setPhase("finishing");
    made.stop();
  };

  return (
    <Modal open={open} onClose={onClose} title={tr("Record a sound")} size="sm">
      <div className="px-5 pb-5 pt-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[12.5px] font-medium">
            <span
              className={cn(
                "size-2 rounded-full",
                phase === "recording" ? "bg-[var(--bad)]" : "bg-line",
              )}
              aria-hidden
            />
            {phase === "denied"
              ? "Microphone needed"
              : phase === "failed"
                ? "That take did not finish"
                : phase === "finishing"
                  ? "Finishing"
                  : phase === "starting"
                    ? "Starting the microphone"
                    : "Recording"}
          </span>
          <span className="text-[12.5px] tabular-nums text-dim">
            {clock(seconds)}
          </span>
        </div>

        <div className="mt-6 flex h-28 items-center justify-center gap-[3px]">
          {Array.from({ length: BARS }).map((_, index) => {
            const shape = 0.35 + (Math.sin(index * 1.7) * 0.5 + 0.5) * 0.65;
            const live =
              phase === "recording" ? 10 + level * 88 * shape : 6 + shape * 8;
            return (
              <span
                key={index}
                className={cn(
                  "w-[3px] rounded-full transition-[height] duration-100",
                  phase === "recording"
                    ? "bg-accent"
                    : "bg-[color-mix(in_srgb,var(--ink)_14%,transparent)]",
                )}
                style={{ height: live }}
              />
            );
          })}
        </div>

        {phase === "denied" ? (
          <p className="mt-4 text-[12.5px] leading-[1.45] text-dim">
            {tr("Microphone access is needed to record audio.")}
          </p>
        ) : null}
        {phase === "failed" ? (
          <p className="mt-4 text-[12.5px] leading-[1.45] text-dim">
            {tr("Could not finish that recording. Try another take.")}
          </p>
        ) : null}

        <div className="mt-6 flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          {phase === "denied" || phase === "failed" ? null : (
            <Button
              size="sm"
              onClick={stop}
              loading={phase === "finishing"}
              disabled={phase !== "recording"}
              icon={<Square className="size-3.5 fill-current" aria-hidden />}
            >
              {tr("Stop")}
            </Button>
          )}
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-dim">
          <Mic className="size-3.5" aria-hidden />
          {tr("Your microphone is used only while this is open.")}
        </p>
      </div>
    </Modal>
  );
}