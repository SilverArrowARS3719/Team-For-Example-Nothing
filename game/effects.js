// Sample the same deadline as the HUD. A delayed frame can only play the current cue.
export function countdown() {
  let lastRound, phase, beat;
  return (round, now) => {
    const seconds = Math.max(0, Math.ceil((round.ends - now) / 1000));
    const next = round.phase === 'warning' ? Math.ceil((round.chaseAt - now) / 1000) : seconds;
    const fresh = round !== lastRound;
    const changed = fresh || phase !== round.phase;
    if (!changed && beat === next) return null;
    lastRound = round;
    phase = round.phase;
    beat = next;
    if (phase === 'caught' || phase === 'time') return changed ? phase : null;
    if (phase === 'warning') return 'warning';
    if (changed && phase === 'chase') return 'run';
    if (phase === 'chase' && now - round.chaseAt < 400) return null;
    if (changed && phase === 'safe') return 'safe';
    if (seconds === (round.ends - round.started) / 1000) return 'start';
    if ([60, 30, 15].includes(seconds)) return 'mark';
    return seconds <= 5 ? 'double' : seconds <= 10 ? 'tick' : null;
  };
}

const notes = {
  start: [523, 784], mark: [784, 784], tick: [880], double: [988, 988],
  warning: [440, 660], run: [659, 880, 1175], safe: [523, 659, 784],
  caught: [392, 330, 262, 165], time: [784, 659, 523],
};

export function setupSound(button) {
  let audio, volume, muted = false;
  const cue = countdown();
  try { muted = localStorage.getItem('living-singapore.muted') === 'yes'; } catch { /* Tab only. */ }

  function refresh() {
    button.setAttribute('aria-pressed', String(!muted));
    button.title = muted ? 'Turn on timer sounds' : 'Mute timer sounds';
    if (volume) volume.gain.value = muted ? 0 : 0.07;
  }
  function unlock() {
    if (muted) return;
    try {
      if (!audio) {
        audio = new AudioContext();
        volume = audio.createGain();
        volume.connect(audio.destination);
        refresh();
      }
      if (audio.state !== 'running') audio.resume().catch(() => {});
    } catch { button.hidden = true; }
  }
  function play(name) {
    if (!name || muted || document.hidden || audio?.state !== 'running') return;
    notes[name].forEach((frequency, i) => {
      const start = audio.currentTime + i * 0.115;
      const end = start + (name === 'caught' && i === 3 ? 0.38 : 0.1);
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = 'triangle';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(1, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      tone.connect(gain).connect(volume);
      tone.start(start);
      tone.stop(end);
    });
  }
  refresh();
  // Mobile browsers need a user gesture before the first asynchronous whisper.
  document.getElementById('wardrobe').addEventListener('submit', unlock);
  document.getElementById('whisper').addEventListener('submit', unlock);
  button.onclick = () => {
    muted = !muted;
    refresh();
    unlock();
    try { localStorage.setItem('living-singapore.muted', muted ? 'yes' : 'no'); } catch { /* Tab only. */ }
  };
  return (round, now) => play(cue(round, now));
}

// Count distance across frames so slow walks animate but crowd nudges don't.
export function walking(actor, position, time) {
  const { x, y } = position;
  actor.stride ??= position;
  actor.turnX ??= x;
  if (Math.hypot(x - actor.stride.x, y - actor.stride.y) >= 3) {
    actor.stride = position;
    actor.walkUntil = time + 100;
  }
  if (Math.abs(x - actor.turnX) >= 5 && time >= (actor.turnAfter ?? 0)) {
    const left = x < actor.turnX;
    if (left !== actor.sprite.flipX) actor.turnAfter = time + 120;
    actor.sprite.flipX = left;
    actor.turnX = x;
  }
  return time < (actor.walkUntil ?? 0);
}

export function sprintTrail(graphics, time, from, { x, y }, colour) {
  const stride = Math.hypot(x - from.x, y - from.y);
  const radius = 54 + Math.sin(time / 85) * 5;
  graphics.lineStyle(6, 0x351d2e, 0.8).strokeEllipse(x, y - 3, radius, 17);
  graphics.lineStyle(3, colour).strokeEllipse(x, y - 3, radius, 17);
  if (!stride) return;
  // Small, staggered puffs rise behind each runner along the path they just took.
  for (let i = 0; i < 6; i++) {
    const age = (time / 340 + i / 6) % 1;
    const back = (12 + age * 42) / stride;
    const left = x + (from.x - x) * back + (i % 2 ? 5 : -5);
    const top = y + (from.y - y) * back - 5 - age * 17;
    const size = Math.round(10 - 7 * age);
    graphics.fillStyle(i % 2 ? 0xfff3cc : colour, 1 - age).fillRect(left, top, size, size);
  }
}

export function showCatch(onDone) {
  const dialog = document.getElementById('caught');
  const avatar = document.getElementById('caught-you');
  const ctx = avatar.getContext('2d');
  ctx.clearRect(0, 0, avatar.width, avatar.height);
  ctx.drawImage(document.getElementById('player-sprite'), 0, 0);
  dialog.showModal();
  const skip = setTimeout(() => dialog.close(), 2400);
  dialog.onclose = () => {
    clearTimeout(skip);
    onDone();
  };
}
