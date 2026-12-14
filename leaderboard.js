// Read public, self-reported scores. Only the player can submit the GitHub form.
const repo = 'Shahzod1602/zombie-run';
const issues = 'https://github.com/'+repo+'/issues';
export function scoreLink(meters) {
  const params = new URLSearchParams({
    title: '[Zombie Run] '+meters+' m',
    body: 'My personal best in Zombie Run! This is a public, self-reported score.'
  });
  return issues+'/new?'+params;
}

export function rankScores(entries) {
  const best = new Map();
  for (const entry of entries) {
    const match = /^\[Zombie Run\] ([1-9]\d{0,6}) m$/.exec(entry.title);
    const name = entry.user?.login;
    if (!match || !name || entry.pull_request || entry.state !== 'open') continue;
    best.set(name,Math.max(best.get(name) || 0, Number(match[1])));
  }
  return [...best].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0])).slice(0,10);
}

let cached, expires = 0;
export async function communityScores() {
  if (Date.now() < expires) return cached;
  const entries = [];
  for (let page=1; page<=5; page++) {
    const response = await fetch('https://api.github.com/repos/'+repo+'/issues?state=open&per_page=100&page='+page,
      {signal:AbortSignal.timeout(9000),credentials:'omit'});
    if (!response.ok) throw new Error('Could not load scores');
    const rows = await response.json();
    entries.push(...rows);
    if (rows.length < 100) break;
  }
  cached = rankScores(entries);
  expires = Date.now()+60000;
  return cached;
}
