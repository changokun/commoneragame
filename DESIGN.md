---
name: Common Era
description: A card game about putting history in order.
colors:
  ink: "#030213"
  paper: "#ffffff"
  text: "oklch(0.145 0 0)"
  quiet-text: "#636373"
  felt-grey: "#ececf0"
  hover-grey: "#e9ebef"
  soft-lavender-grey: "oklch(0.95 0.0058 264.53)"
  field-grey: "#f3f3f5"
  hairline: "rgba(0, 0, 0, 0.1)"
  focus-ring: "oklch(0.708 0 0)"
  stop-red: "#d4183d"
  guide-blue: "#00BFFF"
  guide-ink: "#030213"
  gold-glow: "oklch(0.82 0.18 85)"
  gold-deep: "oklch(0.72 0.18 60)"
  miss-red: "oklch(0.55 0.22 25)"
  miss-red-deep: "oklch(0.45 0.22 25)"
  year-chip: "#f4f4f5"
  year-chip-text: "#525252"
  miss-text: "#b91c1c"
typography:
  wordmark:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
  end-title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.75rem"
    fontWeight: 700
    letterSpacing: "-0.025em"
  h1:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.5
  h2:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 500
    lineHeight: 1.5
  card-title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  card-body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
  fine-print:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  balloon: "12px"
  pill: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "4": "16px"
  "6": "24px"
  "8": "32px"
components:
  event-card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.text}"
    rounded: "{rounded.xl}"
    padding: "16px"
  year-chip:
    backgroundColor: "{colors.year-chip}"
    textColor: "{colors.year-chip-text}"
    rounded: "{rounded.md}"
    padding: "0 8px"
  year-chip-miss:
    backgroundColor: "{colors.year-chip}"
    textColor: "{colors.miss-text}"
    rounded: "{rounded.md}"
    padding: "0 8px"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "8px 16px"
  button-outline-hover:
    backgroundColor: "{colors.hover-grey}"
  button-destructive:
    backgroundColor: "{colors.stop-red}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    height: "36px"
  draw-button:
    backgroundColor: "{colors.guide-blue}"
    textColor: "{colors.guide-ink}"
    rounded: "{rounded.md}"
  intro-balloon:
    backgroundColor: "{colors.guide-blue}"
    textColor: "{colors.guide-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.balloon}"
    padding: "16px 20px"
    width: "600px"
  input:
    backgroundColor: "{colors.field-grey}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    height: "36px"
---

# Design System: Common Era

This file describes how the game looks **today** and the rules for new UI. The live tokens are in `src/styles/theme.css` (shadcn variables, exposed to Tailwind) and `src/styles/index.css` (game-specific classes and animations). Where this file and the code disagree, the code is what ships; fix whichever is wrong.

Sections marked **Direction** describe where new work should go. They are not implemented yet.

## Overview

**Creative North Star: "The Card Table"**

Common Era is a tabletop game played on a screen. The table is plain and quiet: white paper, grey felt, near-black ink, the system font, hairline borders. Nothing on the table competes with the cards. The cards are the only objects that carry weight (real shadows, the biggest radius) and the only things that get to be exciting. Excitement comes in *moments* rather than as a permanent decoration: a gold glow when a card lands in the right place, a red one when it doesn't, a spinning sunburst for a win, rain over an overcast sky for a defeat.

The game teaches itself. For a player's first few cards, a bright sky-blue hand points at what to do next (the draw button, the drawn card, "Where does this event go in the timeline?"), and it fades out as the timeline grows. Blue always means "the game is helping you"; it never means anything else.

History is the content. Event titles and dates are set plainly and legibly; the game doesn't dress them up as parchment or antique type.

**Key Characteristics:**
- A neutral, nearly colourless base (shadcn's default palette), so the three meaningful colours stand out.
- Three meaningful colours, each with one job: **guide blue** (tutorial), **gold** (correct), **red** (wrong).
- Cards are the only elevated objects.
- Motion is reserved for game events, never for decoration of static UI.
- Light and dark themes (a `.dark` class on the root). `DarkModeToggle` exists but isn't placed on any page yet, so players can't reach dark mode.

## Colors

A grey table with three signal colours that only appear when the game has something to say.

### Base (the table)
- **Ink** (`#030213`, `--primary`): primary buttons and the strongest text accents. Inverts to near-white in dark mode.
- **Paper** (`#ffffff`, `--background`, `--card`): page and card surfaces.
- **Text** (`oklch(0.145 0 0)`, `--foreground`): all body text.
- **Quiet Text** (`#636373`, `--muted-foreground`; darkened from `#717182` so it passes 4.5:1 on the grey fills): secondary text, the site wordmark, sources, empty-state labels, collapse chevrons.
- **Felt Grey** (`#ececf0`, `--muted`): loading skeletons, muted fills, `hover:bg-muted/50` on incorrect cards.
- **Hover Grey** (`#e9ebef`, `--accent`): hover on outline and ghost buttons.
- **Field Grey** (`#f3f3f5`, `--input-background`): text inputs.
- **Hairline** (`rgba(0,0,0,0.1)`, `--border`): every border, including the 1px card edge and the draw-panel divider.
- **Stop Red** (`#d4183d`, `--destructive`): destructive buttons (surrender, delete) and the "known bad" warning chips on cards.

The `--chart-*` and `--sidebar-*` tokens come from the shadcn template and are unused by the game.

### Signal colours (the moments)
- **Guide Blue** (`#00BFFF`, `--guide`; text on it is **Guide Ink**, `--guide-foreground`, 9.7:1): the tutorial. The draw button, guide highlights `guide-1`…`guide-5`, the drawn-card frame, the "?" bubble and "→" pointer, the intro speech balloon. Also the hourglass that marks whose turn it is.
- **Gold Glow** (`oklch(0.82 0.18 85)`) and **Gold Deep** (`oklch(0.72 0.18 60)`): a correct placement (`card-glow`) and the victory screen (sunburst, radial wash, amber title).
- **Miss Red** (`oklch(0.55 0.22 25)`) and **Miss Red Deep** (`oklch(0.45 0.22 25)`): an incorrect placement (`card-glow-incorrect`), strike marks, the defeat screen.

### Named Rules
**The One Job Rule.** Each signal colour means exactly one thing. Blue is help, gold is right, red is wrong (or destructive). Don't use them for branding, links or decoration.

**The Quiet Table Rule.** Everything that isn't a card or a game moment stays in the neutral base tokens.

### Direction
- Done: `--guide`, `--guide-foreground`, `--year-chip`, `--year-chip-foreground` and `--miss-text` exist in `theme.css` (with dark values) and replace `#00BFFF` and the year chip's raw colours. Still to do: `--correct`/`--miss` tokens for the glow keyframes, `bg-sky-500/50` on the placement gaps (a second, different blue), and the feedback icons' `text-red-500`, `text-amber-500`, `text-blue-500`.
- Dark mode's glow keyframes still use light backgrounds, so a glowing card is hard to read in dark mode.

## Typography

**All text:** the system sans-serif stack (Tailwind's default; `src/styles/fonts.css` is empty). Plain and legible, so event titles read like facts, not decoration.

The root size is 16px. Headings are set medium weight (500) with a relaxed 1.5 line height in `theme.css`'s base layer, so Tailwind size classes override them.

### Hierarchy
- **Wordmark** (700, 1.875rem, Quiet Text): "Common Era" in the header. The only bold heading on ordinary pages.
- **End title** (700, 3.75rem, -0.025em tracking): "Victory" / "Defeated" on the game-end screen, in amber-700 or red-800. The sentence under it in a competitive game is about what people built ("You completed your timeline, with 10 events in the right order!"), or about careful play when the others ran out of hearts, never about who was left (`raceResult`).
- **H1 / H2** (500, 1.5rem / 1.25rem, 1.5): page and section headings.
- **Card title** (600, 1rem): the event title on every card.
- **Body** (400, 1rem, 1.5): page text; the home page lede uses 1.125–1.25rem in Quiet Text.
- **Card body** (400, 0.875rem): event descriptions.
- **Label** (500, 0.875rem): buttons and form labels.
- **Fine print** (400, 0.75rem): sources, tag chips. The game-end kicker ("Common Era" above the title) is 0.875rem semibold uppercase with wide tracking at 60% opacity.

Numbers that are compared (scores, counts) use `tabular-nums`.

## Layout

- **Page shell** (`RootLayout`): a header (24px sides, 16px top and bottom) and a `main` area with 24px / 32px padding. The account link (`AccountLink`: username or "Sign in") is at the right end of the header on every player page, including the play page's compact header. On the play page the shell is exactly one screen high and the timeline scrolls inside it.
- **Play page:** a centred container up to 1200px. From 1024px (`lg`) up: the timeline column (up to 800px) on the left, and a 400px draw panel on the right behind a hairline border. Below 1024px the draw panel becomes a horizontal strip (`horizontal-draw-panel`) with the draw button stuck to the left edge and incorrect cards as two-line chips.
- **Timeline:** a vertical list with 16px gaps and scroll-snapping (`.timeline`, `.snapper`), so a card or gap settles in the centre. While you watch another player place a card, it glides after them at reading speed, about one card a second, and faster only when it's far behind. Scrolling yourself stops it for 5 seconds, and the "Follow their moves" switch above the timeline stops it altogether; under reduced motion it jumps.
- **Text pages:** centred, up to 768px (`max-w-3xl`), with the lede at up to 672px.
- **Spacing:** Tailwind's 4px scale. Cards use 16px padding; lists use 8px or 16px gaps.

## Elevation & Depth

The table is flat; only cards lift off it.

**Shadow Vocabulary**
- **Lifted card** (`shadow-lg`): cards on the timeline and in the incorrect stack.
- **In-hand card** (`shadow-2xl`): the drawn card, which floats above the timeline (`absolute`, `z-30`).
- **Glow** (`0 0 16px 6px` at the peak, gold or red): only during the six-second placement animation.
- **Guide bubble** (`2px 2px 5px 3px #00000043`): the "?" marker.

Everything else (panels, header, inputs, end-screen stats) has no shadow. The end-screen stats panel uses translucency and blur (`bg-background/70 backdrop-blur-sm`) over the sunburst or the rain instead.

**The Only Cards Lift Rule.** If it isn't a card, it doesn't get a shadow. (One exception: the homepage mini-game's result message.)

## Shapes

- One radius scale from `--radius` (10px): sm 6px, md 8px, lg 10px, xl 14px.
- **Cards:** 14px (`rounded-xl`) with a 1px hairline border.
- **Buttons, inputs, year chip:** 8px (`rounded-md`).
- **Chips** (tags, known-bad warnings): fully round.
- **Intro balloon:** 12px with a 15px downward triangle pointer.
- **Drawn card frame:** a 2px Guide Blue border; at the first two guide levels the frame is 6px and 8px-rounded.
- **Strike placeholder:** a dashed border, the only dashed shape in the game, meaning "a slot not yet filled".

## Components

### Event Card (signature)
*The card in your hand.* Built on the shadcn `Card` (`EventCard.tsx`). Every card has the same anatomy: the year chip, the title (card title style), an expandable description with "Sources…", and on expanded cards, small feedback icons in the bottom-right corner (heart, flag, comment; red, amber and blue when used). A chevron in the top-right corner toggles the description; its hitbox is the whole 16px corner padding.

Three variants:
- **Drawn:** floating, `shadow-2xl`, framed in Guide Blue, up to 600px wide. The year chip is blank until the game ends, then shows the year, as every card does (after the strikes, if any). Strikes are Miss Red here too, when the card comes from the missed pile. In a game with several players, an Ink badge on its bottom edge says "Waiting for Bruce", or "Bruce: before 1920?" on several devices.
- **Somebody else's turn** (several devices): gaps aren't buttons. The one the current player looks at gets an Ink border, Soft Lavender Grey, an eye icon and their name, never Guide Blue, which is help for you. Presence is a dot in the text colour: filled = online, hollow = offline.
- **Timeline:** full width, `shadow-lg`, year shown.
- **Incorrect:** full width, the year chip shows the strikes (`X`, `XX`) in Miss Red; clickable to redraw until the game ends, with a light grey hover. The title is a real `<button>` so the card can be redrawn by keyboard; its click bubbles to the card's own handler.

A newly placed card plays `card-glow` (gold) or `card-glow-incorrect` (red): six seconds of pulsing glow, a single shimmer sweep and a recoloured year chip, then it settles.

### Homepage Mini-Game
`MiniGame.tsx` has its own small card, not `EventCard`: the same corners, shadow, year chip and type styles, with no toggle, sources or feedback icons. Before the pick the year's last two digits are question marks ("19??") and the whole card is one button, which rises 4px on hover or focus with an Ink border and the in-hand shadow. The result message floats over the sorted cards for 10 seconds: Gold when right, Ink when wrong, with a heavy shadow. It is the one exception to the Only Cards Lift Rule.

### Year Chip
The date, set as a small grey chip before the title (`.year`, `--year-chip` tokens). Grey at rest, gold with dark text or red with light text during a placement glow. The chip is `aria-hidden`; a screen-reader-only label after it says the year ("559 BCE: "), or "Year hidden" / "2 strikes, year hidden" on cards still in play. BCE years and "N years ago" come from `formatEventDateForDisplay`; never format dates inline.

### Placement Gaps
The full-width, left-aligned buttons between timeline cards where the drawn card can go. With no card drawn they are faint outline buttons (20% opacity, not clickable). With a card drawn they become `secondary` buttons washed in sky blue (`bg-sky-500/50`) and carry the current guide class. A gap the drawn card's earlier misses rule out (`gapStatuses`) is a disabled `outline` button on `bg-muted` with a Ban icon and muted text, kept at full opacity so it stays readable: "Already tried here" for the spot the player tried, "Ruled out by an earlier try" for the others. Its accessible name adds where the gap is, and it carries no guide class.

### Draw Button
Guide Blue fill, full width in the vertical panel and sticky in the horizontal one. During the tutorial it carries the bouncing "→" pointer.

### Tutorial Guide
`guideLevel = max(0, 7 - timeline length)` produces the `guide-0`…`guide-5` classes. Levels 5 and 4 add the bouncing "?" bubble (or "→" in the draw panel) and the "Where does this event go in the timeline?" tooltip on the drawn card; lower levels are a plain blue fill; level 0 shows nothing. The intro speech balloon (`.intro`, up to 600px, centred) opens the first game.

### Health Bar (hearts)
`HealthBar` in the play header (competitive games have `Hearts` in the tabs instead): one heart per life (`settings.strikeLimit`), filled in Miss Red. Lives are lost from the right, and a lost life shows the game's mistake mode:
- **Mistakes are permanent:** a faint skull. The life is gone for good.
- **Mistakes can be fixed:** a faint hollow "ghost" heart. It fills again when the missed card is placed correctly.

Each slot cross-fades between the two pictures (opacity and scale, 500ms; no motion under reduced motion). The bar is one `role="img"` with a sentence for its name ("2 of 3 hearts left. Mistakes are permanent."). Players say "hearts", so all copy (announcements, guide, setup) does too; the setup form's field is "Lives".

The first mistake in each mode (once per player, `CE-mistake-guide-seen-{mode}` in localStorage) opens a Guide Blue balloon anchored to the hearts (in competitive games to your own tab), with a "Got it" button. It doesn't take focus; its text is also announced.

*Superseded:* `StrikePlaceholderCard` (dashed cards with crosses and skulls) is not rendered and can be deleted.

### Emoji between players

Games on several devices. A waiting player has six round 44px buttons in a hairline pill at the bottom of the timeline (`ReactionBar`). Each click floats one emoji (36px) up from a random point on the bottom edge of the current player's timeline: 20% of its height in 2.5s, fading over the last part (`FloatingReactions`). The down arrow runs the same animation in reverse: it fades in at that height and falls to the edge. There's no limit, and they never block a click. Under reduced motion they fade in and out in place. "Mute emoji chatter" is at the right end of the players bar.

### Competitive games: whose timeline is it?

Your own timeline is on white. Anybody else's is on Felt Grey (`bg-muted`), under a white bar with their name and "Back to mine" (`SeatBar`). On your own turn that button is Guide Blue, and with a card in hand it has the bouncing "→" next to it at guide levels 5 and 4, like the draw button (drawing goes back by itself); while you wait it's an outline button. While you wait, the bar is above your own timeline too, and has a "Follow their moves" switch (`ui/Switch`), on at first. While it's on, a sentence replaces the name: "Sam is looking at their own / your / Jo's timeline." It has its own row on a phone. There are no placement gaps on it, except while you watch its owner place a card. The tabs show how many cards everybody's timeline has (without the target) and their hearts (12px, with a skull or ghost heart for each one lost, as in the header), yours first, everybody by name. They're folder tabs on a Felt Grey strip (`TAB_STRIP`): the open one is white with a 2px Ink top edge and no line under it, so it's one shape with the bar and timeline below. For that, a phone has the draw row above the tabs. A Guide Blue hourglass after the name is whose turn it is (in collaborative games too); it turns over every 5 seconds, and stands still under reduced motion. These are only in the tabs, not in the header, and a struck-through name is out. Switching timelines slides the table sideways in the order of the tabs (250ms; it just switches under reduced motion). A centred line under the header says what everybody plays for: small muted text, "Playing until a timeline is 10 events long". It turns Guide Blue in the last round and in the extra rounds after a tie, and says so. The word is always "timeline" or "events", never points or score. Looking around with a card in hand shrinks it to a strip at the bottom edge with "Place it". The tutorial's blue appears on your own timeline only. The draw panel holds everybody's missed cards: the current player's first, then everybody else's together under "…or steal one of these mistakes:", with each owner's name small above their cards. On your turn any of these cards can be clicked, like your own missed ones. On one shared device, a plain full-screen "Pass to Sam" separates the turns, with how the last move went above it; the tabs have everybody's name in turn order, and the winner's name gets the victory screen. Phones have the same two groups in two rows that scroll sideways.

### Game End Screen
Closing it leaves the timeline, and the play header then has "Results", "Play again" (or "Join Sam's new game") and "New game" in place of "Surrender".

Full-screen overlay. Victory: a gold radial wash and a slowly turning sunburst at 35% opacity. Defeat: an overcast sky (grey gradient with a pale glow behind the text, `--sky-*` tokens), clouds drifting over 90s, slanting CSS rain thinned behind the text, and the content "droops" in (sinks, dips slightly past, settles). Under reduced motion the defeat sky is still and the rain is hidden. Then the end title, a description, and a translucent stats panel with rows divided by hairlines. Games for several players add a table with what each player did, in turn order and without a ranking, because they won or lost together. Their Ink button is "Play again with the same players" (or "Join Ada's new game"), and "New game with other players" becomes an outline. A guest also gets a translucent panel with an outline button, "Save this result"; after signing in it says "Saved to your account" instead. In a competitive game the winner gets the victory screen ("You win!"), and everybody else a plain background with "Sam wins": no defeat sky, because losing to a friend isn't failing. The table becomes a ranking, with your own row on Felt Grey. The content scrolls when it's taller than the screen. It is a Radix dialog: focus moves into it, Escape means "View Timeline", and its title and description are read out.

### Buttons, inputs, dialogs and the rest
Use the shadcn primitives in `src/app/components/ui/` (Radix-based). Buttons: `default` (Ink), `outline`, `secondary`, `ghost`, `link`, `destructive`; sizes 32, 36 and 40px high and a 36px square icon button; focus is a 3px ring at 50% of the focus-ring colour; disabled is 50% opacity.

### New Game: presets and Detailed Start
A preset is a starting point for the settings, not a separate path. There is only ever one start button, and its label says what will be played: "Play European History" while the settings match the preset (`changedFromPreset` in `src/app/game/presets.ts`), "Play custom game" once anything differs. When something has changed, a "Reset to European History" link appears beside it. "Hide details" closes the form and drops edits, so no hidden setting can apply to the next game. While there are edits it reads "Discard changes and hide details". Picking another preset replaces all settings.

### Admin pages
The admin event editor uses rsuite date pickers and some MUI components. They stay there; see Don'ts.

## Do's and Don'ts

### Do:
- **Do** build new UI from `src/app/components/ui/` and the theme tokens (`bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`).
- **Do** keep cards as the only elevated objects: `shadow-lg` on the table, `shadow-2xl` in hand.
- **Do** keep Guide Blue for tutorial help, gold for correct, red for wrong or destructive.
- **Do** make every new screen work in both light and dark mode; check the `.dark` values when adding colours.
- **Do** give icon-only buttons an `aria-label`, as the card chevron, feedback icons and New Game help icons do.
- **Do** make anything clickable a real `<button>` or link (or `Badge`/`Button` with `asChild`), never a `div` with `onClick`. Keyboard players can't reach a `div`.
- **Do** make every click target at least 24×24px.
- **Do** tell screen readers about game events. Results go through `announce()` in `PlayPage`, worded by `src/app/game/announcements.ts`.
- **Do** keep the draw panel before the timeline in the DOM (CSS `order` puts it on the right), so Draw is reached first by keyboard.
- **Do** give every new animation a `prefers-reduced-motion: reduce` fallback in `index.css` that keeps the information (a steady ring instead of a pulse).
- **Do** rely on the global `:focus-visible` ring (2px, foreground colour) in `index.css`; don't remove outlines.

### Don't:
- **Don't** add new raw colours (`#00BFFF`, `text-red-500`, inline oklch); add or use a token in `theme.css` instead.
- **Don't** use Guide Blue, gold or red for anything decorative.
- **Don't** add MUI or rsuite to player pages, or to new admin pages. Their use is limited to the admin editor's existing date pickers and components.
- **Don't** put shadows, glows or animation on panels, headers or forms.
- **Don't** put white text on Guide Blue (2.1:1); use `--guide-foreground`.
- **Don't** convey a result by colour or motion alone; pair it with text (visible or announced).
- **Don't** style the game as antique (parchment, serif "olde" type, sepia). The history is the content; the table stays modern and plain.
