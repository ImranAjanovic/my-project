export function formatMatchDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function formatMatchTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatHeroMatchLabel(iso: string, stadium: string): string {
  return `${formatMatchDate(iso)} - ${formatMatchTime(iso)} - ${stadium}`;
}

export function getNextFridayAt19(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..5=Fri
  let diff = (5 - day + 7) % 7;
  if (diff === 0 && now.getHours() >= 19) {
    diff = 7;
  }
  const target = new Date(now);
  target.setDate(now.getDate() + diff);
  target.setHours(19, 0, 0, 0);
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
