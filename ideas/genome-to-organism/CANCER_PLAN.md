# Cancer Lab: Build Plan

A module of Genome Lab. Users compare the genome of a **cancer** against the genome and biology of the **normal tissue it grew from**, for every major cancer type in every part of the body, and then explore whether, in simulation, a way to stop it can be found.

Honest framing, built into the product: this is a **research and education sandbox**. It generates hypotheses and rankings, never cures, diagnoses or treatment advice. Anything promising is labelled "prediction: needs lab and clinical validation".

---

## 1. Goal and success criteria
- Pick any body part, see the cancers that arise there, and compare tumour vs normal at every level: DNA, RNA, protein, cell, tissue, organ.
- For each cancer type, show what is known: driver genes, mutation patterns, pathways, subtypes, vulnerabilities, existing drugs, trials.
- Let users run "what if" experiments: knock out a gene, block a protein, add a drug, combine drugs, and see predicted effects on cancer cells and on healthy tissue (side effects).
- Every claim traceable to a dataset, version and licence. Evidence level on every output.
- Usable by a child (Discover), a student (Explore) and a cancer researcher (Lab), as in the main UX plan.

## 2. Coverage: cancers by body part
Built from the NCI/WHO classification (ICD-O-3) and the OncoTree taxonomy, so nothing is left out. Each type links to its tissue of origin (Uberon ontology) and cell of origin (Cell Ontology).

| Body area | Cancer types (examples; full list from OncoTree) |
|---|---|
| Brain / nervous system | glioblastoma, lower-grade glioma, medulloblastoma, neuroblastoma, meningioma |
| Head and neck | oral, laryngeal, nasopharyngeal, salivary, thyroid |
| Lung / chest | adenocarcinoma, squamous, small cell, mesothelioma |
| Breast | luminal A/B, HER2+, triple-negative, lobular |
| Digestive | oesophageal, stomach, colorectal, liver (HCC), bile duct, pancreatic |
| Urinary / kidney | clear-cell, papillary, bladder |
| Reproductive | prostate, testicular, ovarian, cervical, endometrial |
| Skin | melanoma, basal cell, squamous cell |
| Blood / lymph / marrow | AML, ALL, CLL, CML, lymphomas, myeloma |
| Bone / soft tissue | osteosarcoma, Ewing, other sarcomas |
| Endocrine / other | adrenal, pituitary, neuroendocrine, thymus, eye (uveal) |
| Childhood cancers | dedicated set (TARGET, St Jude PeCan): different drivers from adult cancers |
| Rare and unknown-primary | included with clear "small data" warnings |

## 3. Data: the comprehensive search
All sources are public or open-access unless marked. A **data manifest** records source, version, date, licence and access tier for every file.

### 3.1 Cancer genomes (tumour DNA)
| Source | What it holds |
|---|---|
| TCGA / NCI Genomic Data Commons (GDC) | ~11k tumours, 33 types: mutations, copy number, expression, methylation, clinical |
| Pan-Cancer Atlas | harmonised TCGA analysis, driver calls, subtypes, immune and pathway scores |
| PCAWG / ICGC (ARGO) | ~2,700 whole cancer genomes: non-coding drivers, structural variants |
| TARGET, St Jude PeCan | paediatric cancers |
| AACR Project GENIE | large real-world clinical sequencing, many centres (registration-based access) |
| cBioPortal | harmonised queries over many studies |
| HTAN, CPTAC | single-cell and spatial maps; proteomics of tumours |
| COSMIC (licensed for commercial use) | catalogue of cancer mutations and mutational signatures |
| Hartwig / metastatic cohorts | metastatic disease (controlled access: only if approved) |

### 3.2 Normal comparison (healthy tissue)
GTEx (normal expression, ~50 tissues), Human Protein Atlas (normal and pathology protein maps), Human Cell Atlas / CELLxGENE (normal cell types), ENCODE/Roadmap (normal regulation), gnomAD (healthy population variation, to filter out harmless inherited variants), matched-normal samples inside TCGA/PCAWG.

### 3.3 Vulnerabilities and drugs
| Source | Use |
|---|---|
| DepMap (CRISPR/RNAi screens, ~1,000+ cell lines) | which genes each cancer cannot live without |
| CCLE, GDSC, PRISM, CTRP | drug response across cancer cell lines |
| OncoKB (licensed), CIViC, ClinGen | which variants matter and which drugs target them |
| Open Targets, DGIdb, ChEMBL, BindingDB, DrugBank (licensed) | targets, compounds, binding |
| ClinicalTrials.gov, PubMed/PMC | trials and literature |
| Reactome, KEGG (licensed), MSigDB, STRING | pathways and protein networks |
| Hallmarks of Cancer framework | organising concept |

### 3.4 Population and context
SEER, GLOBOCAN, CDC/NCI statistics (rates, survival, trends), TCIA (imaging, where licences permit), environmental and lifestyle risk data (as population statistics only).

### 3.5 Pipeline
1. **Ingest** with checksums and versions; keep raw data immutable.
2. **Harmonise:** one genome build, one gene ID system, one cancer taxonomy (OncoTree), one tissue/cell ontology.
3. **Link:** tumour <-> normal tissue <-> cell of origin <-> driver genes <-> protein structure (AlphaFold) <-> dependencies <-> drugs <-> trials.
4. **Filter and annotate:** remove germline noise using gnomAD; call drivers vs passengers with established methods and show the method.
5. **Summarise:** precomputed per-cancer, per-gene, per-pathway cards, so the app never ships raw patient-level data to the browser.
6. **Quality gates:** known-answer tests (e.g. BRAF V600E in melanoma, KRAS in pancreatic, BCR-ABL in CML, TP53 across many types, EGFR in lung adenocarcinoma, APC in colorectal) must reproduce before release.

## 4. What the app shows: tumour vs normal at every scale
| Scale | Comparison |
|---|---|
| Genome | mutations, structural changes, copy-number gains/losses, whole-genome duplication, chromothripsis, viral integrations (HPV, HBV), tumour mutation burden |
| Mutational signatures | the "fingerprint" of cause (UV in melanoma, tobacco in lung, ageing, repair defects) |
| Non-coding | regulatory and promoter changes (e.g. TERT promoter), predicted with AlphaGenome-style models |
| Epigenome | methylation and chromatin differences from normal tissue |
| Expression | tumour vs matched normal, per gene and per pathway |
| Protein | changed structures (AlphaFold + variant scoring), activated/inactivated proteins, phosphorylation |
| Cells | cancer cell types and states; immune and stromal cells around the tumour (microenvironment) |
| Tissue / organ | where it starts, how it grows, where it spreads (metastasis routes) on the 3D body |
| Evolution | clones and subclones growing over time, branching and resistance |
| Patient populations | subtypes, incidence, survival (statistics, not personal prediction) |

Organised through the **Hallmarks of Cancer** (sustained growth signals, evading growth suppressors, resisting cell death, unlimited replication, angiogenesis, invasion/metastasis, genome instability, inflammation, altered metabolism, immune evasion) so users see *why* a mutation matters.

## 5. Experiments users can run (the playground)
1. **Compare:** any cancer vs its normal tissue; any two cancers; same cancer across subtypes or ages (child vs adult).
2. **Find the drivers:** ranked list of genes and non-coding regions that push the cancer, with evidence.
3. **Find the weak spots (dependencies):** genes the cancer needs but normal cells do not (DepMap + normal expression); the core "selective vulnerability" idea.
4. **Knock out / inhibit / activate:** simulate removing or blocking a gene or protein; see effect on cancer cell models and on healthy-tissue models.
5. **Drug test:** choose a drug or design a compound (Drug Discovery Lab, section 4B of the main plan); predict effect on the tumour and the **off-target and normal-tissue risk map**.
6. **Combinations:** pair drugs or targets (including known resistance escape routes); rank by predicted cancer-kill vs healthy-cell damage; show synergy and antagonism with uncertainty.
7. **Resistance evolution:** run a tumour population under treatment and watch resistant clones emerge (evolution engine); test dosing patterns (continuous vs adaptive).
8. **Immune response:** model neoantigens (new tumour proteins the immune system could see), checkpoint blockade, and why some tumours stay hidden; MHC binding predictions with stated limits.
9. **Prevention and cause:** change exposures (UV, smoking, viruses, diet, ageing) and see how mutation signatures and risk shift at population level.
10. **Early detection concepts:** which changes appear first and are detectable (e.g. circulating tumour DNA signals), as a research view.
11. **Challenge mode:** curated problems ("find a vulnerability in this pancreatic tumour that spares normal pancreas"), scored against real published findings so users learn what is realistic.

## 6. Models and methods (stacked, each validated and labelled)
- **Sequence to function:** AlphaGenome-style regulatory and splicing prediction; variant effect scoring (AlphaMissense-class, ESM-class).
- **Structure:** AlphaFold DB structures; pocket finding; docking and co-folding affinity (open models first).
- **Cell level:** gene-network models, flux-balance metabolism models of cancer cells, dependency prediction from DepMap with machine learning.
- **Single-cell:** foundation-style single-cell models, with the benchmark scores shown.
- **Tumour evolution:** forward population simulation (clonal growth, selection, resistance).
- **Pharmacology:** drug-response models trained on GDSC/PRISM; toxicity and off-target estimation across the proteome and normal tissues.
- **Immunology:** neoantigen prediction and MHC binding.
- **Statistics:** proper multiple-testing control, held-out validation, confidence intervals; models report where they were validated and where they were not.

Plug-in design: every model sits behind one interface (inputs, outputs, evidence level, benchmark accuracy), so better models can be swapped in as science moves.

## 7. UI/UX (extends the main UX plan)
- **Body-first entry:** a 3D human; tap any organ to see its cancers. Cancers glow by incidence; spread routes animate.
- **Side-by-side "Tumour vs Normal" view** everywhere: split screen with a synchronised camera, differences highlighted.
- **Discover mode:** "the cell that forgot to stop": cells with brake and accelerator toggles; a friendly guardian (immune cell) game; no scary imagery, no survival numbers for kids.
- **Explore mode:** guided stories ("how skin cancer starts with sunlight"), plain-language cards, interactive hallmarks.
- **Lab mode:** cohort browser (filter by type, subtype, mutation, stage), oncoprint, survival curves (Kaplan-Meier), signature plots, volcano plots, dependency maps, scriptable queries, batch analyses, exports (CSV, VCF, MAF, figures).
- **Sensitivity of the topic:** gentle tone, no alarmist graphics, and every screen about outcomes links to credible support resources. Statistics shown at population level, with a clear note that they cannot predict any individual.
- **Evidence labels** on every output (measured / validated model / prediction).
- **Reproducibility:** every analysis stored as a notebook (data versions, parameters, seeds) that can be re-run and shared.

## 8. Ethics, safety and honesty
- **No medical advice, diagnosis or treatment recommendations.** Clear, repeated, not buried. Links to oncologists and cancer charities for people affected.
- **"Cure" language banned for predictions.** Output says "candidate", "hypothesis", "ranked prediction".
- **Patient privacy:** only open-access and properly approved data; controlled-access datasets (e.g. dbGaP, ICGC controlled tier) only through official application and never redistributed; no personal-genome upload; aggregate summaries in the shipped app.
- **Data use agreements** respected per dataset; a legal review before launch.
- **Dual-use:** drug and compound tooling follows the main plan's guardrails (therapeutic framing; no toxin optimisation, synthesis routes or ordering exports).
- **Fairness:** most cancer genomics comes from people of European ancestry; show ancestry composition of every dataset, warn when results may not generalise, and prioritise adding diverse datasets (e.g. African and Asian cohorts, H3Africa, GENIE contributors).
- **Credit and licensing:** full attribution page; COSMIC, OncoKB, KEGG, DrugBank handled as licensed add-ons, with the free core fully functional without them.
- **Expert review:** an advisory panel of oncologists, cancer geneticists and bioinformaticians approves each release's content and wording.

## 9. Validation plan
1. **Reproduce known biology** (drivers, signatures, subtype splits, known drug-target pairs) against published results.
2. **Benchmark dependencies:** hold out cell lines; check predicted vulnerabilities against screens.
3. **Retrospective drug tests:** predict responses for drugs with known outcomes; report accuracy honestly, including failures.
4. **Blind challenge sets** created with outside researchers.
5. **User testing** with real clinicians, researchers, students and children for each mode.
6. **Regression suite:** every data update re-runs all known-answer tests.

## 10. Architecture additions
- New `cancer-core` crate in the Rust engine: cohort store, signature engine, driver-calling wrappers, clone-evolution simulator.
- Columnar store (Parquet/DuckDB) for cohort-scale queries on desktop, summaries on mobile; server-side compute optional for heavy jobs.
- Same data manifest, plug-in model interface and notebook format as Genome Lab.
- Offline starter pack (top 10 cancers), the rest downloaded on demand.

## 11. Phases

| Phase | Output | Est. |
|---|---|---|
| C0. Data spike | Ingest TCGA (one cancer, e.g. melanoma) + GTEx normal; show tumour vs normal on one gene; reproduce BRAF V600E | 3 wks |
| C1. Taxonomy and links | OncoTree <-> Uberon <-> Cell Ontology <-> genes <-> proteins; body-first navigation | 3 wks |
| C2. All TCGA + PCAWG | 33+ types harmonised, driver calls, signatures, summaries | 6 wks |
| C3. Tumour vs Normal views | Split-screen comparison at every scale, hallmarks view | 5 wks |
| C4. Vulnerabilities | DepMap dependencies, selective-vulnerability finder, known drug-target links | 5 wks |
| C5. Drug and combination lab | Connect Drug Discovery Lab; response models; normal-tissue risk map; combinations | 6 wks |
| C6. Evolution and resistance | Clonal simulator, treatment scenarios | 4 wks |
| C7. Immune module | Neoantigens, checkpoint models, microenvironment | 5 wks |
| C8. Paediatric and rare | TARGET/PeCan, small-data safeguards | 3 wks |
| C9. Challenges and lessons | Curated problems scored against literature; Discover/Explore content | 4 wks |
| C10. Validation and review | Benchmarks, advisory-panel review, legal/licence audit, diverse-data audit | 5 wks |

About **12-13 months** for a small team, partly parallel with the main app. Rough estimate, not measured. Ship C0-C4 first as "Cancer Explorer", then add the experiment labs.

## 12. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Overpromising ("cure") | Banned wording, evidence labels, expert review, visible validation failures |
| Controlled-access data | Use open tiers first; apply officially for controlled data; never redistribute |
| Dataset bias (ancestry, cancer types) | Show composition, warn, add diverse cohorts |
| Predictions poor for rare cancers | "Small data" warnings; hide scores below minimum sample size |
| Cell-line results do not carry to patients | State it plainly on every dependency and drug result |
| Licence limits (COSMIC, OncoKB, KEGG) | Free core without them; licensed add-ons |
| Emotional impact on users | Gentle tone, support links, no individual predictions |
| Scale of data | Summaries, columnar store, lazy download |

## 13. Definition of done (v1)
- Every OncoTree main type browsable from a 3D body, tumour vs normal at genome, expression and protein level.
- Drivers, signatures, subtypes and dependencies for all TCGA/PCAWG cancers.
- Drug/target experiments with normal-tissue risk and evidence labels; resistance simulator.
- Known-answer test suite green; advisory-panel sign-off; full licence and ethics audit.
- Works in Discover, Explore and Lab modes on all platforms.

## 14. First tasks
1. Pick the starter cancer (melanoma: clear signature, famous driver) and pull TCGA-SKCM + GTEx skin.
2. Build the tumour-vs-normal view for BRAF.
3. Draft the evidence-label wording and the "not medical advice" copy with a clinician's review.
4. Write the data manifest template and licence checklist.
