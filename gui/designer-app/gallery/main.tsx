// The entry of the dev-only schema gallery page (`gallery.html`, served by
// `make gui:dev`). It adds what the app shell gives the Designer (the
// stylesheet, the theme tokens on the document root, the i18n provider) and a
// switch for the color scheme and the language. The sections and rows are
// `SchemaGallery` in `@shojiku/designer/gallery`.
//
// The page starts in the browser's own color scheme and language, the language
// picked as the app picks it, so a screenshot chooses both through the browser
// context.

import '../src/tailwind.css';
import { type ColorScheme, cssVars, I18nProvider, LOCALES, resolveTheme } from '@shojiku/designer';
import { SchemaGallery } from '@shojiku/designer/gallery';
import { StrictMode, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { detectLocale } from '../src/locale/detect';
import { resolveScheme } from '../src/theme/scheme';

const SCHEMES: readonly ColorScheme[] = ['light', 'dark'];
const LOCALE_TAGS: readonly string[] = LOCALES.map((locale) => locale.tag);

function Switch<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string;
  readonly options: readonly T[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}) {
  return (
    <fieldset className="m-0 flex flex-wrap items-center gap-2 border-0 p-0 text-sm">
      <legend className="float-left p-0 text-muted">{label}</legend>
      {options.map((option) => (
        <label key={option} className="flex items-center gap-1">
          <input
            type="radio"
            className="m-0"
            name={label}
            checked={option === value}
            onChange={() => onChange(option)}
          />
          {option}
        </label>
      ))}
    </fieldset>
  );
}

function GalleryPage() {
  const [scheme, setScheme] = useState<ColorScheme>(() =>
    resolveScheme('auto', window.matchMedia('(prefers-color-scheme: dark)')),
  );
  const [locale, setLocale] = useState(() =>
    detectLocale({ override: null, navigatorLanguages: navigator.languages }),
  );
  // The tokens go on the document root, as in the app shell: overlays are
  // portaled to <body>, outside this page's own root element.
  useLayoutEffect(() => {
    for (const [name, value] of Object.entries(cssVars(resolveTheme(scheme)))) {
      document.documentElement.style.setProperty(name, value);
    }
  }, [scheme]);
  return (
    <I18nProvider locale={locale}>
      <div className="sj-app min-h-dvh bg-bg text-text">
        <header className="flex flex-wrap items-center gap-6 border-0 border-b border-solid border-border bg-chrome px-4 py-2">
          <h1 className="m-0 text-base font-semibold">Schema field gallery</h1>
          <Switch label="Scheme" options={SCHEMES} value={scheme} onChange={setScheme} />
          <Switch label="Language" options={LOCALE_TAGS} value={locale} onChange={setLocale} />
        </header>
        <SchemaGallery />
      </div>
    </I18nProvider>
  );
}

const root = document.getElementById('root');
if (root === null) {
  throw new Error('missing #root element');
}
createRoot(root).render(
  <StrictMode>
    <GalleryPage />
  </StrictMode>,
);
