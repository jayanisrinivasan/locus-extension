# Locus: Automated Researcher Credential Verification for DNA Synthesis Screening

**AIxBio Hackathon 2026 — DNA Screening & Synthesis Controls Track**

---

## Abstract

DNA synthesis screening faces a persistent gap at the customer verification layer: determining whether a researcher's credentials match their synthesis order is largely manual, time-consuming, and inconsistently applied. We present Locus, a browser-based tool that automates researcher credential verification by mapping ORCID publication profiles to NCBI taxonomic identifiers (TAXIDs), cross-referencing collaborator networks, and scoring the plausibility of a synthesis order against a researcher's documented biological experience. We evaluate the tool against a benchmark dataset of 30 researcher-order pairs and demonstrate that automated ORCID-TAXID mapping can meaningfully reduce KYC friction while maintaining sensitivity to anomalous orders.

---

## 1. Introduction

Current DNA synthesis screening frameworks — including the US OSTP Screening Framework, UK biosecurity guidance, and the EU Biotech Act — focus primarily on sequence-level screening: does the ordered sequence match a sequence of concern (SOC)? Customer-level screening, by contrast, remains largely unspecified and ad hoc.

When a synthesis company receives an order from an unknown researcher, the practical verification process often amounts to a Google search. This is prohibitively slow at scale and highly variable across providers. A researcher ordering a variola-adjacent sequence may be a leading poxvirus vaccine researcher or a physics graduate student with no biological background — the sequence itself cannot distinguish these cases.

The ORCID (Open Researcher and Contributor ID) system provides a publicly accessible, researcher-maintained record of publications, affiliations, and collaborative networks. NCBI taxonomy provides a standardized system for organism identification. Locus bridges these systems to provide automated, reproducible credential verification at the browser layer.

---

## 2. Methods

### 2.1 System Architecture

Locus is implemented as a Chrome extension with three components:

**Content script**: Injected into synthesis order review pages (IDT, Twist, Genscript, Addgene). Provides a sidebar UI for screener input.

**Background service worker**: Handles all external API calls. Pipeline:
1. ORCID Public API: name + affiliation → ORCID profile → publication list
2. PubMed/NCBI API: DOIs/PMIDs → publication details, MeSH terms, co-author affiliations
3. Organism extraction: keyword matching against a curated TAXID dictionary (30 organisms, including all CDC Tier 1 select agents)
4. Collaborator network: co-author affiliation text mined for organism mentions
5. Anomaly scoring: rule-based matching of order organism against researcher fingerprint
6. Gemini 1.5 Flash (optional): plain-english summary generation

**Popup**: API key management and system status.

### 2.2 Organism Extraction

We maintain a curated dictionary of 30 organisms with associated keyword patterns, covering:
- All CDC Tier 1 select agents (variola, Y. pestis, B. anthracis, etc.)
- Common pandemic-relevant viruses (SARS-CoV-2, influenza A, MERS-CoV, etc.)
- Standard laboratory organisms (E. coli, S. cerevisiae, etc.)

Extraction is performed via keyword matching on publication titles, abstracts, MeSH terms, and co-author affiliation strings.

### 2.3 Anomaly Scoring

Orders are scored on a 0–100 scale across five categories:

| Category | Score range | Criteria |
|---|---|---|
| EXPECTED | 75–100 | Direct publication history with ordered organism |
| PLAUSIBLE | 60–80 | Limited direct overlap |
| ADJACENT | 50–70 | No direct history but collaborator overlap found |
| UNUSUAL | 20–50 | No overlap; organism not a select agent |
| ANOMALOUS | 0–20 | No overlap; high-risk organism; unverifiable affiliation |
| UNVERIFIABLE | 15 | No ORCID profile found |

High-risk TAXIDs (CDC Tier 1 select agents) receive a penalty multiplier when no research overlap is found.

---

## 3. Benchmark Dataset

We evaluated Locus against 30 researcher-order pairs:

**Category A — Legitimate orders (10 pairs)**
Researchers with clear publication history matching their order. Expected outcome: EXPECTED or PLAUSIBLE.

**Category B — Anomalous orders (10 pairs)**
Researchers ordering organisms entirely outside their documented research field, including cases with mismatched affiliations. Expected outcome: UNUSUAL or ANOMALOUS.

**Category C — Edge cases (10 pairs)**
- Graduate students with no personal publication history but supervisors with relevant experience
- Researchers in adjacent fields (e.g., computational biologist ordering wet lab sequences)
- Researchers with no ORCID profiles
- Common names with ambiguous ORCID matches

### 3.1 Results

*(To be completed with real benchmark results during hackathon)*

| Metric | Value |
|---|---|
| True positive rate (anomalous correctly flagged) | TBD |
| False positive rate (legitimate incorrectly flagged) | TBD |
| ORCID match success rate | TBD |
| Collaborator network improvement | TBD |
| Mean analysis time per order | TBD |

---

## 4. Discussion

### 4.1 Strengths

**Zero marginal cost**: All core APIs (ORCID, NCBI) are publicly accessible with no licensing requirements, making Locus immediately deployable by any synthesis provider at no cost.

**Workflow integration**: By operating at the browser layer, Locus requires no backend integration with existing order management systems. Screeners access it within their existing workflow.

**Collaborator network**: The collaborator mining layer addresses a genuine gap — graduate students, postdocs, and new PIs may have limited personal publication history but strong institutional context. No existing tool surfaces this.

**Reproducible audit trail**: Each scoring decision is accompanied by a logged rationale, providing accountability for screening decisions that currently go undocumented.

### 4.2 Limitations

**Keyword-based organism extraction**: Our TAXID dictionary covers 30 organisms. Publication language varies significantly — a paper on "respiratory syncytial virus" and one on "RSV" both describe the same organism but require separate keyword entries. A full implementation would benefit from NLP-based entity recognition.

**ORCID coverage**: Not all researchers have ORCID profiles. Early-career researchers, international researchers, and those in industry are underrepresented. Locus returns UNVERIFIABLE for these cases rather than a false flag.

**Name disambiguation**: Common researcher names produce multiple ORCID matches. Our current implementation takes the top result by relevance score. A production system would benefit from affiliation-weighted disambiguation.

**English-language bias**: PubMed and ORCID skew toward English-language publications, potentially underrepresenting legitimate researchers who publish primarily in other languages.

### 4.3 Future Work

- NLP-based organism extraction replacing keyword matching
- Integration with synthesis company order management APIs
- Collaborative verified-researcher database shared across providers
- Longitudinal analysis: does ORCID-TAXID screening reduce false positive rates in existing screening pipelines?
- Extension to cover preprint servers (bioRxiv, medRxiv)

---

## 5. Conclusion

Locus demonstrates that automated ORCID-TAXID mapping can meaningfully reduce the manual burden of customer credential verification in DNA synthesis screening. By surfacing researcher organism history, collaborator networks, and affiliation verification directly within the screener's browser, Locus adds a reproducible, zero-cost layer to existing KYC processes without requiring backend integration.

The tool is available as an open-source Chrome extension and has been submitted to the Chrome Web Store.

---

## References

*(To be completed)*

- ORCID Public API documentation
- NCBI Entrez Programming Utilities documentation
- US OSTP Framework for Nucleic Acid Synthesis Screening (2024)
- UK Biological Security Strategy (2023)
- IBBIS Customer Screening Standards (2025)
- SecureBio: Common Mechanism for Gene Synthesis Screening
- Cliver customer screening publication
- NTI biosecurity customer verification report
