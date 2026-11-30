/**
 * Welche Subdomains neue Abteilungen bzw. Vereine bekommen dürfen.
 *
 * Bewusst getrennt von `RESERVED_SUBDOMAINS`: Jene Liste steuert das Routing (dort gibt es keine Abteilung)
 * und bleibt klein, damit bestehende Abteilungen nie unerreichbar werden. Diese Regeln gelten nur beim
 * Anlegen und Umbenennen. Verbandsnamen (cevi, jubla, pfadi …) sind ausdrücklich erlaubt.
 *
 * - `reserved`: Infrastruktur und eigene (künftige) Dienste, exakter Treffer. Gilt auch für globale Admins.
 * - `misleading`: wirkt wie eine offizielle Login-/Konto-/Supportseite (Phishing-Gefahr).
 * - `offensive`: anstössige, beleidigende oder extremistische Begriffe.
 * Globale Admins dürfen `misleading` und `offensive` übersteuern (Fehlalarme).
 */
import { RESERVED_SUBDOMAINS } from './constants.js';

export type DepartmentSlugIssue = 'reserved' | 'misleading' | 'offensive';

/** Zusätzlich zum Routing reserviert: Mail, DNS, Betrieb und eigene Dienste */
export const BLOCKED_DEPARTMENT_SLUGS: readonly string[] = [
  ...RESERVED_SUBDOMAINS,
  // Mail und DNS (Mailclients fragen autodiscover/autoconfig selbst ab)
  'autodiscover', 'autoconfig', 'mx', 'smtp', 'imap', 'pop', 'pop3', 'webmail', 'email', 'postmaster',
  'hostmaster', 'abuse', 'noreply', 'no-reply', 'ns1', 'ns2', 'dns', 'ftp', 'sftp', 'vpn', 'ssh',
  // Betrieb
  'traefik', 'grafana', 'kuma', 'uptime', 'monitor', 'monitoring', 'metrics', 'logs', 'portainer', 'db',
  'database', 'redis', 'backup', 'backups', 'git', 'ci', 'registry', 'assets', 'media', 'img', 'images',
  'files', 'uploads', 'cdn1', 'cdn2', 'proxy', 'internal', 'intern', 'local', 'localhost',
  // Eigene Seiten und Umgebungen
  'blog', 'news', 'newsletter', 'faq', 'kontakt', 'contact', 'impressum', 'datenschutz', 'privacy',
  'agb', 'terms', 'legal', 'about', 'ueber-uns', 'shop', 'store', 'preise', 'pricing', 'demo', 'test',
  'tests', 'testing', 'beta', 'alpha', 'preview', 'sandbox', 'stage', 'prod', 'production', 'qa',
  'portal', 'dashboard', 'konto', 'account', 'accounts', 'profil', 'profile', 'register', 'registrieren',
  'signup', 'signin', 'logout', 'sso', 'oauth', 'id', 'my', 'mein', 'root', 'system', 'server', 'web',
  'mobile', 'm', 'feedback', 'support', 'hilfe-center', 'helpdesk', 'security', 'sicherheit', 'schichtplan',
  'vereins-schichtplan', 'null', 'undefined',
];

/** Wortteile, die nach offizieller Anmelde-, Konto- oder Zahlungsseite aussehen (irgendwo im Namen) */
const MISLEADING_PARTS = [
  'login', 'logon', 'signin', 'passwort', 'password', 'passwd', 'kennwort', 'account', 'verify', 'verifiz',
  'bestaetig', 'sicherheit', 'security', 'helpdesk', 'webmail', 'oauth', 'paypal', 'twint', 'postfinance',
  'raiffeisen', 'kreditkarte', 'creditcard', 'zahlung', 'payment', 'invoice',
];

/** Kurze Wörter, die nur als ganzer Namensteil (zwischen Bindestrichen) irreführend sind (sonst z. B. «badminton») */
const MISLEADING_TOKENS = [
  'admin', 'administrator', 'konto', 'support', 'auth', 'sso', '2fa', 'mfa', 'bank', 'ubs', 'zkb', 'rechnung',
  'anmeldung', 'offiziell', 'official',
];

/**
 * Anstössig, wenn sie irgendwo im Namen vorkommen. Nur Begriffe, die in normalen Orts- und Vereinsnamen
 * (DE/FR/IT/EN) nicht als Teilwort auftauchen.
 */
const OFFENSIVE_PARTS = [
  // Deutsch
  'fick', 'ficken', 'arschloch', 'wichser', 'wixer', 'hurensohn', 'fotze', 'schlampe', 'scheiss', 'scheise',
  'pimmel', 'schwuchtel', 'kanake', 'spast', 'missgeburt', 'kinderschaender', 'vergewaltig',
  // Englisch
  'fuck', 'motherf', 'shit', 'bitch', 'wanker', 'faggot', 'nigger', 'nigga', 'neger', 'whore', 'dildo',
  'porn', 'paedo', 'pedophil', 'paedophil', 'blowjob', 'rapist',
  // Französisch / Italienisch
  'putain', 'connard', 'encule', 'merde', 'salaud', 'cazzo', 'vaffanculo', 'puttana', 'stronzo', 'coglion',
  'minchia',
  // Extremismus
  'hitler', 'nsdap', 'siegheil', 'heilhitler', 'whitepower', 'whitepride', 'rassenkrieg',
];

/**
 * Nur als ganzer Namensteil anstössig, weil sie sonst in harmlosen Wörtern stecken (Marsch, Kanal, Torpedo,
 * Cunter, Churer …). Keine Begriffe, die Gruppen selbst als Namen tragen (z. B. queere oder religiöse Vereine).
 */
const OFFENSIVE_TOKENS = [
  'arsch', 'hure', 'huren', 'nutte', 'nazi', 'nazis', 'sex', 'sexy', 'xxx', 'anal', 'cunt', 'tits', 'titten',
  'penis', 'pedo', 'kkk', 'isis', 'pute', 'salope', 'slut', 'rape', 'spasti', 'kacke', 'pisse', 'wtf',
];

/** Zahlen, die oft für Buchstaben stehen (f1ck, sh1t, h1tl3r) */
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's' };

const deleet = (value: string) => value.replace(/[0134578@$]/g, (c) => LEET[c] ?? c);

/** Wiederholte Buchstaben zusammenfassen (fuuuck -> fuck), damit Dehnungen nicht durchrutschen */
const squeeze = (value: string) => value.replace(/(.)\1+/g, '$1');

/** Prüft eine Subdomain. `null` = in Ordnung. Formatfehler (Länge, Zeichen) prüft `DepartmentSlugSchema`. */
export function departmentSlugIssue(rawSlug: string): DepartmentSlugIssue | null {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) return null;
  if (BLOCKED_DEPARTMENT_SLUGS.includes(slug)) return 'reserved';

  const tokens = slug.split('-').filter(Boolean);
  const leetTokens = tokens.map(deleet);
  const joined = deleet(tokens.join(''));
  const variants = [joined, squeeze(joined)];
  const tokenVariants = new Set([...tokens, ...leetTokens, ...leetTokens.map(squeeze)]);

  const hasPart = (parts: readonly string[]) => variants.some((v) => parts.some((p) => v.includes(p)));
  const hasToken = (list: readonly string[]) => list.some((t) => tokenVariants.has(t));

  if (hasPart(OFFENSIVE_PARTS) || hasToken(OFFENSIVE_TOKENS)) return 'offensive';
  if (hasPart(MISLEADING_PARTS) || hasToken(MISLEADING_TOKENS)) return 'misleading';
  return null;
}

/** Für globale Admins: nur die harte Sperre (Infrastruktur), alles andere dürfen sie bewusst übersteuern */
export function adminDepartmentSlugIssue(rawSlug: string): DepartmentSlugIssue | null {
  return BLOCKED_DEPARTMENT_SLUGS.includes(rawSlug.trim().toLowerCase()) ? 'reserved' : null;
}
