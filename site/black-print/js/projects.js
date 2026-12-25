// All projects of the black print. A new project is one entry here, plus one film and its first picture: its section, its
// drawing and the link on top follow by themselves. The album has pages of its own.
//
//   film      in site/films/, and `picture` is its first frame. `screen` is the size of the
//             app in it, in the pixels that the app itself sees
//   line      optional: one line with a smile, under what it is
//   links     live: only when a stranger can open it
//   layers    from what you see down to the data, 2 to 5. `parts` are real names from the code,
//             `draw` says how they hang together: "path" (a request goes along), "tables" or "parts"
//   code      in a layer, optional: 5 to 15 real lines behind one of its parts, from the file at `commit`
//   action    optional: one thing a person does. The first step shows all of its result on the screen: `film` plays from
//             one second to another, or `later` is a film that takes the place of the first one. The other steps go the
//             same way again through the layers (1 is the top). A step stands on a `part`, or on the screen `at` a place
//             (0 to 1 across, 0 to 1 down), and `code` is the real name or address of it
//   detail    optional: one hard thing to play with, drawn by the file of its `kind` in details/
//   hardPart  optional: a real problem, and how it was solved
//   proof     optional: one number, and in its `label` where it comes from
export const projects = [
  {
    id: 'meanwhile',
    name: 'Meanwhile',
    about:
      'The real Earth as it is right now, calm like a screensaver: day and night, the clouds, and more than 900 live cameras.',
    film: 'films/meanwhile/globe-day.mp4',
    picture: 'black-print/img/meanwhile/globe-day.webp',
    pictureText: 'The Earth from space: day over America, clouds, and small blue dots for the live cameras',
    screen: { width: 1080, height: 748 },
    links: { live: 'https://meanwhile.isik.no/', code: 'https://github.com/alp-isik/meanwhile' },
    commit: 'f5f393068b0bd683735592de05d9626c968e417a',
    layers: [
      {
        name: 'What you see',
        text: 'The Earth, with a blue dot for each live camera. After 10 quiet seconds the buttons go away.',
        tools: ['JavaScript', 'Vite'],
      },
      {
        name: 'The light',
        text: 'The graphics card works out the day, the night, the clouds and the snow for every pixel.',
        tools: ['three.js', 'WebGL 2'],
        draw: 'parts',
        parts: ['day', 'twilight', 'night', 'clouds', 'snow'],
      },
      {
        name: 'The world',
        text: 'Finds where the sun and the moon stand, the place you search, and the weather there.',
        tools: ['JavaScript'],
        draw: 'parts',
        parts: ['sun', 'moon', 'search', 'weather', 'tour'],
        code: {
          part: 'sun',
          file: 'src/globe/sun.js',
          from: 37,
          why: 'Is it dark at a camera right now? This tells how high the sun stands there. The tour asks it before each step, and passes by a camera that sees nothing in the dark.',
          text: `// How high the sun stands over a place, in degrees, and below 0 under the horizon.
export function getSunHeight(date, { latitude, longitude }) {
  const sun = getSunPoint(date);
  const [north, sunNorth] = [latitude * DEGREES, sun.latitude * DEGREES];
  const apart = (longitude - sun.longitude) * DEGREES;
  const height =
    Math.sin(north) * Math.sin(sunNorth) + Math.cos(north) * Math.cos(sunNorth) * Math.cos(apart);
  return Math.asin(height) / DEGREES;
}`,
        },
      },
      {
        name: 'The data',
        text: 'Maps and 65,000 places, built once from open data. The cameras and the weather come live, so it needs no server of its own.',
        tools: ['Node.js', 'Python'],
        draw: 'parts',
        parts: ['earth', 'lights', 'seasons', 'places', 'cameras'],
      },
    ],
    detail: {
      kind: 'globe',
      title: 'Day and night, right now',
      text: 'Pick a city, turn the globe, drag the hour. The height of the sun decides where it is day, as on the globe of the app.',
    },
    hardPart: {
      problem: 'Sharp maps of the whole Earth are heavy, and nobody wants to wait in front of a black screen.',
      answer:
        'So a small Earth stands there first. Then the fine one takes its place, the clouds come, and the land gets sharp only where you look.',
    },
    proof: {
      label: 'Measured',
      text: 'the first maps weigh 40 KB together. The fine ones weigh 640 KB, and come after them.',
    },
    action: {
      name: 'Turn to the night side',
      steps: [
        {
          layer: 1,
          at: [0.47, 0.36],
          text: 'It is day in America. At the same moment it is night in Europe, and its cities shine. Here is how the globe knows.',
          later: { film: 'films/meanwhile/globe-night.mp4', picture: 'black-print/img/meanwhile/globe-night.webp' },
        },
        {
          layer: 4,
          part: 'lights',
          text: 'The lights of the cities are a map that NASA made of the Earth at night.',
        },
        {
          layer: 3,
          part: 'sun',
          text: 'From the date and the time, the app works out where the sun stands straight overhead.',
          code: 'getSunPoint',
        },
        {
          layer: 2,
          part: 'night',
          text: 'The graphics card asks for every pixel: how high is the sun here? Where it is down, the lights come on.',
        },
        {
          layer: 1,
          at: [0.47, 0.36],
          text: 'The same Earth at the same moment, seen from its other side.',
        },
      ],
    },
  },
  {
    id: 'chorelog',
    name: 'ChoreLog',
    about: 'A phone app for the chores at home. One tap logs a chore, you earn points, and everyone sees who did what.',
    film: 'films/chorelog/list-night.mp4',
    picture: 'img/chorelog/list-night.webp',
    pictureText: 'The list of chores on a phone, with a round button to log each one',
    screen: { width: 390, height: 742 },
    line: 'So who took out the trash? Now there is proof.',
    links: { code: 'https://github.com/alp-isik/chorelog' },
    commit: '85b4b4f7d1b53c06d3b2b9ff11e193f66085e80d',
    layers: [
      {
        name: 'What you see',
        text: 'A phone app with light and dark mode. One tap logs a chore, with Undo right there.',
        tools: ['React', 'Tailwind CSS'],
      },
      {
        name: 'The logic',
        text: 'Keeps each log on the phone until the server has it, also after a reload.',
        tools: ['React Router', 'Vite'],
        draw: 'parts',
        parts: ['Chores', 'Points', 'Stats', 'People'],
      },
      {
        name: 'The server',
        text: 'Checks who you are and what you may do, then saves the chore.',
        tools: ['Node.js', 'Express', 'JWT'],
        draw: 'path',
        parts: ['routes', 'middleware', 'controllers', 'services', 'models'],
        code: {
          part: 'services',
          file: 'backend/services/completion.js',
          from: 154,
          why: 'On a bad connection the same chore can arrive twice. This finds the first one, so it counts once. Do two tries come at the same moment? Then the database itself refuses the second one: that is the code of “completions”.',
          text: `// The log this person sent before with the same requestId: its answer got
// lost, and the app tries again. null when there is none.
async function findSentLog(currentUser, taskId, requestId) {
  if (typeof requestId !== 'string') {
    return null
  }
  return TaskCompletion.findOne({
    where: { userId: currentUser.id, taskId, requestId },
    include: completionIncludes(currentUser.groupId),
  })
}`,
        },
      },
      {
        name: 'The data',
        text: 'Who did what, and when. The points are worked out fresh each time, never stored.',
        tools: ['MySQL', 'Sequelize'],
        draw: 'tables',
        parts: ['users', 'groups', 'tasks', 'task options', 'completions', 'categories'],
        code: {
          part: 'completions',
          file: 'backend/models/TaskCompletion.js',
          from: 35,
          why: 'When two tries arrive at the same moment, the database itself refuses the second one.',
          text: `      {
        name: 'task_completions_request',
        unique: true,
        fields: ['userId', 'taskId', 'requestId'],
      },`,
        },
      },
    ],
    detail: {
      kind: 'double-log',
      title: 'A chore is never logged twice',
      text: 'Lose the signal, then log a chore. It is saved, but the phone never hears it. Press “Try again”: the phone sends the same id, and the chore counts once.',
    },
    proof: { label: 'Tested', text: 'with more than 200 tests of the server, on a real database' },
    action: {
      name: 'Log a chore',
      steps: [
        {
          layer: 1,
          at: [0.91, 0.45],
          text: 'One tap on “Take out the trash”, and there are 3 points. Here is what happened in that moment.',
          film: [0.9, 3],
        },
        {
          layer: 2,
          part: 'Chores',
          text: 'The app gives this log a random id, and sends it.',
          code: 'POST /api/tasks/:taskId/complete',
        },
        { layer: 3, part: 'routes', text: 'The server finds the way for this address.' },
        { layer: 3, part: 'middleware', text: 'Are you logged in, and in a household? If not, it ends here.' },
        { layer: 3, part: 'controllers', text: 'Takes what you sent, and hands it on.', code: 'completeTask' },
        {
          layer: 3,
          part: 'services',
          text: 'Was this id here before? Then it does not count twice.',
          code: 'logCompletion',
        },
        { layer: 3, part: 'models', text: 'Turns the log into one new row.', code: 'TaskCompletion' },
        { layer: 4, part: 'completions', text: 'The row: who, which chore and when. No points in it.' },
        { layer: 3, part: 'services', text: 'On the way back it works out the points.', code: 'logPoints' },
        { layer: 1, at: [0.91, 0.45], text: 'The answer is back: +3 pts, and everyone at home can see it.' },
      ],
    },
  },
  {
    id: 'pull-the-lever',
    name: 'Pull the Lever',
    about: 'A game of hard choices: who does the tram hit? Pick a track, then see how many people would do the same.',
    film: 'films/pull-the-lever/vote-night.mp4',
    picture: 'img/pull-the-lever/vote-night.webp',
    pictureText: 'A blue toy tram after a vote: 96 percent would do the same',
    screen: { width: 450, height: 573 },
    line: 'One stranger, or your ex’s brand new car? The tram is a toy. The guilt is real.',
    links: { code: 'https://github.com/alp-isik/pull-the-lever' },
    commit: '4f797d898006f4538b21e9de8ad08f4e197caa83',
    layers: [
      {
        name: 'What you see',
        text: 'A painted toy world, with trams, people and your ex’s car. I designed the pictures, and AI painted them.',
        tools: ['React', 'Tailwind CSS'],
      },
      {
        name: 'The logic',
        text: 'The whole drive of the tram is worked out before it starts, so it runs smoothly.',
        tools: ['Web Animations API', 'React Router', 'Vite'],
        draw: 'parts',
        parts: ['tram', 'cast', 'land', 'motion', 'sound'],
        code: {
          part: 'motion',
          file: 'client/src/components/scene/motion/timing.js',
          from: 61,
          why: 'The tram speeds up, cruises and brakes with the formulas from physics class.',
          text: `// How far the tram has driven on a route, seconds after it set off.
export function getDistanceAt(route, seconds) {
  const { topSpeed, power, rampSeconds, rampDistance, cruiseSeconds, cruiseDistance } =
    getDriveParts(route);
  if (seconds <= rampSeconds) {
    return (power * seconds * seconds) / 2;
  }
  const cruiseEnd = rampSeconds + cruiseSeconds;
  if (seconds <= cruiseEnd) {
    return rampDistance + topSpeed * (seconds - rampSeconds);
  }
  const braking = Math.min(seconds - cruiseEnd, rampSeconds);
  return rampDistance + cruiseDistance + topSpeed * braking - (power * braking * braking) / 2;
}`,
        },
      },
      {
        name: 'The server',
        text: "Takes your vote and answers with everyone's. You need no account.",
        tools: ['Node.js', 'Express'],
        draw: 'path',
        parts: ['middleware', 'routes', 'services', 'models'],
        code: {
          part: 'services',
          file: 'server/src/services/votes.js',
          from: 84,
          why: 'It does not look first and save after, because two votes could slip in between. It saves, and lets the database say no.',
          text: `async function saveFirstVote(playerId, dilemmaId, optionId) {
  try {
    return await Vote.create({ playerId, dilemmaId, optionId });
  } catch (error) {
    if (error instanceof ForeignKeyConstraintError) {
      return null;
    }
    if (!(error instanceof UniqueConstraintError)) {
      throw error;
    }
    return Vote.findOne({ where: { playerId, dilemmaId } });
  }
}`,
        },
      },
      {
        name: 'The data',
        text: 'A unique key in the database stops a second vote, also when many people vote at the same moment.',
        tools: ['SQLite', 'Sequelize'],
        draw: 'tables',
        parts: ['dilemmas', 'options', 'votes', 'suggestions', 'reports'],
      },
    ],
    detail: {
      kind: 'drive',
      title: 'The tram plans its whole drive',
      text: 'Pull the lever, or drag the time. Both wheels stay on the rail, so the tram turns smoothly in the curve.',
    },
    hardPart: {
      problem: 'In my tests, votes at the same moment locked each other and froze the server.',
      answer:
        'Now each vote is one simple write, and a unique key in the database stops a second one. Votes no longer lock each other.',
    },
    proof: { label: 'Tested', text: 'with 100 players who vote at once: no vote is lost' },
    action: {
      name: 'Vote once',
      steps: [
        {
          layer: 1,
          at: [0.75, 0.8],
          text: 'You pick “Pull it”, and 96% would do the same. (These are demo votes.) Here is how your vote got there.',
          film: [0.4, 4],
        },
        {
          layer: 2,
          part: 'motion',
          text: 'The tram leaves at once. It does not wait for the server.',
          code: 'POST /api/dilemmas/:id/votes',
        },
        { layer: 3, part: 'middleware', text: 'Checks where the vote comes from.' },
        { layer: 3, part: 'routes', text: 'Reads which dilemma it is, and what you picked.' },
        {
          layer: 3,
          part: 'services',
          text: 'Saves your vote. If you voted before, the first one stays.',
          code: 'castVote',
        },
        { layer: 3, part: 'models', text: 'Turns the vote into one new row.', code: 'Vote' },
        { layer: 4, part: 'votes', text: 'The row: which player, which dilemma, which pick. No name.' },
        { layer: 3, part: 'services', text: 'Counts the votes of everyone.', code: 'getDilemmaResults' },
        {
          layer: 1,
          at: [0.5, 0.35],
          text: 'The tram arrives, and so does the answer: how many would do the same.',
        },
      ],
    },
  },
];
