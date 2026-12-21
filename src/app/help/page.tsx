'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { BookOpen, Check, Copy, Terminal } from 'lucide-react';
import { demoSequences } from '@/data/demo-sequences';

type DocTab = 'web' | 'package';

const webContents: ReadonlyArray<readonly [string, string]> = [
  ['quick-start', 'Quick start'],
  ['input', 'Sequence input'],
  ['levels', 'Prediction levels'],
  ['pathways', 'Phase 3 classes'],
  ['ec', 'Phase 4 outputs'],
  ['results', 'Reading results'],
  ['structures', 'Protein structures'],
  ['motifs', 'Motifs and database links'],
  ['example', 'Worked example'],
  ['standalone', 'Standalone usage'],
  ['troubleshooting', 'Troubleshooting'],
  ['privacy', 'Privacy and retention'],
  ['limitations', 'Interpretation and limitations'],
  ['citation', 'Citation and support'],
];

const packageContents: ReadonlyArray<readonly [string, string]> = [
  ['pkg-overview', 'Package overview'],
  ['pkg-installation', 'Installation & setup'],
  ['pkg-cli', 'CLI usage & options'],
  ['pkg-utilities', 'Downstream utilities'],
  ['pkg-architecture', '4-phase architecture'],
  ['pkg-manifest', 'Model & deployment manifest'],
  ['pkg-api', 'Python API reference'],
];

const routes = [
  { name: 'Anammox', key: 'anammox', description: 'Anaerobic ammonium oxidation.', ec: ['1.7.2.7', '1.7.2.8'], learned: true },
  {
    name: 'Assimilatory',
    key: 'assimilatory',
    description: 'Nitrogen transformations associated with incorporation into cellular material.',
    ec: ['1.4.1.13-14+1.4.7.1', '1.4.1.2', '1.4.1.3', '1.4.1.4', '1.7.1.1-3+1.7.7.2', '1.7.1.4', '1.7.7.1', '6.3.1.2'],
    learned: true,
  },
  { name: 'Denitrification', key: 'denitrification', description: 'Reduction steps associated with gaseous nitrogen products.', ec: ['1.7.2.4', '1.7.2.5'], learned: true },
  { name: 'Denitrification / nitrification', key: 'denitrification_nitrification', description: 'A shared functional class associated with both named pathways.', ec: ['1.7.2.1'], learned: false },
  { name: 'Dissimilatory', key: 'dissimilatory', description: 'Nitrogen reduction associated with energy metabolism rather than incorporation into biomass.', ec: ['1.7.1.15', '1.7.2.2'], learned: true },
  { name: 'Dissimilatory / denitrification', key: 'dissimilatory_denitrification', description: 'A shared functional class associated with dissimilatory reduction and denitrification.', ec: ['1.9.6.1'], learned: false },
  { name: 'Dissimilatory / denitrification / nitrification', key: 'dissimilatory_denitrification_nitrification', description: 'A shared functional class associated with all three named contexts.', ec: ['1.7.5.1'], learned: false },
  { name: 'Hydroxylamine reduction', key: 'hydroxylamine_reduction', description: 'Reduction of hydroxylamine.', ec: ['1.7.99.1'], learned: false },
  { name: 'Nitrification', key: 'nitrification', description: 'Oxidative transformations associated with nitrification.', ec: ['1.14.99.39', '1.7.2.6'], learned: true },
  { name: 'Nitrogen fixation', key: 'nitrogen_fixation', description: 'Reduction of molecular nitrogen to ammonia.', ec: ['1.18.6.1'], learned: false },
];

const cliFlags = [
  ['--fasta_file', '-i', '(Required)', 'Path to input query FASTA file (protein or nucleotide sequences).'],
  ['--output_dir', '-od', 'deepnec_results', 'Directory path for saving intermediate phase tables and final predictions.'],
  ['--output_file', '-o', 'deepnec_predictions.tsv', 'Filename for the terminal summary TSV written inside --output_dir.'],
  ['--level', '-l', 'Phase4', 'Target pipeline depth: Phase1, Phase2, Phase3, or Phase4.'],
  ['--pathway', '-n', 'all', 'Phase 4 pathway filter or shorthand alias (all runs automatic Phase 3 routing).'],
  ['--seqtype', '-t', 'prot', 'Query sequence alphabet: prot (protein FASTA) or nucl (nucleotide FASTA via TransDecoder).'],
  ['--version', '-v', '—', 'Print installed DeepNEC package version (DeepNEC 2.0.4) and exit.'],
] as const;

const pathwayAliases = [
  ['all, all_models', 'all', 'Routes every predicted nitrogen enzyme through its Phase 3 pathway into Phase 4 (default).'],
  ['nitri, nitrification', 'nitrification', 'Nitrification learned classifier (EC 1.14.99.39, EC 1.7.2.6).'],
  ['nfix, nitrogen_fixation', 'nitrogen_fixation', 'Nitrogen fixation direct mapping (nitrogenase EC 1.18.6.1).'],
  ['anammox', 'anammox', 'Anaerobic ammonium oxidation learned classifier (EC 1.7.2.7, EC 1.7.2.8).'],
  ['assim, assimilatory', 'assimilatory', 'Assimilatory nitrogen metabolism learned 8-class classifier.'],
  ['dissim, dissimilatory', 'dissimilatory', 'Dissimilatory nitrate reduction learned classifier (EC 1.7.1.15, EC 1.7.2.2).'],
  ['denitri, denitrification', 'denitrification', 'Denitrification learned classifier (EC 1.7.2.4, EC 1.7.2.5).'],
  ['hydroxylamine_reduction', 'hydroxylamine_reduction', 'Hydroxylamine reduction direct mapping (EC 1.7.99.1).'],
  ['ddn', 'dissimilatory_denitrification_nitrification', 'Shared dissimilatory + denitrification + nitrification class (EC 1.7.5.1).'],
  ['dn', 'denitrification_nitrification', 'Shared denitrification + nitrification class (EC 1.7.2.1).'],
  ['dd', 'dissimilatory_denitrification', 'Shared dissimilatory + denitrification class (EC 1.9.6.1).'],
] as const;

const motifCatalog = [
  ['Rossmann_Fold', '[LIVMFYGA]{6}.{0,5}[DE]', 'Rossmann nucleotide / dinucleotide cofactor-binding core fold.'],
  ['NADP_Basic', '[KR].{2,4}[KR].{6,10}[LIVMFY]', 'Basic phosphate-binding signature associated with NADP(H)-dependent oxidoreductases.'],
  ['NAD_Acidic', '[D][DED].{6,12}[LIVMFY]', 'Acidic ribose-hydroxyl hydrogen-bonding motif associated with NAD(H) binding.'],
  ['Ferredoxin_FeS', 'C.{2,4}C.{2,4}C.{3,15}C', 'Four-cysteine [Fe-S] cluster coordination signature for electron-transfer domains.'],
  ['Mo_MGD_Binding', 'C.{2,4}C.{10,30}C', 'Molybdopterin guanine dinucleotide (Mo-MGD) coordination motif in nitrate/nitrogen oxidoreductases.'],
  ['Heme_Binding_CXXCH', 'C[A-Z]{2}CH', 'Canonical c-type cytochrome covalent heme attachment motif.'],
  ['Iron_Sulfur_CxxC', 'C[A-Z]{2}C', 'Minimal dicysteine iron-sulfur / redox-active coordination pattern.'],
] as const;

const manifestArtifacts = [
  {
    path: 'phase1/phase1_esm2.tflite',
    role: 'Phase 1 binary enzyme screen (windowed 1,022-aa residue mean)',
    classes: 'enzyme, non_enzyme',
    bytes: '2,889,260',
    sha256: '67950b30cf6aed21b9004b9d11b337c2feb74230659d6006c138a2f861c3df83',
  },
  {
    path: 'phase2/phase2_esm2.tflite',
    role: 'Phase 2 binary nitrogen-metabolism enzyme filter',
    classes: 'nitrogen, non_nitrogen',
    bytes: '2,889,260',
    sha256: 'feb05b0c5ce3cb15e433226407daded861830f49a1d48eb30677fa8c858dd662',
  },
  {
    path: 'phase3/phase3_esm2.tflite',
    role: 'Phase 3 10-pathway multi-class classifier',
    classes: 'anammox, assimilatory, denitrification, denitrification_nitrification, dissimilatory, dissimilatory_denitrification, dissimilatory_denitrification_nitrification, hydroxylamine_reduction, nitrification, nitrogen_fixation',
    bytes: '2,893,388',
    sha256: '1731002174b7e9df9d7be7ae2463ebef28f717bae26a0a882bc38ebb5e342fd2',
  },
  {
    path: 'phase4/anammox_esm2.tflite',
    role: 'Phase 4 anammox EC classifier',
    classes: '1.7.2.7, 1.7.2.8',
    bytes: '2,889,260',
    sha256: 'add281154310b5cab29908bf6ebe208e8607150a4f8eb72bf5f11127d9f1fced',
  },
  {
    path: 'phase4/assimilatory_esm2.tflite',
    role: 'Phase 4 consolidated 8-class assimilatory EC classifier',
    classes: '1.4.1.13-14+1.4.7.1, 1.4.1.2, 1.4.1.3, 1.4.1.4, 1.7.1.1-3+1.7.7.2, 1.7.1.4, 1.7.7.1, 6.3.1.2',
    bytes: '2,892,356',
    sha256: '4835fe306e6cb5419942f68fbbfef813d5943f65957a67702240314db5196fb7',
  },
  {
    path: 'phase4/denitrification_esm2.tflite',
    role: 'Phase 4 denitrification EC classifier',
    classes: '1.7.2.4, 1.7.2.5',
    bytes: '2,889,260',
    sha256: 'e774ae72fa041b886ea491ecd98e8222c3f081a1cde44deb37e83d50f1a308bc',
  },
  {
    path: 'phase4/dissimilatory_esm2.tflite',
    role: 'Phase 4 dissimilatory nitrate reduction EC classifier',
    classes: '1.7.1.15, 1.7.2.2',
    bytes: '2,889,260',
    sha256: 'd8983b10664b6a13420d2a0d8953214b1391fc97a7393e0def15153e23e73199',
  },
  {
    path: 'phase4/nitrification_esm2.tflite',
    role: 'Phase 4 nitrification EC classifier',
    classes: '1.14.99.39, 1.7.2.6',
    bytes: '2,889,260',
    sha256: '47027105985c5fba668da40ee49968cefd890d4bab6c4e856e2f79f92bcd6095',
  },
] as const;

const coreDependencies = [
  ['Python', '>=3.9, <3.12 (3.9, 3.10, 3.11)', 'Supported CPython runtime versions'],
  ['tensorflow', '==2.16.2', 'TensorFlow Lite built-in CPU flatbuffer interpreter'],
  ['torch', '>=2.0.0', 'PyTorch tensor execution for ESM-2 backbone inference (CPU or CUDA)'],
  ['transformers', '>=4.30.0', 'Hugging Face loader for facebook/esm2_t33_650M_UR50D'],
  ['numpy', '>=1.23.5, <2.0', 'Numerical tensor and descriptor array operations'],
  ['pandas', '>=1.4.0', 'Tabular phase reports and GFF3/TSV merging'],
  ['biopython', '>=1.79', 'FASTA record parsing and sequence handling'],
  ['scikit-learn', '>=1.0.0', 'Preprocessing and evaluation utilities'],
  ['matplotlib & seaborn', '>=3.5.0 / >=0.11.0', '300-DPI colorblind-safe plots in deepnec-visualize'],
  ['openpyxl', '>=3.0.0', 'Spreadsheet export compatibility'],
] as const;

const manifestVerifySnippet = `import hashlib
import json
from pathlib import Path

root = Path("deepNEC/data/models")
manifest = json.loads((root / "deployment_manifest.json").read_text())

for relative, metadata in manifest["artifacts"].items():
    artifact = root / relative
    checksum = hashlib.sha256(artifact.read_bytes()).hexdigest()
    assert checksum == metadata["sha256"], f"SHA-256 mismatch on {relative}"
    assert artifact.stat().st_size == metadata["size_bytes"], f"Size mismatch on {relative}"
    print(f"Verified {relative} ({metadata['size_bytes']:,} bytes)")`;

const pythonApiSnippet = `import pandas as pd
from Bio import SeqIO
from deepNEC.features import extract_esm2_embeddings
from deepNEC.nn_prediction import (
    predict_phase1,
    predict_phase2,
    predict_phase3,
    predict_phase4,
)

# 1. Load validated 20-AA protein records as [{'id': str, 'seq': str}, ...]
records = [
    {"id": rec.id, "seq": str(rec.seq).upper().replace("X", "")}
    for rec in SeqIO.parse("query.fasta", "fasta")
]

# 2. Phase 1: Windowed 1,022-aa (128-aa overlap) binary enzyme filter
enzyme_ids, df_phase1 = predict_phase1(records)
enzyme_set = set(enzyme_ids)
p1_records = [r for r in records if r["id"] in enzyme_set]

# 3. Precompute truncated 1,280-D ESM-2 embeddings once for Phases 2-4
if p1_records:
    p24_emb = extract_esm2_embeddings(
        [r["seq"] for r in p1_records],
        long_sequence_policy="truncate",
    )
    id_to_idx = {r["id"]: idx for idx, r in enumerate(p1_records)}

    # 4. Phase 2: Binary nitrogen-metabolism enzyme filter
    nitrogen_ids, df_phase2 = predict_phase2(p1_records, esm2_embeddings=p24_emb)
    nitrogen_set = set(nitrogen_ids)
    p2_records = [r for r in p1_records if r["id"] in nitrogen_set]
    p2_emb = p24_emb[[id_to_idx[r["id"]] for r in p2_records]]

    # 5. Phase 3: Route nitrogen enzymes across the 10 pathway classes
    pathway_groups, df_phase3 = predict_phase3(p2_records, esm2_embeddings=p2_emb)

    # 6. Phase 4: Pathway-conditioned learned or direct EC assignment
    phase4_frames = []
    for pathway_name, routed_records in pathway_groups.items():
        if not routed_records:
            continue
        routed_emb = p24_emb[[id_to_idx[r["id"]] for r in routed_records]]
        df_pw = predict_phase4(routed_records, pathway_name, esm2_embeddings=routed_emb)
        df_pw.insert(1, "Pathway", pathway_name)
        phase4_frames.append(df_pw)

    df_phase4 = (
        pd.concat(phase4_frames, ignore_index=True)
        if phase4_frames
        else pd.DataFrame(columns=["SampleID", "Pathway", "EC_Number", "Confidence"])
    )
    df_phase4.to_csv("deepnec_predictions.tsv", sep="\\t", index=False)`;

function subscribeHash(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('hashchange', onStoreChange);
  return () => window.removeEventListener('hashchange', onStoreChange);
}

function getHashSnapshot() {
  return typeof window === 'undefined' ? '' : window.location.hash;
}

function getServerHashSnapshot() {
  return '';
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="surface scroll-mt-28 p-6 sm:p-8">
      <h2 className="mb-4 text-2xl font-semibold text-[var(--navy)]">{title}</h2>
      <div className="space-y-4 text-base leading-7 text-[var(--ink)]">{children}</div>
    </section>
  );
}

function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-slate-50">
      <div className="flex items-center justify-between border-b border-[var(--line)] bg-[#f2f7fb] px-4 py-2">
        <span className="font-mono text-sm font-semibold text-[var(--navy)]">{label || 'Command'}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Copied code to clipboard' : `Copy ${label || 'code'} to clipboard`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#bfd2e3] bg-white px-2.5 py-1 text-sm font-semibold text-[var(--navy)] transition hover:border-[var(--blue)] hover:text-[var(--blue-dark)]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-[var(--blue)]" /> : <Copy className="h-3.5 w-3.5 text-[var(--blue)]" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-sm leading-6 text-[var(--navy)]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function HelpHub({ queryTab }: { queryTab: DocTab | null }) {
  const hash = useSyncExternalStore(subscribeHash, getHashSnapshot, getServerHashSnapshot);
  const urlKey = `${queryTab ?? ''}|${hash}`;
  const [override, setOverride] = useState<{ urlKey: string; tab: DocTab } | null>(null);

  const urlDerivedTab: DocTab = hash.startsWith('#pkg-')
    ? 'package'
    : hash.length > 1
      ? 'web'
      : queryTab === 'package'
        ? 'package'
        : 'web';

  const activeTab: DocTab = override && override.urlKey === urlKey ? override.tab : urlDerivedTab;

  const webTabRef = useRef<HTMLButtonElement>(null);
  const pkgTabRef = useRef<HTMLButtonElement>(null);
  const webPanelRef = useRef<HTMLDivElement>(null);
  const pkgPanelRef = useRef<HTMLDivElement>(null);

  const selectTab = useCallback(
    (nextTab: DocTab, preserveHash = false) => {
      setOverride({ urlKey, tab: nextTab });
      if (typeof window !== 'undefined') {
        const nextQuery = nextTab === 'package' ? '?tab=package' : '';
        const nextHash = preserveHash ? window.location.hash : '';
        window.history.replaceState(null, '', `${window.location.pathname}${nextQuery}${nextHash}`);
      }
    },
    [urlKey],
  );

  useEffect(() => {
    const webEl = webPanelRef.current;
    const pkgEl = pkgPanelRef.current;
    const onWebMatch = () => {
      flushSync(() => selectTab('web', true));
    };
    const onPkgMatch = () => {
      flushSync(() => selectTab('package', true));
    };
    webEl?.addEventListener('beforematch', onWebMatch);
    pkgEl?.addEventListener('beforematch', onPkgMatch);
    return () => {
      webEl?.removeEventListener('beforematch', onWebMatch);
      pkgEl?.removeEventListener('beforematch', onPkgMatch);
    };
  }, [selectTab]);

  useEffect(() => {
    if (activeTab === 'web') {
      webPanelRef.current?.removeAttribute('hidden');
      pkgPanelRef.current?.setAttribute('hidden', 'until-found');
    } else {
      pkgPanelRef.current?.removeAttribute('hidden');
      webPanelRef.current?.setAttribute('hidden', 'until-found');
    }
  }, [activeTab]);

  useEffect(() => {
    if (hash.startsWith('#pkg-') && activeTab === 'package') {
      const target = document.getElementById(hash.slice(1));
      target?.scrollIntoView({ block: 'start' });
    }
  }, [hash, activeTab]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const nextTab: DocTab = activeTab === 'web' ? 'package' : 'web';
      selectTab(nextTab);
      (nextTab === 'web' ? webTabRef : pkgTabRef).current?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectTab('web');
      webTabRef.current?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      selectTab('package');
      pkgTabRef.current?.focus();
    }
  };

  const example = demoSequences.all.trim().split(/\n(?=>)/)[0];

  return (
    <div className="space-y-7 py-5 sm:py-8">
      <header className="rounded-2xl bg-[var(--navy)] px-6 py-8 text-white sm:px-9">
        <p className="text-sm font-semibold text-[#9fccef]">Documentation hub</p>
        <h1 className="mt-2 text-4xl font-semibold">Using DeepNEC 2.0</h1>
        <p className="mt-4 max-w-3xl text-base leading-7 text-[#e2eef8]">
          Complete web server user guide, standalone command-line manual, model deployment manifest, and Python API reference in one place.
        </p>
      </header>

      <div role="tablist" aria-label="DeepNEC 2.0 documentation sections" className="doc-tablist">
        <button
          ref={webTabRef}
          type="button"
          role="tab"
          id="tab-web"
          aria-selected={activeTab === 'web'}
          aria-controls="panel-web"
          tabIndex={activeTab === 'web' ? 0 : -1}
          onClick={() => selectTab('web')}
          onKeyDown={handleTabKeyDown}
          className="doc-tab"
        >
          <BookOpen className="h-4 w-4 text-[var(--blue)]" />
          Web Server Guide
        </button>
        <button
          ref={pkgTabRef}
          type="button"
          role="tab"
          id="tab-package"
          aria-selected={activeTab === 'package'}
          aria-controls="panel-package"
          tabIndex={activeTab === 'package' ? 0 : -1}
          onClick={() => selectTab('package')}
          onKeyDown={handleTabKeyDown}
          className="doc-tab"
        >
          <Terminal className="h-4 w-4 text-[var(--blue)]" />
          Standalone Package &amp; API Docs
        </button>
      </div>

      {/* Tab 1: Web Server Guide */}
      <div
        ref={webPanelRef}
        id="panel-web"
        role="tabpanel"
        aria-labelledby="tab-web"
        tabIndex={0}
        hidden={activeTab !== 'web' ? ('until-found' as unknown as boolean) : undefined}
      >
        <div className="grid items-start gap-7 lg:grid-cols-[245px_minmax(0,1fr)]">
          <aside className="surface p-5 lg:sticky lg:top-24">
            <nav aria-label="Web server guide contents">
              <h2 className="mb-3 font-semibold text-[var(--navy)]">On this page</h2>
              <ol className="space-y-1.5 text-sm leading-6">
                {webContents.map(([id, label]) => (
                  <li key={id}>
                    <a
                      className="block rounded-lg px-2.5 py-1 text-[var(--blue-dark)] hover:bg-[var(--ice)] focus-visible:outline-2"
                      href={'#' + id}
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <Link href="/prediction" className="btn-primary mt-5 w-full">
              Start prediction
            </Link>
          </aside>

          <div className="min-w-0 space-y-6">
            <Section id="quick-start" title="Quick start">
              <ol className="list-decimal space-y-2 pl-6">
                <li>
                  Open <Link className="font-semibold text-[var(--blue-dark)] underline" href="/prediction">Prediction</Link> and choose Protein or Nucleotide.
                </li>
                <li>Paste FASTA, upload a file, or retrieve protein accessions. Use Load example to try the supplied protein sequences.</li>
                <li>Select Phase 1, 2, 3, or 4. For the complete hierarchy, choose Phase 4 and Automatic.</li>
                <li>Complete verification, then select Start prediction. Queueing and processing time depend on server load and input size.</li>
                <li>Save the complete private results link. Review the phase tables and download your results.</li>
              </ol>
            </Section>

            <Section id="input" title="Sequence input">
              <h3 className="font-semibold text-[var(--navy)]">Protein FASTA</h3>
              <p>
                Each record begins with &gt; followed by an identifier, then its sequence on one or more lines. Use a unique first word in every header; descriptions after a space are not part of the identifier. Do not paste alignment gaps, residue numbers, or stop symbols.
              </p>
              <p>
                The web form accepts the 20 standard amino acids and X, in upper or lower case. X residues are removed before prediction. Protein U, O, B, Z, J, gaps, and * are not accepted by the web form; review the underlying sequence rather than silently substituting uncertain residues.
              </p>
              <h3 className="font-semibold text-[var(--navy)]">Nucleotide FASTA</h3>
              <p>
                Select Nucleotide before submitting DNA or RNA FASTA. The accepted alphabet is A, C, G, T, U and N. TransDecoder extracts open reading frames and translates them before classification. Results refer to predicted proteins, not directly to the submitted nucleotide records; one record may yield multiple ORFs or none. Short or incomplete transcripts may not yield an ORF. The deployed backend must have TransDecoder available.
              </p>
              <h3 className="font-semibold text-[var(--navy)]">Accessions and examples</h3>
              <p>
                Choose UniProtKB or NCBI Protein under Accession, enter protein identifiers, and select Retrieve sequences. Review the returned FASTA before submission. Accession retrieval and Load example switch the form to protein input. Invalid, unavailable, or nucleotide-only accessions cannot be retrieved through the protein lookup.
              </p>
              <h3 className="font-semibold text-[var(--navy)]">Request limits</h3>
              <p>
                The deployment defaults below can be changed by the server administrator. If the live form reports a different limit, follow that message. Limits apply together, not independently.
              </p>
              <dl className="grid grid-cols-[1fr_auto] gap-x-5 gap-y-2 rounded-xl border border-[var(--line)] bg-[#fafdff] p-4 text-sm">
                <dt className="font-medium text-[var(--navy)]">Sequences per request</dt>
                <dd className="font-semibold text-[var(--navy)]">10,000</dd>
                <dt className="font-medium text-[var(--navy)]">Total residues or nucleotide bases</dt>
                <dd className="font-semibold text-[var(--navy)]">50,000,000</dd>
                <dt className="font-medium text-[var(--navy)]">Residues or bases per sequence</dt>
                <dd className="font-semibold text-[var(--navy)]">5,000</dd>
                <dt className="font-medium text-[var(--navy)]">Protein accessions per lookup</dt>
                <dd className="font-semibold text-[var(--navy)]">100</dd>
                <dt className="font-medium text-[var(--navy)]">Accession length</dt>
                <dd className="font-semibold text-[var(--navy)]">64 characters</dd>
                <dt className="font-medium text-[var(--navy)]">Request body</dt>
                <dd className="font-semibold text-[var(--navy)]">64 MiB</dd>
                <dt className="font-medium text-[var(--navy)]">Active jobs per client</dt>
                <dd className="font-semibold text-[var(--navy)]">2</dd>
              </dl>
              <p>
                For large datasets, we recommend the{' '}
                <Link className="font-semibold text-[var(--blue-dark)] underline" href="/download">
                  standalone tool
                </Link>{' '}
                on your computer or server.
              </p>
            </Section>

            <Section id="levels" title="The four prediction levels">
              <dl className="space-y-4">
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Phase 1 — Enzyme filter</dt>
                  <dd>Classifies submitted proteins as Enzyme or Non-enzyme. Only predicted enzymes continue.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Phase 2 — Nitrogen filter</dt>
                  <dd>Classifies those enzymes as Nitrogen or Non-nitrogen, meaning nitrogen-metabolism or non-nitrogen-metabolism enzymes. Only the Nitrogen group continues.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Phase 3 — Pathway classification</dt>
                  <dd>Assigns each remaining protein to one of the ten classes below.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Phase 4 — EC assignment</dt>
                  <dd>Assigns an EC-level output within that protein’s Phase 3 route, using a learned classifier or a direct mapping.</dd>
                </div>
              </dl>
              <p>
                Selecting a level runs the preceding gates and stops at that level. A Phase 4 request does not guarantee a Phase 4 row for every submitted sequence. If no proteins pass a gate, later phases may have no table.
              </p>
            </Section>

            <Section id="pathways" title="Phase 3: ten pathway classes">
              <p>
                Combined names denote one shared class, not several independently predicted labels. They do not establish that the source organism carries a complete pathway or operates all of these processes.
              </p>
              <details open>
                <summary className="cursor-pointer font-semibold text-[var(--blue-dark)]">View pathway definitions</summary>
                <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--line)]">
                  <table className="w-full text-left text-sm leading-6">
                    <caption className="sr-only">The ten deployed Phase 3 classes</caption>
                    <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                      <tr>
                        <th scope="col" className="p-3 font-semibold">Class</th>
                        <th scope="col" className="p-3 font-semibold">Meaning</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {routes.map((r) => (
                        <tr key={r.name}>
                          <th scope="row" className="p-3 align-top font-semibold text-[var(--navy)]">{r.name}</th>
                          <td className="p-3 align-top">{r.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              <p>
                Table headings abbreviate Anammox as Anam., Assimilatory as Assim., Dissimilatory as Diss., Denitrification as Den., Nitrification as Nit., Hydroxylamine reduction as HA red., and Nitrogen fixation as N fix. Slashes join combined pathway names. Downloaded files retain the original machine-readable labels, including underscores.
              </p>
            </Section>

            <Section id="ec" title="Phase 4: EC outputs and routing">
              <p>
                The current hierarchy reports 21 terminal outputs spanning 26 EC annotations: 16 outputs from five learned classifiers and five direct mappings. It is not a predictor for every EC number.
              </p>
              <details open>
                <summary className="cursor-pointer font-semibold text-[var(--blue-dark)]">View all routes and EC outputs</summary>
                <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--line)]">
                  <table className="w-full text-left text-sm leading-6">
                    <caption className="sr-only">Phase 3 parents and deployed Phase 4 outputs</caption>
                    <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                      <tr>
                        <th scope="col" className="p-3 font-semibold">Phase 3 parent</th>
                        <th scope="col" className="p-3 font-semibold">Assignment</th>
                        <th scope="col" className="p-3 font-semibold">EC outputs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {routes.map((r) => (
                        <tr key={r.name}>
                          <th scope="row" className="p-3 align-top font-semibold text-[var(--navy)]">{r.name}</th>
                          <td className="p-3 align-top">{r.learned ? 'Learned classifier' : 'Direct mapping'}</td>
                          <td className="p-3 align-top">
                            <ul className="space-y-1 font-mono text-sm">
                              {r.ec.map((ec) => (
                                <li key={ec}>{ec}</li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              <h3 className="font-semibold text-[var(--navy)]">Consolidated outputs</h3>
              <p>
                1.4.1.13-14+1.4.7.1 represents EC 1.4.1.13, 1.4.1.14 and 1.4.7.1. Similarly, 1.7.1.1-3+1.7.7.2 represents EC 1.7.1.1, 1.7.1.2, 1.7.1.3 and 1.7.7.2. Each group is one model output; it does not resolve an individual member or imply that one protein performs every listed activity.
              </p>
              <h3 className="font-semibold text-[var(--navy)]">Automatic or selected pathway</h3>
              <p>
                Automatic uses the Phase 3 route for each protein. Selecting one pathway limits Phase 4 processing to proteins that Phase 3 assigns to that pathway. It does not bypass the earlier gates or force other proteins into the selected route. If none match, there may be no Phase 4 output.
              </p>
              <p>
                A direct mapping assigns the single EC associated with its Phase 3 class. It is not an additional independently evaluated classifier; a deterministic assignment should not be interpreted as 100% biological certainty.
              </p>
            </Section>

            <Section id="results" title="Reading and downloading results">
              <dl className="space-y-3">
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Sequence ID</dt>
                  <dd>The protein identifier used to join rows across phases. Nucleotide submissions use translated ORF identifiers.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Prediction / Pathway / EC</dt>
                  <dd>The selected class for that phase. A missing downstream row usually means the protein did not pass an earlier gate or did not match the selected pathway.</dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Class percentages</dt>
                  <dd>
                    Softmax scores displayed as percentages for the classes within that task. They are not experimentally verified confidence estimates. Scores from different phases or different Phase 4 classifiers are not interchangeable. Blue, teal, and amber highlights mark the highest, second, and third scores within each row. Tied displayed scores share a rank, with subsequent ranks skipped. Colors represent relative ranking, not calibrated confidence.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--navy)]">Structure</dt>
                  <dd>Predict or view secondary and 3D structure for a protein. These optional requests do not change its enzyme or EC prediction.</dd>
                </div>
              </dl>
              <p>
                Choose a phase tab, then TSV, CSV, or JSON to download that table. TSV is tab-delimited; CSV opens in spreadsheet software; JSON is convenient for scripts. Exports retain the original field names and values. Keep identifiers intact when joining tables.
              </p>
              <p>
                The number of rows normally decreases through the hierarchy. This is filtering, not necessarily missing data. Compare each protein’s earlier phase result before interpreting an absent EC assignment.
              </p>
            </Section>

            <Section id="structures" title="Secondary and 3D structures">
              <h3 className="font-semibold text-[var(--navy)]">Secondary structure — S4PRED</h3>
              <p>
                Select Predict secondary in the results table. The page opens the viewer after prediction finishes. AA is the amino-acid sequence, Pred is the residue assignment, Cart is its graphical representation, and Conf is the predictor’s per-residue confidence score from 0 (low) to 9 (high). H denotes helix, E strand, and C coil. Hover over residues for details. Download the prediction text or export the graphic as PNG or SVG.
              </p>
              <h3 className="font-semibold text-[var(--navy)]">Tertiary structure — ESMFold or SWISS-MODEL</h3>
              <p>
                The current implementation tries ESMFold for proteins up to 400 residues. Longer proteins use SWISS-MODEL; when configured, SWISS-MODEL also provides a fallback if ESMFold is unavailable. SWISS-MODEL uses template-based modelling and may need additional queueing and processing time. A suitable model is not guaranteed.
              </p>
              <p>
                Select Predict 3D once. The table shows progress and opens the viewer when coordinates are ready. SWISS-MODEL checks reuse the saved project rather than starting a fresh submission. If you leave and return, use the structure button to resume checking. Completed structures are reused for the same sequence within the same prediction job, including across phase tabs.
              </p>
              <p>
                In the 3D viewer, drag to rotate and scroll or pinch to zoom. Change the representation, color scheme, or background, highlight supported motifs, or reset the view. Download PDB coordinates for other molecular viewers; PNG and SVG export the displayed view. The SVG contains a rendered image rather than editable molecular geometry.
              </p>
              <p>
                These are predicted structures, not experimental measurements. Coordinate availability does not establish correct folding, enzyme activity, ligand binding, or pathway membership. Model coverage and quality can vary. Browser WebGL support is required for the interactive 3D display.
              </p>
            </Section>

            <Section id="motifs" title="Motifs and external database links">
              <p>
                The Motifs table counts sequence-pattern matches for Rossmann Fold, NADP Basic, NAD Acidic, Ferredoxin FeS, Mo MGD Binding, Heme Binding CXXCH, and Iron Sulfur CxxC. These are heuristic pattern names, not confirmed domains or cofactor assignments. Zero means no match to that pattern; a nonzero count alone does not establish function. Motif counts are supplemental annotations, not inputs to the deployed ESM-2 classifiers.
              </p>
              <p>
                Phase 4 links open searches for the EC label in NCBI Protein, UniProt, BRENDA, KEGG, and JGI. They help you inspect reference annotations and related records; they are not evidence that your submitted protein is already present or experimentally characterized in those databases. For a consolidated label, search its individual EC members separately if the combined query is not recognized.
              </p>
            </Section>

            <Section id="example" title="Worked example">
              <p>
                On the Prediction page, choose Phase 4 and Automatic, then Load example. The supplied multi-record FASTA starts with AEQ03576.1. Its complete sequence is shown below directly from the website’s example data.
              </p>
              <CodeBlock label="Example protein FASTA (AEQ03576.1)" code={example} />
              <ol className="list-decimal space-y-2 pl-6">
                <li>Submit the supplied example and save the result link.</li>
                <li>Locate AEQ03576.1 in Phase 1. If it is classified as Enzyme, look for the same ID in Phase 2.</li>
                <li>If Phase 2 labels it Nitrogen, read its Phase 3 pathway. Then inspect its Phase 4 EC output and the relevant class scores.</li>
                <li>Select Predict secondary or Predict 3D in its row. Return to the table using Back to results table.</li>
                <li>Download each phase table you need. Use Sequence ID to follow this protein across them.</li>
              </ol>
              <p>
                This walkthrough describes how to read a run, not a promised label or score. Use the output of the installed model version rather than treating demo sequences as independent validation evidence.
              </p>
            </Section>

            <Section id="standalone" title="Standalone usage">
              <p>
                For large proteome or metagenome datasets, run the{' '}
                <Link className="font-semibold text-[var(--blue-dark)] underline" href="/download">
                  standalone tool
                </Link>{' '}
                locally, or open the{' '}
                <button
                  type="button"
                  onClick={() => selectTab('package')}
                  className="font-semibold text-[var(--blue-dark)] underline"
                >
                  Standalone Package &amp; API Docs
                </button>{' '}
                tab above for full installation, downstream utilities, deployment manifest checksums, and Python API details.
              </p>
              <h3 className="font-semibold text-[var(--navy)]">Protein FASTA</h3>
              <CodeBlock label="Protein CLI execution" code="deepnec -i proteins.fasta -od results -l Phase4 -t prot" />
              <h3 className="font-semibold text-[var(--navy)]">Nucleotide FASTA</h3>
              <CodeBlock label="Nucleotide CLI execution" code="deepnec -i transcripts.fasta -od results -l Phase4 -t nucl" />
              <p>
                Nucleotide processing requires TransDecoder.LongOrfs on PATH. The translated_proteins.fasta file contains the predicted ORFs used for classification. Use Phase1, Phase2, or Phase3 in place of Phase4 to stop earlier. Run deepnec --help for the options supported by your installed version.
              </p>
            </Section>

            <Section id="troubleshooting" title="Troubleshooting">
              {[
                ['Invalid FASTA or unsupported character', 'Check that every record has a header and sequence, the correct input type is selected, and the alphabet matches the input rules above. Remove alignment formatting and use unique identifiers.'],
                ['Verification is missing or expired', 'Allow the verification widget to load and complete it before submission. Refresh if it expires. A configuration error requires administrator assistance.'],
                ['Request too large or too many jobs', 'Split the input into smaller batches, wait for existing jobs to finish, or use the standalone tool. All size limits apply together.'],
                ['No downstream table or EC result', 'Review Phase 1 and Phase 2 filters and the selected Phase 4 pathway. A protein rejected earlier is not classified at later depths.'],
                ['No translated proteins', 'Check the nucleotide sequence and transcript length. TransDecoder may find no suitable ORF; backend installation errors require administrator assistance.'],
                ['Structure prediction is taking time', 'Keep the page open for automatic checks. A queued SWISS-MODEL project is not a failed model. After returning to the result link, select the structure control to resume checks.'],
                ['ESMFold 504, SWISS-MODEL failure, or structure request error', 'The external service may be unavailable, rate-limited, or unable to generate a model. Check again later; a saved SWISS-MODEL project is reused. A confirmed FAILED project may require support. Classification results remain available even if structure prediction fails.'],
                ['Blank 3D viewer', 'Check browser WebGL support or try another browser. You can download the PDB and inspect it in a local molecular viewer.'],
                ['Results unavailable', 'Use the complete original bookmark, including the fragment after #. The link may be incomplete, expired, or belong to a different deployment. A job ID alone does not grant access.'],
                ['Service submission or server configuration error', 'Contact support with the job ID, time, selected level, and exact error text. Do not repeatedly submit the same input while a service problem is unresolved.'],
              ].map(([title, body]) => (
                <details key={title} className="border-b border-[var(--line)] pb-3">
                  <summary className="cursor-pointer font-semibold text-[var(--navy)]">{title}</summary>
                  <p className="mt-2">{body}</p>
                </details>
              ))}
            </Section>

            <Section id="privacy" title="Privacy and result retention">
              <p>
                Anyone with the complete result link can access that job. Keep the link private; do not post it in public issue reports. Download results before the displayed availability date. The default retention period is 30 days, but administrators can configure it.
              </p>
              <p>
                Classification runs on the configured compute backend. Requesting tertiary structure sends that protein sequence to ESMFold or SWISS-MODEL. Do not request external structure prediction for confidential sequences unless you are authorized to share them with those services. Their retention and privacy policies are separate from DeepNEC’s local job retention.
              </p>
            </Section>

            <Section id="limitations" title="Interpretation and limitations">
              <p>
                DeepNEC predicts sequence-based functional labels; it does not measure enzyme activity, expression, reaction direction, metabolic flux, or the completeness of an organism’s nitrogen pathways. Its coverage is limited to the documented classes. An unfamiliar or out-of-scope protein can still receive a high score.
              </p>
              <p>
                Each later phase depends on earlier routing. Accuracy for a pathway-conditioned classifier is not the same as accuracy for the complete hierarchy. Short fragments, ambiguous residues, ORF errors, and sequences unlike the training data can affect predictions. Long proteins are subject to the embedding model’s length handling; accepting a sequence does not guarantee that every residue contributes to the classifier representation.
              </p>
              <p>
                Interpret predictions together with sequence quality, reference annotations, homology, genomic context, and experimental evidence where available.
              </p>
            </Section>

            <Section id="citation" title="Citation, reproducibility, and support">
              <p>
                When reporting an analysis, identify DeepNEC 2.0, the webserver URL, access date, selected prediction level and pathway, and input type. For standalone runs, also record the software revision and model version. Keep the downloaded result tables with your analysis.
              </p>
              <p>
                For the appropriate publication citation or technical assistance, contact{' '}
                <a className="font-semibold text-[var(--blue-dark)] underline" href="mailto:naveen.duhan@usu.edu">
                  Naveen Duhan
                </a>
                . Report software issues through the{' '}
                <a className="font-semibold text-[var(--blue-dark)] underline" href="https://github.com/usubioinfo/deepnec-2.0-web/issues">
                  webserver issue tracker
                </a>{' '}
                or{' '}
                <a className="font-semibold text-[var(--blue-dark)] underline" href="https://github.com/usubioinfo/deepnec-2.0/issues">
                  standalone issue tracker
                </a>
                . Include the error message and version, but exclude private result tokens, credentials, and confidential sequences.
              </p>
            </Section>
          </div>
        </div>
      </div>

      {/* Tab 2: Standalone Package & API Docs */}
      <div
        ref={pkgPanelRef}
        id="panel-package"
        role="tabpanel"
        aria-labelledby="tab-package"
        tabIndex={0}
        hidden={activeTab !== 'package' ? ('until-found' as unknown as boolean) : undefined}
      >
        <div className="grid items-start gap-7 lg:grid-cols-[245px_minmax(0,1fr)]">
          <aside className="surface p-5 lg:sticky lg:top-24">
            <nav aria-label="Standalone package documentation contents">
              <h2 className="mb-3 font-semibold text-[var(--navy)]">On this page</h2>
              <ol className="space-y-1.5 text-sm leading-6">
                {packageContents.map(([id, label]) => (
                  <li key={id}>
                    <a
                      className="block rounded-lg px-2.5 py-1 text-[var(--blue-dark)] hover:bg-[var(--ice)] focus-visible:outline-2"
                      href={'#' + id}
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <Link href="/download" className="btn-primary mt-5 w-full">
              Download package
            </Link>
          </aside>

          <div className="min-w-0 space-y-6">
            {/* Chapter 1: Overview */}
            <Section id="pkg-overview" title="DeepNEC 2.0 package overview & key features">
              <p>
                <strong>DeepNEC 2.0</strong> (<code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepnec</code> v2.0.4) is an alignment-free Python package and command-line suite for hierarchical nitrogen-metabolism enzyme classification and Enzyme Commission (EC) number assignment. All learned classification heads operate on 1,280-dimensional residue-mean embeddings extracted from the frozen protein language model <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">facebook/esm2_t33_650M_UR50D</code> and run through compact TensorFlow Lite (<code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">.tflite</code>) flatbuffer models.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <h3 className="font-semibold text-[var(--navy)]">Four-phase hierarchical engine</h3>
                  <p className="mt-1.5 text-sm leading-6">
                    Sequentially filters proteomes from binary enzyme screening (Phase 1) and nitrogen-metabolism specificity (Phase 2) into 10 biological pathway classes (Phase 3) and pathway-conditioned terminal EC labels (Phase 4).
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <h3 className="font-semibold text-[var(--navy)]">Refined 21-label EC ontology</h3>
                  <p className="mt-1.5 text-sm leading-6">
                    Produces 21 deployable terminal outputs (16 from five learned pathway classifiers and 5 deterministic single-EC routes) spanning 26 active source EC annotations while excluding obsolete <code className="font-mono text-sm">1.7.99.4</code> and partial <code className="font-mono text-sm">1.7.99.-</code> entries.
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <h3 className="font-semibold text-[var(--navy)]">Strict 20-AA sequence validation</h3>
                  <p className="mt-1.5 text-sm leading-6">
                    Validates canonical 20-amino-acid inputs automatically. Unknown <code className="font-mono text-sm">X</code> residues are stripped with an explicit warning count while retaining raw sequence metadata; ambiguous or non-standard symbols (<code className="font-mono text-sm">B</code>, <code className="font-mono text-sm">Z</code>, <code className="font-mono text-sm">J</code>, <code className="font-mono text-sm">U</code>, <code className="font-mono text-sm">O</code>, <code className="font-mono text-sm">*</code>, gaps) are rejected cleanly.
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <h3 className="font-semibold text-[var(--navy)]">Integrated downstream utilities</h3>
                  <p className="mt-1.5 text-sm leading-6">
                    Ships with <code className="font-mono text-sm">deepnec-annotate</code> (GFF3 genomic locus updater), <code className="font-mono text-sm">deepnec-motif-scan</code> (cofactor &amp; catalytic regex scanner), and <code className="font-mono text-sm">deepnec-visualize</code> (300-DPI colorblind-safe figure generator).
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-left text-sm leading-6">
                  <caption className="sr-only">DeepNEC 2.0 standalone package metadata</caption>
                  <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold">Property</th>
                      <th scope="col" className="p-3 font-semibold">Specification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    <tr>
                      <th scope="row" className="p-3 font-semibold text-[var(--navy)]">Package &amp; version</th>
                      <td className="p-3 font-mono text-sm">deepnec 2.0.4 (PEP 621 / Hatchling + uv.lock)</td>
                    </tr>
                    <tr>
                      <th scope="row" className="p-3 font-semibold text-[var(--navy)]">CLI entry points</th>
                      <td className="p-3 font-mono text-sm">deepnec, deepnec2, deepnec2.0, deepnec-annotate, deepnec-motif-scan, deepnec-visualize</td>
                    </tr>
                    <tr>
                      <th scope="row" className="p-3 font-semibold text-[var(--navy)]">Protein language model</th>
                      <td className="p-3 font-mono text-sm">facebook/esm2_t33_650M_UR50D (1,280-D residue-mean embeddings)</td>
                    </tr>
                    <tr>
                      <th scope="row" className="p-3 font-semibold text-[var(--navy)]">Classifier runtime</th>
                      <td className="p-3">TensorFlow Lite (<code className="font-mono text-sm">.tflite</code>) built-in deterministic CPU kernels (<code className="font-mono text-sm">BUILTIN_WITHOUT_DEFAULT_DELEGATES</code>)</td>
                    </tr>
                    <tr>
                      <th scope="row" className="p-3 font-semibold text-[var(--navy)]">License</th>
                      <td className="p-3">GNU General Public License v3.0 (<code className="font-mono text-sm">GPL-3.0-only</code>)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Section>

            {/* Chapter 2: Installation */}
            <Section id="pkg-installation" title="Installation & environment setup">
              <h3 className="font-semibold text-[var(--navy)]">System requirements</h3>
              <ul className="list-disc space-y-1.5 pl-6 text-base">
                <li><strong>Operating system</strong>: Linux, macOS, or Windows (WSL2 recommended on Windows).</li>
                <li><strong>Python runtime</strong>: Python 3.9, 3.10, or 3.11.</li>
                <li><strong>Memory (RAM)</strong>: Minimum 8 GB (16 GB recommended for batch ESM-2 650M embedding extraction; CUDA GPU used automatically when available through PyTorch).</li>
                <li><strong>Disk space</strong>: Approximately 4 GB for Hugging Face ESM-2 backbone weights (downloaded automatically on first execution) and Python dependencies.</li>
                <li><strong>Nucleotide mode prerequisite</strong>: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">TransDecoder.LongOrfs</code> must be available on <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">PATH</code> when running <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">-t nucl</code>.</li>
              </ul>

              <h3 className="font-semibold text-[var(--navy)]">Option A: Fast installation via uv (recommended)</h3>
              <p>
                <a className="font-semibold text-[var(--blue-dark)] underline" href="https://github.com/astral-sh/uv" target="_blank" rel="noreferrer">uv</a> resolves PEP 621 metadata and isolated virtual environments rapidly:
              </p>
              <CodeBlock
                label="Install with uv"
                code={`git clone https://github.com/navduhan/deepnec-2.0.git
cd deepnec-2.0
uv venv
source .venv/bin/activate
uv pip install -e .`}
              />

              <h3 className="font-semibold text-[var(--navy)]">Option B: Standard pip virtual environment</h3>
              <CodeBlock
                label="Install with pip"
                code={`git clone https://github.com/navduhan/deepnec-2.0.git
cd deepnec-2.0
python3 -m venv .venv
source .venv/bin/activate
pip install -e .`}
              />

              <h3 className="font-semibold text-[var(--navy)]">Option C: Conda or Mamba environment</h3>
              <CodeBlock
                label="Install with Conda"
                code={`conda env create -f environment.yml
conda activate deepnec
pip install -e .`}
              />

              <h3 className="font-semibold text-[var(--navy)]">Option D: Standalone source archive (.tar.gz)</h3>
              <p>
                If you downloaded <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepnec-2.0-standalone.tar.gz</code> from the{' '}
                <Link className="font-semibold text-[var(--blue-dark)] underline" href="/download">
                  Download page
                </Link>
                , verify its SHA-256 digest and install locally:
              </p>
              <CodeBlock
                label="Install from standalone archive"
                code={`shasum -a 256 -c SHA256SUMS
tar -xzf deepnec-2.0-standalone.tar.gz
cd deepnec-2.0
uv venv && source .venv/bin/activate
uv pip install -e .`}
              />

              <h3 className="font-semibold text-[var(--navy)]">Core Python dependencies</h3>
              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-left text-sm leading-6">
                  <caption className="sr-only">Core Python dependencies in pyproject.toml</caption>
                  <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold">Dependency</th>
                      <th scope="col" className="p-3 font-semibold">Version constraint</th>
                      <th scope="col" className="p-3 font-semibold">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {coreDependencies.map(([pkg, ver, role]) => (
                      <tr key={pkg}>
                        <th scope="row" className="p-3 font-mono font-semibold text-[var(--navy)]">{pkg}</th>
                        <td className="p-3 font-mono text-sm">{ver}</td>
                        <td className="p-3">{role}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">Verifying installation &amp; PATH setup</h3>
              <CodeBlock
                label="Verify CLI & run unit tests"
                code={`deepnec --version
# Output: DeepNEC 2.0.4

# Versioned aliases and module invocation
deepnec2 --version
deepnec2.0 --version
python -m deepNEC --version

# Run validation test suite
python -m unittest discover -s tests -v`}
              />
              <p>
                If your shell reports <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">command not found: deepnec</code>, ensure your virtual environment is active (<code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">source .venv/bin/activate</code>), invoke <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">uv run deepnec ...</code> directly, or add <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">$HOME/.local/bin</code> to <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">PATH</code> for user-scoped pip installs.
              </p>
            </Section>

            {/* Chapter 3: CLI Usage */}
            <Section id="pkg-cli" title="Command-line usage & options">
              <p>
                The primary classifier can be invoked via <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepnec</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepnec2</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepnec2.0</code>, or <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">python -m deepNEC</code>.
              </p>

              <h3 className="font-semibold text-[var(--navy)]">Command-line flags</h3>
              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-left text-sm leading-6">
                  <caption className="sr-only">deepnec command-line options</caption>
                  <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold">Argument</th>
                      <th scope="col" className="p-3 font-semibold">Short</th>
                      <th scope="col" className="p-3 font-semibold">Default</th>
                      <th scope="col" className="p-3 font-semibold">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {cliFlags.map(([arg, flag, def, desc]) => (
                      <tr key={arg}>
                        <th scope="row" className="p-3 font-mono font-semibold text-[var(--navy)]">{arg}</th>
                        <td className="p-3 font-mono">{flag}</td>
                        <td className="p-3 font-mono">{def}</td>
                        <td className="p-3">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">Pathway alias shortcuts (-n / --pathway)</h3>
              <p>
                The <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">-n</code> / <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">--pathway</code> option accepts both canonical pathway keys and shorthand aliases:
              </p>
              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-left text-sm leading-6">
                  <caption className="sr-only">CLI pathway aliases and canonical target names</caption>
                  <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold">CLI alias (-n)</th>
                      <th scope="col" className="p-3 font-semibold">Canonical target</th>
                      <th scope="col" className="p-3 font-semibold">Routing scope &amp; EC coverage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {pathwayAliases.map(([alias, canonical, desc]) => (
                      <tr key={canonical}>
                        <th scope="row" className="p-3 font-mono font-semibold text-[var(--navy)]">{alias}</th>
                        <td className="p-3 font-mono">{canonical}</td>
                        <td className="p-3">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">Common execution workflows</h3>
              <CodeBlock
                label="1. Full 4-phase hierarchical prediction (Phases 1 → 2 → 3 → 4)"
                code="deepnec -i query.fasta -od my_results -o deepnec_predictions.tsv"
              />
              <CodeBlock
                label="2. Binary enzyme screening only (stop at Phase 1)"
                code="deepnec -i proteome.fasta -od enzyme_screen -l Phase1"
              />
              <CodeBlock
                label="3. Pathway-targeted Phase 4 prediction (e.g., Nitrification)"
                code="deepnec -i query.fasta -od nitri_results -n nitri"
              />
              <CodeBlock
                label="4. Nucleotide FASTA ORF translation + 4-phase prediction"
                code="deepnec -i contigs_or_transcripts.fasta -t nucl -od nucl_results"
              />

              <h3 className="font-semibold text-[var(--navy)]">Output directory layout &amp; TSV columns</h3>
              <p>
                Each run creates <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">--output_dir</code> containing intermediate phase tables up to the requested <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">--level</code> along with the final summary table (<code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepnec_predictions.tsv</code> by default):
              </p>
              <ul className="list-disc space-y-1.5 pl-6 text-base">
                <li><strong>Phase 1 TSV</strong>: <code className="font-mono text-sm">SampleID</code>, <code className="font-mono text-sm">Prediction</code> (<code className="font-mono text-sm">enzyme</code> / <code className="font-mono text-sm">non_enzyme</code>), <code className="font-mono text-sm">Prob_Enzyme</code>, <code className="font-mono text-sm">Prob_NonEnzyme</code>.</li>
                <li><strong>Phase 2 TSV</strong>: <code className="font-mono text-sm">SampleID</code>, <code className="font-mono text-sm">Prediction</code> (<code className="font-mono text-sm">nitrogen</code> / <code className="font-mono text-sm">non_nitrogen</code>), <code className="font-mono text-sm">Prob_Nitrogen</code>, <code className="font-mono text-sm">Prob_NonNitrogen</code>.</li>
                <li><strong>Phase 3 TSV</strong>: <code className="font-mono text-sm">SampleID</code>, <code className="font-mono text-sm">Prediction</code>, <code className="font-mono text-sm">Predicted_Pathway</code>, <code className="font-mono text-sm">Confidence</code>, plus percentage columns for all 10 pathway classes.</li>
                <li><strong>Phase 4 summary TSV</strong>: <code className="font-mono text-sm">SampleID</code>, <code className="font-mono text-sm">Pathway</code>, <code className="font-mono text-sm">EC_Number</code>, <code className="font-mono text-sm">Confidence</code> (required input format for <code className="font-mono text-sm">deepnec-annotate</code> and <code className="font-mono text-sm">deepnec-visualize</code>).</li>
                <li><strong>Nucleotide translation artifact</strong>: <code className="font-mono text-sm">translated_proteins.fasta</code> containing predicted ORFs extracted by <code className="font-mono text-sm">TransDecoder.LongOrfs</code> when <code className="font-mono text-sm">-t nucl</code> is active.</li>
              </ul>
            </Section>

            {/* Chapter 4: Downstream Utilities */}
            <Section id="pkg-utilities" title="Downstream genomic & motif utilities">
              <p>
                Installing <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepnec</code> registers three standalone post-processing executables on <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">PATH</code>.
              </p>

              <h3 className="font-semibold text-[var(--navy)]">1. Active-site &amp; cofactor motif scanner (deepnec-motif-scan)</h3>
              <p>
                Scans FASTA protein sequences across seven conserved nitrogen-metabolism cofactor and redox-active regular expression signatures, writing per-sequence match counts alongside cleaned sequence length.
              </p>
              <CodeBlock
                label="Run deepnec-motif-scan"
                code={`deepnec-motif-scan -i query.fasta -o motif_scan_report.tsv
# Flags:
#   -i, --fasta_file   Input protein FASTA path (required)
#   -o, --output_file  Output TSV report path (default: motif_scan_report.tsv)`}
              />
              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-left text-sm leading-6">
                  <caption className="sr-only">Cofactor and catalytic motifs scanned by deepnec-motif-scan</caption>
                  <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold">Output column</th>
                      <th scope="col" className="p-3 font-semibold">Regular expression</th>
                      <th scope="col" className="p-3 font-semibold">Functional context</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {motifCatalog.map(([col, regex, desc]) => (
                      <tr key={col}>
                        <th scope="row" className="p-3 font-mono font-semibold text-[var(--navy)]">{col}</th>
                        <td className="p-3 font-mono text-sm">{regex}</td>
                        <td className="p-3">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">2. Publication figure generator (deepnec-visualize)</h3>
              <p>
                Reads a Phase 4 prediction TSV (<code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">Pathway</code> and <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">EC_Number</code> columns) and renders three 300-DPI colorblind-safe PNG figures using Okabe-Ito, <code className="font-mono text-sm">cividis</code>, and <code className="font-mono text-sm">YlGnBu</code> palettes:
              </p>
              <ul className="list-disc space-y-1.5 pl-6 text-base">
                <li><code className="font-mono text-sm">pathway_distribution.png</code>: Horizontal <code className="font-mono text-sm">cividis</code> bar chart of predicted sequence counts per nitrogen pathway with count annotations and outward-offset spines.</li>
                <li><code className="font-mono text-sm">ec_distribution.png</code>: Okabe-Ito donut chart of predicted EC proportions (automatically grouping long-tail classes beyond the top 9 into <code className="font-mono text-sm">Other ECs</code>).</li>
                <li><code className="font-mono text-sm">pathway_completeness.png</code>: Perceptually uniform <code className="font-mono text-sm">YlGnBu</code> (<code className="font-mono text-sm">0–100%</code>) heatmap measuring observed vs. expected EC coverage per pathway.</li>
              </ul>
              <CodeBlock
                label="Run deepnec-visualize"
                code={`deepnec-visualize -i my_results/deepnec_predictions.tsv -od my_results/plots
# Flags:
#   -i,  --input_tsv   Phase 4 predictions TSV file path (required)
#   -od, --output_dir  Output directory for 300-DPI PNG figures (default: deepnec_plots)`}
              />

              <h3 className="font-semibold text-[var(--navy)]">3. GFF3 genomic locus annotator (deepnec-annotate)</h3>
              <p>
                Merges Phase 4 predictions back into standard 9-column GFF3 genome annotations. Identifiers are matched against Column 9 <code className="font-mono text-sm">ID</code>, <code className="font-mono text-sm">Name</code>, <code className="font-mono text-sm">locus_tag</code>, and <code className="font-mono text-sm">protein_id</code> keys (handling <code className="font-mono text-sm">cds-</code>, <code className="font-mono text-sm">gene-</code>, <code className="font-mono text-sm">rna-</code> prefixes and trailing version suffixes such as <code className="font-mono text-sm">.1</code>). Matched features receive updated <code className="font-mono text-sm">product</code> descriptions (<code className="font-mono text-sm">[EC:...]</code>), <code className="font-mono text-sm">db_xref=EC:...</code> cross-references, <code className="font-mono text-sm">deepnec_pathway</code>, and <code className="font-mono text-sm">deepnec_confidence</code> attributes.
              </p>
              <CodeBlock
                label="Run deepnec-annotate"
                code={`deepnec-annotate -g genome.gff3 -p my_results/deepnec_predictions.tsv -o annotated_genome.gff3
# Flags:
#   -g, --gff_file     Input GFF3 genome annotation file path (required)
#   -p, --predictions  Phase 4 predictions TSV file path (required)
#   -o, --output_gff   Output annotated GFF3 path (default: annotated_output.gff)`}
              />
            </Section>

            {/* Chapter 5: Architecture */}
            <Section id="pkg-architecture" title="Hierarchical 4-phase architecture & pathways">
              <p>
                DeepNEC 2.0 decomposes nitrogen-cycle enzyme annotation into four sequential decision stages. Every neural head consumes 1,280-dimensional representations from <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">facebook/esm2_t33_650M_UR50D</code>, using phase-specific long-sequence policies that match how each classifier was trained:
              </p>
              <dl className="space-y-4">
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <dt className="font-semibold text-[var(--navy)]">Phase 1 — Binary enzyme screen (windowed complete-protein embedding)</dt>
                  <dd className="mt-1">
                    Separates <code className="font-mono text-sm">enzyme</code> from <code className="font-mono text-sm">non_enzyme</code> sequences. For proteins longer than 1,022 residues, DeepNEC extracts overlapping 1,022-residue windows with a 128-residue overlap. Midpoint ownership at each overlap assigns every residue to exactly one window before averaging residue representations across the entire protein length.
                  </dd>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <dt className="font-semibold text-[var(--navy)]">Phase 2 — Nitrogen-metabolism filter (first 1,022 residues)</dt>
                  <dd className="mt-1">
                    Classifies predicted enzymes into <code className="font-mono text-sm">nitrogen</code> vs. <code className="font-mono text-sm">non_nitrogen</code> metabolism using residue-mean ESM-2 embeddings over the first 1,022 residues.
                  </dd>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <dt className="font-semibold text-[var(--navy)]">Phase 3 — 10-class pathway classifier</dt>
                  <dd className="mt-1">
                    Assigns nitrogen-metabolism enzymes to one of 10 canonical pathway classes (including dedicated multi-pathway bridge classes for enzymes shared across denitrification, dissimilatory nitrate reduction, and nitrification).
                  </dd>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <dt className="font-semibold text-[var(--navy)]">Phase 4 — Terminal EC assignment (5 learned heads + 5 direct single-EC mappings)</dt>
                  <dd className="mt-1">
                    Multi-EC pathways dispatch to dedicated pathway-conditioned <code className="font-mono text-sm">.tflite</code> classifiers (16 learned labels total), while single-EC pathways map deterministically (5 direct labels), yielding 21 terminal outputs across 26 source EC numbers.
                  </dd>
                </div>
              </dl>

              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-left text-sm leading-6">
                  <caption className="sr-only">Canonical Phase 3 keys and Phase 4 terminal EC outputs</caption>
                  <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold">Canonical Phase 3 key</th>
                      <th scope="col" className="p-3 font-semibold">Phase 4 mechanism</th>
                      <th scope="col" className="p-3 font-semibold">Terminal EC labels</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {routes.map((r) => (
                      <tr key={r.key}>
                        <th scope="row" className="p-3 align-top font-mono font-semibold text-[var(--navy)]">{r.key}</th>
                        <td className="p-3 align-top">{r.learned ? `Learned TFLite (${r.key}_esm2.tflite)` : 'Deterministic 1-to-1 mapping'}</td>
                        <td className="p-3 align-top font-mono text-sm">{r.ec.join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            {/* Chapter 6: Deployment Manifest */}
            <Section id="pkg-manifest" title="Model & deployment manifest">
              <p>
                Every packaged release ships with <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepNEC/data/models/deployment_manifest.json</code>, recording the canonical class output order, exact byte size, SHA-256 digest, backbone identifier (<code className="font-mono text-sm">facebook/esm2_t33_650M_UR50D</code>), and long-sequence policy for all eight deployed <code className="font-mono text-sm">.tflite</code> flatbuffers (~23.1 MB combined disk footprint; ~2.89 MB per head).
              </p>

              <div className="overflow-x-auto rounded-xl border border-[var(--line)]">
                <table className="w-full text-left text-sm leading-6">
                  <caption className="sr-only">Bundled TFLite model artifacts and SHA-256 checksums</caption>
                  <thead className="bg-[#f2f7fb] text-[var(--navy)]">
                    <tr>
                      <th scope="col" className="p-3 font-semibold">Artifact relative path</th>
                      <th scope="col" className="p-3 font-semibold">Size (bytes)</th>
                      <th scope="col" className="p-3 font-semibold">Canonical class_order</th>
                      <th scope="col" className="p-3 font-semibold">SHA-256 checksum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {manifestArtifacts.map((item) => (
                      <tr key={item.path}>
                        <th scope="row" className="p-3 align-top font-mono font-semibold text-[var(--navy)]">{item.path}</th>
                        <td className="p-3 align-top font-mono whitespace-nowrap">{item.bytes}</td>
                        <td className="p-3 align-top font-mono text-sm">{item.classes}</td>
                        <td className="p-3 align-top font-mono text-sm break-all">{item.sha256}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">Programmatic checksum verification</h3>
              <p>
                Verify that all eight local <code className="font-mono text-sm">.tflite</code> artifacts match <code className="font-mono text-sm">deployment_manifest.json</code> byte-for-byte:
              </p>
              <CodeBlock label="Verify deployment_manifest.json SHA-256 digests" code={manifestVerifySnippet} />
            </Section>

            {/* Chapter 7: Python API Reference */}
            <Section id="pkg-api" title="Python API reference">
              <p>
                Developers can embed DeepNEC 2.0 directly inside Python workflows through <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepNEC.features</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepNEC.nn_prediction</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">deepNEC.utils</code>, and the downstream utility modules.
              </p>

              <h3 className="font-semibold text-[var(--navy)]">1. Neural network inference (deepNEC.nn_prediction)</h3>
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    class deepNEC.nn_prediction.TFLiteModelWrapper(model_path: str)
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Loads a <code className="font-mono">.tflite</code> flatbuffer via <code className="font-mono">tf.lite.Interpreter(num_threads=1, experimental_op_resolver_type=OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES)</code> for deterministic cross-platform CPU inference. Exposes <code className="font-mono">predict(x) -&gt; np.ndarray</code> returning <code className="font-mono">float32</code> softmax probability matrices of shape <code className="font-mono">(N, num_classes)</code> and raises <code className="font-mono">ValueError</code> on input dimension mismatch (<code className="font-mono">expected_dim = 1280</code>).
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    get_model_path(phase_name: str) -&gt; str &nbsp;|&nbsp; load_inference_model(model_path: str) -&gt; TFLiteModelWrapper
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    <code className="font-mono">get_model_path</code> resolves bundled <code className="font-mono">.tflite</code> files under <code className="font-mono">deepNEC/data/models/</code> for <code className="font-mono">&apos;phase1&apos;</code> (<code className="font-mono">&apos;p1&apos;</code>), <code className="font-mono">&apos;phase2&apos;</code> (<code className="font-mono">&apos;p2&apos;</code>), <code className="font-mono">&apos;phase3&apos;</code> (<code className="font-mono">&apos;p3&apos;</code>), or Phase 4 pathway keys (<code className="font-mono">&apos;anammox&apos;</code>, <code className="font-mono">&apos;assimilatory&apos;</code>, <code className="font-mono">&apos;denitrification&apos;</code>, <code className="font-mono">&apos;dissimilatory&apos;</code>, <code className="font-mono">&apos;nitrification&apos;</code>). <code className="font-mono">load_inference_model</code> instantiates <code className="font-mono">TFLiteModelWrapper</code> for <code className="font-mono">.tflite</code> files.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    predict_phase1(seq_records: list[dict[str, str]], esm2_embeddings: np.ndarray | None = None) -&gt; tuple[list[str], pd.DataFrame]
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    <strong>Parameters</strong>: <code className="font-mono">seq_records</code> as <code className="font-mono">[&#123;&apos;id&apos;: str, &apos;seq&apos;: str&#125;, ...]</code>; optional precomputed <code className="font-mono">(N, 1280)</code> windowed ESM-2 array.<br />
                    <strong>Returns</strong>: <code className="font-mono">(passed_ids, df)</code> where <code className="font-mono">passed_ids</code> lists sequence IDs predicted as <code className="font-mono">&apos;enzyme&apos;</code> and <code className="font-mono">df</code> contains <code className="font-mono">[&apos;SampleID&apos;, &apos;Prediction&apos;, &apos;Prob_Enzyme&apos;, &apos;Prob_NonEnzyme&apos;]</code> (percentages rounded to 2 decimals).
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    predict_phase2(seq_records: list[dict[str, str]], esm2_embeddings: np.ndarray | None = None) -&gt; tuple[list[str], pd.DataFrame]
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    <strong>Parameters</strong>: Enzyme-filtered <code className="font-mono">seq_records</code>; optional <code className="font-mono">(N, 1280)</code> truncated ESM-2 embeddings (computed automatically with <code className="font-mono">long_sequence_policy=&quot;truncate&quot;</code> if omitted).<br />
                    <strong>Returns</strong>: <code className="font-mono">(passed_ids, df)</code> for sequences predicted as <code className="font-mono">&apos;nitrogen&apos;</code>, with columns <code className="font-mono">[&apos;SampleID&apos;, &apos;Prediction&apos;, &apos;Prob_Nitrogen&apos;, &apos;Prob_NonNitrogen&apos;]</code>.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    predict_phase3(seq_records: list[dict[str, str]], esm2_embeddings: np.ndarray | None = None) -&gt; tuple[dict[str, list[dict[str, str]]], pd.DataFrame]
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    <strong>Returns</strong>: <code className="font-mono">(pathway_sequences, df)</code> where <code className="font-mono">pathway_sequences</code> maps each of the 10 canonical Phase 3 class names to its routed subset of <code className="font-mono">seq_records</code>, and <code className="font-mono">df</code> contains <code className="font-mono">[&apos;SampleID&apos;, &apos;Prediction&apos;, &apos;Predicted_Pathway&apos;, &apos;Confidence&apos;, ...10 pathway score columns...]</code>.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    predict_phase4(seq_records: list[dict[str, str]], pathway_name: str, esm2_embeddings: np.ndarray | None = None) -&gt; pd.DataFrame
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    <strong>Parameters</strong>: Pathway-routed <code className="font-mono">seq_records</code>, canonical <code className="font-mono">pathway_name</code>, and optional <code className="font-mono">(N, 1280)</code> embeddings.<br />
                    <strong>Returns</strong>: <code className="font-mono">pd.DataFrame</code> with columns <code className="font-mono">[&apos;SampleID&apos;, &apos;EC_Number&apos;, &apos;Confidence&apos;]</code> (using either the learned pathway <code className="font-mono">.tflite</code> classifier or deterministic direct mapping).
                  </p>
                </div>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">2. Feature extraction (deepNEC.features)</h3>
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    extract_phase1_features(seqs: Sequence[str], esm2_embeddings: np.ndarray | None = None) -&gt; np.ndarray
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Computes <code className="font-mono">(N, 1280)</code> <code className="font-mono">float32</code> representations for Phase 1 from <code className="font-mono">facebook/esm2_t33_650M_UR50D</code> using 1,022-residue windows with 128-residue overlap and midpoint residue ownership on proteins exceeding 1,022 residues.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    extract_esm2_embeddings(seqs: Sequence[str], long_sequence_policy: str = &quot;truncate&quot;) -&gt; np.ndarray
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Extracts <code className="font-mono">(N, 1280)</code> <code className="font-mono">float32</code> residue-mean embeddings from <code className="font-mono">facebook/esm2_t33_650M_UR50D</code>. Setting <code className="font-mono">long_sequence_policy=&quot;truncate&quot;</code> retains the first 1,022 residues (matching Phases 2–4 training); windowed mode averages non-overlapping midpoint-assigned spans across full-length sequences.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    class deepNEC.features.FEATURE()
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Physicochemical and compositional protein descriptor encoder providing <code className="font-mono">AAC(seq)</code> (20-D), <code className="font-mono">DPC(seq)</code> (400-D), <code className="font-mono">DPCP(seq)</code> (1,200-D), <code className="font-mono">TPC(seq)</code> (8,000-D), <code className="font-mono">CTD(seq, desc=&apos;ctd&apos;)</code>, <code className="font-mono">CTDC(seq)</code> (39-D), <code className="font-mono">CTDT(seq)</code> (39-D), <code className="font-mono">NMBroto(seq, nlag=30)</code> (240-D), <code className="font-mono">PAAC(seq, lambdaValue=30)</code> (50-D), <code className="font-mono">QSO(seq, max=30)</code> (120-D), <code className="font-mono">conjoint(seq)</code> / <code className="font-mono">norm_conjoint(seq)</code> (343-D), <code className="font-mono">CKSAAP(seq, k=5)</code> (2,400-D), <code className="font-mono">MOTIF(seq)</code> (10-D), and <code className="font-mono">hybrid(seq, f1, f2)</code> / <code className="font-mono">hybrid2(seq, f1, f2, f3)</code>.
                  </p>
                </div>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">3. Validation &amp; downstream helpers (deepNEC.utils, motif_scan, annotate, visualize)</h3>
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    deepNEC.utils — FASTA validation, ORF translation &amp; pathway normalization
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Parses protein and nucleotide FASTA inputs, enforces strict 20-AA alphabet validation (stripping unknown <code className="font-mono">X</code> residues with warning summaries while rejecting <code className="font-mono">B, Z, J, U, O, *</code> and alignment gaps), invokes <code className="font-mono">TransDecoder.LongOrfs</code> for nucleotide inputs (<code className="font-mono">-t nucl</code>), and normalizes CLI pathway aliases (<code className="font-mono">nitri</code>, <code className="font-mono">nfix</code>, <code className="font-mono">assim</code>, <code className="font-mono">dissim</code>, <code className="font-mono">denitri</code>, <code className="font-mono">ddn</code>, <code className="font-mono">dn</code>, <code className="font-mono">dd</code>) to canonical model keys.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    deepNEC.motif_scan.scan_sequence_motifs(record: SeqRecord) -&gt; dict[str, str | int]
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Scans a Biopython <code className="font-mono">SeqRecord</code> and returns <code className="font-mono">SampleID</code>, <code className="font-mono">Sequence_Length</code>, and integer hit counts across <code className="font-mono">Rossmann_Fold</code>, <code className="font-mono">NADP_Basic</code>, <code className="font-mono">NAD_Acidic</code>, <code className="font-mono">Ferredoxin_FeS</code>, <code className="font-mono">Mo_MGD_Binding</code>, <code className="font-mono">Heme_Binding_CXXCH</code>, and <code className="font-mono">Iron_Sulfur_CxxC</code>.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    deepNEC.annotate.parse_attributes(attr_string: str) -&gt; dict[str, str] &nbsp;|&nbsp; format_attributes(attrs: dict[str, str]) -&gt; str
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Parses and serializes GFF3 Column 9 semicolon-delimited attribute strings when enriching <code className="font-mono">product</code>, <code className="font-mono">db_xref</code>, <code className="font-mono">deepnec_pathway</code>, and <code className="font-mono">deepnec_confidence</code> tags.
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--line)] bg-[#fafdff] p-4">
                  <p className="font-mono text-sm font-semibold text-[var(--navy)]">
                    deepNEC.visualize.plot_pathway_distribution(df, output_path) &nbsp;|&nbsp; plot_ec_distribution(df, output_path) &nbsp;|&nbsp; plot_pathway_completeness(df, output_path)
                  </p>
                  <p className="mt-2 text-sm leading-6">
                    Renders 300-DPI colorblind-safe PNG visualizations directly from a Phase 4 predictions <code className="font-mono">DataFrame</code>.
                  </p>
                </div>
              </div>

              <h3 className="font-semibold text-[var(--navy)]">Programmatic end-to-end Python pipeline</h3>
              <p>
                The example below runs all four phases in Python while caching truncated 1,280-D ESM-2 embeddings once across Phases 2, 3, and 4:
              </p>
              <CodeBlock label="Programmatic Python inference (Phases 1 → 4)" code={pythonApiSnippet} />
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}

function HelpWithSearchParams() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const queryTab: DocTab | null = rawTab === 'package' ? 'package' : rawTab === 'web' ? 'web' : null;
  return <HelpHub queryTab={queryTab} />;
}

export default function Help() {
  return (
    <Suspense fallback={<HelpHub queryTab={null} />}>
      <HelpWithSearchParams />
    </Suspense>
  );
}
