# Locus

**Automated researcher credential verification for DNA synthesis screening.**

A Chrome extension that sits on synthesis order review pages (IDT, Twist, Genscript, Addgene) and instantly answers the question every screener is manually googling:

> *"Is this researcher who they say they are — and does this order make sense for them?"*

Built for the [AIxBio Hackathon 2026](https://aisafety.com).

---

## What it does

When a screener is reviewing an order, Locus automatically:

1. **Finds the researcher's ORCID profile** — by name + institution, no manual lookup
2. **Pulls their full publication history** — via ORCID + PubMed APIs
3. **Maps publications to organism TAXIDs** — identifies every organism they've legitimately worked with
4. **Checks the collaborator network** — a grad student with no personal history may have a PI with 40 papers on the ordered organism
5. **Scores the order against their fingerprint** — from EXPECTED → PLAUSIBLE → ADJACENT → UNUSUAL → ANOMALOUS
6. **Generates a plain-english summary** — powered by Gemini AI (optional)

---

## Anomaly Score Labels

| Label | Meaning |
|---|---|
| ✅ EXPECTED | Researcher has direct publication history with ordered organism |
| 🟢 PLAUSIBLE | Some publication overlap found |
| 🟡 ADJACENT | No direct experience but collaborators have relevant history |
| 🟠 UNUSUAL | No research overlap, order is unexpected |
| 🔴 ANOMALOUS | No overlap + high-risk organism + unverifiable affiliation |
| ⚪ UNVERIFIABLE | No ORCID profile found |

---

## APIs Used (all free)

| API | Purpose | Key required? |
|---|---|---|
| [ORCID Public API](https://pub.orcid.org) | Researcher lookup + publication list | No |
| [NCBI PubMed](https://eutils.ncbi.nlm.nih.gov) | Publication details + MeSH terms | Optional (free) |
| [Gemini 1.5 Flash](https://aistudio.google.com) | Plain-english AI summary | Optional (free) |

Total cost to run: **$0**

---

## Installation (Developer Mode)

1. Clone this repo
2. Go to `chrome://extensions`
3. Enable **Developer mode** (top right toggle)
4. Click **Load unpacked**
5. Select the `locus/` folder
6. Click the Locus icon → add your Gemini API key (optional)

### Getting API keys

- **Gemini** (for AI summaries): [aistudio.google.com](https://aistudio.google.com) → Get API key → free
- **NCBI** (for higher rate limits): [ncbi.nlm.nih.gov/account](https://www.ncbi.nlm.nih.gov/account/) → free

---

## Supported Sites

Locus auto-activates on:
- `idtdna.com`
- `twistbioscience.com`
- `genscript.com`
- `addgene.org`

The popup also works manually on any page.

---

## File Structure

```
locus/
├── manifest.json          # Extension config
├── popup.html             # Settings popup
├── popup.js               # Popup logic
├── icons/                 # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── src/
    ├── background.js      # API calls: ORCID, NCBI, Gemini + scoring
    ├── content.js         # Sidebar injection into synthesis sites
    └── sidebar.css        # Sidebar styles
```

---

## How the scoring works

**Direct match** (researcher has published on ordered organism) → EXPECTED / PLAUSIBLE

**Collaborator match** (no personal history but collaborators have worked with organism) → ADJACENT

**No match** (organism not found in any publications or collaborations) → UNUSUAL or ANOMALOUS depending on whether the organism is a select agent / high-risk pathogen

**Not found** (no ORCID profile) → UNVERIFIABLE

High-risk organism TAXIDs (select agents) are weighted more heavily — a researcher with no experience ordering variola scores lower than one ordering E. coli outside their field.

---

## Research report

See `RESEARCH_REPORT.md` for the full methodology, benchmark dataset, and findings.

---

## Built with

- ORCID Public API
- NCBI Entrez / PubMed API
- Google Gemini 1.5 Flash
- Vanilla JS (no frameworks — keeps the extension lightweight)

---

## License

MIT
