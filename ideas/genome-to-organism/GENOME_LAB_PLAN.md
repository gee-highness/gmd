# Genome Lab: Build Plan

A scientific sandbox for genomes. Load real genomes, change them or their world, run the simulation, and watch what happens: from one DNA letter, through proteins and cells, up to whole populations evolving over thousands of generations.

Think "world simulator", but the world is the genome.

Standalone app with native installers for **Windows, macOS, Linux, Android and iOS**, plus a **web/PWA** build.

---

## 1. Product vision

| Mode | What you do |
|---|---|
| **Explore** | Browse any sequenced genome, DNA to organism (the existing Genome to Organism idea) |
| **Playground** | Change something (a letter, a gene, the environment, a population) and run it |
| **Experiments** | Saved, repeatable setups with controls, replicates and charts |
| **Evolution** | Populations over time: selection, drift, migration, speciation |
| **Compare** | Line up genomes across species; find shared genes and differences |
| **Learn** | Guided lessons and challenges ("Make bacteria resistant to heat", "Recreate sickle cell") |

Every result is labelled with **how much to trust it**: measured fact, validated model, or rough estimate.

---

## 2. Everything that can affect a genome (the simulation catalogue)

Each item becomes a **"factor" card** in the app: what it does, the science behind it, the model used, the settings you can change, and the evidence level.

### 2.1 Errors inside the cell
- DNA replication errors (substitutions, small insertions/deletions), polymerase error and proofreading rates
- Replication slippage at repeats (microsatellite expansion, e.g. Huntington's CAG repeats)
- Failure of mismatch repair, base excision repair, nucleotide excision repair, and double-strand break repair (NHEJ and HR)
- Spontaneous chemical damage: deamination (C->T), depurination, oxidative damage (8-oxoG) from normal metabolism
- Telomere shortening with each division; telomerase
- Chromosome segregation errors leading to aneuploidy (e.g. trisomy 21)

### 2.2 Physical mutagens
- UV light (thymine dimers, the C->T "UV signature")
- Ionising radiation: X-rays, gamma, alpha/beta particles, cosmic rays (double-strand breaks)
- Heat and other stress

### 2.3 Chemical mutagens
- Alkylating agents, base analogues, intercalating agents
- Tobacco smoke (benzo[a]pyrene), aflatoxin, other dietary toxins
- Reactive oxygen species
- Chemotherapy drugs
- Mapped to known **COSMIC mutational signatures** (SBS1, SBS4, SBS7...)

### 2.4 Biological agents
- Viruses inserting into DNA (retroviruses, HPV, hepatitis B), endogenous retroviruses
- Transposons ("jumping genes": LINE-1, Alu, bacterial insertion sequences)
- Horizontal gene transfer in microbes: transformation, transduction, conjugation (plasmids)
- Bacterial CRISPR immunity, as a natural recorder of past viruses
- Symbionts and organelle genomes (mitochondria, chloroplasts) and endosymbiosis

### 2.5 Large-scale genome changes
- Duplications, deletions, inversions, translocations (structural variants)
- Copy-number changes
- Whole-genome duplication and polyploidy (common in plants)
- Chromothripsis (a chromosome shattering and being stitched back together)
- Gene fusion, exon shuffling, new genes arising from scratch (de novo genes)
- Pseudogenes, gene loss

### 2.6 Recombination and inheritance
- Meiosis, crossing over, recombination hotspots (PRDM9), gene conversion
- Mendelian inheritance, linkage, dominance, epistasis (genes affecting each other)
- Sex chromosomes, X-inactivation, imprinting
- Mitochondrial (maternal) inheritance
- Asexual reproduction, selfing, parthenogenesis

### 2.7 Epigenetics (changes on top of DNA)
- DNA methylation, histone marks, chromatin opening and closing
- 3D genome folding (TADs, loops)
- Environment-driven changes: diet, stress, temperature, toxins
- Epigenetic clocks (ageing); transgenerational effects (with evidence levels shown, because many claims are weak)

### 2.8 Gene regulation and expression
- Promoters, enhancers, silencers, transcription factors
- Splicing and alternative splicing; RNA editing
- Non-coding RNAs (microRNAs, lncRNAs)
- Gene networks: feedback loops, development switches (Hox genes)
- Expression noise, cell-to-cell variation

### 2.9 Proteins and function
- Missense, nonsense, frameshift and splice effects
- Protein folding and stability changes (AlphaFold, ESM models)
- Protein-protein interaction; enzyme activity; metabolic pathways
- Gain or loss of function, dominant-negative effects

### 2.10 Population and evolution
- Natural selection (positive, negative, balancing), fitness landscapes
- Genetic drift; population bottlenecks; founder effects
- Migration and gene flow; hybridisation; introgression (e.g. Neanderthal DNA in humans)
- Sexual selection
- Speciation, reproductive isolation
- Mutation-selection balance, genetic load
- Co-evolution: host vs parasite arms races, predator and prey

### 2.11 Environment and ecology
- Climate and temperature, oxygen, salinity, pH, food supply
- Habitat change, island effects, disasters, mass extinctions
- Disease outbreaks as selection pressure
- Domestication and artificial selection (dogs, crops)

### 2.12 Human-specific factors
- Ageing and somatic mutations in tissues
- Cancer evolution (driver mutations, clonal evolution, tumour heterogeneity)
- Inherited disease variants (ClinVar), carrier frequencies
- Pharmacogenomics (how genes change drug response), shown as education only
- Ancestry and human migration history
- Lifestyle exposures (smoking, sunlight, alcohol) and their mutation signatures

### 2.13 Technology and engineering (simulated, educational)
- CRISPR-Cas9, base editing, prime editing: on- and off-target effects (modelled, never a protocol)
- Gene drives in populations (spread and ecological risk)
- Gene therapy concepts (viral vectors, as abstract models)
- Synthetic biology circuits (toggle switches, oscillators) in model microbes
- Selective breeding and genomic selection in crops and livestock
- Sequencing technologies and their error types

### 2.14 Origins and deep time
- Origin of life (RNA world) as a toy model
- Tree of life, molecular clocks, ancestral genome reconstruction
- Ancient DNA (mammoth, Neanderthal), and what "de-extinction" really involves

---

## 3. Simulation engine: what happens at each scale

No single model can predict a whole organism from DNA. The engine stacks **validated models per scale**, and passes results between them. Each output carries a confidence label.

| Scale | Question answered | Models / tools |
|---|---|---|
| Sequence | What changed? | Own Rust engine (edits, mutation processes, signatures) |
| Regulation | Does expression change? | AlphaGenome, Enformer/Borzoi-style models (where licensed), motif scanning |
| Splicing | Is the RNA cut differently? | SpliceAI-style models |
| Protein | Does the protein still fold/work? | AlphaFold DB, ESMFold / ESM variant scoring, AlphaMissense scores |
| Variant effect | Is it known to be harmful? | ClinVar, gnomAD frequency, CADD-style scores |
| Pathway / cell | What happens in the cell? | Gene regulatory networks (Boolean / ODE), flux balance analysis (COBRA) for metabolism |
| Organism trait | Does the trait change? | Known gene-trait links (OMIM, GWAS Catalog), polygenic scores, shown as probabilities |
| Population | Does it spread? | Forward simulation (SLiM-style Wright-Fisher and non-Wright-Fisher), coalescent (msprime-style) |
| Ecosystem | What does it do to others? | Agent-based ecology with simple food webs |

### Engine design
- **Core in Rust:** fast, memory-safe, same code compiled to every platform and to WebAssembly.
- **Genome data structure:** reference + edit log (like git for DNA). Never copy whole genomes; store differences.
- **Deterministic seeds:** every run is reproducible; share a run by its seed + settings file.
- **Time control:** pause, step, rewind, fast-forward, branch ("what if" timelines).
- **Heavy models (AI):** ONNX Runtime on device when small enough; otherwise optional cloud compute; cached precomputed scores (e.g. AlphaMissense) offline.
- **Scale tiers:**
  - On a phone: single genes, small populations (up to about 10k individuals), precomputed scores.
  - On a desktop: whole genomes, populations of about 1M individuals, GPU (WebGPU / wgpu).
  - Optional cloud: big batches, large AI models.

---

## 4. Playground features
- **Genome library:** human (T2T-CHM13, GRCh38), the model organisms (mouse, zebrafish, fly, worm, yeast, E. coli, Arabidopsis), then thousands of species from NCBI/Ensembl, downloaded on demand.
- **Editor:** point edits, insert/delete, copy genes between species, invert/duplicate regions, change ploidy.
- **Factor panel:** drag any factor from section 2 onto a genome or population; adjust strength and duration.
- **Environment builder:** temperature, radiation, toxins, food, predators, disease.
- **Population builder:** size, sex ratio, mating system, migration between areas (map view).
- **Run view:** live charts (allele frequency, fitness, diversity), the genome changing in real time, family trees, phylogenies.
- **Visual layers:** DNA helix, genome browser tracks, 3D proteins, cells, 3D organism, population map. Same zoom as Genome to Organism.
- **Experiment designer:** control vs treatment, replicates, parameter sweeps, statistics (confidence intervals, p-values).
- **Notebook:** notes, charts and settings in one file; export to PDF, CSV, JSON, and standard formats (FASTA, VCF, GFF, PDB).
- **Scripting:** Python and Lua console for power users; plugin API for new models.
- **Challenges and lessons:** a curriculum from school level to university.
- **Sharing:** export a run as a link, file, or 1080x1920 video.

---

## 5. Data sources
| Data | Source |
|---|---|
| Genomes and annotation | NCBI Datasets, RefSeq, Ensembl, UCSC, Earth BioGenome Project |
| Human variation | gnomAD, 1000 Genomes (Google Cloud Public Datasets), ClinVar, GWAS Catalog, OMIM (licensed) |
| Proteins | UniProt, AlphaFold DB, AlphaMissense, PDB |
| Expression / cells | GTEx, Human Protein Atlas, CELLxGENE |
| Mutation signatures | COSMIC (check licence; academic vs commercial terms) |
| Pathways / metabolism | Reactome, KEGG (licensed), BiGG models |
| Regulation | ENCODE, JASPAR, AlphaGenome API |
| Species / ecology | GBIF, Open Tree of Life, NCBI Taxonomy |
| Ancient DNA | Allen Ancient DNA Resource, published Neanderthal/Denisovan genomes |

A **data manifest** records source, version, date and licence for everything shipped.

---

## 6. Safety, ethics and biosecurity (built in from day one)
A genome sandbox could be misused. These rules are part of the design, not an afterthought:

- **Pathogen guardrails:** dangerous pathogens are available for study at the DNA/protein/evolution level, but the app does not output lab protocols, synthesis-ready sequences, or step-by-step instructions to make anything harmful. It teaches *about* them, it is not a design tool for them.
- **No wet-lab bridge:** exports are for analysis and teaching (charts, FASTA/VCF for comparison), not formatted as orders for a DNA synthesis company.
- **Human data dignity:** reference genomes and public, consented datasets only. No uploading a real named person's genome. Disease content carries a clear "not medical advice" line and links to proper resources.
- **Honest uncertainty:** every prediction shows its evidence level (measured / validated model / rough estimate); the app never implies a single gene cleanly "makes" a trait.
- **Screening:** align with the kind of guidance used by DNA-synthesis screening and dual-use research norms; a short internal review checklist before any release.

---

## 7. Platforms and installers (every target)

One Rust core + one shared UI, compiled to native installers for each platform. Suggested UI: **Tauri** (Rust backend + web UI) for desktop and mobile, so the simulation core is shared and binaries stay small; **wgpu/WebGPU** for the 3D. Web/PWA build runs the same core via WebAssembly.

| Platform | Install format(s) | Build toolchain | Store / channel |
|---|---|---|---|
| **Windows** | `.msi` and `.exe` (NSIS); portable `.zip` | Tauri + WiX/NSIS; signed with an EV/OV code-signing cert | Microsoft Store (MSIX), winget, direct download |
| **macOS** | `.dmg` and `.app`; universal binary (Apple Silicon + Intel) | Tauri; codesigned + **notarized** by Apple | Mac App Store (`.pkg`), Homebrew cask, direct download |
| **Linux** | `.AppImage` (portable), `.deb`, `.rpm`, **Flatpak** (Flathub), **Snap** | Tauri / cargo-bundle | Flathub, Snap Store, distro repos, direct download |
| **Android** | `.apk` (sideload) and `.aab` (store) | Tauri Android (or Kotlin shell) | Google Play, direct APK |
| **iOS / iPadOS** | `.ipa` | Tauri iOS (or Swift shell) | App Store, TestFlight |
| **Web / PWA** | Installable PWA, offline cache | WASM build of the core | Any browser; "Add to home screen" |

Cross-cutting:
- **Auto-update** on desktop (Tauri updater) and through the stores elsewhere.
- **CI/CD:** GitHub Actions matrix builds all targets on tag; artifacts signed and attached to a release.
- **One codebase:** platform code is a thin shell; 95%+ is shared Rust + UI.
- **Offline-first:** core sim and a starter genome set work with no internet; extra genomes and big AI models download on demand.
- **Data footprint:** small install (tens of MB); genomes and models are downloaded and cached per user, with a storage manager.

---

## 8. Architecture summary

```
+---------------------------------------------------+
|  UI (web tech: React/Three.js/Mol*) in Tauri shell |
+---------------------------------------------------+
|  Bindings (Tauri commands / WASM)                 |
+---------------------------------------------------+
|  SIMULATION CORE  (Rust)                          |
|   - genome store (reference + edit log)           |
|   - mutation / repair / signature engine          |
|   - population & evolution engine                 |
|   - network / metabolism solvers                  |
|   - model runner (ONNX: AlphaMissense, ESM, etc.) |
+---------------------------------------------------+
|  DATA LAYER                                       |
|   - local cache (SQLite + object files)           |
|   - downloaders (NCBI, Ensembl, UniProt,          |
|     AlphaFold DB, gnomAD, ClinVar...)             |
|   - optional cloud compute for heavy models       |
+---------------------------------------------------+
```

- **AlphaFold integration:** bulk human (and model-organism) structures pulled from **AlphaFold DB** (CC BY 4.0) and cached locally; shown in Mol*. For edited/novel sequences, run **ESMFold / AlphaMissense-style scoring** on device via ONNX, or offer optional cloud folding. Always labelled with the model's own confidence (pLDDT).

---

## 9. Phases

| Phase | Output | Est. |
|---|---|---|
| 0. Spike | Rust core: load a gene, apply a point mutation, score it with cached AlphaMissense, show the AlphaFold structure. One desktop build. | 2-3 wks |
| 1. Core engine | Mutation processes, repair, signatures; reproducible seeded runs; file formats in/out | 4 wks |
| 2. Explore mode | Genome to Organism zoom wired to the core (reuse the human plan) | 4 wks |
| 3. Playground | Factor cards (section 2), editor, environment builder | 6 wks |
| 4. Evolution | Population + selection + drift engine, live charts, phylogenies | 6 wks |
| 5. Models | Regulation/splicing/protein scoring via ONNX; pathway & metabolism solvers | 6 wks |
| 6. Experiments | Designer, replicates, sweeps, statistics, notebook | 4 wks |
| 7. Multi-platform | Tauri desktop + mobile + PWA; installers; CI matrix; signing/notarization | 5 wks |
| 8. Learn + share | Lessons, challenges, video export, sharing links | 4 wks |
| 9. Safety + launch | Biosecurity review, licence audit, accessibility, store submissions | 4 wks |

Roughly **12-15 months** for a small team. My estimate, not a measured figure. Phase 0 proves the core before the big spend; Explore + Playground (phases 0-3) could ship first as a standalone "Genome Lite".

---

## 10. Risks
| Risk | Mitigation |
|---|---|
| Predicting whole organisms from DNA is not solved | Stack per-scale validated models; label confidence; never over-claim |
| Compute heavy for phones | Scale tiers; precomputed scores; optional cloud; 2D fallbacks |
| Data volume (genomes, 200M AlphaFold structures) | Download on demand, cache, differences-not-copies |
| Mixed licences (KEGG, COSMIC, OMIM) | Separate the licensed bits; free core, licensed add-ons; full manifest |
| Dual-use / biosecurity | Section 6 guardrails as hard requirements, reviewed before release |
| Scope | Ship Explore + Playground first; evolution and engineering modes later |

## 11. Definition of done (v1)
- Native installers for Windows, macOS, Linux, Android, iOS + a PWA, all signed, auto-updating.
- Explore + Playground + basic Evolution working on at least human and the model organisms.
- At least 30 factor cards from section 2 implemented with real models/data and evidence labels.
- Reproducible runs (seed + settings file), import/export of standard formats.
- Safety guardrails and full data/licence manifest in place; tests green on every platform.

## 12. First tasks
1. Scaffold a Rust core crate (`genome-core`) + a Tauri desktop shell.
2. Implement the genome store (reference + edit log) and a point-mutation + AlphaMissense lookup.
3. Wire an AlphaFold DB fetch + Mol* viewer for the resulting protein.
4. Ship a signed Windows/macOS/Linux dev build from CI as the Phase 0 proof.
