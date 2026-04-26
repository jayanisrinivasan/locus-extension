# Locus Privacy Policy

Locus is a browser extension for DNA synthesis screening. This policy describes how the extension handles data.

## Data Collected

Locus does not collect, store, or transmit any personal data to servers controlled by this project. The extension processes the following data locally on your device:

- Researcher names and institutional affiliations entered into the search form
- API keys for Gemini and NCBI (stored locally in Chrome's built-in storage)
- A screening log of past searches (stored locally in Chrome's built-in storage)

## Data Transmitted

When you run a search, Locus sends the researcher name and institution to the following third-party APIs on your behalf:

- **ORCID Public API** (orcid.org) — to retrieve researcher publication profiles
- **NCBI PubMed API** (ncbi.nlm.nih.gov) — to retrieve publication details and organism annotations
- **NCBI PubTator3 API** (ncbi.nlm.nih.gov) — to identify organisms in publications
- **Google Gemini API** (googleapis.com) — if a Gemini API key is configured, to generate plain-English summaries

Each of these services has its own privacy policy. No data is sent to any server controlled by this project.

## Data Storage

API keys and screening logs are stored locally in your browser using Chrome's built-in storage API. This data never leaves your device except as described above. You can clear all stored data at any time by clicking Clear in the screening log panel or by removing the extension.

## Data Sharing

Locus does not share any data with third parties beyond the API calls described above. No analytics, tracking, or telemetry of any kind is used.

## Contact

For questions about this privacy policy, please open an issue on the [GitHub repository](https://github.com/jayanisrinivasan/locus-extension).
