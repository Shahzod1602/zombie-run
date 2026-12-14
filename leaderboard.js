const endpoint = 'https://zombie-run-scores.vikatoday1.chatgpt.site/scores';

async function readResponse(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Leaderboard unavailable');
  return data;
}

export async function communityScores() {
  const response = await fetch(endpoint,{credentials:'omit',signal:AbortSignal.timeout(10000)});
  return (await readResponse(response)).scores;
}

export async function saveOnlineScore(entry) {
  const response = await fetch(endpoint,{
    method:'POST',
    credentials:'omit',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(entry),
    keepalive:true,
    signal:AbortSignal.timeout(10000),
  });
  return (await readResponse(response)).player;
}
