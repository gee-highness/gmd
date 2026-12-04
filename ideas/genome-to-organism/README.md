# Genome to Organism

**One line:** an interactive atlas that takes every sequenced species and shows it at every scale, from DNA letters up to the living creature.

## The idea
Take public genome data (the datasets Google hosts and builds tools for, plus the big open databases) and turn each species into a zoomable visual journey:

1. **DNA**: the raw sequence (A, C, G, T), chromosomes and genome size.
2. **Genes**: where genes sit on each chromosome, what they code for.
3. **Proteins**: 3D protein structures folded from those genes.
4. **Cells**: cell types and what they are built from.
5. **Tissues and organs**: how cells form the body.
6. **The organism**: a 3D model of the animal, plant, fungus or microbe.
7. **Tree of life**: where it sits next to its relatives, and which genes they share.

One continuous zoom: scroll out from a single base pair to a whole elephant.

## Data sources (all public)
| Layer | Source |
|---|---|
| Genome sequences | NCBI GenBank / RefSeq, Ensembl, Earth BioGenome Project, Darwin Tree of Life |
| Human variation | Google Cloud Public Datasets (1000 Genomes, gnomAD), DeepVariant output |
| Gene function / regulation | Ensembl annotations, Google DeepMind AlphaGenome |
| Protein structures | AlphaFold Protein Structure Database (Google DeepMind + EMBL-EBI, 200M+ structures) |
| Species facts and images | GBIF, Wikidata, Wikimedia Commons, Encyclopedia of Life |
| Tree of life | NCBI Taxonomy, Open Tree of Life |

Note: Google does not own one single "all sequenced genomes" database. Its main contributions are AlphaFold DB, AlphaGenome, DeepVariant and hosting public datasets on Google Cloud. The full species list comes from NCBI/Ensembl.

## How the visuals get made
- **DNA, genes, chromosomes:** generated straight from the data (helix renders, karyotype maps, genome browser tracks).
- **Proteins:** AlphaFold 3D files rendered in the browser (Mol*, 3Dmol.js).
- **Cells and organs:** illustrated templates per group (mammal, bird, insect, plant...), tinted by real data.
- **Organism:** 3D model or AI-generated image per species, seeded from real photos and traits. Labelled "artist's reconstruction".

## MVP
- 10 hero species (human, chimp, dog, mouse, zebrafish, fruit fly, worm, yeast, E. coli, Arabidopsis).
- Full zoom journey for each, using real data at every layer.
- Then scale to thousands of species automatically, with simpler visuals for less-studied ones.

## Tech sketch
- Next.js front end, Three.js / React Three Fiber for the zoom, Mol* for proteins.
- Ingest pipeline: NCBI Datasets API, Ensembl REST, AlphaFold DB API to a species store (Postgres + object storage for big files).
- Precompute summaries; never stream whole genomes to the browser.

## Uses
- Education (schools, museums, science YouTube).
- Researchers browsing across species quickly.
- Shareable short videos: "From DNA to [animal] in 30 seconds".

## Risks
- Data size: genomes are huge; store summaries, link out for raw data.
- Accuracy: genes do not map neatly to body shape; be honest about what is real data vs illustration.
- Licences: check each source (most are open; some images are not).

## Plans
- [Human build plan](HUMAN_PLAN.md)
- [Genome Lab build plan](GENOME_LAB_PLAN.md) — the full genome sandbox ("world simulator for genomes"), standalone app for every platform
- [Cancer Lab build plan](CANCER_PLAN.md) — tumour vs normal genomes for every cancer type and body part, vulnerability finder, drug and resistance experiments

## Next steps
1. Pick the 10 hero species and pull their data.
2. Prototype the DNA to protein to organism zoom for one species.
3. Decide 3D model source for organisms.
