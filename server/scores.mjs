const BOT_ID = '9151645860';
const TELEGRAM_PUBLIC_KEY = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
const GAME_ORIGIN = 'https://zombie-run-arcade.vikatoday1.chatgpt.site';
const SCORE_LIMIT = 100000;

function hexBytes(hex) {
  return Uint8Array.from(hex.match(/../g), pair => parseInt(pair,16));
}

export async function telegramPlayer(data, {botId=BOT_ID,key=hexBytes(TELEGRAM_PUBLIC_KEY),now=Date.now()}={}) {
  if (typeof data !== 'string' || data.length > 8192) return null;
  const fields = new URLSearchParams(data);
  if (new Set(fields.keys()).size !== [...fields.keys()].length) return null;
  const time = fields.get('auth_date');
  if (!/^\d{9,12}$/.test(time || '')) return null;
  const age = Math.floor(now / 1000) - Number(time);
  if (age < -60 || age > 86400) return null;
  const signature = fields.get('signature');
  if (!/^[A-Za-z0-9_-]{86}={0,2}$/.test(signature || '')) return null;
  const signed = Uint8Array.from(atob(signature.replace(/-/g,'+').replace(/_/g,'/')), value=>value.charCodeAt(0));
  fields.delete('hash');
  fields.delete('signature');
  fields.sort();
  const message = botId + ':WebAppData\n' + [...fields].map(([name,value])=>name+'='+value).join('\n');
  const publicKey = await crypto.subtle.importKey('raw',key,'Ed25519',false,['verify']);
  if (!await crypto.subtle.verify('Ed25519',publicKey,signed,new TextEncoder().encode(message))) return null;
  try {
    const player = JSON.parse(fields.get('user'));
    if (!Number.isSafeInteger(player?.id) || player.id < 1) return null;
    const name = typeof player.first_name === 'string'
      ? player.first_name.normalize('NFC').replace(/\p{Bidi_Control}/gu,'').replace(/[\s\p{Cc}]+/gu,' ').trim()
      : '';
    const firstName = Array.from(name).slice(0,32).join('').trim();
    return {id:player.id, firstName: /[\p{L}\p{N}\p{S}]/u.test(firstName) ? firstName : null};
  } catch {
    return null;
  }
}

const maps = new Map([
  ['legacy','Earlier run'],
  ['night-garden','Night Garden'], ['day-garden','Day Garden'], ['snow-city','Snow City'],
  ['desert-dash','Desert Dash'], ['ghost-yard','Ghost Yard'], ['lava-ridge','Lava Ridge'],
]);

const scoreOrder = 'meters DESC, achieved_at ASC, public_id ASC';

function json(data,status=200,origin='*') {
  return Response.json(data,{status,headers:{
    'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store',
  }});
}

async function submit(request, db) {
  if (request.headers.get('origin') !== GAME_ORIGIN) return json({error:'Origin is not allowed'},403,GAME_ORIGIN);
  const raw = await request.text();
  if (raw.length > 12000) return json({error:'Request too large'},413,GAME_ORIGIN);
  let input;
  try { input = JSON.parse(raw); } catch { return json({error:'Invalid request'},400,GAME_ORIGIN); }
  const identity = await telegramPlayer(input?.data);
  if (!identity) return json({error:'Open the game in Telegram again'},401,GAME_ORIGIN);
  const {id,firstName} = identity;

  const {meters,course} = input;
  if (!Number.isInteger(meters) || meters < 1 || meters > SCORE_LIMIT || !maps.has(course)) {
    return json({error:'Invalid score'},400,GAME_ORIGIN);
  }
  const name = typeof input.name === 'string' ? input.name.trim().normalize('NFC') : null;
  if (name !== null && !/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,19}$/u.test(name)) {
    return json({error:'Use 1–20 letters, numbers, spaces or dashes'},400,GAME_ORIGIN);
  }
  const publicId = crypto.randomUUID();
  await db.prepare(`INSERT INTO game_scores (telegram_id,public_id,nickname,meters,course,achieved_at)
    VALUES (?,?,?,?,?,?)
    ON CONFLICT (telegram_id) DO UPDATE SET
      nickname = CASE
        WHEN ? OR (? AND game_scores.nickname = 'Runner ' || UPPER(SUBSTR(game_scores.public_id,1,6)))
          THEN excluded.nickname
        ELSE game_scores.nickname
      END,
      course = CASE WHEN excluded.meters > game_scores.meters THEN excluded.course ELSE game_scores.course END,
      achieved_at = CASE WHEN excluded.meters > game_scores.meters THEN excluded.achieved_at ELSE game_scores.achieved_at END,
      meters = MAX(game_scores.meters,excluded.meters)
  `).bind(id,publicId,name ?? firstName ?? 'Runner '+publicId.slice(0,6).toUpperCase(),meters,maps.get(course),
    Date.now(),name !== null ? 1 : 0,firstName !== null ? 1 : 0).run();

  const player = await db.prepare(`SELECT rank,id,name,meters,course FROM
    (SELECT telegram_id, public_id AS id, nickname AS name, meters, course,
    ROW_NUMBER() OVER (ORDER BY ${scoreOrder}) AS rank FROM game_scores)
    WHERE telegram_id = ?`).bind(id).first();
  return json({player},200,GAME_ORIGIN);
}

export default {
  async fetch(request, env) {
    const route = new URL(request.url).pathname;
    if (route !== '/scores') return json({error:'Not found'},404);
    if (request.method === 'OPTIONS') {
      return new Response(null,{status:204,headers:{
        'Access-Control-Allow-Origin':GAME_ORIGIN,
        'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers':'Content-Type',
        'Access-Control-Max-Age':'600',
      }});
    }
    try {
      if (request.method === 'POST') return await submit(request,env.DB);
      if (request.method === 'GET') {
        const {results} = await env.DB.prepare(`
          SELECT public_id AS id, nickname AS name, meters, course,
            (SELECT COUNT(*) FROM game_scores) AS player_count
          FROM game_scores ORDER BY ${scoreOrder} LIMIT 20
        `).all();
        const playerCount = results[0]?.player_count ?? 0;
        const scores = results.map(({id,name,meters,course},index) => ({id,name,meters,course,rank:index+1}));
        return json({scores,playerCount});
      }
      return json({error:'Method not allowed'},405);
    } catch {
      return json({error:'Leaderboard temporarily unavailable'},503,request.method === 'POST' ? GAME_ORIGIN : '*');
    }
  },
};
