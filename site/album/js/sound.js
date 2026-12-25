// The sounds of the album, made in the browser: paper, a switch, a small tram.
// Off until somebody turns the speaker on. No sound files.
let audio = null;
let out = null;
let noise = null;
let isOn = false;

// Says if the sound is on now: a browser without Web Audio stays quiet.
export function setSound(on) {
  if (on && !audio) {
    try {
      audio = new AudioContext();
    } catch {
      return false;
    }
    setUp();
  } else audio?.[on ? 'resume' : 'suspend']();
  isOn = on;
  return isOn;
}

function setUp() {
  out = audio.createGain();
  out.gain.value = 0.35; // quiet: a sound is a detail here
  out.connect(audio.destination);
  noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

// A volume curve: [seconds, level], from silence and back to it.
function shape(points, at) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  points.forEach(([time, level]) => gain.gain.linearRampToValueAtTime(Math.max(0.0001, level), at + time));
  gain.connect(out);
  return gain;
}

// A brush of air or paper: noise through a filter whose tone moves.
function brush(at, { length, tones, levels, narrow = 0.8 }) {
  const source = audio.createBufferSource();
  source.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = narrow;
  tones.forEach((tone, i) =>
    filter.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](tone, at + (length * i) / (tones.length - 1)),
  );
  source.connect(filter).connect(
    shape(
      levels.map((level, i) => [(length * (i + 1)) / levels.length, level]),
      at,
    ),
  );
  source.start(at, Math.random());
  source.stop(at + length + 0.05);
}

function tone(at, { pitch, length, level, type = 'sine' }) {
  const source = audio.createOscillator();
  Object.assign(source, { type });
  source.frequency.value = pitch;
  source.connect(
    shape(
      [
        [0.004, level],
        [length, 0],
      ],
      at,
    ),
  );
  source.start(at);
  source.stop(at + length + 0.05);
}

const leaf = (at, level = 1) => {
  brush(at, {
    length: 0.34,
    tones: [1400, 4200, 2600],
    levels: [0.1, 0.32, 0.14, 0.22, 0.05, 0].map((v) => v * level),
  });
  brush(at + 0.33, { length: 0.1, tones: [420, 160], levels: [0.5, 0.15, 0].map((v) => v * level), narrow: 0.6 });
};
const click = (at, level = 0.3) => {
  brush(at, { length: 0.03, tones: [3200, 1800], levels: [level, 0], narrow: 1.6 });
  tone(at, { pitch: 210, length: 0.05, level: level * 0.5 });
};

const SOUNDS = {
  page: (t) => leaf(t),
  riffle: (t) => [0, 0.09, 0.17, 0.25, 0.34].forEach((d, i) => leaf(t + d, i === 4 ? 1 : 0.45)),
  switch: (t) => {
    click(t);
    click(t + 0.07, 0.16);
  },
  hello: (t) =>
    [523, 659, 784].forEach((pitch, i) => tone(t + i * 0.13, { pitch, length: 0.5, level: 0.16, type: 'triangle' })),
  tram: (t) => {
    [0, 0.24].forEach((d) =>
      [1318, 2637, 3530].forEach((pitch, i) => tone(t + d, { pitch, length: 0.7 - i * 0.2, level: 0.14 / (i + 1) })),
    );
    brush(t + 0.1, { length: 1.3, tones: [140, 240, 140], levels: [0.3, 0.4, 0.3, 0], narrow: 0.9 });
  },
};

export function play(name) {
  if (isOn && name) SOUNDS[name](audio.currentTime + 0.01);
}
