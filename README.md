# MPlace Live

An original, Kahoot-inspired party-game interface for classmates, built with React, TypeScript and Vite.

## Current scope

- Responsive home screen, join form, game selection and original SVG game artwork.
- Local **preview** modes for Quiz Show, Closest Wins and The Impostor.
- Game Studio with JSON validation and locally saved game packs.
- A universal **Create with your AI** instruction prompt for external chat assistants (no AI API integrated).
- No emojis, generated artwork, or music.

**Important:** this is a frontend prototype, not a finished multiplayer application. Six-digit PIN entry does not yet connect to a server, and rooms, host control, scoring authority, player reconnection and realtime sessions have not been implemented. The joining UI explicitly reports this instead of pretending to work.

## Development

```bash
npm install
npm run dev
npm run build
```

## Next phase

Implement a secure hosted room service and realtime game state. Validate host permissions and scoring server-side, send secret information only to authorised clients, and add proper multiplayer integration tests. Use environmental configuration for backend credentials; do not commit secrets.

## Attribution

Independent product inspired by the usability of multiplayer quiz platforms. Not affiliated with Kahoot.
