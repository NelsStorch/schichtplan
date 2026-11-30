import type { BlogPostDefinition } from '../types';

export const datenschutzHelferlistenPost: BlogPostDefinition = {
  slug: 'datenschutz-helferlisten',
  publishedAt: '2026-10-28',
  category: 'community',
  readingTimeMinutes: 3,
  author: 'Schichtplan Team',
  helpPath: '/wissen/wer-sieht-was/',
  translations: {
    de: {
      title: 'Warum offene Excel-Listen für Helfer*innen heikel sind',
      excerpt:
        'Telefonnummern und E-Mail-Adressen in frei zugänglichen Tabellen oder Gruppenchats sind ein Datenschutzrisiko. So geht es einfach und sicher.',
      body: [
        {
          type: 'paragraph',
          text: 'Der Klassiker vor jedem Anlass: Jemand erstellt eine Online-Tabelle, kopiert den Bearbeitungslink in den Eltern-Chat und bittet alle, Namen, Handynummer und E-Mail einzutragen. Praktisch – aber aus Datenschutzsicht problematisch.',
        },
        {
          type: 'heading',
          text: 'Was bei offenen Tabellen schiefgeht',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Alle sehen alles:',
              text: 'Jede Person mit dem Link kann sämtliche Namen, Telefonnummern und E-Mail-Adressen herunterladen oder weiterleiten.',
            },
            {
              title: 'Versehentliches Überschreiben:',
              text: 'Auf dem Handy tippt man schnell in die falsche Zeile und löscht aus Versehen den Eintrag einer anderen Person.',
            },
            {
              title: 'Daten bleiben ewig liegen:',
              text: 'Nach dem Anlass vergisst man die Tabelle – drei Jahre später sind die Kontaktdaten noch immer abrufbar.',
            },
          ],
        },
        {
          type: 'heading',
          text: 'Wie der Schichtplan Helferdaten schützt',
        },
        {
          type: 'paragraph',
          text: 'Datenschutz gemäss Schweizer Datenschutzgesetz (nDSG) ist bei uns kein Nachgedanke, sondern von Grund auf eingebaut:',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Strikte Trennung nach Berechtigung:',
              text: 'Kontaktdaten wie Telefonnummer und E-Mail sehen ausschliesslich das OK und die Abteilungsleitung – niemals fremde Gäste.',
            },
            {
              title: '«Nur für Mitglieder»-Modus:',
              text: 'Abteilungen können interne Anlässe komplett vor Aussenstehenden verbergen und gezielt über persönliche Zugangslinks einladen.',
            },
            {
              title: 'Automatische Löschfristen:',
              text: 'Antworten auf Zusatzfragen (z. B. Allergien oder T-Shirt-Grössen) werden nach Ablauf der gewählten Aufbewahrungsfrist automatisch entfernt.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Offen und nachprüfbar',
          text: 'Der gesamte Quellcode des Schichtplans ist Open Source auf GitHub einsehbar – ohne verstecktes Tracking und ohne Werbung.',
        },
      ],
    },
    fr: {
      title: 'Pourquoi les tableaux Excel ouverts posent problème pour les bénévoles',
      excerpt:
        'Partager des numéros de téléphone et des e-mails dans des feuilles publiques comporte des risques pour la vie privée. Voici comment faire simple et sûr.',
      body: [
        {
          type: 'paragraph',
          text: "C'est un grand classique avant chaque fête : créer un tableur en ligne, envoyer le lien dans le groupe WhatsApp et demander à chacun d'y noter son nom, son téléphone et son e-mail. Pratique, mais risqué pour la protection des données.",
        },
        {
          type: 'heading',
          text: 'Les pièges des tableaux partagés',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Tout le monde voit tout :',
              text: "Toute personne disposant du lien peut consulter ou copier l'ensemble des numéros et adresses e-mail.",
            },
            {
              title: 'Modifications accidentelles :',
              text: "Sur smartphone, il est très facile d'effacer par erreur l'inscription d'une autre personne.",
            },
            {
              title: 'Données oubliées :',
              text: "Des années après l'événement, le fichier reste souvent accessible en ligne.",
            },
          ],
        },
        {
          type: 'heading',
          text: 'Comment nous protégeons les données',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Accès selon les rôles :',
              text: 'Seuls le comité et la direction voient les coordonnées complètes – jamais les visiteurs externes.',
            },
            {
              title: 'Mode réservé aux membres :',
              text: 'Les événements internes peuvent rester invisibles aux personnes extérieures, avec des liens d’invitation ciblés.',
            },
            {
              title: 'Suppression automatique :',
              text: 'Les réponses aux questions complémentaires (allergies, tailles, etc.) sont automatiquement effacées après le délai choisi.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Transparent et open source',
          text: 'Le code source complet est disponible sur GitHub – sans publicité ni pistage caché.',
        },
      ],
    },
    it: {
      title: 'Perché i fogli Excel aperti sono rischiosi per i volontari',
      excerpt:
        'Numeri di telefono ed e-mail in tabelle pubbliche o chat di gruppo sono un rischio per la privacy. Ecco come gestire tutto in modo semplice e sicuro.',
      body: [
        {
          type: 'paragraph',
          text: 'Il classico prima di ogni evento: creare una tabella online, incollare il link nella chat dei genitori e chiedere a tutti di inserire nome, cellulare ed e-mail. Comodo, ma problematico per la protezione dei dati.',
        },
        {
          type: 'heading',
          text: 'Cosa va storto con le tabelle aperte',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Tutti vedono tutto:',
              text: 'Chiunque abbia il link può scaricare o inoltrare tutti i numeri di telefono e gli indirizzi e-mail.',
            },
            {
              title: 'Sovrascritture accidentali:',
              text: 'Dallo smartphone è facilissimo cancellare per sbaglio la riga di un’altra persona.',
            },
            {
              title: 'Dati dimenticati online:',
              text: "Dopo l'evento la tabella rimane accessibile per anni.",
            },
          ],
        },
        {
          type: 'heading',
          text: 'Come proteggiamo i dati dei volontari',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Visibilità per ruolo:',
              text: 'Solo il comitato e la direzione vedono i contatti completi, mai gli ospiti esterni.',
            },
            {
              title: 'Modalità solo per membri:',
              text: 'Gli eventi interni possono restare completamente nascosti agli esterni, con link di invito mirati.',
            },
            {
              title: 'Cancellazione automatica:',
              text: 'Le risposte alle domande aggiuntive (es. allergie) vengono rimosse automaticamente allo scadere del termine scelto.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Trasparente e open source',
          text: "L'intero codice sorgente è pubblico su GitHub – senza pubblicità né tracciamento nascosto.",
        },
      ],
    },
    en: {
      title: 'Why Open Spreadsheets Are Risky for Volunteer Signups',
      excerpt:
        'Sharing phone numbers and email addresses in public spreadsheets or group chats creates privacy risks. Here is a simpler, safer way.',
      body: [
        {
          type: 'paragraph',
          text: 'It happens before almost every event: someone creates an online spreadsheet, drops the edit link into a parents’ chat, and asks everyone to enter their name, mobile number, and email. Convenient, but risky from a privacy standpoint.',
        },
        {
          type: 'heading',
          text: 'What goes wrong with open spreadsheets',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Everyone sees everything:',
              text: 'Anyone with the link can view, download, or forward every volunteer’s phone number and email address.',
            },
            {
              title: 'Accidental overwrites:',
              text: 'On a phone screen, it is easy to tap the wrong row and delete someone else’s shift signup.',
            },
            {
              title: 'Data lingers forever:',
              text: 'After the event, the spreadsheet is forgotten, leaving personal contact details exposed years later.',
            },
          ],
        },
        {
          type: 'heading',
          text: 'How Schichtplan protects volunteer data',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Role-based visibility:',
              text: 'Only organizers and group leaders see contact details like phone numbers and emails, never outside guests.',
            },
            {
              title: 'Members-only mode:',
              text: 'Groups can hide internal events completely from outsiders and invite helpers via controlled access links.',
            },
            {
              title: 'Automatic retention cleanup:',
              text: 'Answers to custom questions (such as allergies or shirt sizes) are automatically deleted once the chosen retention period expires.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Open and verifiable',
          text: 'The entire source code is open source on GitHub, with zero ads and no hidden tracking.',
        },
      ],
    },
  },
};
