import { describe, expect, it } from 'vitest';
import { adminDepartmentSlugIssue, BLOCKED_DEPARTMENT_SLUGS, departmentSlugIssue, RESERVED_SUBDOMAINS } from '@schichtplan/shared';

describe('departmentSlugIssue', () => {
  it('lässt normale Orts-, Vereins- und Verbandsnamen zu', () => {
    for (const slug of [
      'illnau-effretikon', 'cevi-zuerich', 'jubla-wil', 'pfadi-bern', 'cevi', 'jubla', 'pfadi', 'verein',
      'badminton-club', 'marsch-gruppe', 'kanal-team', 'torpedo', 'cunter', 'churer-turnverein', 'sandbank',
      'clubs-uster', 'fagotto', 'en-retard', 'dick-und-duenn', 'queer-chor', 'nazionale',
      'sola-2026', 'tv-muster', 'scharf',
    ]) {
      expect(departmentSlugIssue(slug), slug).toBeNull();
    }
  });

  it('sperrt Infrastruktur und eigene Dienste exakt', () => {
    for (const slug of [...RESERVED_SUBDOMAINS, 'autodiscover', 'autoconfig', 'webmail', 'blog', 'traefik', 'demo']) {
      expect(departmentSlugIssue(slug), slug).toBe('reserved');
    }
    expect(BLOCKED_DEPARTMENT_SLUGS).toEqual(expect.arrayContaining([...RESERVED_SUBDOMAINS]));
  });

  it('erkennt irreführende Namen (Phishing)', () => {
    for (const slug of ['cevi-login', 'login-sicherheit', 'passwort-reset', 'konto-pruefen', 'paypal-hilfe', 'cevi-admin', 'tw1nt-zahlung']) {
      expect(departmentSlugIssue(slug), slug).toBe('misleading');
    }
  });

  it('erkennt anstössige Begriffe, auch mit Zahlen, Dehnungen und Bindestrichen', () => {
    for (const slug of ['fuck-cevi', 'f-u-c-k', 'fuuuck', 'sh1t-happens', 'h1tl3r', 'sieg-heil', 'cevi-arsch', 'nazi-jugend', 'merde-alors', 'cazzo-club']) {
      expect(departmentSlugIssue(slug), slug).toBe('offensive');
    }
  });

  it('lässt globale Admins irreführende und anstössige Treffer übersteuern, reservierte nicht', () => {
    expect(adminDepartmentSlugIssue('cevi-login')).toBeNull();
    expect(adminDepartmentSlugIssue('api')).toBe('reserved');
    expect(adminDepartmentSlugIssue('autodiscover')).toBe('reserved');
  });
});
