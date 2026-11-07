import { eventFromRow, type Event } from "../data.ts";
export type DemoPerson = {
  id: string;
  name: string;
  bio: string;
  interests: string[];
};
export const demoPeople: DemoPerson[] = [
  {
    id: "demo-maya",
    name: "Maya Chen",
    bio: "Finding small ways to make Los Angeles a little greener.",
    interests: ["Environment", "Food security"],
  },
  {
    id: "demo-luis",
    name: "Luis Rivera",
    bio: "Weekend volunteer and neighborhood gardener.",
    interests: ["Environment"],
  },
  {
    id: "demo-amara",
    name: "Amara Brooks",
    bio: "Connecting neighbors through food and shared stories.",
    interests: ["Community"],
  },
  {
    id: "demo-noah",
    name: "Noah Patel",
    bio: "Always up for a park cleanup and a good walk.",
    interests: ["Environment"],
  },
  {
    id: "demo-sofia",
    name: "Sofia Martinez",
    bio: "Making room for art, learning, and community.",
    interests: ["Arts", "Education"],
  },
  {
    id: "demo-eli",
    name: "Eli Thompson",
    bio: "Helping neighbors and their four-legged friends.",
    interests: ["Animals"],
  },
  {
    id: "demo-priya",
    name: "Priya Shah",
    bio: "Exploring LA one community gathering at a time.",
    interests: ["Community"],
  },
  {
    id: "demo-avery",
    name: "Avery Johnson",
    bio: "New to volunteering, excited to get involved.",
    interests: ["Education"],
  },
  {
    id: "demo-jordan",
    name: "Jordan Ellis",
    bio: "Organizing welcoming activities around Los Angeles.",
    interests: ["Community", "Environment"],
  },
];
export const demoOrganizer = "demo-jordan";
type Registration = {
  eventId: string;
  userId: string;
  status: "registered" | "cancelled";
};
type Attendance = {
  id: string;
  eventId: string;
  userId: string;
  verifiedBy: string;
  minutes: number;
  verifiedAt: string;
};
type Transaction = {
  attendanceId: string;
  userId: string;
  points: number;
  createdAt: string;
};
export type DemoState = {
  version: 1;
  anchor: string;
  now: string;
  perspective: "participant" | "organizer";
  participantId: string;
  events: Event[];
  registrations: Registration[];
  attendance: Attendance[];
  transactions: Transaction[];
  saved: { userId: string; eventId: string }[];
};
// Manually chosen public gathering points, approximate, never geocoded. No venue affiliation.
const venues = {
  echo: [
    "Echo Park Lake",
    "751 Echo Park Avenue, Los Angeles, CA",
    34.0739,
    -118.2608,
  ],
  grand: [
    "Gloria Molina Grand Park",
    "200 N Grand Avenue, Los Angeles, CA",
    34.0562,
    -118.2468,
  ],
  historic: [
    "Los Angeles State Historic Park",
    "1245 N Spring Street, Los Angeles, CA",
    34.0687,
    -118.2348,
  ],
  griffith: [
    "Griffith Park — Crystal Springs",
    "4730 Crystal Springs Drive, Los Angeles, CA",
    34.1385,
    -118.2857,
  ],
  pan: [
    "Pan Pacific Park",
    "7600 Beverly Boulevard, Los Angeles, CA",
    34.0757,
    -118.3557,
  ],
  tongva: [
    "Tongva Park",
    "1615 Ocean Avenue, Santa Monica, CA",
    34.0101,
    -118.4935,
  ],
  expo: [
    "Exposition Park",
    "700 Exposition Park Drive, Los Angeles, CA",
    34.0159,
    -118.2863,
  ],
} as const;
const catalog = [
  [
    "Echo Park Lakeside Cleanup",
    "volunteering",
    "echo",
    "Join a friendly crew for a morning of litter collection along the lake paths. We will sort recyclables, share supplies, and leave the shoreline a little brighter.",
    "Lake & Leaf Collective",
    24,
    120,
  ],
  [
    "Food Pantry Packing Morning",
    "volunteering",
    "grand",
    "Help a fictional neighborhood pantry prepare shelf-stable grocery bags at an outdoor collection station. Sort donations and pack thoughtful essentials for neighbors.",
    "Neighbor Table LA",
    18,
    150,
  ],
  [
    "Shelter Care Supply Drive",
    "volunteering",
    "pan",
    "Sort blankets and assemble enrichment toys for a fictional animal-rescue team. A relaxed outdoor volunteer session for people who care about animals.",
    "Kind Paws Circle",
    16,
    90,
  ],
  [
    "Native Garden Care Day",
    "volunteering",
    "historic",
    "Practice gentle weeding, mulching, and water-wise planting techniques alongside fellow neighborhood volunteers. No gardening experience needed.",
    "Green Block Neighbors",
    20,
    120,
  ],
  [
    "Griffith Trails Stewardship Morning",
    "volunteering",
    "griffith",
    "Walk a short accessible route, collect small litter, and learn how thoughtful trail habits protect our shared green spaces.",
    "Trail Together LA",
    22,
    120,
  ],
  [
    "School Supply Sorting Circle",
    "volunteering",
    "expo",
    "Prepare notebooks, pencils, and creative activity packs for a fictional youth program. Meet other volunteers while making useful supplies easy to share.",
    "Bright Start Neighbors",
    20,
    120,
  ],
  [
    "Coastal Neighborhood Cleanup",
    "volunteering",
    "tongva",
    "Gather at the park for a neighborhood litter-picking walk. Work in small teams and finish with a shared reflection on keeping public spaces welcoming.",
    "Coast Care Friends",
    28,
    120,
  ],
  [
    "Community Care Kit Assembly",
    "volunteering",
    "grand",
    "Assemble practical care kits with a fictional mutual-aid group. Help check contents, organize supplies, and write encouraging notes.",
    "Neighbor Table LA",
    16,
    90,
  ],
  [
    "LA Neighbors Autumn Festival",
    "community_event",
    "historic",
    "An imagined afternoon of acoustic music, lawn games, and conversations with neighbors. Bring a picnic blanket and enjoy an easygoing community gathering.",
    "Common Ground Gatherings",
    120,
    180,
  ],
  [
    "Neighborhood Growers Market",
    "community_event",
    "pan",
    "Explore an imagined collection of seasonal produce tables, seed swaps, and cooking ideas. A welcoming place to meet people who grow and share good food.",
    "Westside Harvest Circle",
    80,
    180,
  ],
  [
    "Creative Journaling in the Park",
    "community_event",
    "echo",
    "Take a little time to slow down, sketch what you notice, and share stories with neighbors. This beginner-friendly workshop celebrates curiosity over technique.",
    "Open Notebook LA",
    24,
    90,
  ],
  [
    "Morning Stretch & Stroll",
    "community_event",
    "tongva",
    "Enjoy a gentle group stretch followed by an unhurried park walk. Choose your own pace and spend a fresh-air morning meeting neighbors.",
    "Move Together Collective",
    30,
    60,
  ],
  [
    "Water-Wise Gardening Workshop",
    "community_event",
    "griffith",
    "Discover simple ways to care for native plants and use less water. Share ideas for small patios, balconies, and neighborhood gardens.",
    "Green Block Neighbors",
    28,
    90,
  ],
  [
    "Community Picnic & Board Games",
    "community_event",
    "expo",
    "Bring your favorite quick-to-learn game or join an open table. A relaxed afternoon of conversation, picnicking, and friendly play for local neighbors.",
    "Common Ground Gatherings",
    48,
    120,
  ],
  ["Neighborhood Career Coffee", "networking", "grand", "Meet neighbors from different industries, exchange career stories, and practice a short introduction in small groups.", "LA Career Circle", 24, 60],
  ["Freelancer Connections Walk", "networking", "echo", "Pair up for a relaxed lakeside walk to exchange project ideas and discuss working independently.", "Independent Together LA", 24, 90],
  ["Community Project Collaborators Meetup", "networking", "historic", "Share a small project idea and meet potential collaborators interested in practical neighborhood improvements.", "Local Makers Network", 24, 60],
  ["Beginner Nature Photography Workshop", "education", "griffith", "Learn framing and natural-light basics using a phone or camera, then practice along the park paths.", "Curious Neighbors Studio", 24, 90],
  ["Balcony Gardening Skills Circle", "education", "pan", "Explore container soil, seasonal planting, and simple watering routines with a beginner-friendly outdoor demonstration.", "Green Learning Circle", 24, 60],
  ["Everyday Spanish Conversation Workshop", "education", "grand", "Practice greetings and everyday conversation in friendly pairs with prompts for new learners.", "Open Learning LA", 24, 90],
  ["Friendly Park Soccer Skills", "sports", "expo", "Practice passing and ball control before a relaxed small-team game. Beginners are welcome; bring water and comfortable shoes.", "Play Together LA", 24, 60],
  ["Coastal Walking Club", "sports", "tongva", "Join a social brisk walk starting at the park, with pace groups and regular regrouping stops.", "Westside Walkers", 24, 90],
  ["Beginner Frisbee in the Park", "sports", "historic", "Learn simple throwing techniques and join casual team games on open park space. No competitive experience required.", "Open Field Friends", 24, 60],
  ["Neighborhood Sketchbook Afternoon", "arts", "echo", "Bring pencils and paper for an informal drawing circle inspired by the lake and surrounding trees.", "Sketch Together LA", 24, 90],
  ["Community Poetry Sharing Circle", "arts", "grand", "Listen to short poems or share your own writing in a supportive outdoor gathering. Participation is optional.", "Neighborhood Words", 24, 60],
  ["Rhythm and Movement Gathering", "arts", "pan", "Explore simple clapping rhythms and creative movement with neighbors in a welcoming all-experience session.", "Park Arts Collective", 24, 90],
  ["Gentle Morning Mobility", "wellness", "tongva", "Try gentle standing stretches and mobility exercises at your own pace. Bring water and adapt every movement to your comfort.", "Wellness Neighbors LA", 24, 60],
  ["Mindful Nature Walk", "wellness", "griffith", "Take a slow guided walk with quiet pauses for noticing sounds, textures, and the natural surroundings.", "Pause Together", 24, 90],
  ["Community Breathing and Relaxation", "wellness", "expo", "Explore comfortable breathing and relaxation exercises in a peaceful outdoor circle. Bring a mat or chair if you wish.", "Everyday Calm Circle", 24, 60],
] as const;
export function createDemoState(at = new Date()): DemoState {
  const anchor = new Date(at).toISOString();
  const tomorrow = Date.UTC(
    at.getUTCFullYear(),
    at.getUTCMonth(),
    at.getUTCDate() + 1,
    18,
  );
  function make(index: number, start: number, historical = false): Event {
    const item = catalog[index];
    const venue = venues[item[2]];
    return eventFromRow({
      id: `demo-${historical ? "history" : "event"}-${index + 1}`,
      organizer_id: demoOrganizer,
      organizer_name: item[4],
      title: item[0],
      category: item[1],
      description: item[3],
      starts_at: new Date(start).toISOString(),
      ends_at: new Date(start + item[6] * 60000).toISOString(),
      timezone: "America/Los_Angeles",
      location_name: venue[0],
      address: venue[1],
      latitude: venue[2],
      longitude: venue[3],
      capacity: item[5],
      status: "approved",
    });
  }
  const events = catalog.map((_, i) =>
    make(i, tomorrow + (i < 2 ? 0 : (i - 1) % 14) * 86400000 + (i % 3) * 3600000),
  );
  const history = [0, 1, 8].map((i, n) =>
    make(i, tomorrow - (5 - n) * 86400000, true),
  );
  const state: DemoState = {
    version: 1,
    anchor,
    now: anchor,
    perspective: "participant",
    participantId: demoPeople[0].id,
    events: [...events, ...history],
    registrations: [],
    attendance: [],
    transactions: [],
    saved: [],
  };
  // Each seeded ranking is derived from a registered, verified historical participation.
  const histories = [[0], [0, 1, 2], [0, 1], [0, 2], [0, 2], [1], [2], [], []];
  histories.forEach((indices, person) =>
    indices.forEach((h) => {
      const e = history[h];
      const userId = demoPeople[person].id;
      const id = `demo-attendance-${e.id}-${userId}`;
      state.registrations.push({ eventId: e.id, userId, status: "registered" });
      state.attendance.push({
        id,
        eventId: e.id,
        userId,
        verifiedBy: demoOrganizer,
        minutes: e.type === "volunteer" ? 90 : 0,
        verifiedAt: e.endsAt,
      });
      state.transactions.push({
        attendanceId: id,
        userId,
        points: e.points,
        createdAt: e.endsAt,
      });
    }),
  );
  [1, 2, 3, 4, 5].forEach((n) =>
    state.registrations.push({
      eventId: events[0].id,
      userId: demoPeople[n].id,
      status: "registered",
    }),
  );
  return state;
}
export type DemoAction =
  | { type: "perspective"; perspective: DemoState["perspective"] }
  | { type: "participant"; userId: string }
  | { type: "register" | "cancel" | "save"; eventId: string }
  | { type: "advance"; eventId: string }
  | { type: "verify"; eventId: string; userId: string; minutes: number };
export function demoSpots(state: DemoState, eventId: string) {
  const event = state.events.find((e) => e.id === eventId);
  return event
    ? event.capacity -
        state.registrations.filter(
          (r) => r.eventId === eventId && r.status === "registered",
        ).length
    : 0;
}
export function demoStats(state: DemoState, userId: string) {
  const attended = state.attendance.filter((a) => a.userId === userId);
  return {
    points: state.transactions
      .filter((t) => t.userId === userId)
      .reduce((n, t) => n + t.points, 0),
    events: attended.length,
    hours: Math.round(attended.reduce((n, a) => n + a.minutes, 0) / 6) / 10,
  };
}
export function demoLeaders(state: DemoState) {
  return demoPeople
    .map((p) => ({ ...p, ...demoStats(state, p.id) }))
    .filter((p) => p.events > 0)
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}
export function demoReduce(state: DemoState, action: DemoAction): DemoState {
  if (
    !action ||
    ![
      "perspective",
      "participant",
      "register",
      "cancel",
      "save",
      "advance",
      "verify",
    ].includes(action.type)
  )
    throw Error("Unknown demo action.");
  if (
    action.type === "perspective" &&
    !["participant", "organizer"].includes(action.perspective)
  )
    throw Error("Choose a demo perspective.");
  if (action.type === "perspective")
    return { ...state, perspective: action.perspective };
  if (action.type === "participant") {
    if (
      !demoPeople.some((p) => p.id === action.userId && p.id !== demoOrganizer)
    )
      throw Error("Choose a fictional participant.");
    return { ...state, participantId: action.userId };
  }
  const event = state.events.find((e) => e.id === action.eventId);
  if (!event || !event.id.startsWith("demo-"))
    throw Error("Demo event not found.");
  const now = Date.parse(state.now);
  if (action.type === "advance") {
    if (state.perspective !== "organizer")
      throw Error("Switch to the demo organizer first.");
    return {
      ...state,
      now: new Date(
        Math.max(now, Date.parse(event.endsAt) + 60000),
      ).toISOString(),
    };
  }
  if (action.type === "verify") {
    if (
      state.perspective !== "organizer" ||
      event.organizerId !== demoOrganizer ||
      action.userId === demoOrganizer
    )
      throw Error("Only the demo organizer can verify other participants.");
    if (event.status !== "approved" || Date.parse(event.endsAt) > now)
      throw Error("Advance demo time until after this approved event ends.");
    if (
      !state.registrations.some(
        (r) =>
          r.eventId === event.id &&
          r.userId === action.userId &&
          r.status === "registered",
      )
    )
      throw Error("Only registered participants can be verified.");
    if (
      state.attendance.some(
        (a) => a.eventId === event.id && a.userId === action.userId,
      )
    )
      return state;
    const minutes = event.type === "volunteer" ? action.minutes : 0;
    if (
      !Number.isInteger(minutes) ||
      minutes < 0 ||
      minutes >
        Math.floor(
          (Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60000,
        )
    )
      throw Error("Minutes must fit within the event duration.");
    const id = `demo-attendance-${event.id}-${action.userId}`;
    return {
      ...state,
      attendance: [
        ...state.attendance,
        {
          id,
          eventId: event.id,
          userId: action.userId,
          verifiedBy: demoOrganizer,
          minutes,
          verifiedAt: state.now,
        },
      ],
      transactions: [
        ...state.transactions,
        {
          attendanceId: id,
          userId: action.userId,
          points: event.points,
          createdAt: state.now,
        },
      ],
    };
  }
  if (state.perspective !== "participant")
    throw Error("Switch to the demo participant first.");
  const userId = state.participantId;
  if (action.type === "save") {
    if (event.status !== "approved" || Date.parse(event.endsAt) <= now)
      throw Error("This event has ended.");
    const exists = state.saved.some(
      (s) => s.userId === userId && s.eventId === event.id,
    );
    return {
      ...state,
      saved: exists
        ? state.saved.filter(
            (s) => s.userId !== userId || s.eventId !== event.id,
          )
        : [...state.saved, { eventId: event.id, userId }],
    };
  }
  if (event.status !== "approved" || Date.parse(event.startsAt) <= now)
    throw Error("Registration is closed.");
  const existing = state.registrations.find(
    (r) => r.eventId === event.id && r.userId === userId,
  );
  if (action.type === "register" && existing?.status === "registered")
    return state;
  if (action.type === "register" && demoSpots(state, event.id) <= 0)
    throw Error("This event is full.");
  const status = action.type === "register" ? "registered" : "cancelled";
  return {
    ...state,
    registrations: [
      ...state.registrations.filter(
        (r) => r.eventId !== event.id || r.userId !== userId,
      ),
      { eventId: event.id, userId, status },
    ],
  };
}
export const demoStorageKey = "communityhub-demo-v1";
export function restoreDemo(raw: string | null, now = new Date()): DemoState {
  if (!raw) return createDemoState(now);
  try {
    const saved = JSON.parse(raw);
    // Rebuild from the deterministic fixture and replay actions; never trust serialized records.
    if (
      saved.version !== 1 ||
      new Date(saved.anchor).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) !== now.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) ||
      !Number.isFinite(Date.parse(saved.anchor)) ||
      !Array.isArray(saved.actions) ||
      saved.actions.length > 1000
    )
      throw Error("Invalid demo session");
    return saved.actions.reduce(
      (s: DemoState, a: DemoAction) => demoReduce(s, a),
      createDemoState(new Date(saved.anchor)),
    );
  } catch {
    return createDemoState(now);
  }
}
