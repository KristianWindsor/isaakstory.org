# IsaakStory.org

[Visit the website](https://isaakstory.org/) · [Browse the research](research/) · [Explore the photographs](https://isaakstory.org/photo-gallery) · [View the maps](https://isaakstory.org/map-gallery)

On December 17, 1904, Gottlieb and Louise Isaak celebrated fifty years of marriage in Eureka, South Dakota. The [local newspaper](research/dakota/gottlieb-isaak-golden-wedding-1904.md) reported that the church was full, the town band and a boys’ orchestra took turns playing at the reception, and the congregation gave the couple a Bible.

Years later, according to a note from Erma and Otto Wenzel, the couple’s daughter Magdalena found [Gottlieb’s handwritten account of his life](research/dakota/gottlieb-isaak-1834-1921-autobiography.md) inside that Bible.

My grandmother, Allegra McBirney, grew up above the family’s hardware store in Eureka. How did her great-grandparents, German-speaking Lutherans from a village in Bessarabia, end up there?

## From Kulm to Eureka

Gottlieb wrote his account in German. The [church register in Kulm, Bessarabia](research/bessarabia/kulm-death-register-1853-p287-entries-11-21-en.md) gives Poland as the birthplace of his father Karl. On the [passenger list of the *Mosel*](research/dakota/mosel-1878-04-13-passenger-manifest-formatted.md), Gottlieb is a farmer from Russia.

Tsar Alexander I of Russia offered land in Bessarabia to German farmers living in Poland. He promised that they and their descendants would be exempt from military service. According to the [history of Kulm](research/bessarabia/kulm-community-homeland-book.md), about 124 families, including the Isaaks, came to settle the village in the spring of 1815. There was enough land for 108.

Gottlieb and Louise married in Kulm in 1854. Five years later, short of land, they left to rent a farm in Sophiental.

By 1873 Gottlieb was mayor of Sophiental. That year the harvest failed. He recalled asking the court in Akkerman to read the village lease aloud. He stopped the reading at the paragraph that gave the tenants more time to pay after a crop failure. The judges still insisted that the villagers pay or leave.

Russia ended the military exemption the following year. Gottlieb gave both the court ruling and the draft as reasons for leaving. On April 13, 1878, the *Mosel* arrived in New York with Gottlieb, Louise and their nine children aboard. Antonie, the youngest, was a year old.

The family farmed in Dakota Territory. In [Mercer County](research/dakota/gottlieb-isaak-1834-1921-obituary.md) they hauled grain sixty miles by ox team to the nearest railroad station. In 1892 Gottlieb moved to Eureka to join his son David and Charles Mewing in the hardware business.

David came to America in steerage. During World War I, his son Albert crossed the Atlantic in the other direction as a machine gunner in the U.S. Army. Back in Eureka, Albert ran the store and built an apartment upstairs.

His daughter [Allegra McBirney](https://allegramcbirney.com/) grew up in that apartment. She went on to write more than fifty books and host a radio program called *A Time for Sharing*. You can still [hear her tell some of her stories](https://allegramcbirney.com/audio/).

## About this project

I started collecting these records to write a historical novel about my grandmother’s family. The chapters on the website are an unfinished work of fiction. The passenger list tells me David was on the *Mosel*. In [*The Crossing*](https://isaakstory.org/chapter11-the-crossing), he asks a deckhand how the ship’s engine works. I made that part up.

I’m now putting together an illustrated history of the family’s journey from Prussia through Poland and Bessarabia to the Dakotas. I want each page to link back to the records, photographs and maps I used to write it.

## Reading the records

[David’s obituary](research/dakota/david-isaak-1860-1917-obituary.md) says he came to America in 1877. The [ship’s passenger list](research/dakota/mosel-1878-04-13-passenger-manifest.md) puts him in New York with his family in April 1878. He’s passenger 238, the last entry on [page 200 of the microfilm reel PDF](https://archive.org/download/passengerlistsof0412unit/passengerlistsof0412unit.pdf#page=200).

- **Kulm.** The [parish index](research/bessarabia/kulm-parish-records-1824-1885.md) lists Gottlieb’s birth in 1834 and David’s in 1860. If you’re tracing a family, check the Sponsors column, too. A relative may turn up as a godparent at a neighbor’s baptism.
- **New York.** The Isaaks are passengers 235–245 on the *Mosel*. Look a little further up for the Schulz families at 209–220.
- **Eureka.** Look for the men at the top of the outside stairs in the [1892 photograph of the store](website/img/photos/1892-eureka-hardware-store.jpg) and for Albert in the front row of the [1922 city band](website/img/photos/1922-eureka-band.jpg).
- **The Roesch farm.** [A photograph from around 1930](website/img/photos/1930-allegra-roesch-grandparents.jpg) shows my grandmother with her mother’s parents, a new lamb and a watchful ewe.

The [research collection](research/README.md) includes parish records, newspapers, family recollections and regional histories. Many files begin with notes on where the material came from and how it was prepared. Some transcriptions and translations were made with AI assistance. When a reading matters, check the original record. Check each item’s rights information before reusing it.

If you spot a mistake, you can [let me know on GitHub](https://github.com/KristianWindsor/isaakstory.org/issues/new). Issues are public, so please leave out private information about living people.

## Run the website locally

With PHP 8.3, run this command from the repository root.

```sh
php -S 127.0.0.1:8000 -t website website/index.php
```

Open the [homepage](http://127.0.0.1:8000/) or try a [chapter](http://127.0.0.1:8000/chapter11-the-crossing) directly. The final argument uses the same [router](website/index.php) as the Docker image.

The [chapters](website/story/) and [gallery files](website/img/) are written in Markdown. Chapter filenames determine their public URLs. Preserve [existing redirects](website/redirects.php) when moving a chapter. The historical sources live separately under [`research/`](research/).
