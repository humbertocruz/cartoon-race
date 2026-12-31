const BLOCKED = ['caralho', 'porra', 'buceta', 'puta', 'viado', 'fdp', 'nazi', 'hitler', 'fuck', 'nigger', 'cunt', 'admin'];

/** Devolve o apelido limpo e a chave de comparação (sem acento nem maiúscula), ou o motivo da recusa. */
export function checkNickname(raw: string): { name: string; key: string } | { error: string } {
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 16) return { error: 'O apelido precisa ter de 2 a 16 letras.' };
  if (!/^[\p{Script=Latin}\p{M}0-9 ._-]+$/u.test(name) || !/[\p{L}0-9]/u.test(name)) return { error: 'Use só letras, números, espaço, ponto, hífen e sublinhado.' };
  const key = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[ ._-]/g, '');
  if (BLOCKED.some(w => key.includes(w))) return { error: 'Escolha outro apelido.' };
  return { name, key };
}
