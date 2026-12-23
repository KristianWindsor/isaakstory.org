# IsaakStory.org

[Visit the website](https://isaakstory.org/) · [Browse the research](research/) · [Explore the photographs](https://isaakstory.org/photo-gallery) · [View the maps](https://isaakstory.org/map-gallery)

On December 17, 1904, Gottlieb and Louise Isaak celebrated fifty years of marriage in Eureka, South Dakota. The [local newspaper](research/dakota/gottlieb-isaak-golden-wedding-1904.md) reported that the church was full, the town band and a boys’ orchestra took turns playing at the reception, and the congregation gave the couple a Bible.

Years later, according to a note from Erma and Otto Wenzel, the couple’s daughter Magdalena found [Gottlieb’s handwritten account of his life](research/dakota/gottlieb-isaak-1834-1921-autobiography.md) inside that Bible.

How did a family of German-speaking Lutherans from a village in Bessarabia end up running a hardware store in South Dakota? Gottlieb’s account is a good place to start.

## Follow the family

Gottlieb was Allegra McBirney’s great-grandfather. His son David went into business in Eureka. David’s son Albert worked in the store and built an apartment upstairs. That’s where his daughter Allegra grew up.

IsaakStory traces the family’s path from Prussia through Poland and Bessarabia to the Dakotas. You can follow Gottlieb’s father Karl through the parish records in Kulm. The records also tell us about the people who married into the family, sailed with them, settled nearby and built the towns they called home.

If you’re looking for a relative, try a name or a place you recognize.

- **Kulm, Bessarabia.** Search the [parish index](research/bessarabia/kulm-parish-records-1824-1885.md) for Isaak, Schulz or another surname. Check the Sponsors column, too. You might find a relative listed as a godparent at a neighbor’s baptism.
- **New York, April 13, 1878.** On the [passenger list of the *Mosel*](research/dakota/mosel-1878-04-13-passenger-manifest-formatted.md), entries 235–245 list Gottlieb, Louise and nine children. David is passenger 238. Look a little further up for the Schulz families at 209–220.
- **Eureka, South Dakota.** Look closely at the [hardware store photograph](website/img/photos/1892-eureka-hardware-store.jpg). Can you see the people gathered at the top of the outside stairs? Then look for Albert in the front row of the [1922 city band](website/img/photos/1922-eureka-band.jpg).
- **The Roesch farm.** [A photograph from around 1930](website/img/photos/1930-allegra-roesch-grandparents.jpg) shows little Allegra with her mother’s parents, a new lamb and a watchful ewe. This is the other side of Allegra’s family.

## Reading the evidence

[David’s obituary](research/dakota/david-isaak-1860-1917-obituary.md) says he came to America in 1877. The [ship’s passenger list](research/dakota/mosel-1878-04-13-passenger-manifest.md) puts him in New York with his family in April 1878. You can check the entry yourself on the [microfilm, page 200 of the reel PDF](https://archive.org/download/passengerlistsof0412unit/passengerlistsof0412unit.pdf#page=200).

Disagreements like this are worth keeping visible. The [research collection](research/README.md) includes transcriptions, translations, indexes, family recollections, newspapers and regional histories. Many files begin with notes on where the material came from and how it was prepared. Some transcriptions and translations were made with AI assistance. Check the original record when a reading matters.

## The story and the archive

I began collecting much of this material to write a historical novel. The chapters on the website are an unfinished work of fiction. [*The Crossing*](https://isaakstory.org/chapter11-the-crossing) imagines the journey behind those eleven entries on the passenger list. Dialogue, private thoughts and some scenes are inventions.

I’m now working toward a public history of the family. I want to tell the story from Michael Isaak in Prussia to Allegra in South Dakota, with illustrated pages for people, places and events linked to the records behind them. I’d like a reader to follow an ancestor across a globe, walk through a reconstruction of Eureka around 1892, or watch a family photograph come to life while keeping the original in view.

I’d love for a kid to find someone on the *Mosel* who was their age and discover what happened to them next.

## Corrections and contributions

If you recognize a face, have another spelling of a name or can point to a record we’ve missed, [open an issue](https://github.com/KristianWindsor/isaakstory.org/issues/new). Include the page, the detail you’d change and how you know. Issues are public, so please leave out private information about living people and material you don’t have permission to share.

When citing a record, include its creator, title, date and page or entry number, plus a link to the original when available. Credit any transcription or translation you use. Check the rights information for each item before reusing it.

## Run the website locally

With PHP 8.3, run this command from the repository root.

```sh
php -S 127.0.0.1:8000 -t website website/index.php
```

Open the [homepage](http://127.0.0.1:8000/) or try a [chapter](http://127.0.0.1:8000/chapter11-the-crossing) directly. The final argument uses the same [router](website/index.php) as the Docker image.

The [chapters](website/story/) and [gallery files](website/img/) are written in Markdown. Chapter filenames determine their public URLs. Preserve [existing redirects](website/redirects.php) when moving a chapter. The historical sources live separately under [`research/`](research/).
