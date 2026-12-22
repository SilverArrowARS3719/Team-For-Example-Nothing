import { missions, result, suspicion } from './round.js';
import { setupSound } from './effects.js';

const byId = id => document.getElementById(id);
const sound = setupSound(byId('sound'));
const set = (id, text) => {
  if (byId(id).textContent !== String(text)) byId(id).textContent = text;
};

export function setupPanels(pick) {
  for (const close of document.querySelectorAll('.close')) close.onclick = () => close.closest('dialog').close();
  byId('mission').onclick = () => byId('missions').showModal();
  for (const [i, mission] of missions.entries()) {
    const button = document.createElement('button');
    const title = document.createElement('strong');
    const seed = document.createElement('small');
    title.textContent = mission.title + '  ·  +' + mission.prize + ' coins';
    seed.textContent = '“' + mission.seed + '”';
    button.append(title, mission.goal, seed);
    button.onclick = () => {
      pick(i);
      byId('missions').close();
    };
    byId('mission-list').append(button);
  }
  byId('phone-open').onclick = () => {
    byId('unread').hidden = true;
    byId('phone').showModal();
  };
  byId('paper').oncancel = event => event.preventDefault();
}

export function missionTitle(index) {
  set('mission-name', missions[index].title);
  set('mission-goal', missions[index].goal);
  byId('rumour').placeholder = missions[index].seed;
  [...byId('mission-list').children].forEach((button, i) => button.setAttribute('aria-pressed', i === index));
}

export function groupChat(forward, names) {
  byId('messages').replaceChildren();
  function message(who, line) {
    const row = document.createElement('p');
    const from = document.createElement('b');
    from.textContent = who;
    row.append(from, line);
    byId('messages').append(row);
  }
  if (!forward) {
    byId('unread').hidden = true;
    return message('Group admin', 'Quiet today. Once Ravi hears a rumour, watch this space.');
  }
  message('Ravi  ·  Forwarded', forward.text);
  if (forward.to) message(names[forward.to], forward.to === 'jiahui'
    ? 'STOP THE PRESS. I need a quote for the school paper!' : 'Wah, I just heard this here first!');
  message('Ravi', 'Anyone got the original source? My mum wants to know 😭');
  byId('unread').hidden = byId('phone').open;
}

let alertUntil = 0;
export function announce(message, duration = 2800, danger = false) {
  const banner = byId('alert');
  banner.textContent = message;
  banner.hidden = false;
  banner.classList.toggle('danger', danger);
  alertUntil = Date.now() + duration;
}

export function clock(r, now, speed = r?.speed ?? 1) {
  const met = r && result(r).met;
  byId('mission').classList.toggle('met', !!met);
  if (r) set('mission-goal', met ? 'Goal met! Stay free until 0:00' : missions[r.mission].goal);
  const duration = 120 / speed;
  const seconds = r ? Math.max(0, Math.ceil((r.ends - now) / 1000)) : duration;
  const display = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const timer = byId('timer');
  const urgent = seconds <= 15;
  if (urgent && display !== timer.textContent && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    timer.animate([{ transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
  }
  set('timer', display);
  byId('countdown').classList.toggle('urgent', urgent);
  byId('time-left').style.transform = 'scaleX(' + seconds / duration + ')';
  if (r) sound(r, now);
  const safe = r?.phase === 'safe' || r?.phase === 'time';
  const risk = r && !safe ? suspicion(r, now) : 0;
  set('risk-level', safe ? 'Safe' : risk + '%');
  byId('meter').value = risk;
  byId('risk').classList.toggle('hot', risk >= 75);
  if (r?.phase === 'warning') announce('Run now! Mr Raj starts in ' + Math.ceil((r.chaseAt - now) / 1000) + 's', 1100, true);
  else if (r?.phase === 'chase') {
    const remaining = Math.min(seconds, Math.ceil((r.chaseAt + 14000 - now) / 1000));
    announce('Run from Mr Raj!  ' + remaining + 's', 1100, true);
  }
  else if (!r || now >= alertUntil) byId('alert').hidden = true;
}

function snapshot(feet) {
  const canvas = byId('photo');
  const ctx = canvas.getContext('2d');
  ctx.drawImage(document.querySelector('#map > canvas'), 0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(canvas.width / 960, canvas.height / 600);
  ctx.translate(feet.x, feet.y);
  if (byId('you').classList.contains('left')) ctx.scale(-1, 1);
  ctx.drawImage(byId('player-sprite'), -22, -65, 44, 65);
  ctx.restore();
}

export function newspaper(r, feet, names) {
  const { won, coins } = result(r);
  const caught = r.phase === 'caught';
  const place = r.place.name;
  const headline = caught ? 'Mr Raj catches the neighbourhood gossip'
    : r.believers < 3 ? 'Boon Lay shrugs off a wild rumour'
    : /chicken rice/i.test(r.text) ? 'Chicken rice frenzy sweeps Boon Lay'
    : /exam/i.test(r.text) ? 'Pencils down! Exam rumour rocks the school'
    : place === 'MRT' ? 'Commuters rush to the MRT over a whisper'
    : 'One whisper sends a crowd to the ' + place.toLowerCase();
  set('edition', missions[r.mission].title);
  set('headline', headline);
  set('stamp', caught ? 'Caught' : won ? 'Mission won' : 'Near miss');
  const last = r.trail.findLast(row => row.text !== r.text);
  const ending = caught ? 'Mr Raj tracked the story back to its source.' : r.usedAlibi
    ? 'A neighbour’s alibi kept Mr Raj at bay.' : r.phase === 'time' && r.chaseAt
    ? 'Mr Raj lost the trail.' : 'The source stayed under the radar.';
  set('report', r.player + ' whispered “' + r.text + '” to ' + names[r.trail[0].to_id] + '. ' + ending);
  set('quote', last ? 'By the time it reached ' + names[last.to_id] + ' it was “' + last.text + '”' : 'The story never changed hands.');
  set('summary', r.trail.length + ' heard  ·  ' + r.believers + ' believed');
  set('earnings', '+' + coins + (coins === 1 ? ' coin' : ' coins'));
  snapshot(feet);
  byId('paper').showModal();
  return coins;
}
