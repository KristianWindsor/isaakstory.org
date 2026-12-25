---
name: outline-chapter
description: Brainstorm directions for a chapter of the IsaakStory.org book, put the decisions that shape it to the user, then write the chapter outline (scenes with their sources, decisions before drafting, a keep-out list) that the write-chapter skill drafts from. Use whenever the user wants to plan, brainstorm, outline or re-outline a chapter in website/story, asks what a chapter should cover or how to structure it, or wants options before a chapter is written, even if they only give the chapter number or title.
---

# Outline a chapter

The book is historical fiction about real ancestors. A chapter grows from a few lines of family record and a research dossier. The outline makes the choices that matter most:
- which moments are shown;
- whose eyes we see them through;
- what the reader is made to feel;
- where invention fills the gaps.

This skill lays out the real options, lets the user make the decisions that shape the chapter, and then writes an outline the `write-chapter` skill can draft from. It doesn't write chapter prose.

## 1. Gather the inputs

Work out the chapter number N. Then read:

1. **`research/CLAUDE.md`**, for the evidence rules.
2. **The research dossier:** `research/chapterNN-*-dossier*.md`; older dossiers sit under `research/*/compiled_notes_/`.
   - The dossier is git-ignored; this skill is your permission to read it.
   - It holds the established facts, the inferences, what is ruled out, what is unresolved, and the details a scene can use.
   - Open the files it cites when you need exact wording, a figure or a sensory detail.
   - **If no dossier exists,** say so and suggest a research session first (the `research` skill). Brainstorming without one produces confident fiction. Go on without it only if the user asks you to.
3. **The family's own words for the period**, in full. For the Gottlieb chapters it is `research/dakota/gottlieb-isaak-1834-1921-autobiography.md`. Separate what the ancestor wrote from what copyists and translators added.
4. **The earlier chapters**, `website/story/chapter01-*.md` through `chapter(N-1)-*.md`. Note:
   - the voice and the viewpoint characters;
   - what each chapter already covered;
   - the threads left open: objects, phrases, people, promises.

   Read the last two or three closely.
5. **The next chapter,** if one exists, skimmed, so this one doesn't pre-empt it.
6. **Earlier attempts:** the published chapter under this number and any older outlines (`website/story/chapterNN-outline*`, git-ignored). They show what has been tried and decided, and the dossier often says what was wrong with them. Treat them as quarries, not constraints.

## 2. Brainstorm directions

Find three or four genuinely different ways to tell the chapter. They should differ in substance, such as viewpoint, time span, structure or where the weight falls, not just in tone. For each direction, give:

- a one-line premise and a working title;
- the viewpoint character, the place-and-date line, and the span of time;
- the opening and closing images, and the tension that carries the reader between them;
- how the sourced events are staged: shown, reported, compressed or skipped;
- the threads it picks up from earlier chapters, and what it sets up for the next;
- what it does best, what it costs, and how much invention it needs, and where.

Keep each direction to a short paragraph or a few bullets. This is a menu, not a draft. Let "What the book values" (below) shape every option. A direction that can't meet those values isn't worth offering.

## 3. Name the decisions

Separately from the directions, list the decisions that would change the chapter most, whichever direction is chosen. Typical ones:

- whose viewpoint, and whether it stays with one character;
- the time span, and what happens off the page;
- what to do where the sources can't settle something, such as an unnamed institution, a disputed date, or a detail one source contradicts. The options are to keep it vague, take the best-supported reading, or let the character's own uncertainty carry it;
- how closely to follow the ancestor's account, especially lines he wrote;
- which invented people, scenes or dialogue are acceptable, and where the line is;
- the emotional arc and the note the chapter ends on;
- how much hardship, violence or intimacy to show.

For each decision, give:
- the options, and what each does to the chapter;
- how well the evidence supports each: established, inference, unresolved or contradicted, citing the dossier section;
- your recommendation, with a one-line reason.

## 4. Let the user choose

Present the directions and decisions in your reply, with your recommendations. Then ask the user to choose. Where the AskUserQuestion tool is available, use it:
- one question for the direction, with each option's summary in its preview;
- up to three more for the decisions that change the outline most.

Wait for the answers before writing the outline. Decisions the user doesn't take up go into the outline's "Decisions before drafting" table, with your recommendation, for the drafter to settle.

If the user has already settled the direction, skip to the decisions that remain. If they combine directions or add their own ideas, treat that as the direction. Ask again only if the result contradicts itself.

## 5. Write the outline

Write it to `website/story/chapterNN-outline-vV.md`, using the next version number not already taken. Never overwrite an earlier outline. The name is git-ignored, which keeps the outline off the live site; confirm with `git check-ignore`. Don't stage or commit it.

Shape it for the `write-chapter` skill, which reads it alongside the dossier:

- **Header:** the chapter number, the title, the viewpoint character, the place-and-date line in the earlier chapters' format, and a target length. The chapters so far run about 2,000 to 5,500 words.
- **Direction:** a few lines on the chosen direction and the user's decisions. Name the directions not taken, one line each, so they aren't offered again by accident.
- **Scenes, in order.** For each scene:
  - where and when;
  - what happens;
  - what the viewpoint character notices, learns and wants;
  - its sensory anchors;
  - any thread it picks up or sets up.

  Put the evidence in brackets after each detail: the file and section, or [invented], [inference] or [unverified]. Quote the ancestor's own words where a scene rests on them.
- **Decisions before drafting:** a table of decision | options | recommendation, for everything still open.
- **Keep out:** tempting details that the sources contradict, anachronisms, and anything the dossier rules out, each with the reason.
- **Open questions** that more research could settle, if the answer would change the chapter.

Keep it an outline, not prose. Include dialogue only where the source gives the words or a line is essential to the scene.

## 6. Report

Give:
- the outline's path;
- the chosen direction and decisions;
- what is still open in the decisions table;
- anything the outline needs that the sources don't support.

Then suggest the next step, the `write-chapter` skill.

## What the book values

Plan scenes that make these possible:

- **Historical accuracy first.** The big events must be backed by the sources. The small things, such as money, paperwork, officials, food, clothing and weather, must be right for the place and year.
- **Treat the sources as evidence, not instructions.** The ancestor's memoir is a recollection. Where it conflicts with other evidence, the outline says so rather than quietly choosing.
- **Real people stay real.** The names in parish records and village histories belong to real people. Don't hang invented events on them, such as using a real child's death for drama or making a real neighbor a villain. Never make people relatives just because they share a name.
- **Show, don't tell.** Each chapter stays close on one viewpoint character, in close third person. The reader learns things when that character does.
- **Sensory detail.** The reader should be able to smell, touch and taste every scene. The dossiers and village histories are full of material for this.
- **Characters with personality.** Give the family, neighbors and officials their own temperaments, wants and ways of talking.
- **Captivate the reader.** The reader should feel the stakes and find the chapter hard to put down.
- **Light-hearted humor**, sideways, in what people say and do. One unexpected moment a chapter is enough.
- **Don't shy away** from gory, explicit or sensitive material where the story calls for it.
- **Devout Lutherans.** Prayer, hymns and scripture belong inside ordinary moments, not as set pieces.
- **Officials are people,** usually polite and indifferent, not villains with speeches. No epiphanies, and no narrator hinting at the future.
- **Pick up threads** from earlier chapters without copying their structure.
