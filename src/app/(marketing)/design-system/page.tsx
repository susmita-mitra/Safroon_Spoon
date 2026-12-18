import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { formatMoney, money } from "@/lib/money";

export const metadata: Metadata = {
  title: "Design System",
  robots: { index: false },
};

const SCALES = ["forest", "terracotta", "saffron"] as const;
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

// Static class map so Tailwind can see every class at build time.
const SWATCH: Record<(typeof SCALES)[number], Record<(typeof STEPS)[number], string>> = {
  forest: { 50: "bg-forest-50", 100: "bg-forest-100", 200: "bg-forest-200", 300: "bg-forest-300", 400: "bg-forest-400", 500: "bg-forest-500", 600: "bg-forest-600", 700: "bg-forest-700", 800: "bg-forest-800", 900: "bg-forest-900" },
  terracotta: { 50: "bg-terracotta-50", 100: "bg-terracotta-100", 200: "bg-terracotta-200", 300: "bg-terracotta-300", 400: "bg-terracotta-400", 500: "bg-terracotta-500", 600: "bg-terracotta-600", 700: "bg-terracotta-700", 800: "bg-terracotta-800", 900: "bg-terracotta-900" },
  saffron: { 50: "bg-saffron-50", 100: "bg-saffron-100", 200: "bg-saffron-200", 300: "bg-saffron-300", 400: "bg-saffron-400", 500: "bg-saffron-500", 600: "bg-saffron-600", 700: "bg-saffron-700", 800: "bg-saffron-800", 900: "bg-saffron-900" },
};

const SEMANTIC = [
  ["Primary", "bg-primary text-primary-foreground"],
  ["Brand", "bg-brand text-brand-foreground"],
  ["Highlight", "bg-highlight text-highlight-foreground"],
  ["Secondary", "bg-secondary text-secondary-foreground"],
  ["Accent", "bg-accent text-accent-foreground"],
  ["Muted", "bg-muted text-muted-foreground"],
  ["Success", "bg-success text-success-foreground"],
  ["Warning", "bg-warning text-warning-foreground"],
  ["Info", "bg-info text-info-foreground"],
  ["Destructive", "bg-destructive text-destructive-foreground"],
  ["Inverse", "bg-surface-inverse text-surface-inverse-foreground"],
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-display-sm">{title}</h2>
      {children}
    </section>
  );
}

export default function DesignSystemPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-14 px-6 pt-28 pb-16 lg:pt-36">
      <header className="space-y-2">
        <p className="text-sm font-semibold tracking-[0.2em] text-brand uppercase">Foundation</p>
        <h1 className="font-display text-display-lg">Saffron Spoon design system</h1>
        <p className="max-w-prose text-muted-foreground">
          Brand scales, semantic tokens and type. Contrast pairs are verified by{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 text-sm">npm run check:contrast</code>.
        </p>
      </header>

      <Section title="Brand scales">
        <div className="space-y-3">
          {SCALES.map((scale) => (
            <div key={scale} className="grid grid-cols-[7rem_1fr] items-center gap-3">
              <span className="text-sm font-medium capitalize">{scale}</span>
              <div className="grid grid-cols-10 overflow-hidden rounded-lg">
                {STEPS.map((s) => (
                  <div key={s} className={`h-12 ${SWATCH[scale][s]}`} title={`${scale}-${s}`} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Semantic tokens">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {SEMANTIC.map(([label, cls]) => (
            <div key={label} className={`rounded-xl p-4 text-sm font-semibold ${cls}`}>
              {label}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typography">
        <div className="space-y-4">
          <p className="font-display text-display-2xl">A taste of home</p>
          <p className="font-display text-display-lg italic">Everywhere, every table.</p>
          <p lang="bn" className="text-display-md">
            স্যাফরন স্পুন — খেতে ভালোবাসি!
          </p>
          <p className="max-w-prose text-lg">
            Manrope sets the interface: menus, forms, dashboards and data. Fraunces carries the
            editorial voice. Noto Sans and Serif Bengali render Bengali with correct conjuncts.
          </p>
          <p lang="bn" className="max-w-prose text-lg">
            ঘরে রান্না করা খাবার, স্থানীয় শেফ এবং ছোট ক্যাটারিং ব্যবসার জন্য একটি বুদ্ধিমান বাজার।
          </p>
        </div>
      </Section>

      <Section title="Controls">
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Section>

      <Section title="Iconography">
        <ul className="max-w-prose list-disc space-y-1 ps-5 text-lg">
          <li>One icon set: lucide-react, stroke icons only, 16 px in buttons and 20 px in cards.</li>
          <li>Icons next to text are decorative (aria-hidden); an icon-only control always has an accessible name.</li>
          <li>Icons sit before their label; colour comes from the text colour or the brand token, never a new hex.</li>
          <li>Loading states swap the icon for a spinning Loader2 and mark the button aria-busy.</li>
        </ul>
      </Section>

      <Section title="Money formatting">
        <ul className="space-y-1 font-mono text-sm">
          <li>{formatMoney(money(125050, "BDT"), "en-GB")} · BDT, en-GB</li>
          <li>{formatMoney(money(125050, "BDT"), "bn-BD")} · BDT, bn-BD</li>
          <li>{formatMoney(money(125000, "BDT"), "en-GB")} · BDT (en)</li>
          <li>{formatMoney(money(1500, "JPY"), "ja-JP")} · JPY (0 minor digits)</li>
        </ul>
      </Section>
    </main>
  );
}
