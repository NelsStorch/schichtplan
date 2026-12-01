import { notFound } from 'next/navigation';

/**
 * Fängt alle unbekannten Pfade ab, damit sie die gebrandete 404-Seite (`[locale]/not-found.tsx`)
 * zeigen statt der Standardseite von Next.js.
 */
export default function CatchAllNotFound() {
  notFound();
}
