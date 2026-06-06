'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface Props {
  open: boolean;
  onConfirm: (name: string) => void;
  isRevive?: boolean;
  generation?: number;
}

export function NameDialog({ open, onConfirm, isRevive, generation }: Props) {
  const [name, setName] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onConfirm(trimmed);
    setName('');
  }

  return (
    <Dialog open={open}>
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {isRevive ? `새 다마고치 (${generation}세대)` : '다마고치 시작하기'}
          </DialogTitle>
          <DialogDescription>
            {isRevive
              ? '소중한 친구가 떠났어요. 새 친구의 이름을 지어주세요.'
              : '새 친구의 이름을 입력해 주세요!'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <Input
            autoFocus
            placeholder="예: 포치, 하루, 루나..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={12}
          />
          <Button type="submit" disabled={!name.trim()}>
            🥚 시작하기
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
