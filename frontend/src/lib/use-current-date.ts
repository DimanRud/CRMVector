import { useEffect, useState } from 'react';
import { currentDateIso } from '@/lib/utils';

export function useCurrentDate(): string {
  const [today, setToday] = useState(currentDateIso);

  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const timer = window.setTimeout(() => setToday(currentDateIso()), nextMidnight.getTime() - now.getTime());
    return () => window.clearTimeout(timer);
  }, [today]);

  return today;
}
