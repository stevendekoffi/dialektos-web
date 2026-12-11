import Link from "next/link";
import { AppHeader } from "@/components/layout/app-header";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-surface-canvas">
      <AppHeader />
      <main className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
        <p className="font-mono text-sm font-semibold text-brand">404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          The page or learner record you requested could not be found.
        </p>
        <Link
          href="/learners"
          className="mt-6 inline-flex h-9 items-center justify-center rounded-lg bg-brand px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-hover"
        >
          Back to Learners
        </Link>
      </main>
    </div>
  );
}
