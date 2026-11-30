import type { BlogPostDefinition } from '../types';

export const release312MobileHaBlogPost: BlogPostDefinition = {
  slug: 'release-3-1-2-mobile-ha-blog',
  publishedAt: '2026-11-30',
  category: 'release',
  version: '3.1.2',
  readingTimeMinutes: 3,
  author: 'Schichtplan Team',
  helpPath: '/wissen/wer-sieht-was/',
  translations: {
    de: {
      title: 'Release 3.1.2: Mobile-first, Blog und hochverfügbare Schweizer Infrastruktur',
      excerpt:
        'Version 3.1.2 bringt eine überarbeitete Smartphone-Ansicht, unseren neuen viersprachigen Blog mit RSS-Feed, besseren Subdomain-Schutz und den Umzug auf eine hochverfügbare Infrastruktur in der Schweiz.',
      body: [
        {
          type: 'paragraph',
          text: 'Hinter den Kulissen und an der Oberfläche hat sich in den letzten Tagen viel getan. Mit Version 3.1.2 bündeln wir mehrere grosse Verbesserungen für Helferinnen, Helfer und OKs: eine spürbar angenehmere mobile Bedienung, den neuen Blog auf der Startseite und eine massiv ausgebaute Server-Infrastruktur mit Fokus auf Ausfallsicherheit.',
        },
        {
          type: 'heading',
          text: 'Hochverfügbare Infrastruktur mit Hauptbetrieb in der Schweiz',
        },
        {
          type: 'paragraph',
          text: 'Wenn am Festwochenende hunderte Schichten gleichzeitig laufen, muss der Schichtplan jederzeit erreichbar bleiben. Deshalb betreiben wir den Dienst neu auf einer hochverfügbaren Kubernetes-Infrastruktur über mehrere unabhängige Standorte mit Hauptbetrieb in der Schweiz und automatischem Failover. Auch die Datenbank wurde auf PostgreSQL 18 aktualisiert und die Datenschutzerklärung entsprechend ergänzt.',
        },
        {
          type: 'heading',
          text: 'Mobile-first-Überarbeitung der App',
        },
        {
          type: 'paragraph',
          text: 'Die grosse Mehrheit der Helfenden öffnet den Schichtplan auf dem Smartphone. Mit 3.1.2 wurden Abstände, Navigation, Karten und Formulare durchgehend für kleine Bildschirme optimiert, damit das Eintragen, Prüfen und Verwalten von Schichten auch unterwegs mit einer Hand mühelos funktioniert.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Neuer Blog in 4 Sprachen:',
              text: 'Neuigkeiten, Release-Notes und Praxistipps gibt es ab sofort direkt auf der Startseite auf Deutsch, Französisch, Italienisch und Englisch, inklusive Live-Suche, RSS-Feed und direkter Verknüpfung ins Hilfe-Center.',
            },
            {
              title: 'Besserer Schutz für Abteilungs-Subdomains:',
              text: 'Bei der Wahl einer Subdomain werden reservierte, irreführende und anstössige Namen automatisch blockiert, damit offizielle Adressen eindeutig bleiben.',
            },
            {
              title: 'Community & Transparenz:',
              text: 'Das Open-Source-Repository enthält neu einen Code of Conduct für ein respektvolles Miteinander bei Rückmeldungen und Pull Requests.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Aktualisierte Datenschutzerklärung',
          text: 'Alle Details zu den neuen Server-Standorten in der Schweiz und der EU, zu Backups sowie zur Datenverarbeitung findest du wie gewohnt transparent in unserer Datenschutzerklärung.',
        },
      ],
    },
    fr: {
      title: 'Version 3.1.2 : Mobile-first, blog et infrastructure suisse haute disponibilité',
      excerpt:
        'La version 3.1.2 apporte une interface mobile repensée, notre nouveau blog en quatre langues avec flux RSS, une meilleure protection des sous-domaines et une infrastructure haute disponibilité en Suisse.',
      body: [
        {
          type: 'paragraph',
          text: 'Beaucoup de nouveautés ont vu le jour ces derniers jours, aussi bien sous le capot que dans l\'interface. La version 3.1.2 réunit plusieurs améliorations majeures pour les bénévoles et les comités : une expérience smartphone nettement plus fluide, le nouveau blog sur la page d\'accueil et une infrastructure serveur renforcée pour une fiabilité maximale.',
        },
        {
          type: 'heading',
          text: 'Infrastructure haute disponibilité hébergée principalement en Suisse',
        },
        {
          type: 'paragraph',
          text: 'Lorsque des centaines de créneaux tournent en même temps pendant un week-end de fête, le planning doit rester accessible sans interruption. Le service fonctionne désormais sur une infrastructure Kubernetes haute disponibilité répartie sur plusieurs sites indépendants, avec exploitation principale en Suisse et basculement automatique. La base de données est passée à PostgreSQL 18 et la déclaration de confidentialité a été mise à jour.',
        },
        {
          type: 'heading',
          text: 'Refonte mobile-first de l\'application',
        },
        {
          type: 'paragraph',
          text: 'La grande majorité des bénévoles consultent le planning sur smartphone. Avec la version 3.1.2, la navigation, les espacements, les cartes et les formulaires ont été optimisés pour les petits écrans afin que l\'inscription et la gestion des créneaux restent simples en déplacement.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Nouveau blog en 4 langues :',
              text: 'Les actualités, notes de version et conseils pratiques sont désormais publiés directement sur la page d\'accueil en allemand, français, italien et anglais, avec recherche en direct, flux RSS et liens vers le centre d\'aide.',
            },
            {
              title: 'Protection renforcée des sous-domaines :',
              text: 'Les noms réservés, trompeurs ou offensants sont automatiquement bloqués lors du choix d\'un sous-domaine de groupe.',
            },
            {
              title: 'Communauté et transparence :',
              text: 'Le dépôt open source dispose désormais d\'un code de conduite pour encourager des échanges respectueux autour des retours et des contributions.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Déclaration de confidentialité mise à jour',
          text: 'Tous les détails sur les nouveaux sites de serveurs en Suisse et dans l\'UE, les sauvegardes et le traitement des données sont disponibles en toute transparence dans notre déclaration de confidentialité.',
        },
      ],
    },
    it: {
      title: 'Versione 3.1.2: Mobile-first, blog e infrastruttura svizzera ad alta disponibilità',
      excerpt:
        'La versione 3.1.2 introduce un\'interfaccia mobile rinnovata, il nuovo blog in quattro lingue con feed RSS, una maggiore protezione dei sottodomini e il passaggio a un\'infrastruttura ad alta disponibilità in Svizzera.',
      body: [
        {
          type: 'paragraph',
          text: 'Negli ultimi giorni abbiamo lavorato intensamente sia dietro le quinte sia sull\'interfaccia. La versione 3.1.2 raccoglie diversi miglioramenti importanti per volontari e comitati: un utilizzo molto più comodo su smartphone, il nuovo blog sulla pagina iniziale e un\'infrastruttura server potenziata per garantire massima affidabilità.',
        },
        {
          type: 'heading',
          text: 'Infrastruttura ad alta disponibilità con sede principale in Svizzera',
        },
        {
          type: 'paragraph',
          text: 'Quando durante un fine settimana di festa sono attivi centinaia di turni contemporaneamente, il piano turni deve rimanere sempre raggiungibile. Per questo gestiamo ora il servizio su un\'infrastruttura Kubernetes ad alta disponibilità distribuita su più sedi indipendenti, con operatività principale in Svizzera e failover automatico. Anche il database è stato aggiornato a PostgreSQL 18 e l\'informativa sulla privacy è stata adeguata.',
        },
        {
          type: 'heading',
          text: 'Revisione mobile-first dell\'app',
        },
        {
          type: 'paragraph',
          text: 'La maggior parte dei volontari apre il piano turni dallo smartphone. Con la versione 3.1.2 navigazione, spaziature, schede e moduli sono stati ottimizzati per gli schermi piccoli, rendendo l\'iscrizione e la gestione dei turni ancora più semplici in movimento.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Nuovo blog in 4 lingue:',
              text: 'Novità, note di rilascio e consigli pratici sono ora disponibili direttamente sulla pagina iniziale in tedesco, francese, italiano e inglese, con ricerca live, feed RSS e collegamenti al centro assistenza.',
            },
            {
              title: 'Migliore protezione per i sottodomini:',
              text: 'Nella scelta di un sottodominio di sezione i nomi riservati, fuorvianti o offensivi vengono bloccati automaticamente.',
            },
            {
              title: 'Community e trasparenza:',
              text: 'Il repository open source include ora un Code of Conduct per una collaborazione rispettosa su segnalazioni e pull request.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Informativa sulla privacy aggiornata',
          text: 'Tutti i dettagli sulle nuove sedi dei server in Svizzera e nell\'UE, sui backup e sul trattamento dei dati sono disponibili in modo trasparente nella nostra informativa sulla privacy.',
        },
      ],
    },
    en: {
      title: 'Release 3.1.2: Mobile-First Redesign, Blog, and High-Availability Swiss Infrastructure',
      excerpt:
        'Version 3.1.2 brings a mobile-first UI overhaul, our new four-language blog with RSS feed, stronger subdomain protection, and a move to high-availability infrastructure in Switzerland.',
      body: [
        {
          type: 'paragraph',
          text: 'A lot has happened both under the hood and across the interface over the past few days. Release 3.1.2 brings together several major upgrades for volunteers and organizers: a noticeably smoother mobile experience, our new blog on the landing page, and a significantly stronger server infrastructure built for uptime.',
        },
        {
          type: 'heading',
          text: 'High-Availability Infrastructure Hosted Primarily in Switzerland',
        },
        {
          type: 'paragraph',
          text: 'When hundreds of shifts run concurrently over an event weekend, the schedule needs to stay online without interruption. We now run the service on a high-availability Kubernetes setup across independent locations, with primary operations in Switzerland and automatic failover. We also upgraded the database to PostgreSQL 18 and updated our privacy policy accordingly.',
        },
        {
          type: 'heading',
          text: 'Mobile-First App Overhaul',
        },
        {
          type: 'paragraph',
          text: 'Most volunteers open the shift schedule on their phones. In 3.1.2, navigation, spacing, cards, and forms were refined across the board for small screens so signing up, checking shifts, and managing events work effortlessly on the go.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'New blog in 4 languages:',
              text: 'Updates, release notes, and practical guides now live directly on the landing page in German, French, Italian, and English, complete with live search, an RSS feed, and direct links to the help center.',
            },
            {
              title: 'Stronger subdomain protection:',
              text: 'Reserved, misleading, and offensive names are now automatically blocked when choosing a group subdomain so official addresses stay trustworthy.',
            },
            {
              title: 'Community & transparency:',
              text: 'Our open-source repository now includes a Code of Conduct to encourage respectful collaboration on feedback and pull requests.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Updated Privacy Policy',
          text: 'All details regarding the new server locations in Switzerland and the EU, backups, and data handling are transparently documented in our updated privacy policy.',
        },
      ],
    },
  },
};
