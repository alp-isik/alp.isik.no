// All projects of the black print. A new project is one entry here, plus one film and its first picture: its section, its
// drawing and the link on top follow by themselves. The album has pages of its own, and tests/same-facts.spec.js compares the two.
//
//   film      in films/, and `picture` in img/ is its first frame. `screen` is the size of the app in it, in the pixels
//             that the app itself sees
//   links     live: only when a stranger can open it
//   layers    from what you see down to the data, 2 to 5. `parts` are real names from the code,
//             `draw` says how they hang together: "path" (a request goes along), "tables" or "parts"
//   code      in a layer, optional: 5 to 15 real lines behind one of its parts, from the file at `commit`
//   action    optional: one thing a person does, step by step through the layers (1 is the top). A step stands on a
//             `part`, or on the screen `at` a place (0 to 1 across, 0 to 1 down). `film` plays from one second to
//             another, `picture` takes the place of the film, and `code` is the real name or address of the step
//   detail    optional: one hard thing to play with, drawn by the file of its `kind` in details/
//   hardPart  optional: a real problem, and how it was solved
//   measured  optional: one number that was measured
export const projects = [
  {
    id: 'postcard-earth',
    name: 'Postcard Earth',
    about: 'Painted views of real cities as they are right now, with the true time, light, weather and season.',
    film: 'films/postcard-earth/big-ben-day.mp4',
    picture: 'img/postcard-earth/big-ben-day.webp',
    pictureText: 'Big Ben and the Thames in London, painted, on an autumn morning',
    screen: { width: 1080, height: 748 },
    links: { live: 'https://alp-isik.github.io/postcard-earth/', code: 'https://github.com/alp-isik/postcard-earth' },
    commit: 'c4bf7bc7465bb040a3d6e5ce9106a7bc5ab0a5f8',
    layers: [
      {
        name: 'What you see',
        text: 'One painting for each view, made as a summer noon. It lives through the whole year.',
        tools: ['JavaScript', 'Vite'],
      },
      {
        name: 'The light',
        text: 'The graphics card works out the hour, the snow, the wind and the mist for every pixel.',
        tools: ['WebGL 2'],
        draw: 'parts',
        parts: ['light', 'snow', 'wind', 'mist', 'water'],
      },
      {
        name: 'The world',
        text: 'Finds where the sun and the moon stand, and asks for the live weather of the place.',
        tools: ['JavaScript'],
        draw: 'parts',
        parts: ['sun', 'moon', 'season', 'weather', 'place'],
        code: {
          part: 'sun',
          file: 'src/world/sky/sun.js',
          from: 87,
          why: 'The hour becomes an angle, and the angle becomes a place in the sky. The rest of the picture follows from it.',
          text: `// How high the sun is at an hour of the day, in degrees above the horizon (below it when negative).
// The Earth turns 15 degrees each hour, so the hour angle is 15 degrees for each hour from midday.
export function getSunHeight(hour, sunTimes) {
  return getSunPlace(hour, sunTimes).height;
}

// The place of the sun: { height, azimuth }. azimuth: on the compass, in degrees from the north over the east: 180 is the south.
export function getSunPlace(hour, sunTimes) {
  return getPlaceInSky((hour - sunTimes.solarNoon) * 15, sunTimes.declination, sunTimes.latitude);
}`,
        },
      },
      {
        name: 'The data',
        text: 'Land and climate of the whole Earth, built once from public maps. So it needs no server of its own.',
        tools: ['Python'],
        draw: 'parts',
        parts: ['land', 'climate', 'waves', 'globe'],
      },
    ],
    detail: {
      kind: 'globe',
      title: 'Day and night, right now',
      text: 'Pick a city, turn the globe, drag the hour. The height of the sun decides the light in every painting.',
    },
    hardPart: {
      problem: 'A painting is flat. It does not know where snow can land, or which window has a lamp behind it.',
      answer:
        'So each view has a map that says what every pixel is, such as leaf, water or window, and how far away it lies. With that, one painting can show any hour, season and weather.',
    },
    measured: 'about 1 ms to light one frame',
    action: {
      name: 'Turn the clock to 22:00',
      steps: [
        { layer: 1, at: [0.15, 0.86], text: 'It is 08:36 in London. The clock goes to 22:00.', film: [0, 0.1] },
        { layer: 4, part: 'climate', text: 'The climate of London says which season it is: autumn.' },
        { layer: 3, part: 'sun', text: 'The Earth turns 15 degrees each hour. The sun is far below the horizon now.' },
        {
          layer: 2,
          part: 'light',
          text: 'The graphics card gets the new numbers: how dark it is, and how bright the lamps are.',
        },
        {
          layer: 1,
          at: [0.34, 0.5],
          text: 'The same painting, now at night. Big Ben shows ten too.',
          picture: 'img/postcard-earth/big-ben-night.webp',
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
          why: 'On a bad connection the app sends the same chore twice. This finds the first one, so it counts once.',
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
      title: 'The hard\u00a0part: a\u00a0lost\u00a0answer',
      text: 'Cut the answer, then log a chore. The app cannot know if it was saved, so each new try sends the same id.',
    },
    measured: 'more than 200 tests of the server, on a real database',
    action: {
      name: 'Log a chore',
      steps: [
        { layer: 1, at: [0.91, 0.45], text: 'One tap on “Take out the trash”.', film: [0.9, 1.25] },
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
        { layer: 1, at: [0.91, 0.45], text: '+3 pts, and everyone at home can see it.', film: [1.25, 3] },
      ],
    },
  },
  {
    id: 'pull-the-lever',
    name: 'Pull the Lever',
    about: 'A game of trolley problems in a toy world. Pick a track, then see how many people would do the same.',
    film: 'films/pull-the-lever/vote-night.mp4',
    picture: 'img/pull-the-lever/vote-night.webp',
    pictureText: 'A blue toy tram after a vote: 96 percent would do the same',
    screen: { width: 450, height: 573 },
    links: { code: 'https://github.com/alp-isik/pull-the-lever' },
    commit: '4f797d898006f4538b21e9de8ad08f4e197caa83',
    layers: [
      {
        name: 'What you see',
        text: 'A painted toy world. The tram is a toy. The guilt is real.',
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
      title: 'A drive, planned to the end',
      text: 'Pull the lever, or drag the time. Both wheels stay on the rail, so the tram turns as the line between them.',
    },
    hardPart: {
      problem: 'In my tests, votes at the same moment locked each other and froze the server.',
      answer:
        'Now each vote is one simple write, and a unique key in the database stops a second one. No vote waits for another, and none counts twice.',
    },
    measured: 'a test with 100 players who vote at once: no vote is lost',
    action: {
      name: 'Vote once',
      steps: [
        { layer: 1, at: [0.75, 0.8], text: 'You pick “Pull it”.', film: [0.4, 1] },
        {
          layer: 2,
          part: 'motion',
          text: 'The tram leaves at once. It does not wait for the server.',
          code: 'POST /api/dilemmas/:id/votes',
          film: [1, 1.7],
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
          text: 'The tram arrives, and so does the answer. The votes here are demo votes.',
          film: [1.7, 4],
        },
      ],
    },
  },
];
