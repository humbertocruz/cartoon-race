'use client';
import { useEffect } from 'react';

let started = false;
export function Boot() {
  useEffect(() => {
    if (started) return;
    started = true;
    import('../game/main.js').then(m => m.startGame());
  }, []);
  return null;
}
