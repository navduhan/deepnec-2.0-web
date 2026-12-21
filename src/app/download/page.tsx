import Link from 'next/link';
import { ArrowUpRight, BookOpen, Box, Download, Github, Terminal } from 'lucide-react';
import { withBasePath } from '@/lib/base-path';

export default function DownloadPage() {
  return (
    <div className="space-y-8 py-5 sm:py-8">
      <header className="rounded-[1.75rem] bg-gradient-to-r from-[var(--navy)] to-[#173f66] px-6 py-9 text-white sm:px-9">
        <p className="eyebrow !text-[#f3a8bc]">Standalone version</p>
        <h1 className="mt-3 font-display text-4xl font-semibold">Run DeepNEC 2.0 locally</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#dbeafe]">
          Use the command-line package and Python API to run the four-phase prediction workflow on your own workstation or server.
        </p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
        <section className="surface p-6 sm:p-8">
          <Terminal className="h-6 w-6 text-[var(--blue)]" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-[var(--navy)]">Install from the repository</h2>
          <pre className="mt-5 overflow-x-auto rounded-xl bg-[var(--navy)] p-5 text-sm leading-6 text-[#d9e9f6]">
            <code>{`git clone https://github.com/navduhan/deepnec-2.0.git\ncd deepnec-2.0\nuv venv && source .venv/bin/activate\nuv pip install -e .`}</code>
          </pre>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="https://github.com/navduhan/deepnec-2.0" target="_blank" rel="noreferrer" className="btn-primary">
              <Github className="h-4 w-4" /> Open GitHub <ArrowUpRight className="h-4 w-4" />
            </a>
            <Link href="/help?tab=package" className="btn-secondary">
              <BookOpen className="h-4 w-4" /> Standalone &amp; API Docs
            </Link>
          </div>
        </section>
        <aside className="space-y-4">
          <section className="surface p-6">
            <Box className="h-5 w-5 text-[var(--pink)]" />
            <h2 className="mt-4 font-display text-xl font-semibold text-[var(--navy)]">What is included</h2>
            <ul className="mt-4 space-y-2 text-sm text-[var(--ink)]">
              <li>Frozen TFLite models and SHA-256 deployment manifest</li>
              <li>ESM-2 650M feature extraction and Python API</li>
              <li>Four-phase hierarchical CLI prediction workflow</li>
              <li>GFF3 annotator, cofactor motif scanner, and 300-DPI plot generator</li>
            </ul>
          </section>
          <section className="rounded-[1.5rem] border border-[#efc5d0] bg-[var(--pink-soft)] p-6">
            <Download className="h-5 w-5 text-[var(--pink)]" />
            <h2 className="mt-4 font-display text-xl font-semibold text-[var(--navy)]">Download standalone package</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--ink)]">
              A source archive containing the tracked models, manifest, and environment specification. ESM-2 backbone weights download automatically on first use.
            </p>
            <a className="btn-primary mt-4" href={withBasePath('/download/deepnec-2.0-standalone.tar.gz')}>
              Download .tar.gz
            </a>
            <a className="mt-3 block text-sm font-semibold text-[var(--navy)] underline" href={withBasePath('/download/SHA256SUMS')}>
              SHA-256 checksum
            </a>
            <p className="mt-3 text-sm leading-6 text-[var(--ink)]">
              Extract with <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-sm">tar -xzf deepnec-2.0-standalone.tar.gz</code>, enter the <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-sm">deepnec-2.0</code> directory, and follow the setup steps in the{' '}
              <Link className="font-semibold text-[var(--blue-dark)] underline" href="/help?tab=package">
                Standalone &amp; API Docs
              </Link>{' '}
              or review web workflow guidance in the{' '}
              <Link className="font-semibold text-[var(--blue-dark)] underline" href="/help">
                Web Server Guide
              </Link>
              .
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
