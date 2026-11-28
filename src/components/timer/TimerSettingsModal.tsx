"use client";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Field } from "@/components/ui/LayoutPrimitives";
import { Modal } from "@/components/ui/Modal";
import {
  MAX_DURATION_MINUTES,
  MIN_DURATION_MINUTES,
  sanitizeDuration,
} from "@/lib/timer/types";

interface TimerSettingsModalProps {
  open: boolean;
  workTime: number | string;
  breakTime: number | string;
  longBreakTime: number | string;
  onWorkTimeChange: (value: number | string) => void;
  onBreakTimeChange: (value: number | string) => void;
  onLongBreakTimeChange: (value: number | string) => void;
  onApply: () => void;
  onClose: () => void;
}

export function TimerSettingsModal({
  open,
  workTime,
  breakTime,
  longBreakTime,
  onWorkTimeChange,
  onBreakTimeChange,
  onLongBreakTimeChange,
  onApply,
  onClose,
}: TimerSettingsModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Timer settings" size="sm">
      <div className="space-y-5">
        <Field label="Work duration (minutes)" htmlFor="timer-work">
          <Input
            id="timer-work"
            type="number"
            min={MIN_DURATION_MINUTES}
            max={MAX_DURATION_MINUTES}
            step={1}
            value={workTime}
            onChange={(e) =>
              onWorkTimeChange(e.target.value === "" ? "" : sanitizeDuration(e.target.value))
            }
          />
        </Field>
        <Field label="Short break (minutes)" htmlFor="timer-break">
          <Input
            id="timer-break"
            type="number"
            min={MIN_DURATION_MINUTES}
            max={MAX_DURATION_MINUTES}
            step={1}
            value={breakTime}
            onChange={(e) =>
              onBreakTimeChange(e.target.value === "" ? "" : sanitizeDuration(e.target.value))
            }
          />
        </Field>
        <Field label="Long break (minutes)" htmlFor="timer-long-break">
          <Input
            id="timer-long-break"
            type="number"
            min={MIN_DURATION_MINUTES}
            max={MAX_DURATION_MINUTES}
            step={1}
            value={longBreakTime}
            onChange={(e) =>
              onLongBreakTimeChange(e.target.value === "" ? "" : sanitizeDuration(e.target.value))
            }
          />
        </Field>
        <Button className="w-full" onClick={onApply}>
          Apply changes
        </Button>
      </div>
    </Modal>
  );
}
