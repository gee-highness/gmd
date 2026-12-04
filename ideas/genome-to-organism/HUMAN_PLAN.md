# Human: Build Plan

The first full species for Genome to Organism. One continuous journey from a single DNA letter to a whole human body, using real data at every level.

---

## 1. Goal and success criteria
- Visitors zoom from **base pair -> gene -> protein -> cell -> tissue -> organ -> body** without page jumps.
- Every level shows **real data**, with a clear label wherever something is an illustration.
- Any gene can be searched and followed up the scales: "Where is *HBB*? What protein does it make? Which cells use it? Which organ?"
- Runs smoothly on a mid-range phone; first screen loads in under 3 s.

## 2. The seven levels

| # | Level | What the user sees | Real data behind it |
|---|---|---|---|
| 0 | Body | 3D human, organs selectable | Z-Anatomy / BodyParts3D models |
| 1 | Organs | Organ zoom, systems (heart, brain, liver...) | Uberon ontology, HPA tissue data |
| 2 | Tissues | Tissue cross-sections | Human Protein Atlas tissue images, GTEx expression |
| 3 | Cells | Cell types in that tissue, 3D cell with organelles | Human Cell Atlas / CELLxGENE, Allen Cell Explorer |
| 4 | Proteins | 3D folded protein, where it lives in the cell | AlphaFold DB (about 20k human proteins), UniProt, HPA subcellular |
| 5 | Genes | Gene on its chromosome, exons/introns, variants | Ensembl / GENCODE, gnomAD, ClinVar |
| 6 | Genome | 23 chromosome pairs (karyotype), down to the A/C/G/T letters | T2T-CHM13 and GRCh38 references, cytobands from UCSC |

**Key facts to display (sourced at build time, not hard-coded):** genome length (about 3.1 billion letters), chromosome count, about 20k protein-coding genes, mitochondrial genome (16,569 letters).

## 3. Two ways to travel
1. **Top-down (explore):** start at the body, tap the heart, then a cardiac muscle cell, then the myosin protein, then the *MYH7* gene, then its DNA.
2. **Bottom-up (search):** type a gene or disease, land on the DNA, then zoom out to see where it acts in the body.

Plus **guided tours** (scripted camera paths): "Hemoglobin: DNA to blood", "Insulin", "Eye colour (OCA2/HERC2)", "Sickle cell: one letter changes everything".

## 4. Data pipeline

### Sources and access
| Source | Gives us | Access | Licence |
|---|---|---|---|
| T2T-CHM13, GRCh38 (NCBI / UCSC) | Full sequence, cytobands | FASTA / 2bit downloads | Public |
| Ensembl / GENCODE | Genes, transcripts, exons | REST API + GTF files | Open |
| UniProt | Protein names, functions | REST API | CC BY 4.0 |
| AlphaFold DB | 3D protein structures + confidence | Bulk download of the human proteome | CC BY 4.0 |
| Human Protein Atlas | Tissue, cell and subcellular location, images | Downloadable TSVs | CC BY-SA 3.0 |
| GTEx | Gene expression per tissue | Portal downloads | Open |
| CELLxGENE (Human Cell Atlas) | Cell types, marker genes | Census API | Mostly CC BY 4.0 |
| gnomAD (on Google Cloud) | Population variants | BigQuery / VCF | Open |
| ClinVar | Disease-linked variants | FTP | Public |
| Z-Anatomy / BodyParts3D | 3D body and organ meshes | Downloads | CC BY-SA |
| Uberon, Cell Ontology | Links organ <-> tissue <-> cell type | OBO files | CC BY |

Check each licence before launch; CC BY-SA assets mean we must credit them and share those derived files on the same terms.

### Processing steps
1. **Ingest:** scripts download each source into `raw/` with the version and date recorded.
2. **Link:** build a single graph keyed on stable IDs: Ensembl gene ID <-> UniProt ID <-> AlphaFold model <-> Cell Ontology <-> Uberon organ <-> 3D mesh name.
3. **Summarise:** precompute what the browser needs:
   - per-chromosome gene density bins and cytobands;
   - per-gene card JSON (location, exons, protein, top tissues, top cells, notable variants);
   - per-tissue and per-cell top-gene lists.
4. **Compress assets:**
   - DNA sequence served as **tiled 2-bit chunks** (about 750 MB total), fetched only for the window in view;
   - proteins converted to compact **BinaryCIF**, lazy-loaded;
   - 3D meshes simplified to **glTF + Draco**, with LODs (level of detail).
5. **Validate:** spot-check 50 well-known genes against Ensembl/UniProt; fail the build on broken links between IDs.
6. **Publish:** static files to object storage + CDN; small Postgres (or SQLite) for search.

Rule: **never ship a whole genome to the browser.** Everything is tiled or summarised.

## 5. Visual design per level
- **Body:** semi-transparent skin, organ systems toggle (circulatory, nervous...). Soft studio lighting.
- **Organs:** organ isolates and grows; heat map overlay of a chosen gene's expression (GTEx).
- **Tissues:** real HPA microscopy images with labelled cell types; switch to a stylised 3D slice.
- **Cells:** 3D cell (nucleus, mitochondria, ER, membrane). Selected protein glows where HPA says it lives.
- **Proteins:** Mol* render, coloured by AlphaFold confidence; ribbon <-> surface toggle.
- **Genes:** genome-browser style track: exons as blocks, variants as pins (ClinVar colour by significance).
- **DNA:** procedural double helix; past a zoom threshold, real letters appear, coloured A/C/G/T.
- **Transitions:** "seamless zoom" with cross-fades and a scale bar (metres -> nanometres) always visible.

Illustrated layers (cell shapes, tissue 3D) carry an **"illustration"** badge; data layers carry their source.

## 6. Tech stack
- **Front end:** Next.js (matches GMD), React Three Fiber + drei for body/cell/helix, Mol* for proteins, igv.js or a custom WebGL track for genes.
- **State:** a single "focus" object `{level, organ, tissue, cellType, gene, protein, position}` in the URL, so every view is shareable.
- **Search:** SQLite FTS / Postgres trigram over gene symbols, protein names, diseases, organs.
- **Pipeline:** Python (pandas, pyfaidx, gffutils, biopython) run as reproducible scripts; versions pinned in a manifest.
- **Hosting:** Vercel for the app, object storage + CDN for tiles and models.
- **Performance budget:** under 5 MB on first load, lazy-load everything below the body level, 60 fps on desktop and 30 fps on phones.

## 7. Phases

| Phase | Output | Est. |
|---|---|---|
| 0. Spike | DNA helix -> gene track -> AlphaFold protein for **one gene (HBB)**, hard-wired | 1 week |
| 1. Data pipeline | Ingest + link + summarise all genes; gene card JSON for ~20k genes | 2 weeks |
| 2. Genome levels | Karyotype, chromosome zoom, gene track, tiled DNA letters, search | 2 weeks |
| 3. Protein level | Mol* viewer, confidence colouring, UniProt function text | 1 week |
| 4. Body + organs | 3D body, organ selection, GTEx heat map | 2 weeks |
| 5. Tissues + cells | HPA images, 3D cell, subcellular glow, cell-type lists | 2 weeks |
| 6. Seamless zoom | Continuous transitions + scale bar + URL state | 1-2 weeks |
| 7. Guided tours | 4 scripted tours, video export of each (for social) | 1 week |
| 8. Polish + launch | Accessibility, mobile, credits page, licence audit | 1 week |

About **13-14 weeks** for one developer. Phase 0 proves the idea before the big spend.

## 8. Testing
- **Data:** unit tests that known genes resolve correctly (HBB on chr11, INS on chr11, TP53 on chr17, CFTR on chr7).
- **UI:** Playwright runs each tour and screenshots every level; check every frame by eye before release.
- **Performance:** Lighthouse on mobile; frame-rate checks in the 3D views.
- **Accuracy review:** ask a biologist to look over the tours and labels before launch.

## 9. Honesty and ethics
- Use **reference genomes only**: no real person's private genome. (T2T-CHM13 comes from a cell line, and GRCh38 is a mix of anonymous donors.)
- Do not suggest a single gene "makes" a trait or a body part; the tours say "involved in".
- Disease variants: educational wording, a "not medical advice" note, and a link to ClinVar.
- Credits page listing every dataset, version and licence.

## 10. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Data volume (sequence, 20k structures) | Tiling, lazy load, CDN; precompute everything |
| IDs don't line up across databases | Build the link graph from Ensembl/UniProt cross-references; report unmatched |
| Gene -> organ links are statistical, not exact | Show expression levels, not "this gene is the heart" |
| CC BY-SA licences | Keep SA assets separate and credited; release derived meshes under the same licence |
| 3D too heavy for phones | Levels of detail, 2D fallback mode |
| Scope creep | Ship Phase 0-3 (genome + protein) as a standalone "Human Genome Explorer" first |

## 11. Definition of done (v1)
- All ~20k protein-coding genes searchable and viewable from DNA to protein.
- Body, 10 major organs, about 30 tissues, about 50 cell types linked to real gene data.
- 4 guided tours, each also exported as a 1080x1920 video.
- Credits and licence page complete; all tests green; every level checked on phone and desktop.

## 12. First tasks
1. Set up `ideas/genome-to-organism/human/` prototype app folder (or a new repo).
2. Write the ingest script for Ensembl GTF + UniProt + AlphaFold for HBB only.
3. Build the Phase 0 spike: helix -> HBB track -> hemoglobin beta protein.
4. Review it, then commit to Phase 1.
