# Genome Lab: build status

The plan in this folder became a working app. Code, issues and releases live in its own public repo: https://github.com/gee-highness/genome_lab (Apache-2.0, branch `build/full`).

## What exists
- Rust workspace: `genome-core` (teaching models), `genome-data` (public data client, offline cache and bundled snapshot), `genome-api` (JSON ops shared by every front end), `genome-wasm`, `genome-cli`.
- Tauri v2 desktop app with Gene lab, Inheritance (Cross lab), Labs (18 labs), Learn (21 lessons, 63 questions, syllabus picker, progress export), Evolution, Cancer and Medicine tabs.
- Live sources: AlphaFold DB, Ensembl, UniProt, ESMFold, cBioPortal, ChEMBL, ClinVar; offline mode verified with the network cut.
- Plan for schools and institutions: `docs/UPDATED_PLAN.md` in that repo.

## Not done yet
Tree-lab sequences in the offline bundle, genome browser, SCORM/printables, PWA, accessibility audit, translations of new labs, website update. Nothing is merged to `main` there until the release gate passes.
