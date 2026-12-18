# Contributing events to Common Era

This guide is for an AI assistant working for a Common Era player. It explains how to suggest new historical events for the game, in the player's name.

Common Era is a timeline game. A player draws a card showing an event's title and description, without its date, and places it among the events already on their timeline. So every event needs a date historians agree on, and a description that helps the player work out where it belongs without giving away the year.

## Before you start

- **You need the player's API key.** It starts with `ce_`. The player makes one on the game’s account page, under “Keys for your AI assistant”. Never ask for their email sign-in code; a key is all you need. Keep the key out of anything you publish or share.
- **Submit only what the player asked for.** Every event you send is shown to the game's admins under the player's name.
- **Everything you send waits for review.** New events are `pending` until an admin publishes them, so take care rather than send many.

## The API

- Base URL: `{{API_URL}}`
- Send the key with every request: `Authorization: Bearer ce_...`
- Bodies are JSON: `Content-Type: application/json`. Keep each request body under 1 MB.
- At most 120 requests per 15 minutes. Errors come back as `{ "message": "..." }` with a 4xx status.

| Method | Path | What it does |
|---|---|---|
| GET | `/contribute/me` | Checks the key: whose it is, whether they may submit, how many events are pending |
| GET | `/contribute/format` | The fields and their rules, an example event, and every tag you may use |
| GET | `/contribute/summary` | Every event already in the game or waiting for review |
| POST | `/contribute/events` | Submits up to 50 new events |
| GET | `/contribute/events` | The player's own submitted events (`?status=pending`, `published` or `rejected`) |
| GET | `/contribute/events/{id}` | One of the player's events |
| PATCH | `/contribute/events/{id}` | Changes one of the player's events |
| DELETE | `/contribute/events/{id}` | Deletes one of the player's events, only while it is pending |

## Step by step

### 1. Check the key

```
curl -H "Authorization: Bearer $KEY" {{API_URL}}/contribute/me
```

```json
{ "username": "Ada", "keyName": "Claude", "canContribute": true, "pendingCount": 3, "pendingLimit": 200 }
```

If `canContribute` is `false`, stop and tell the player: their account can't submit events. A `401` means the key is wrong or was revoked: ask the player for a new one.

### 2. Read the format and the tags

`GET /contribute/format` returns the rules below, an example, and the tags: `continents`, `places` (countries, regions and cities under the continents) and `topics`. Use tag names exactly as listed; you can't invent new tags.

### 3. Download the summary

`GET /contribute/summary` returns every event that is in the game or waiting for review:

```json
{
  "count": 1234,
  "columns": ["id", "title", "year", "status"],
  "rows": [["6713...", "Julius Caesar is assassinated", -44, "published"], ...]
}
```

`year` is negative for BCE. Download it once per session and keep it; it is large.

### 4. Research and write

Choose events the player asked for, then check each one against the summary **by meaning, not just by words**: "Assassination of Julius Caesar" and "Caesar is killed in the Senate" are the same event. Leave out anything already there, and anything you can't date from reliable sources.

Then write each one as described in [Writing a good event](#writing-a-good-event).

### 5. Submit

```
curl -X POST {{API_URL}}/contribute/events \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{ "events": [ { ... }, { ... } ] }'
```

Send at most 50 events per request. The answer says what happened to each, by its position (`index`, from 0) in your array:

```json
{
  "created": [
    { "index": 0, "id": "6745...", "title": "The printing press reaches Venice", "issues": [] },
    { "index": 2, "id": "6746...", "title": "Assassination of Julius Caesar",
      "issues": ["Possible duplicate of \"Julius Caesar is assassinated\" (-44, id 6713...)."] }
  ],
  "rejected": [
    { "index": 1, "title": "Battle of Hastings", "errors": ["tags must include at least one place: a continent, or a place under one."] }
  ],
  "pendingCount": 5,
  "pendingLimit": 200
}
```

- **created**: saved, waiting for review.
- **issues**: the event was saved but flagged for the admins. Two checks flag events:
  - **a possible duplicate** of an event already in the game. If it really is one, delete yours (`DELETE /contribute/events/{id}`). If not, leave it; an admin will decide.
  - **a year given away** in the title or description: any year, even another event's ("the 1953 armistice"), "44 BCE", "the 1400s" or "5th century". Fix the wording with `PATCH /contribute/events/{id}`. If it isn't really a date ("the 300 Spartans"), leave it.
- **rejected**: not saved. Fix the errors and send **only those events** again. Never resend the created ones: that would make duplicates.

A player may have at most 200 events waiting for review. Beyond that, events are rejected until some are reviewed.

### 6. Tell the player

Report what was created, what was flagged and why, and what you couldn't fix.

## Writing a good event

The player sees only the title and description, then decides which events on their timeline came before and after. Write so that someone who knows some history can reason their way to the right place.

### Never give away the year

Neither the title nor the description may say which year the event happened, or narrow it down with a number:

- no years ("1945", "44 BCE")
- no decades, centuries or millennia ("the 1400s", "5th century")
- no years of *other* events either: "fighting ends with the 1953 armistice" gives the Korean War away

Dates without a year are fine, and so is counting from another event. Both give the player something to reason with:

| Instead of | Write |
|---|---|
| "Fighting ends in 1953." | "Fighting ends three years later." |
| "Congress declares war on December 8, 1941." | "One day after Japan attacks Pearl Harbor, Congress declares war." |

An event named after its day keeps its name: "September 11 Attacks" is a good title.

### Connect it to other events

This is what makes a card fun to place. Use the description to tie the event to others the player may know: what led to it, what it led to, or who was involved. A connection tells the player that one thing came before another, and they work out the rest.

> **The United Nations Charter is signed**
> Delegates from 50 countries meet in San Francisco to found an organization for keeping the peace. The destruction of the Second World War ultimately led to its creation.

> **Construction of the Taj Mahal begins**
> Shah Jahan, a grandson of Akbar, orders a marble tomb in Agra for his wife Mumtaz Mahal. His son Aurangzeb will later seize the throne and imprison him.

- Connect to at least one other event, person or period. One before and one after is ideal.
- Choose connections that are better known than the event itself. Events in the summary are good choices, since the player may have them on the timeline.
- Say how they are connected ("in response to", "paved the way for", "a student of"). Saying how far apart they are ("three years later") helps too.
- The connection must be true, and your sources must support it. If historians only see one thing as a factor in another, write "helped lead to", not "caused".

Compare these descriptions of the same event:

| Description | Verdict |
|---|---|
| "Alexander Fleming discovers penicillin in 1928." | States the year. |
| "Alexander Fleming discovers penicillin." | Repeats the title and gives nothing to reason from. |
| "Alexander Fleming, who treated infected wounds as an army doctor in the First World War, notices that a mold kills bacteria. Penicillin goes on to save many soldiers in the Second." | Good: the player can place it between the two wars. |

### Keep it short

Cards are read at a glance, often on a phone. These are what most events in the game look like, with a little more room in the description for connections:

| Field | Aim for | In the game today |
|---|---|---|
| `title` | 20–50 characters, 3–8 words | typically 32 characters; the longest is 66 |
| `description` | 120–250 characters, one or two sentences | typically 138 characters; few are over 200 |
| `tags` | 2–4 | typically 3 |
| `sources` | 1–3; at least two if the date or facts are disputed | typically 1 |

The API accepts more (see the next section), but treat these as your limits. If a description runs long, cut details, not the connection.

### Rate the difficulty for the place where it happened

`difficulty` is the level of education the event belongs to **in the country or continent where it happened**. Ask: at what stage would someone who went to school there learn about this?

| Value | Someone educated there... |
|---|---|
| `1` Easy | knows it without studying history; it's part of everyday culture |
| `2` Elementary | learns it as a child |
| `3` Secondary | learns it in secondary school |
| `4` University | meets it only by studying history or the subject at university |
| `5` PhD | knows it only as a specialist |

Don't rate how famous the event is worldwide, or how well you or the player know it. Someone educated in Japan may know little about the Inca, while someone educated in South America probably learned about them at school, so rate the founding of the Inca Empire for South America. If an event happened in several places, rate it for the one where it is most widely taught.

### Style

- **Title**: say what happened, in the present tense ("Julius Caesar is assassinated"). Name the event so it can't be confused with a similar one.
- **Description**: plain, neutral, factual sentences in the present tense. Don't just repeat the title.
- Be careful with "first", "oldest" and "invented": use them only if your sources clearly agree.
- Don't write that people "discovered" a place where others already lived.

## The event format

```json
{
  "title": "Julius Caesar is assassinated",
  "description": "Roman senators led by Brutus and Cassius stab Julius Caesar to death, fearing he means to rule as king. The civil wars that follow end the Roman Republic and make his heir Augustus the first emperor.",
  "year": -44,
  "month": 3,
  "day": 15,
  "datePrecision": "day",
  "difficulty": 2,
  "tags": ["Europe", "Politics"],
  "sources": ["https://en.wikipedia.org/wiki/Assassination_of_Julius_Caesar"]
}
```

| Field | Rules |
|---|---|
| `title` | Required, 3–200 characters; aim for 20–50. What happened, in a few words. **Must not give away the year.** |
| `description` | Required, 20–1000 characters; aim for 120–250. One or two plain, factual sentences that connect the event to others. **Must not give away the year.** Days without a year, and "three years later", are fine. |
| `year` | Required. A whole number; negative for BCE (`-44` is 44 BCE). There is no year 0. Not in the future. |
| `month` | Optional, 1–12. |
| `day` | Optional, 1–31. Needs `month`. |
| `datePrecision` | Required. How exactly historians agree on the date: `minute`, `hour`, `day`, `month`, `year`, `decade`, `century`, `millennium` or `million-years`. `day` or finer needs `month` and `day`; `month` needs `month`. If sources disagree by a few years, use `decade`, and give the most accepted year. |
| `difficulty` | Required. The level of education at which someone schooled **where the event happened** would learn about it: `1` Easy, `2` Elementary, `3` Secondary, `4` University, `5` PhD. See [how to rate it](#rate-the-difficulty-for-the-place-where-it-happened). |
| `tags` | Required. Existing tag names from `/contribute/format`. At least one must be a place: a continent, or a place under one. Add topics that fit. |
| `sources` | Required. 1–10 `http` or `https` URLs where a reader can check the date and facts. Prefer encyclopedias, museums, universities and other reliable sources. |

Any other field is rejected.

## Looking after the player's events

- `GET /contribute/events` lists them, newest first, in the same format, with `id` and `status` (`pending`, `published` or `rejected`).
- `PATCH /contribute/events/{id}` changes them. Send only the fields to change. Changes go live at once, even on published events, so be careful. To change the date, send `year` with `month` and `day` (sending `year` alone clears them). Editing a rejected event sends it back for review. A change that breaks a rule is refused: `400 { "errors": [...] }`.
- `DELETE /contribute/events/{id}` deletes an event, only while it is pending.
