import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Hash,
  Lock,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

interface SeatingNumberSpinnerProps {
  studentName: string;
  assignedSeatNumber: number | null;
  totalParticipants: number;
  takenNumbers: number[];
  isAdmin: boolean;
  onAssignSeatNumber: (seatNumber: number | null) => Promise<void>;
}

const SLICE_PALETTE = [
  '#1d4ed8', // blue-700
  '#0f766e', // teal-700
  '#4338ca', // indigo-700
  '#0369a1', // sky-700
  '#2563eb', // blue-600
  '#047857', // emerald-700
  '#4f46e5', // indigo-600
  '#0e7490', // cyan-700
];

const MAX_WHEEL_SLICES = 16;

function secureRandomFloat(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }
  return Math.random();
}

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return Math.floor(secureRandomFloat() * maxExclusive);
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildWheelSlices(availableNumbers: number[], guaranteedNumber?: number): number[] {
  if (availableNumbers.length === 0) return [];
  if (availableNumbers.length <= MAX_WHEEL_SLICES) {
    return shuffleArray(availableNumbers);
  }

  const others =
    guaranteedNumber !== undefined
      ? availableNumbers.filter((n) => n !== guaranteedNumber)
      : availableNumbers;
  const sampled = shuffleArray(others).slice(
    0,
    guaranteedNumber !== undefined ? MAX_WHEEL_SLICES - 1 : MAX_WHEEL_SLICES,
  );
  if (guaranteedNumber !== undefined) {
    sampled.push(guaranteedNumber);
  }
  return shuffleArray(sampled);
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function createSlicePath(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number,
): string {
  const start = polarToCartesian(cx, cy, radius, startDeg);
  const end = polarToCartesian(cx, cy, radius, endDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(3)} ${start.y.toFixed(3)}`,
    `A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(3)} ${end.y.toFixed(3)}`,
    'Z',
  ].join(' ');
}

function formatSeatCode(seatNumber: number, totalParticipants: number): string {
  const padLength = Math.max(2, String(Math.max(1, totalParticipants)).length);
  return String(seatNumber).padStart(padLength, '0');
}

export function SeatingNumberSpinner({
  studentName,
  assignedSeatNumber,
  totalParticipants,
  takenNumbers,
  isAdmin,
  onAssignSeatNumber,
}: SeatingNumberSpinnerProps) {
  const maxSeat = Math.max(1, totalParticipants);

  const takenSet = useMemo(() => {
    return new Set(takenNumbers.filter((n) => Number.isInteger(n) && n >= 1));
  }, [takenNumbers]);

  const availableNumbers = useMemo(() => {
    const pool: number[] = [];
    for (let n = 1; n <= maxSeat; n++) {
      if (!takenSet.has(n)) {
        pool.push(n);
      }
    }
    return pool;
  }, [maxSeat, takenSet]);

  const [wheelSlices, setWheelSlices] = useState<number[]>(() =>
    buildWheelSlices(availableNumbers),
  );
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [displayNumber, setDisplayNumber] = useState<number | null>(assignedSeatNumber);
  const [pointerTick, setPointerTick] = useState(false);
  const [justAssigned, setJustAssigned] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPool, setShowPool] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);

  const rotationRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const tickTimeoutRef = useRef<number | null>(null);
  const lastSliceIdxRef = useRef<number>(-1);

  // Sync displayed wheel slices when available pool changes (only while idle)
  useEffect(() => {
    if (isSpinning || isSaving) return;
    setWheelSlices(buildWheelSlices(availableNumbers));
  }, [availableNumbers, isSpinning, isSaving]);

  // Keep center readout in sync when switching students or after reset
  useEffect(() => {
    if (isSpinning) return;
    setDisplayNumber(assignedSeatNumber);
    if (assignedSeatNumber === null) {
      setJustAssigned(null);
    }
    setConfirmRelease(false);
    setError(null);
  }, [assignedSeatNumber, isSpinning]);

  // Cleanup animation frames on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (tickTimeoutRef.current !== null) {
        window.clearTimeout(tickTimeoutRef.current);
      }
    };
  }, []);

  const triggerPointerTick = () => {
    setPointerTick(true);
    if (tickTimeoutRef.current !== null) {
      window.clearTimeout(tickTimeoutRef.current);
    }
    tickTimeoutRef.current = window.setTimeout(() => {
      setPointerTick(false);
    }, 70);
  };

  const handleSpin = () => {
    if (isSpinning || isSaving || assignedSeatNumber !== null) return;
    if (availableNumbers.length === 0) {
      setError(`All seating numbers (1–${maxSeat}) have already been assigned.`);
      return;
    }

    setError(null);
    setJustAssigned(null);

    // 1. Fairly draw one unpicked seat number from the remaining available pool
    const winningNumber = availableNumbers[secureRandomInt(availableNumbers.length)];

    // 2. Build fresh wheel wedges guaranteed to contain ONLY unpicked numbers + winner
    const nextSlices = buildWheelSlices(availableNumbers, winningNumber);
    const winningIndex = nextSlices.indexOf(winningNumber);
    setWheelSlices(nextSlices);

    const sliceCount = nextSlices.length;
    const sliceAngle = 360 / sliceCount;
    const winningCenterDeg = (winningIndex + 0.5) * sliceAngle;
    const targetMod = (360 - (winningCenterDeg % 360)) % 360;

    // Small organic offset inside the winning wedge (never crossing the edge)
    const maxOffset = sliceCount === 1 ? 0 : sliceAngle * 0.24;
    const organicOffset = (secureRandomFloat() * 2 - 1) * maxOffset;

    const startRotation = rotationRef.current;
    const currentMod = ((startRotation % 360) + 360) % 360;
    const deltaToTarget = (targetMod - currentMod + 360) % 360;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fullSpins = prefersReducedMotion ? 1 : 6 + secureRandomInt(3);
    const totalDelta = fullSpins * 360 + deltaToTarget + organicOffset;
    const durationMs = prefersReducedMotion ? 350 : 3400;
    const startTime = performance.now();

    setIsSpinning(true);
    lastSliceIdxRef.current = -1;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Quartic ease-out for realistic wheel deceleration
      const eased = 1 - Math.pow(1 - progress, 4);
      const currentRot = startRotation + totalDelta * eased;

      rotationRef.current = currentRot;
      setRotation(currentRot);

      // Compute which wedge is currently beneath the 12 o'clock pointer
      const pointerAngleOnWheel = (((-currentRot) % 360) + 360) % 360;
      const currentSliceIdx = Math.floor(pointerAngleOnWheel / sliceAngle) % sliceCount;

      if (currentSliceIdx !== lastSliceIdxRef.current) {
        lastSliceIdxRef.current = currentSliceIdx;
        setDisplayNumber(nextSlices[currentSliceIdx]);
        if (!prefersReducedMotion) {
          triggerPointerTick();
        }
      }

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
        return;
      }

      // Settled on winningNumber
      rafRef.current = null;
      setDisplayNumber(winningNumber);
      setIsSpinning(false);
      setIsSaving(true);

      void onAssignSeatNumber(winningNumber)
        .then(() => {
          setJustAssigned(winningNumber);
        })
        .catch((err: unknown) => {
          setDisplayNumber(null);
          setError(
            err instanceof Error
              ? err.message
              : 'Could not lock that seating number. Please spin again.',
          );
        })
        .finally(() => {
          setIsSaving(false);
        });
    };

    rafRef.current = requestAnimationFrame(animate);
  };

  const handleReleaseSeat = async () => {
    if (!isAdmin || isSpinning || isSaving || assignedSeatNumber === null) return;
    setError(null);
    setIsSaving(true);
    try {
      await onAssignSeatNumber(null);
      setJustAssigned(null);
      setDisplayNumber(null);
      setConfirmRelease(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to release seating number. Please try again.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const canSpin = !isSpinning && !isSaving && assignedSeatNumber === null && availableNumbers.length > 0;
  const cx = 140;
  const cy = 140;
  const radius = 124;
  const assignedCount = takenSet.size + (assignedSeatNumber !== null ? 1 : 0);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 lg:p-7 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-8">
        {/* Left: Interactive Spinner Wheel */}
        <div className="flex flex-col items-center shrink-0">
          <div className="relative w-[236px] h-[236px] sm:w-[276px] sm:h-[276px] max-w-full select-none">
            {/* 12 o'clock Pointer */}
            <div
              aria-hidden="true"
              className={`absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1.5 z-20 transition-transform duration-75 ${
                pointerTick ? 'rotate-12 scale-105' : 'rotate-0'
              }`}
            >
              <svg width="28" height="32" viewBox="0 0 28 32" fill="none">
                <path
                  d="M14 30L3.5 8.5C2.5 6.4 4 4 6.3 4H21.7C24 4 25.5 6.4 24.5 8.5L14 30Z"
                  fill="#0f172a"
                  stroke="#ffffff"
                  strokeWidth="2.5"
                />
                <circle cx="14" cy="10" r="3" fill="#ffffff" />
              </svg>
            </div>

            {/* Clickable Wheel Surface */}
            <button
              type="button"
              onClick={handleSpin}
              disabled={!canSpin}
              aria-label={
                assignedSeatNumber !== null
                  ? `Seating number ${assignedSeatNumber} assigned`
                  : isSpinning
                    ? 'Spinning for seating number'
                    : 'Tap spinner to draw a unique seating number'
              }
              className={`relative w-full h-full rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-700/30 transition-transform ${
                canSpin
                  ? 'cursor-pointer hover:scale-[1.015] active:scale-[0.99]'
                  : 'cursor-default'
              }`}
            >
              <svg
                viewBox="0 0 280 280"
                className="w-full h-full drop-shadow-sm"
                role="img"
                aria-hidden="true"
              >
                {/* Outer Ring */}
                <circle cx={cx} cy={cy} r={134} fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="2" />

                {/* Rotating Slices */}
                <g transform={`rotate(${rotation} ${cx} ${cy})`}>
                  {wheelSlices.length === 0 ? (
                    <circle cx={cx} cy={cy} r={radius} fill="#e2e8f0" />
                  ) : wheelSlices.length === 1 ? (
                    <>
                      <circle cx={cx} cy={cy} r={radius} fill={SLICE_PALETTE[0]} />
                      <text
                        x={cx}
                        y={cy - 68}
                        fill="#ffffff"
                        fontSize="22"
                        fontWeight="700"
                        fontFamily="var(--font-mono), monospace"
                        textAnchor="middle"
                        dominantBaseline="central"
                      >
                        {formatSeatCode(wheelSlices[0], maxSeat)}
                      </text>
                    </>
                  ) : (
                    wheelSlices.map((num, idx) => {
                      const sliceAngle = 360 / wheelSlices.length;
                      const startDeg = idx * sliceAngle;
                      const endDeg = (idx + 1) * sliceAngle;
                      const midDeg = startDeg + sliceAngle / 2;
                      const labelPos = polarToCartesian(cx, cy, radius * 0.74, midDeg);
                      const fill = SLICE_PALETTE[idx % SLICE_PALETTE.length];
                      const fontSize = wheelSlices.length > 12 ? 12 : 14;

                      return (
                        <g key={`${num}-${idx}`}>
                          <path
                            d={createSlicePath(cx, cy, radius, startDeg, endDeg)}
                            fill={fill}
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                          <text
                            x={labelPos.x}
                            y={labelPos.y}
                            fill="#ffffff"
                            fontSize={fontSize}
                            fontWeight="700"
                            fontFamily="var(--font-mono), monospace"
                            textAnchor="middle"
                            dominantBaseline="central"
                            transform={`rotate(${midDeg} ${labelPos.x} ${labelPos.y})`}
                          >
                            {formatSeatCode(num, maxSeat)}
                          </text>
                        </g>
                      );
                    })
                  )}
                </g>

                {/* Center Hub */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={46}
                  fill="#ffffff"
                  stroke={assignedSeatNumber !== null ? '#059669' : '#1d4ed8'}
                  strokeWidth="4"
                />
              </svg>

              {/* Center Hub Readout Overlay */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                {displayNumber !== null ? (
                  <>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {isSpinning ? 'Spinning' : 'Seat'}
                    </span>
                    <span
                      className={`text-2xl font-mono font-bold tabular-nums leading-none mt-0.5 ${
                        assignedSeatNumber !== null && !isSpinning
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      #{formatSeatCode(displayNumber, maxSeat)}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-blue-700 mb-0.5" />
                    <span className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                      Tap Spin
                    </span>
                  </>
                )}
              </div>
            </button>
          </div>
        </div>

        {/* Right: Controls, Status & Pool Details */}
        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 mb-1">
                <Hash className="w-3.5 h-3.5" />
                Seating Position &amp; Student Code
              </div>
              <h2 className="text-lg sm:text-xl font-display font-bold text-slate-900">
                {assignedSeatNumber !== null
                  ? `Seat #${formatSeatCode(assignedSeatNumber, maxSeat)} Assigned`
                  : 'Spin for Seating Number'}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {assignedSeatNumber !== null
                  ? `Locked to ${studentName || 'this student'}. This number has been removed from the draw pool so no other competitor can receive it.`
                  : `Tap the wheel to draw a unique random seating code between 1 and ${maxSeat} for ${studentName || 'this student'}.`}
              </p>
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-mono tabular-nums text-slate-700 shrink-0">
              <span>Range 1–{maxSeat}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-blue-700 font-semibold">{availableNumbers.length} left</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-xs text-red-800"
            >
              {error}
            </div>
          )}

          {justAssigned !== null && assignedSeatNumber === justAssigned && (
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-xs sm:text-sm text-emerald-900 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Settled on <strong className="font-mono">#{formatSeatCode(justAssigned, maxSeat)}</strong>!
                Saved and permanently tied to <strong>{studentName}</strong>.
              </span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            {assignedSeatNumber === null ? (
              <button
                type="button"
                onClick={handleSpin}
                disabled={!canSpin}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Sparkles className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
                {isSpinning
                  ? 'Spinning...'
                  : isSaving
                    ? 'Locking Seat...'
                    : availableNumbers.length === 0
                      ? 'All Seats Assigned'
                      : 'Tap to Spin Seating Number'}
              </button>
            ) : (
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
                <div className="inline-flex items-center justify-center sm:justify-start gap-2 px-4 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900">
                  <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="text-sm font-semibold">
                    Student Code:{' '}
                    <span className="font-mono text-base">
                      #{formatSeatCode(assignedSeatNumber, maxSeat)}
                    </span>
                  </span>
                </div>

                {isAdmin &&
                  (confirmRelease ? (
                    <div className="inline-flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleReleaseSeat()}
                        className="flex-1 sm:flex-none px-3 py-2 sm:py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isSaving ? 'Releasing...' : 'Confirm Release'}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setConfirmRelease(false)}
                        className="flex-1 sm:flex-none px-3 py-2 sm:py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setConfirmRelease(true)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Release Seat (Admin)
                    </button>
                  ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowPool((prev) => !prev)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {showPool ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {showPool ? 'Hide Seat Pool' : `View Seat Pool (${assignedCount}/${maxSeat} picked)`}
            </button>
          </div>

          {/* Collapsible Pool Grid */}
          {showPool && (
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Numbers 1–{maxSeat}: picked numbers are crossed out and cannot be drawn again.
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                    This student
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" />
                    Taken
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-blue-50 border border-blue-300 inline-block" />
                    Available
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5 max-h-40 overflow-y-auto pr-1">
                {Array.from({ length: maxSeat }, (_, i) => i + 1).map((num) => {
                  const isMine = assignedSeatNumber === num;
                  const isTaken = takenSet.has(num);
                  return (
                    <span
                      key={num}
                      className={`text-center py-1 rounded text-xs font-mono tabular-nums ${
                        isMine
                          ? 'bg-emerald-600 text-white font-bold'
                          : isTaken
                            ? 'bg-slate-100 text-slate-400 line-through'
                            : 'bg-blue-50 text-blue-800 border border-blue-200 font-medium'
                      }`}
                    >
                      {formatSeatCode(num, maxSeat)}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
