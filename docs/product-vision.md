# Product vision

Questera lets people create, host, discover and play real-world adventures without writing code. Launch in Bengaluru with treasure hunts, then expand to other cities and formats such as mysteries, escape-room puzzles and historical exploration.

Discovery should feel like a premium experience marketplace. Studio should let creators configure challenges through an approachable editor. Gameplay should be mobile-first and should support narrative, answers and evidence across different formats.

Map adventures turn locations into scenes. A hunt opens with one destination, an arrival note and a clue the player can read before walking there. A stop can pair a story beat with a riddle, a photo or a GPS check. Verifying the required challenges at that stop reveals the next destination to everyone on the team. Challenge lists remain available for experiences that work best as a sequence of cards or an open set of tasks.

Build the responsive web application first. Native Android will use the same backend when the responsive platform is functional.

Players can install the web app to their home screen and open My Hunts directly. Account provides installation guidance and a browser install button when supported. Phase 9’s first increment provides a reconnect page when a full navigation fails. Hunt content, evidence submissions, GPS verification and live decisions require connectivity. Only server-confirmed progress is saved; the app does not queue offline submissions or keep private hunt pages for offline use.

A single account can switch between two workspaces from the account menu. Player contains Explore and My Hunts. Gamemaster contains Overview, Studio and Sessions. Each workspace keeps its own destinations within reach on desktop and mobile. The account menu also provides account settings. Studio lets Gamemasters save drafts, configure ordered challenges, preview the player view and publish versions. Experience cards surface edit, schedule and share actions when available. Players can register for solo or team hunts, with completion-only or fastest-finish rules.

Phase 3 starts with an owner-only API playtest of published challenges and sequential progression. Player-facing scheduled play follows in Phase 4, and private photo evidence and live review follow in Phase 5. At kickoff, Gamemasters can see the roster and track progress, review incoming submissions and send decisions that reach players live.

Phase 4 gives hosts scheduled solo sessions with seat limits and private invitations. Players register in Explore, open their sessions in My Hunts, and resume challenges or view completion in Play.

Gamemasters use Sessions to prepare keys and reference photos before kickoff, review private evidence and send feedback during play, and finish outstanding reviews after play ends. The first planned field session uses a six-challenge mystery in Cubbon Park.

Phase 6 lets Gamemasters add GPS checkpoints alongside story cards, puzzles and photo challenges. Players follow the clue and request a one-time location check when they reach the area. Questera saves the verification result and keeps the checkpoint coordinates private.

Phase 7 lets registered players create teams in My Hunts, invite other Questera players, and share a team code. Players can accept or decline an invitation in My Hunts. Teammates progress together and see the Gamemaster's decisions in Play. Hosts see provisional and final standings for ranked hunts in the session’s Results view. Registered players see final standings after the review period. Administrators can remove a session from Explore or cancel it from Sessions.

Questera's initial infrastructure uses an always-on API on existing hardware and independently replaceable managed services. The same gameplay accounts, private media and session data can follow the application across hosting providers. See [infrastructure](infrastructure.md).

Phase 8 gives Gamemasters optional challenges, open exploration, dependency unlocking and branching storylines alongside hints and retry policies. Players can reveal hints in order, choose a permanent route for their team and move among available challenges. Composite challenges combine verified photo, GPS, answer or story evidence with ALL, ANY or N-of-M conditions. Composite verification runs automatically with the last required evidence approval, including during the review period. Optional challenges add points without becoming required for completion; players can finish with optional work outstanding once no review is pending. A completed hunt closes further submissions. Hints carry no score or time penalty, and attempt limits remain shared by the team. Inventory and new audio/video inputs need a concrete authored experience before implementation; existing private photo evidence covers this milestone's multimedia requirement.

The interface shares one design system across both workspaces. Illustrated hunt covers and cobalt actions make Player's discovery and play surfaces expressive. Violet accents identify Gamemaster's authoring and session tools. A persistent workspace switch makes both roles discoverable. Public hunt search and format filters apply to the loaded page, My Hunts prioritizes playable hunts, and Play keeps secondary challenge navigation expandable. [Design system](design-system.md)

Operational readiness includes privacy-preserving logs, application error reporting and sampled performance tracing. Telemetry must protect private gameplay data and remain replaceable; see [observability](observability.md).
