/**
 * Early Church collection — seed metadata for the Haven integration.
 *
 * These are public-domain writings of the Apostolic Fathers and the earliest
 * post-apostolic church. This module is the metadata source-of-truth used by:
 *
 *  - the public catalog endpoints (`/api/haven/catalog`), which fall back to
 *    this list (as "coming soon" works) until the Strata pipeline has produced
 *    real audio episodes for a given title; and
 *  - future pipeline ingestion — `sourceUrl` points at a public-domain text the
 *    existing pipeline (`src/lib/pipeline/gutenberg.ts`) can fetch and process.
 *
 * NOTE: `sourceUrl`s reference the public-domain Roberts–Donaldson translations
 * (Ante-Nicene Fathers, Vol. 1). Verify/normalise each to a plaintext source
 * before kicking off a real pipeline run.
 */

export const EARLY_CHURCH_COLLECTION = "early-church";

export interface EarlyChurchWorkSeed {
  slug: string;
  title: string;
  author: string;
  /** Rough historical grouping, surfaced in the app. */
  era: string;
  description: string;
  /** Public-domain source text for pipeline ingestion. */
  sourceUrl: string;
  coverImageUrl?: string;
}

export const EARLY_CHURCH_WORKS: EarlyChurchWorkSeed[] = [
  {
    slug: "didache",
    title: "The Didache",
    author: "Anonymous (Teaching of the Twelve Apostles)",
    era: "Apostolic Fathers (1st–2nd c.)",
    description:
      "The earliest known Christian catechism — a brief manual on the Two Ways, baptism, prayer, the Eucharist, and church order, likely composed within a generation of the apostles.",
    sourceUrl: "https://www.earlychristianwritings.com/text/didache-roberts.html",
  },
  {
    slug: "first-clement",
    title: "First Epistle of Clement to the Corinthians",
    author: "Clement of Rome",
    era: "Apostolic Fathers (c. 96 AD)",
    description:
      "A letter from the church at Rome to a divided Corinthian community, urging repentance, humility, and order — one of the oldest Christian documents outside the New Testament.",
    sourceUrl: "https://www.earlychristianwritings.com/text/1clement-roberts.html",
  },
  {
    slug: "second-clement",
    title: "Second Epistle of Clement",
    author: "Anonymous",
    era: "Apostolic Fathers (c. 2nd c.)",
    description:
      "The earliest surviving Christian sermon, an exhortation to repentance and to live worthily of the salvation received in Christ.",
    sourceUrl: "https://www.earlychristianwritings.com/text/2clement-roberts.html",
  },
  {
    slug: "ignatius-letters",
    title: "The Seven Epistles of Ignatius of Antioch",
    author: "Ignatius of Antioch",
    era: "Apostolic Fathers (c. 107 AD)",
    description:
      "Letters written by the bishop of Antioch on his way to martyrdom in Rome — passionate appeals for unity, the Eucharist, and faithfulness to Christ.",
    sourceUrl: "https://www.earlychristianwritings.com/text/ignatius-roberts.html",
  },
  {
    slug: "epistle-of-polycarp",
    title: "Epistle of Polycarp to the Philippians",
    author: "Polycarp of Smyrna",
    era: "Apostolic Fathers (c. 110 AD)",
    description:
      "A pastoral letter from a disciple of the apostle John, weaving together Scripture and exhortation to righteousness, endurance, and love.",
    sourceUrl: "https://www.earlychristianwritings.com/text/polycarp-roberts.html",
  },
  {
    slug: "martyrdom-of-polycarp",
    title: "The Martyrdom of Polycarp",
    author: "The Church of Smyrna",
    era: "Apostolic Fathers (c. 155 AD)",
    description:
      "The earliest detailed account of a Christian martyrdom outside the New Testament — the arrest, witness, and death of the aged bishop Polycarp.",
    sourceUrl:
      "https://www.earlychristianwritings.com/text/martyrdompolycarp-roberts.html",
  },
  {
    slug: "epistle-of-barnabas",
    title: "The Epistle of Barnabas",
    author: "Anonymous",
    era: "Apostolic Fathers (late 1st–2nd c.)",
    description:
      "An early treatise reading the Old Testament as a witness to Christ, closing with the teaching of the Two Ways of light and darkness.",
    sourceUrl: "https://www.earlychristianwritings.com/text/barnabas-roberts.html",
  },
  {
    slug: "shepherd-of-hermas",
    title: "The Shepherd of Hermas",
    author: "Hermas",
    era: "Apostolic Fathers (2nd c.)",
    description:
      "A series of visions, mandates, and parables on repentance and the moral life, widely read — and in places treated as Scripture — in the early church.",
    sourceUrl: "https://www.earlychristianwritings.com/text/shepherd-roberts.html",
  },
];

export const EARLY_CHURCH_WORKS_BY_SLUG: Record<string, EarlyChurchWorkSeed> =
  Object.fromEntries(EARLY_CHURCH_WORKS.map((w) => [w.slug, w]));
