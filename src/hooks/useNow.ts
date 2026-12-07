import { useEffect, useState } from 'react';
import { DateTime } from 'luxon';

export interface NowSnapshot {
  todayISO: string;
  nowHHmm: string;
}

function readNow(): NowSnapshot {
  const now = DateTime.local();
  return {
    todayISO: now.toISODate() ?? new Date().toISOString().slice(0, 10),
    nowHHmm: now.toFormat('HH:mm'),
  };
}

export function useNow(intervalMs = 60_000): NowSnapshot {
  const [snapshot, setSnapshot] = useState<NowSnapshot>(readNow);

  useEffect(() => {
    const id = setInterval(() => {
      setSnapshot(readNow());
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return snapshot;
}
