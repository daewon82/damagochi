'use client';

import { ScrollArea } from '@/components/ui/scroll-area';
import { type LogEntry, type LogType } from '@/lib/tamagotchi';

const TYPE_COLORS: Record<LogType, string> = {
  feed:       'bg-orange-600',
  play:       'bg-blue-600',
  heal:       'bg-red-600',
  clean:      'bg-cyan-600',
  sleep:      'bg-indigo-600',
  discipline: 'bg-purple-600',
  light:      'bg-yellow-500',
  evolution:  'bg-yellow-600',
  sick:       'bg-rose-700',
  poop:       'bg-amber-800',
  death:      'bg-zinc-700',
  born:       'bg-emerald-700',
};

const TYPE_LABELS: Record<LogType, string> = {
  feed:       '식사',
  play:       '놀기',
  heal:       '치료',
  clean:      '청소',
  sleep:      '수면',
  discipline: '훈육',
  light:      '조명',
  evolution:  '성장',
  sick:       '질병',
  poop:       '응가',
  death:      '사망',
  born:       '탄생',
};

function timeAgo(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60)    return `${diff}초 전`;
  if (diff < 3600)  return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return `${Math.floor(diff / 86400)}일 전`;
}

interface Props {
  log: LogEntry[];
}

export function EventLog({ log }: Props) {
  return (
    <ScrollArea className="h-40 pr-2">
      {log.length === 0 ? (
        <p className="text-center text-xs text-muted-foreground py-4">아직 기록이 없어요.</p>
      ) : (
        <div className="space-y-1.5">
          {log.map((entry, i) => (
            <div key={i} className="flex items-start gap-2 text-xs">
              <span
                className={`${TYPE_COLORS[entry.type]} mt-0.5 shrink-0 rounded px-1 py-0 text-[9px] text-white font-medium`}
              >
                {TYPE_LABELS[entry.type]}
              </span>
              <span className="flex-1 text-foreground/90 leading-tight">{entry.msg}</span>
              <span className="shrink-0 text-[9px] text-muted-foreground whitespace-nowrap">{timeAgo(entry.ts)}</span>
            </div>
          ))}
        </div>
      )}
    </ScrollArea>
  );
}
