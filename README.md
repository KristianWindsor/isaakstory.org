# IsaakStory.org

[Website](https://isaakstory.org/) · [Research](research/) · [Photographs](https://isaakstory.org/photo-gallery) · [Maps](https://isaakstory.org/map-gallery)

IsaakStory is an ongoing family history project documenting the lives and migrations of the Isaak family over more than two centuries.

The story begins with Michael Isaak in eighteenth-century Brandenburg, Prussia, and follows his descendants through Poland during the Napoleonic Wars, the German colonies of Bessarabia in the Russian Empire, and the settlement of the American Dakotas. It continues through several generations in Eureka, South Dakota, where my grandmother, [Allegra McBirney](https://allegramcbirney.com/), grew up above her family's hardware store.

The goal of this project is to reconstruct and preserve that history, understand the world these people lived in, and make their stories and the historical records behind them accessible to future generations.

## What's in this repository

| Directory | Contents |
|---|---|
| [`research/`](research/) | Historical research, genealogical records, transcriptions, translations, and source material. |
| [`website/`](website/) | Source code and content for IsaakStory.org. |
| [`website/novel/`](website/novel/) | An unfinished historical fiction novel based on the family's history. |
| [`website/history/`](website/history/) | The site's encyclopedia of people, places, businesses and events. See [the article format](docs/history.md). |
| [`website/img/`](website/img/) | Family photographs, historical maps, and illustrations. |

## Research

The research collection is organized geographically, following the family's migration.

| Period | Region |
|---|---|
| Before 1815 | [Prussia and Poland](research/sources/poland/) |
| 1815–1878 | [Bessarabia, Russian Empire](research/sources/bessarabia/) |
| 1878 onward | [Dakota Territory, North Dakota, and South Dakota](research/sources/dakota/) |

The collection includes church registers, passenger manifests, census records, newspapers, autobiographies, family recollections, village histories, and research into everyday life during each period.

Research dossiers bring together findings about individual people, places, and events. They are working documents intended to preserve discoveries, document sources, identify conflicting evidence, and help future research pick up where previous investigations left off.

Historical claims should be traceable to their sources, conflicting evidence documented, and established facts clearly distinguished from interpretations and open questions.

See the [research README](research/README.md) for more information about the collection and how to use it.

## Working with AI

Much of this research is conducted using AI models from OpenAI and Anthropic. I use them to investigate historical questions, discover and cross-reference sources, and transcribe entire history books and previously unindexed archival records.

Part of the project is experimenting with how to conduct historical research more effectively with AI, developing custom skills, refining research workflows, and organizing knowledge so that each research session can build on the last.

## Historical novel

This project began as a historical novel about my grandmother's family. As the research grew, documenting the family's actual history became a project in its own right.

The [novel](website/novel/) draws heavily on that research, taking creative liberties with dialogue, characters, and events to tell the family's story. It remains a work in progress.

## Running the website locally

With PHP 8.3 installed, run the following from the repository root.

```sh
php -S 127.0.0.1:8000 -t website website/index.php
```

Open [localhost:8000](http://localhost:8000/) in your browser.

## Contributing

If you're researching the same families, villages, or historical events, I'd love to hear from you. Corrections, additional sources, family photographs, and personal recollections are especially welcome.

[Open an issue](https://github.com/KristianWindsor/isaakstory.org/issues/new) to get in touch. Please avoid sharing private information about living people in public issues.
