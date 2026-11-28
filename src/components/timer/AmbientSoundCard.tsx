"use client";

import { memo, useEffect, useRef, useState } from "react";
import { CloudRain, Coffee, Music } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, SectionHeader } from "@/components/ui/LayoutPrimitives";
import { SOUNDSCAPE_URLS, type SoundscapeId } from "@/lib/timer/types";

interface AmbientSoundCardProps {
  isActive: boolean;
}

const SOUNDSCAPES = [
  { id: "lofi", label: "Lo-fi", icon: Music },
  { id: "rain", label: "Rain", icon: CloudRain },
  { id: "cafe", label: "Café", icon: Coffee },
] as const;

export const AmbientSoundCard = memo(function AmbientSoundCard({
  isActive,
}: AmbientSoundCardProps) {
  const [soundscape, setSoundscape] = useState<SoundscapeId>("none");
  const [soundVolume, setSoundVolume] = useState(0.5);
  const [soundPlaying, setSoundPlaying] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userPausedRef = useRef(false);
  const prevActiveRef = useRef(isActive);

  // Manage Audio lifecycle cleanly when soundscape changes
  useEffect(() => {
    if (soundscape === "none") {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      queueMicrotask(() => setSoundPlaying(false));
      return;
    }

    const audio = new Audio(SOUNDSCAPE_URLS[soundscape]);
    audio.loop = true;
    audio.volume = soundVolume;
    audioRef.current = audio;

    if (isActive && !userPausedRef.current) {
      audio
        .play()
        .then(() => setSoundPlaying(true))
        .catch(() => setSoundPlaying(false));
    }

    return () => {
      audio.pause();
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- volume synced in dedicated effect
  }, [soundscape]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = soundVolume;
    }
  }, [soundVolume]);

  // Auto-start soundscape ONLY on timer start transition unless explicitly paused by user
  useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = isActive;
    const audio = audioRef.current;
    if (!audio || soundscape === "none") return;

    if (!wasActive && isActive && !userPausedRef.current) {
      audio
        .play()
        .then(() => setSoundPlaying(true))
        .catch(() => setSoundPlaying(false));
    } else if (wasActive && !isActive && !audio.paused) {
      audio.pause();
      queueMicrotask(() => setSoundPlaying(false));
    }
  }, [isActive, soundscape]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (soundPlaying) {
      userPausedRef.current = true;
      audio.pause();
      setSoundPlaying(false);
    } else {
      userPausedRef.current = false;
      audio
        .play()
        .then(() => setSoundPlaying(true))
        .catch(() => {});
    }
  };

  const selectSoundscape = (id: Exclude<SoundscapeId, "none">) => {
    userPausedRef.current = false;
    setSoundPlaying(false);
    setSoundscape((prev) => (prev === id ? "none" : id));
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-3 mb-4">
        <SectionHeader title="Ambient soundscapes" />
        {soundscape !== "none" && (
          <Button
            size="sm"
            variant="secondary"
            onClick={togglePlay}
            aria-label={soundPlaying ? "Pause soundscape" : "Play soundscape"}
          >
            {soundPlaying ? "Pause" : "Play"}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        {SOUNDSCAPES.map(({ id, label, icon: Icon }) => {
          const active = soundscape === id;
          return (
            <Button
              key={id}
              size="sm"
              variant={active ? "primary" : "secondary"}
              onClick={() => selectSoundscape(id)}
              aria-pressed={active}
              aria-label={`Select ${label} soundscape`}
              className="px-2"
            >
              {active && soundPlaying ? (
                <span className="flex items-end gap-0.5 h-3.5 w-3.5 shrink-0" aria-hidden>
                  <span
                    className="w-0.5 bg-current animate-pulse h-2 block"
                    style={{ animationDelay: "0.1s", animationDuration: "0.6s" }}
                  />
                  <span
                    className="w-0.5 bg-current animate-pulse h-3 block"
                    style={{ animationDelay: "0.3s", animationDuration: "0.8s" }}
                  />
                  <span
                    className="w-0.5 bg-current animate-pulse h-1.5 block"
                    style={{ animationDelay: "0.2s", animationDuration: "0.5s" }}
                  />
                </span>
              ) : (
                <Icon className="w-3.5 h-3.5 shrink-0" />
              )}
              {label}
            </Button>
          );
        })}
      </div>

      {soundscape !== "none" && (
        <Field label="Volume" htmlFor="soundscape-volume">
          <input
            id="soundscape-volume"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={soundVolume}
            onChange={(e) => setSoundVolume(parseFloat(e.target.value))}
            className="w-full accent-slider cursor-pointer"
            aria-valuetext={`${Math.round(soundVolume * 100)} percent`}
          />
        </Field>
      )}
    </Card>
  );
});
