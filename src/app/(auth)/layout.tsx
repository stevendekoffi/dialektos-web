import * as React from "react";
import Link from "next/link";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-surface-canvas px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-2.5 rounded-lg py-1 focus-visible:outline-brand"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 42 36"
              className="h-9 w-10 shrink-0"
            >
              <path
                fill="#002E9E"
                fillRule="evenodd"
                clipRule="evenodd"
                d="M2 3H16.5C24.784 3 31.5 9.716 31.5 18C31.5 26.284 24.784 33 16.5 33H2V3ZM8.5 8.8H16.2C21.281 8.8 25.4 12.919 25.4 18C25.4 23.081 21.281 27.2 16.2 27.2H13.1L8.9 30.8L9.9 27.2H8.5V8.8Z"
              />
              <circle cx="36" cy="9" r="3.8" fill="#E11D24" />
            </svg>
            <span className="text-xl font-semibold tracking-tight text-slate-900">
              Dialektos
            </span>
          </Link>
          <p className="mt-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
            Language Operations &amp; Coaching Platform
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}
