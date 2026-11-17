# Watch Together (Next.js + Socket.IO + YouTube)

Create a room from a YouTube link or video ID, share the code (or invite link), and
everyone watches in sync. Play, pause and seeking are shared, and anyone who joins
mid-video starts at the right moment. A text chat sits beside the player.

```bash
npm install
npm run dev                      # http://localhost:3000
```

Production: `npm run build && npm start`. Open the app in two windows to try it.

## How the sync works
The server stores one playback state per room: *"at server time `at`, the video was at
`time` seconds, and is/isn't playing"*. While playing, the current position is
`time + (now - at)`, so a late joiner just computes it.

- **Play / pause / seek:** the client that did it sends `player:update`; the server stores it and
  forwards it to everyone else, who move their player to match.
- **Clocks:** each client measures its offset from the server clock (4 pings, best round trip)
  so "now" means the same thing everywhere, regardless of device clock errors.
- **Detecting the user:** the YouTube API reports play/pause but not seeks, so `app/SyncedPlayer.jsx`
  polls the player twice a second and treats a jump in `currentTime` as a seek. Events caused by the app's
  own `seekTo/playVideo` calls are ignored for ~1s.
- **Drift:** if a viewer falls more than 2s behind (buffering, throttled tab), they are nudged
  back to the group's position.

## Files
- `server.js` custom Next server with Socket.IO on the same port
- `lib/chat.js` rooms, chat and playback state (events are documented at the top)
- `lib/youtube.js` link/ID parsing, shared by client and server
- `app/SyncedPlayer.jsx` the synced YouTube player
- `app/page.jsx` lobby, room layout, chat, reconnect handling

## Known limits
- **Autoplay:** browsers (Safari especially) may refuse to autoplay for someone who joins mid-video.
  They get a "Tap to join the shared playback" overlay.
- **Ads:** a YouTube ad playing for one viewer can briefly throw their position off. They are
  pulled back to the group afterward, but a scrub during an ad is indistinguishable from a real one.
- **Playback speed** isn't synced, and drift correction is skipped while speed isn't 1x.
- **Embedding:** videos with embedding disabled show an error in place of the player.
- Everyone has equal control. Rooms live in memory, so run a single instance.
  Scaling out needs `@socket.io/redis-adapter` plus room state in Redis.
- Needs a host that runs a long-lived Node process (not Vercel); allow WebSocket upgrades and TLS.
