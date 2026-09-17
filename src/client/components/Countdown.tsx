import React, { useState, useEffect } from 'react';

interface CountdownProps {
  targetIso: string;
  label?: string;
  onFinish?: () => void;
}

export const Countdown: React.FC<CountdownProps> = ({ targetIso, label = 'Starts in', onFinish }) => {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    completed: boolean;
  }>({ days: 0, hours: 0, minutes: 0, seconds: 0, completed: false });

  useEffect(() => {
    const target = new Date(targetIso).getTime();

    const update = () => {
      const now = Date.now();
      const diff = target - now;

      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, completed: true });
        if (onFinish) {
          onFinish();
        }
        return true;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / 1000 / 60) % 60);
      const seconds = Math.floor((diff / 1000) % 60);

      setTimeLeft({ days, hours, minutes, seconds, completed: false });
      return false;
    };

    const isDone = update();
    if (isDone) return;

    const timer = setInterval(() => {
      const finished = update();
      if (finished) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [targetIso, onFinish]);

  if (timeLeft.completed) {
    return null;
  }

  const pad = (n: number) => n.toString().padStart(2, '0');

  return (
    <div className="flex flex-col items-center">
      {label && <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{label}</span>}
      <div className="flex items-center gap-2 sm:gap-3">
        {timeLeft.days > 0 && (
          <div className="flex flex-col items-center bg-slate-900 text-white px-2.5 py-1.5 rounded-md min-w-[50px]">
            <span className="text-lg sm:text-xl font-mono font-bold">{pad(timeLeft.days)}</span>
            <span className="text-[10px] text-slate-400 uppercase">Days</span>
          </div>
        )}
        <div className="flex flex-col items-center bg-slate-900 text-white px-2.5 py-1.5 rounded-md min-w-[50px]">
          <span className="text-lg sm:text-xl font-mono font-bold">{pad(timeLeft.hours)}</span>
          <span className="text-[10px] text-slate-400 uppercase">Hours</span>
        </div>
        <span className="text-slate-400 font-bold text-lg">:</span>
        <div className="flex flex-col items-center bg-slate-900 text-white px-2.5 py-1.5 rounded-md min-w-[50px]">
          <span className="text-lg sm:text-xl font-mono font-bold">{pad(timeLeft.minutes)}</span>
          <span className="text-[10px] text-slate-400 uppercase">Mins</span>
        </div>
        <span className="text-slate-400 font-bold text-lg">:</span>
        <div className="flex flex-col items-center bg-[#E53624] text-white px-2.5 py-1.5 rounded-md min-w-[50px]">
          <span className="text-lg sm:text-xl font-mono font-bold">{pad(timeLeft.seconds)}</span>
          <span className="text-[10px] text-red-100 uppercase">Secs</span>
        </div>
      </div>
    </div>
  );
};
