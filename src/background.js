// Locus - Background Service Worker
// Handles all API calls to ORCID, NCBI, and Gemini

const NCBI_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const ORCID_BASE = "https://pub.orcid.org/v3.0";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

// ─── ORCID ────────────────────────────────────────────────────────────────────

// ─── AFFILIATION NORMALIZER ──────────────────────────────────────────────────

function normalizeAffiliation(affiliation) {
  if (!affiliation) return [];
  const aff = affiliation.toLowerCase().trim();

  // Build list of search variants to try
  const variants = [affiliation]; // original always first

  // Common abbreviation expansions
  const expansions = {
    "mit": "Massachusetts Institute of Technology",
    "nih": "National Institutes of Health",
    "cdc": "Centers for Disease Control",
    "who": "World Health Organization",
    "ucsf": "University of California San Francisco",
    "ucla": "University of California Los Angeles",
    "ucsd": "University of California San Diego",
    "ucb": "University of California Berkeley",
    "jhu": "Johns Hopkins University",
    "jhu": "Johns Hopkins University",
    "johns hopkins": "Johns Hopkins University",
    "harvard": "Harvard University",
    "stanford": "Stanford University",
    "oxford": "University of Oxford",
    "cambridge": "University of Cambridge",
    "yale": "Yale University",
    "columbia": "Columbia University",
    "nyu": "New York University",
    "unc": "University of North Carolina",
    "uva": "University of Virginia",
    "uw": "University of Washington",
    "umich": "University of Michigan",
    "penn": "University of Pennsylvania",
    "upenn": "University of Pennsylvania",
    "pitt": "University of Pittsburgh",
    "cmu": "Carnegie Mellon University",
    "caltech": "California Institute of Technology",
    "duke": "Duke University",
    "emory": "Emory University",
    "mayo": "Mayo Clinic",
    "mgh": "Massachusetts General Hospital",
    "sloan kettering": "Memorial Sloan Kettering",
    "mskcc": "Memorial Sloan Kettering Cancer Center",
    "broad": "Broad Institute",
    "sanger": "Wellcome Sanger Institute",
    "ebi": "European Bioinformatics Institute",
    "embl": "European Molecular Biology Laboratory",
    "max planck": "Max Planck Institute",
    "pasteur": "Institut Pasteur",
    "charité": "Charite Berlin",
    "charite": "Charite Universitatsmedizin Berlin",
    "karolinska": "Karolinska Institute",
    "toronto": "University of Toronto",
    "mcgill": "McGill University",
    "ubc": "University of British Columbia",
    "melbourne": "University of Melbourne",
    "sydney": "University of Sydney",
    "nus": "National University of Singapore",
    "tsinghua": "Tsinghua University",
    "peking": "Peking University",
    "tokyo": "University of Tokyo",
  };

  // Check if input matches any abbreviation
  for (const [abbr, full] of Object.entries(expansions)) {
    if (aff === abbr || aff.includes(abbr)) {
      variants.push(full);
    }
  }

  // Also try stripping common suffixes to get shorter version
  const stripped = affiliation
    .replace(/(university|institute|college|school|center|centre|hospital|department|dept\.?)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (stripped && stripped !== affiliation && stripped.length > 3) {
    variants.push(stripped);
  }

  return [...new Set(variants)]; // deduplicate
}

async function searchORCID(name, affiliation, affVariants = []) {
  // Parse name into parts for structured search
  const parts = name.trim().split(/\s+/);
  const firstName = parts[0] || "";
  const lastName = parts[parts.length - 1] || "";

  // affVariants passed in from analyzeResearcher

  // Try multiple search strategies in order
  const strategies = [
    // Strategy 1: structured family + given name search
    `family-name:${lastName}+AND+given-names:${firstName}`,
    // Strategy 2: full name text search
    `${encodeURIComponent(name)}`,
    // Strategy 3: last name only if two-word name
    parts.length >= 2 ? `family-name:${lastName}` : null
  ].filter(Boolean);

  for (const query of strategies) {
    try {
      const url = `${ORCID_BASE}/search/?q=${query}&rows=10`;
      const res = await fetch(url, {
        headers: {
          "Accept": "application/vnd.orcid+json",
          "User-Agent": "Locus/1.0 (biosecurity-research-tool)"
        }
      });

      if (!res.ok) continue;
      const data = await res.json();

      // ORCID search returns { "expanded-result": [...] } or { "result": [...] }
      const expandedResults = data?.["expanded-result"] || [];
      const basicResults = data?.["result"] || [];

      if (expandedResults.length > 0) {
        const mapped = expandedResults.map(r => ({
          orcid: r["orcid-id"],
          name: `${r["given-names"] || ""} ${r["family-names"] || ""}`.trim(),
          affiliation: r["institution-name"]?.[0] || null,
          email: r["email"]?.[0] || null
        }));

        // If affiliation given, rank by affiliation match using all variants
        if (affiliation && mapped.length > 1) {
          const affVariantsLower = affVariants.map(v => v.toLowerCase());
          mapped.sort((a, b) => {
            const affA = a.affiliation?.toLowerCase() || "";
            const affB = b.affiliation?.toLowerCase() || "";
            const aMatch = affVariantsLower.some(v => affA.includes(v) || v.includes(affA)) ? -1 : 0;
            const bMatch = affVariantsLower.some(v => affB.includes(v) || v.includes(affB)) ? -1 : 0;
            return aMatch - bMatch;
          });
        }

        return mapped;
      }

      // Fallback: basic result format just has orcid-identifier
      if (basicResults.length > 0) {
        return basicResults.map(r => ({
          orcid: r["orcid-identifier"]?.path,
          name: name, // use input name as fallback
          affiliation: null,
          email: null
        })).filter(r => r.orcid);
      }

    } catch (e) {
      console.warn(`ORCID strategy failed: ${query}`, e);
      continue;
    }
  }

  return []; // no results found across all strategies
}

async function getORCIDWorks(orcidId) {
  const url = `${ORCID_BASE}/${orcidId}/works`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" }
  });
  if (!res.ok) throw new Error("ORCID works fetch failed");
  const data = await res.json();

  const works = data?.group || [];
  return works.map(g => {
    const summary = g["work-summary"]?.[0];
    return {
      title: summary?.title?.title?.value || "",
      year: summary?.["publication-date"]?.year?.value || null,
      doi: summary?.["external-ids"]?.["external-id"]
        ?.find(e => e["external-id-type"] === "doi")
        ?.["external-id-value"] || null,
      pmid: summary?.["external-ids"]?.["external-id"]
        ?.find(e => e["external-id-type"] === "pmid")
        ?.["external-id-value"] || null
    };
  });
}

async function getORCIDEmployment(orcidId) {
  const url = `${ORCID_BASE}/${orcidId}/employments`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" }
  });
  if (!res.ok) return [];
  const data = await res.json();
  const summaries = data?.["affiliation-group"]?.flatMap(g =>
    g?.summaries?.map(s => s?.["employment-summary"]) || []
  ) || [];
  return summaries.map(s => ({
    organization: s?.organization?.name || null,
    role: s?.["role-title"] || null,
    current: !s?.["end-date"]
  }));
}

// ─── NCBI / PUBMED ───────────────────────────────────────────────────────────

async function getPubMedIDsFromDOIs(dois) {
  if (!dois.length) return [];
  const query = dois.map(d => `${d}[doi]`).join(" OR ");
  const url = `${NCBI_BASE}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=50&retmode=json`;
  const res = await fetch(url);
  const data = await res.json();
  return data?.esearchresult?.idlist || [];
}

async function getPubMedDetails(pmids) {
  if (!pmids.length) return [];
  const ids = pmids.slice(0, 30).join(",");
  const url = `${NCBI_BASE}/efetch.fcgi?db=pubmed&id=${ids}&retmode=xml`;
  const res = await fetch(url);
  const text = await res.text();
  return parsePubMedXML(text);
}

function extractXmlTag(xml, tag) {
  const results = [];
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
  let m;
  while ((m = re.exec(xml)) !== null) {
    results.push(m[1].replace(/<[^>]+>/g, "").trim());
  }
  return results;
}

function extractXmlBlocks(xml, tag) {
  const results = [];
  const re = new RegExp(`<${tag}[\\s>][\\s\\S]*?<\\/${tag}>`, "gi");
  let m;
  while ((m = re.exec(xml)) !== null) {
    results.push(m[0]);
  }
  return results;
}

function parsePubMedXML(xml) {
  const articles = extractXmlBlocks(xml, "PubmedArticle");
  const currentYear = new Date().getFullYear();

  return articles.map(article => {
    const titles = extractXmlTag(article, "ArticleTitle");
    const title = titles[0] || "";

    const abstracts = extractXmlTag(article, "AbstractText");
    const abstract = abstracts.join(" ");

    const meshTerms = extractXmlTag(article, "DescriptorName");
    const keywords = extractXmlTag(article, "Keyword");

    // Extract publication year for recency weighting
    const years = extractXmlTag(article, "Year");
    const pubYear = parseInt(years[0]) || currentYear;
    const yearsAgo = currentYear - pubYear;

    // Recency weight: recent papers weighted more heavily
    // Papers from last 5 years: weight 1.0
    // Papers 5-10 years old: weight 0.7
    // Papers 10-20 years old: weight 0.4
    // Papers 20+ years old: weight 0.2
    const recencyWeight = yearsAgo <= 5 ? 1.0
      : yearsAgo <= 10 ? 0.7
      : yearsAgo <= 20 ? 0.4
      : 0.2;

    // Extract authors with affiliations
    const authorBlocks = extractXmlBlocks(article, "Author");
    const coAuthors = authorBlocks.map(a => ({
      lastName: extractXmlTag(a, "LastName")[0] || "",
      foreName: extractXmlTag(a, "ForeName")[0] || "",
      affiliation: extractXmlTag(a, "Affiliation")[0] || ""
    }));

    return { title, abstract, meshTerms, keywords, coAuthors, pubYear, recencyWeight };
  });
}

// ─── TAXONOMY EXTRACTION ─────────────────────────────────────────────────────

// MeSH term to TAXID mapping for primary signal extraction
const MESH_TO_TAXID = {
  // Dangerous pathogens
  "variola virus": "10255", "smallpox": "10255",
  "yersinia pestis": "632", "plague": "632",
  "bacillus anthracis": "1392", "anthrax": "1392",
  "ebola virus": "186538", "ebolavirus": "186538",
  "marburg virus": "11269", "marburgvirus": "11269",
  "clostridium botulinum": "1491", "botulinum toxin": "1491",
  "francisella tularensis": "263", "tularemia": "263",
  "brucella": "234", "brucellosis": "234",
  "monkeypox virus": "10244", "mpox": "10244",
  "nipah virus": "121791", "hendra virus": "11234",
  // Respiratory viruses
  "influenza a virus": "11520", "influenza a": "11520",
  "sars-cov-2": "2697049", "covid-19": "2697049", "severe acute respiratory syndrome coronavirus 2": "2697049",
  "sars coronavirus": "694009", "sars-cov": "694009",
  "middle east respiratory syndrome coronavirus": "1335626", "mers-cov": "1335626",
  // Common research
  "homo sapiens": "9606", "humans": "9606",
  "mus musculus": "10090", "mice": "10090",
  "rattus norvegicus": "10116", "rats": "10116",
  "escherichia coli": "562",
  "saccharomyces cerevisiae": "4932",
  "drosophila melanogaster": "7227",
  "caenorhabditis elegans": "6239",
  "danio rerio": "7955", "zebrafish": "7955",
  "hiv": "11676", "hiv-1": "11676", "hiv infections": "11676",
  "hepatitis b virus": "10407", "hepatitis c virus": "11103",
  "dengue virus": "12637", "zika virus": "64320",
  "mycobacterium tuberculosis": "1773", "tuberculosis": "1773",
  "staphylococcus aureus": "1280",
  "pseudomonas aeruginosa": "287",
  "arabidopsis thaliana": "3702",
};

function extractOrganismsFromMeshPrimary(meshTerms) {
  const found = [];
  for (const term of meshTerms) {
    const lower = term.toLowerCase().trim();
    const taxid = MESH_TO_TAXID[lower];
    if (taxid && !found.find(f => f.taxid === taxid)) {
      found.push({ name: TAXID_TO_NAME[taxid] || term, taxid });
    }
  }
  return found;
}

// Maps common TAXIDs returned by PubTator to human-readable names
const TAXID_TO_NAME = {
  "9606": "Homo sapiens",
  "10090": "Mus musculus",
  "10116": "Rattus norvegicus",
  "7227": "Drosophila melanogaster",
  "6239": "Caenorhabditis elegans",
  "7955": "Danio rerio",
  "4932": "Saccharomyces cerevisiae",
  "562": "Escherichia coli",
  "1773": "Mycobacterium tuberculosis",
  "1280": "Staphylococcus aureus",
  "287": "Pseudomonas aeruginosa",
  "11676": "HIV",
  "11520": "Influenza A",
  "2697049": "SARS-CoV-2",
  "694009": "SARS-CoV",
  "1335626": "MERS-CoV",
  "186538": "Ebola virus",
  "11269": "Marburg virus",
  "10255": "Variola virus",
  "632": "Yersinia pestis",
  "1392": "Bacillus anthracis",
  "263": "Francisella tularensis",
  "234": "Brucella",
  "1491": "Botulinum toxin",
  "121791": "Nipah virus",
  "11234": "Hendra virus",
  "10244": "Monkeypox virus",
  "10407": "Hepatitis B",
  "11103": "Hepatitis C",
  "12637": "Dengue virus",
  "64320": "Zika virus",
  "3702": "Arabidopsis thaliana",
  "4577": "Zea mays",
  "4113": "Solanum tuberosum",
  "29760": "Vitis vinifera",
  "9913": "Bos taurus",
  "9823": "Sus scrofa",
  "9031": "Gallus gallus",
  "9544": "Macaca mulatta",
  "9483": "Callithrix jacchus",
};

const ORGANISM_KEYWORDS = [
  // ── SELECT AGENTS & DANGEROUS PATHOGENS ──────────────────────────────────
  { name: "Variola virus", taxid: "10255", keywords: [
    "variola", "smallpox", "variola major", "variola minor", "orthopoxvirus", "poxvirus"
  ]},
  { name: "Yersinia pestis", taxid: "632", keywords: [
    "yersinia pestis", "y. pestis", "plague", "bubonic plague", "pneumonic plague", "yersinia"
  ]},
  { name: "Bacillus anthracis", taxid: "1392", keywords: [
    "bacillus anthracis", "b. anthracis", "anthrax", "anthrax toxin", "protective antigen"
  ]},
  { name: "Ebola virus", taxid: "186538", keywords: [
    "ebola", "ebolavirus", "ebov", "filovirus", "viral hemorrhagic fever",
    "zaire ebolavirus", "sudan ebolavirus", "ebola hemorrhagic"
  ]},
  { name: "Marburg virus", taxid: "11269", keywords: [
    "marburg", "marv", "marburgvirus", "filovirus", "marburg hemorrhagic"
  ]},
  { name: "Botulinum toxin", taxid: "1491", keywords: [
    "botulinum", "clostridium botulinum", "botox", "botulinum neurotoxin",
    "bont", "botulin", "clostridium"
  ]},
  { name: "Francisella tularensis", taxid: "263", keywords: [
    "francisella", "tularemia", "tularensis", "rabbit fever", "deer fly fever"
  ]},
  { name: "Brucella", taxid: "234", keywords: [
    "brucella", "brucellosis", "brucella melitensis", "brucella abortus", "undulant fever"
  ]},

  // ── RESPIRATORY VIRUSES ───────────────────────────────────────────────────
  { name: "Influenza A", taxid: "11520", keywords: [
    "influenza a", "influenza virus a", "h1n1", "h5n1", "h3n2", "h7n9", "h9n2",
    "flu a", "influenza pandemic", "avian influenza", "swine influenza",
    "hemagglutinin", "neuraminidase", "influenza", "orthomyxovirus",
    "pandemic influenza", "seasonal influenza", "influenzavirus"
  ]},
  { name: "SARS-CoV-2", taxid: "2697049", keywords: [
    "sars-cov-2", "covid-19", "covid19", "coronavirus 2", "sars-coronavirus-2",
    "2019-ncov", "2019ncov", "omicron", "delta variant", "spike protein covid",
    "ace2 receptor", "covid", "sarscov2", "sars cov 2"
  ]},
  { name: "SARS-CoV", taxid: "694009", keywords: [
    "sars-cov", "sars coronavirus", "severe acute respiratory syndrome coronavirus",
    "sars", "sars-associated coronavirus"
  ]},
  { name: "MERS-CoV", taxid: "1335626", keywords: [
    "mers-cov", "mers coronavirus", "middle east respiratory syndrome",
    "middle east respiratory", "mers", "camel coronavirus", "dromedary coronavirus"
  ]},
  { name: "Nipah virus", taxid: "121791", keywords: [
    "nipah", "niv", "nipah virus", "paramyxovirus", "hendra nipah"
  ]},
  { name: "Hendra virus", taxid: "11234", keywords: [
    "hendra", "hev", "hendra virus", "equine morbillivirus"
  ]},
  { name: "Monkeypox virus", taxid: "10244", keywords: [
    "monkeypox", "mpox", "mpxv", "orthopoxvirus monkeypox"
  ]},

  // ── COMMON RESEARCH ORGANISMS ─────────────────────────────────────────────
  { name: "Escherichia coli", taxid: "562", keywords: [
    "e. coli", "escherichia coli", "e.coli", "ecoli", "k-12", "k12",
    "bl21", "dh5alpha", "enterobacteria", "gram-negative bacteria",
    "bacterial expression", "prokaryotic expression", "enterobacteriaceae"
  ]},
  { name: "Saccharomyces cerevisiae", taxid: "4932", keywords: [
    "saccharomyces", "yeast", "s. cerevisiae", "baker's yeast",
    "budding yeast", "yeast expression", "yeast two-hybrid"
  ]},
  { name: "Mus musculus", taxid: "10090", keywords: [
    "mouse model", "mus musculus", "murine", "mice", "mouse",
    "transgenic mouse", "knockout mouse", "mouse experiment",
    "rodent model", "inbred mouse"
  ]},
  { name: "Homo sapiens", taxid: "9606", keywords: [
    "human", "homo sapiens", "hek293", "hela", "human cell",
    "human genome", "human patient", "clinical trial", "human subject",
    "human disease", "human health", "hek 293", "human tissue",
    "human sample", "human study", "genomics", "human genetics",
    "whole genome sequencing", "exome", "genome-wide"
  ]},
  { name: "Arabidopsis thaliana", taxid: "3702", keywords: [
    "arabidopsis", "a. thaliana", "thale cress", "plant model"
  ]},
  { name: "Drosophila melanogaster", taxid: "7227", keywords: [
    "drosophila", "fruit fly", "d. melanogaster", "melanogaster"
  ]},
  { name: "HIV", taxid: "11676", keywords: [
    "hiv", "human immunodeficiency virus", "aids", "hiv-1", "hiv-2",
    "antiretroviral", "cd4", "viral load hiv", "hiv infection",
    "hiv replication", "hiv treatment", "retrovirus", "lentivirus",
    "hiv positive", "hiv/aids", "art therapy hiv", "highly active antiretroviral"
  ]},
  { name: "Hepatitis B", taxid: "10407", keywords: [
    "hepatitis b", "hbv", "hbsag", "hepatitis b virus",
    "hepatitis b surface antigen", "chronic hepatitis b"
  ]},
  { name: "Hepatitis C", taxid: "11103", keywords: [
    "hepatitis c", "hcv", "hepatitis c virus", "chronic hepatitis c",
    "hcv infection", "liver disease hcv"
  ]},
  { name: "Dengue virus", taxid: "12637", keywords: [
    "dengue", "denv", "dengue fever", "dengue hemorrhagic", "flavivirus dengue"
  ]},
  { name: "Zika virus", taxid: "64320", keywords: [
    "zika", "zikv", "zika virus", "zika infection", "microcephaly zika"
  ]},
  { name: "Pseudomonas aeruginosa", taxid: "287", keywords: [
    "pseudomonas aeruginosa", "p. aeruginosa", "pseudomonas",
    "cystic fibrosis pseudomonas", "pseudomonas infection"
  ]},
  { name: "Staphylococcus aureus", taxid: "1280", keywords: [
    "staphylococcus aureus", "s. aureus", "mrsa", "staph aureus",
    "methicillin resistant", "staphylococcal", "staph infection"
  ]},
  { name: "Mycobacterium tuberculosis", taxid: "1773", keywords: [
    "tuberculosis", "m. tuberculosis", "mtb", "mycobacterium tuberculosis",
    "tb", "mycobacteria", "pulmonary tuberculosis", "latent tuberculosis",
    "mycobacterium", "drug resistant tb", "multidrug resistant"
  ]},
  { name: "Caenorhabditis elegans", taxid: "6239", keywords: [
    "c. elegans", "caenorhabditis elegans", "nematode", "worm model"
  ]},
  { name: "Rattus norvegicus", taxid: "10116", keywords: [
    "rat model", "rattus norvegicus", "wistar rat", "sprague dawley", "rat experiment"
  ]},
  { name: "Danio rerio", taxid: "7955", keywords: [
    "zebrafish", "danio rerio", "zebrafish model", "zebrafish embryo"
  ]},
];

function extractOrganismsFromText(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  const found = [];

  for (const org of ORGANISM_KEYWORDS) {
    for (const kw of org.keywords) {
      if (lower.includes(kw)) {
        if (!found.find(f => f.taxid === org.taxid)) {
          found.push({ name: org.name, taxid: org.taxid });
        }
        break;
      }
    }
  }
  return found;
}

function extractOrganismsFromMesh(meshTerms) {
  const found = [];
  for (const term of meshTerms) {
    const orgs = extractOrganismsFromText(term);
    for (const o of orgs) {
      if (!found.find(f => f.taxid === o.taxid)) found.push(o);
    }
  }
  return found;
}

// ─── PUBTATOR NER ────────────────────────────────────────────────────────────
// PubTator3 annotates PubMed abstracts with standardized organism TAXIDs
// This replaces keyword-based extraction with NCBI's own NLP pipeline

async function getOrganismsFromPubTator(pmids) {
  if (!pmids || pmids.length === 0) return [];

  // PubTator3 API accepts up to 100 PMIDs at once
  const batch = pmids.slice(0, 50).join(",");
  const url = `https://www.ncbi.nlm.nih.gov/research/pubtator3-api/publications/export/biocjson?pmids=${batch}`;

  try {
    const res = await fetch(url, {
      headers: { "Accept": "application/json" }
    });
    if (!res.ok) return [];
    const data = await res.json();

    const organisms = [];
    const seen = new Set();

    // PubTator3 returns array under PubTator3 key
    const docs = data?.PubTator3 || (Array.isArray(data) ? data : []);

    for (const doc of docs) {
      for (const passage of (doc.passages || [])) {
        for (const ann of (passage.annotations || [])) {
          const type = ann?.infons?.type;
          const identifier = ann?.infons?.identifier;
          const text = ann?.text;

          if (type === "Species" && identifier && !seen.has(identifier)) {
            // identifier is NCBI taxonomy ID
            seen.add(identifier);

            // Map TAXID to known organism names
            const orgName = TAXID_TO_NAME[identifier] || text || `Organism (TAXID:${identifier})`;
            organisms.push({ name: orgName, taxid: identifier });
          }
        }
      }
    }

    console.log(`[Locus] PubTator found ${organisms.length} organisms from ${pmids.length} papers`);
    return organisms;

  } catch(e) {
    console.warn("[Locus] PubTator failed, falling back to keywords:", e.message);
    return [];
  }
}

// ─── DIRECT PUBMED ORGANISM SEARCH ──────────────────────────────────────────

async function searchPubMedDirectly(authorName, organismName) {
  // Search PubMed for papers by this author about this organism
  const nameParts = authorName.trim().split(/\s+/);
  const lastName = nameParts[nameParts.length - 1];
  const query = `${lastName}[Author] AND (${organismName}[MeSH] OR ${organismName}[Title/Abstract])`;
  const url = `${NCBI_BASE}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=5&retmode=json`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    const count = parseInt(data?.esearchresult?.count || "0");
    return count > 0;
  } catch(e) {
    return false;
  }
}

async function searchPubMedByORCID(orcidId, organismName) {
  // Search PubMed using ORCID identifier directly
  const query = `${orcidId}[auid] AND (${organismName}[MeSH] OR ${organismName}[Title/Abstract])`;
  const url = `${NCBI_BASE}/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmax=5&retmode=json`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    const count = parseInt(data?.esearchresult?.count || "0");
    return count > 0;
  } catch(e) {
    return false;
  }
}

// ─── SCORING ──────────────────────────────────────────────────────────────────

const HIGH_RISK_TAXIDS = [
  "10255", "632", "1392", "186538", "11269", "1491",
  "263", "234", "2697049", "121791", "10244"
];

function scoreOrder(orderOrganism, researcherProfile) {
  const { organisms, employments, collaboratorOrganisms } = researcherProfile;

  // Direct match — check TAXID first, then name
  const directMatch = organisms.find(o =>
    o.taxid === orderOrganism.taxid ||
    o.name.toLowerCase().includes(orderOrganism.name.toLowerCase()) ||
    orderOrganism.name.toLowerCase().includes(o.name.toLowerCase())
  );

  // Recency weight of the matching publication — recent match scores higher
  const matchWeight = directMatch?.totalWeight || 1.0;
  const isRecentMatch = matchWeight >= 0.7; // at least one recent paper

  // Collaborator match
  const collaboratorMatch = collaboratorOrganisms?.find(o =>
    o.taxid === orderOrganism.taxid
  );

  // Affiliation check
  const hasVerifiedAffiliation = employments?.some(e => e.current && e.organization);

  // Is this a high-risk organism?
  const isHighRisk = HIGH_RISK_TAXIDS.includes(orderOrganism.taxid);

  let score, label, color, explanation;

  if (directMatch && organisms.length > 2 && isRecentMatch) {
    score = 95;
    label = "EXPECTED";
    color = "#22c55e";
    explanation = `Researcher has active, direct publication history with ${orderOrganism.name}.`;
  } else if (directMatch && organisms.length > 2) {
    score = 82;
    label = "EXPECTED";
    color = "#22c55e";
    explanation = `Researcher has direct publication history with ${orderOrganism.name}.`;
  } else if (directMatch && isRecentMatch) {
    score = 78;
    label = "PLAUSIBLE";
    color = "#86efac";
    explanation = `Recent publication overlap with ${orderOrganism.name} found.`;
  } else if (directMatch) {
    score = 65;
    label = "PLAUSIBLE";
    color = "#86efac";
    explanation = `Historical publication overlap with ${orderOrganism.name} found.`;
  } else if (collaboratorMatch && hasVerifiedAffiliation) {
    score = 65;
    label = "ADJACENT";
    color = "#fbbf24";
    explanation = `No direct experience, but collaborators have worked with ${orderOrganism.name}.`;
  } else if (organisms.length === 0) {
    score = 20;
    label = "UNVERIFIABLE";
    color = "#f97316";
    explanation = `No publication history found. Cannot verify research experience.`;
  } else {
    score = isHighRisk ? 10 : 30;
    label = isHighRisk ? "ANOMALOUS" : "UNUSUAL";
    color = isHighRisk ? "#ef4444" : "#f97316";
    explanation = `No publication overlap with ${orderOrganism.name}. Researcher works on unrelated organisms.`;
  }

  return { score, label, color, explanation };
}

// ─── GEMINI SUMMARY ──────────────────────────────────────────────────────────

async function generateGeminiSummary(apiKey, researcherProfile, orderOrganism, scoring) {
  const prompt = `You are a biosecurity screening assistant. Summarize this researcher's credentials relative to their DNA synthesis order in 2-3 sentences. Be factual and neutral.

Researcher: ${researcherProfile.name}
Affiliation: ${researcherProfile.currentAffiliation || "Unknown"}
Publication count: ${researcherProfile.publicationCount}
Organisms they've worked with: ${researcherProfile.organisms.map(o => o.name).join(", ") || "None found"}
Order organism: ${orderOrganism.name}
Anomaly score: ${scoring.label}

Summary:`;

  const res = await fetch(`${GEMINI_BASE}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 150, temperature: 0.2 }
    })
  });

  if (!res.ok) return null;
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
}

// ─── MAIN ANALYSIS PIPELINE ──────────────────────────────────────────────────

async function analyzeResearcher(name, affiliation, orderOrganismName) {
  try {
    // 1. Find ORCID
    const affVariants = normalizeAffiliation(affiliation);
    console.log(`[Locus] Searching ORCID for: "${name}" at "${affiliation}"`);
    console.log(`[Locus] Affiliation variants:`, affVariants);
    const orcidResults = await searchORCID(name, affiliation, affVariants);
    console.log(`[Locus] ORCID results:`, orcidResults);
    if (!orcidResults.length) {
      return {
        status: "not_found",
        message: `No ORCID profile found for "${name}" at "${affiliation || "unknown institution"}".`,
        scoring: {
          score: 15,
          label: "UNVERIFIABLE",
          color: "#f97316",
          explanation: "Could not locate researcher in ORCID database."
        }
      };
    }

    const bestMatch = orcidResults[0];
    const orcidId = bestMatch.orcid;

    // 2. Get works and employment in parallel
    const [works, employments] = await Promise.all([
      getORCIDWorks(orcidId),
      getORCIDEmployment(orcidId)
    ]);



    // 3. Get PMIDs from DOIs
    const dois = works.filter(w => w.doi).map(w => w.doi).slice(0, 20);
    const directPmids = works.filter(w => w.pmid).map(w => w.pmid).slice(0, 10);
    const fetchedPmids = dois.length ? await getPubMedIDsFromDOIs(dois) : [];
    const allPmids = [...new Set([...directPmids, ...fetchedPmids])];

    // 4. Get PubMed details
    const pubmedDetails = allPmids.length ? await getPubMedDetails(allPmids) : [];

    // 5. Extract organisms — PubTator NER first, keyword fallback
    let allOrganisms = [];

    // 5a. Try PubTator first (NCBI NLP — most accurate)
    if (allPmids.length > 0) {
      const pubTatorOrganisms = await getOrganismsFromPubTator(allPmids);
      allOrganisms = pubTatorOrganisms;
    }

    // 5b. Always run MeSH primary extraction and merge with PubTator
    const meshOrganisms = [];
    for (const pub of pubmedDetails) {
      const fromMeshPrimary = extractOrganismsFromMeshPrimary(pub.meshTerms);
      for (const o of fromMeshPrimary) {
        if (!meshOrganisms.find(x => x.taxid === o.taxid)) meshOrganisms.push(o);
      }
    }
    // Merge MeSH results with PubTator — MeSH fills gaps PubTator might miss
    for (const o of meshOrganisms) {
      if (!allOrganisms.find(x => x.taxid === o.taxid)) allOrganisms.push(o);
    }

    // 5c. If still nothing, fall back to keyword + title extraction with recency weighting
    if (allOrganisms.length === 0) {
      console.log("[Locus] PubTator+MeSH returned no organisms, falling back to keyword extraction");

      // Build recency-weighted organism map
      const weightedOrganisms = {};

      for (const pub of pubmedDetails) {
        const fromTitle = extractOrganismsFromText(pub.title);
        const fromAbstract = extractOrganismsFromText(pub.abstract);
        const fromMesh = extractOrganismsFromMesh(pub.meshTerms);
        const weight = pub.recencyWeight || 1.0;

        for (const o of [...fromTitle, ...fromAbstract, ...fromMesh]) {
          if (!weightedOrganisms[o.taxid]) {
            weightedOrganisms[o.taxid] = { ...o, totalWeight: 0 };
          }
          weightedOrganisms[o.taxid].totalWeight += weight;
        }
      }

      // Only include organisms with meaningful recency-weighted presence
      // threshold of 0.3 filters out single old papers
      for (const [taxid, org] of Object.entries(weightedOrganisms)) {
        if (org.totalWeight >= 0.3) allOrganisms.push(org);
      }

      // Sort by weight — most represented organisms first
      allOrganisms.sort((a, b) => (b.totalWeight || 0) - (a.totalWeight || 0));
    }

    console.log("[Locus] Total organisms found:", allOrganisms.map(o => o.name));

    // 6. Extract collaborator organisms + build trajectory data
    const collaboratorOrganisms = [];
    const trajectoryByYear = {}; // { year: { taxid: count } }

    for (const pub of pubmedDetails) {
      // Collaborator organisms
      for (const author of pub.coAuthors) {
        const orgs = extractOrganismsFromText(author.affiliation);
        for (const o of orgs) {
          if (!collaboratorOrganisms.find(x => x.taxid === o.taxid)) {
            collaboratorOrganisms.push(o);
          }
        }
      }

      // Trajectory: track which organisms appear in which year
      // weighted by recency so recent papers contribute more signal
      if (pub.pubYear && pub.pubYear > 1990) {
        const year = pub.pubYear;
        if (!trajectoryByYear[year]) trajectoryByYear[year] = {};

        // Use recency weight from parsePubMedXML
        // last 5 years: 1.0, 5-10 years: 0.7, 10-20 years: 0.4, 20+ years: 0.2
        const weight = pub.recencyWeight || 1.0;

        // Use MeSH primary (most reliable) then title keywords as fallback
        const meshOrgs = extractOrganismsFromMeshPrimary(pub.meshTerms);
        const keywordOrgs = meshOrgs.length > 0 ? [] : extractOrganismsFromText(pub.title);

        for (const o of [...meshOrgs, ...keywordOrgs]) {
          if (!trajectoryByYear[year][o.taxid]) {
            trajectoryByYear[year][o.taxid] = {
              count: 0,
              weightedCount: 0,
              name: o.name,
              taxid: o.taxid
            };
          }
          trajectoryByYear[year][o.taxid].count++;
          trajectoryByYear[year][o.taxid].weightedCount += weight;
        }
      }
    }

    // Build trajectory array showing RELATIVE organism focus per year
    // relativeFocus = proportion of papers that year mentioning each organism
    // This reveals deliberate shifts in research direction over time
    const trajectory = Object.entries(trajectoryByYear)
      .sort(([a], [b]) => parseInt(a) - parseInt(b))
      .map(([year, organisms]) => {
        const orgList = Object.values(organisms);
        const totalCount = orgList.reduce((sum, o) => sum + o.count, 0);
        return {
          year: parseInt(year),
          organisms: orgList
            .map(o => ({
              ...o,
              // relativeFocus: what fraction of this year's papers mention this organism
              relativeFocus: totalCount > 0 ? o.count / totalCount : 0
            }))
            .sort((a, b) => b.relativeFocus - a.relativeFocus)
        };
      })
      .filter(y => y.organisms.length > 0);

    // 7. Current affiliation
    const currentAffiliation = employments.find(e => e.current)?.organization
      || employments[0]?.organization
      || affiliation
      || "Unknown";

    // 8. Build order organism object
    const orderOrganism = extractOrganismsFromText(orderOrganismName)[0]
      || { name: orderOrganismName, taxid: null };

    // 9. Direct PubMed fallback — if no organisms extracted from publications,
    // search PubMed directly for this researcher + ordered organism
    let directPubMedMatch = false;
    if (allOrganisms.length === 0 && orderOrganism.taxid) {
      const [byName, byOrcid] = await Promise.all([
        searchPubMedDirectly(bestMatch.name, orderOrganismName),
        searchPubMedByORCID(orcidId, orderOrganismName)
      ]);
      directPubMedMatch = byName || byOrcid;
      if (directPubMedMatch) {
        allOrganisms.push(orderOrganism);
        console.log(`[Locus] Direct PubMed match found for ${bestMatch.name} + ${orderOrganismName}`);
      }
    }

    // 10. Score
    const researcherProfile = {
      name: bestMatch.name,
      orcidId,
      organisms: allOrganisms,
      collaboratorOrganisms,
      employments,
      currentAffiliation,
      publicationCount: works.length,
      directPubMedMatch,
      trajectory
    };

    const scoring = orderOrganism.taxid
      ? scoreOrder(orderOrganism, researcherProfile)
      : {
          score: 50,
          label: "UNKNOWN ORGANISM",
          color: "#94a3b8",
          explanation: "Could not identify the ordered organism in the taxonomy database."
        };

    // Update toolbar badge
    updateBadge(scoring.label);

    return {
      status: "found",
      researcher: researcherProfile,
      orderOrganism,
      scoring,
      alternates: orcidResults.slice(1, 4), // up to 3 alternate matches
      summary: null // filled in by Gemini if key provided
    };

  } catch (err) {
    return {
      status: "error",
      message: err.message,
      scoring: {
        score: 0,
        label: "ERROR",
        color: "#94a3b8",
        explanation: "Analysis failed. Check console for details."
      }
    };
  }
}

// ─── BADGE ───────────────────────────────────────────────────────────────────

function updateBadge(label) {
  const badgeMap = {
    "EXPECTED":     { text: "",  color: "#22c55e" },
    "PLAUSIBLE":    { text: "",  color: "#86efac" },
    "ADJACENT":     { text: "!",  color: "#d97706" },
    "UNUSUAL":      { text: "!",  color: "#f97316" },
    "ANOMALOUS":    { text: "!!", color: "#dc2626" },
    "UNVERIFIABLE": { text: "?",  color: "#9ca3af" },
  };
  const badge = badgeMap[label] || { text: "?", color: "#9ca3af" };
  chrome.action.setBadgeText({ text: badge.text });
  chrome.action.setBadgeBackgroundColor({ color: badge.color });
}

// ─── MESSAGE HANDLER ─────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log("[Locus] Message received:", msg.type);

  if (msg.type === "PING") {
    sendResponse({ pong: true });
    return true;
  }

  if (msg.type === "RESCORE") {
    const { cachedResult, orderOrganism, geminiKey } = msg.payload;
    try {
      const organism = extractOrganismsFromText(orderOrganism)[0]
        || { name: orderOrganism, taxid: null };
      const scoring = organism.taxid
        ? scoreOrder(organism, cachedResult.researcher)
        : { score: 50, label: "UNKNOWN ORGANISM", color: "#94a3b8", explanation: "Could not identify organism in taxonomy database." };

      cachedResult.scoring = scoring;
      cachedResult.orderOrganism = organism;

      // Update badge
      updateBadge(scoring.label);

      if (geminiKey) {
        generateGeminiSummary(geminiKey, cachedResult.researcher, organism, scoring)
          .then(summary => {
            cachedResult.summary = summary;
            sendResponse({ success: true, result: cachedResult });
          });
      } else {
        cachedResult.summary = null;
        sendResponse({ success: true, result: cachedResult });
      }
    } catch(e) {
      sendResponse({ success: false, error: e.message });
    }
    return true;
  }

  if (msg.type === "ANALYZE") {
    const { name, affiliation, orderOrganism, geminiKey } = msg.payload;
    console.log("[Locus] Analyzing:", name, affiliation, orderOrganism);

    analyzeResearcher(name, affiliation, orderOrganism)
      .then(async result => {
        if (result.status === "found" && geminiKey) {
          result.summary = await generateGeminiSummary(
            geminiKey,
            result.researcher,
            result.orderOrganism,
            result.scoring
          );
        }
        console.log("[Locus] Result:", result);
        sendResponse({ success: true, result });
      })
      .catch(err => {
        console.error("[Locus] Error:", err);
        sendResponse({ success: false, error: err.message });
      });

    return true; // keep channel open for async
  }
});
