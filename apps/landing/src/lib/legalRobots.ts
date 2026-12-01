import type { Metadata } from 'next';

/**
 * Rechtsseiten: nicht in Suchmaschinen, keine Kopie im Cache.
 * Bewusst nicht in LegalPage.tsx: Das ist eine Client-Komponente ('use client'), und aus einer solchen
 * Datei kommt in generateMetadata nur eine Client-Referenz statt des Objekts an. Next lässt das robots-Tag
 * dann stillschweigend weg.
 */
export const LEGAL_ROBOTS = {
  index: false,
  follow: false,
  nocache: true,
  noarchive: true,
  'max-snippet': 0,
} satisfies Metadata['robots'];
