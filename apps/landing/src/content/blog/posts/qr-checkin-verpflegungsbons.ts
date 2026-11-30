import type { BlogPostDefinition } from '../types';

export const qrCheckinCateringPost: BlogPostDefinition = {
  slug: 'qr-checkin-verpflegungsbons',
  publishedAt: '2026-11-15',
  category: 'guide',
  readingTimeMinutes: 4,
  author: 'Schichtplan Team',
  helpPath: '/helfen/einchecken/',
  translations: {
    de: {
      title: 'QR-Code Check-in und digitale Verpflegungsbons: Stressfrei am Festbetrieb',
      excerpt:
        'Wie Fest-OKs mit einem ausgedruckten QR-Aushang Anwesenheiten erfassen und Essensbons ohne Papier-Coupons direkt am Smartphone ausgeben.',
      body: [
        {
          type: 'paragraph',
          text: 'An einer Dorfchilbi, einem Sommerfest oder einem grossen Lager-Besuchstag hat das OK alle Hände voll zu tun. Wer ist zur Schicht erschienen? Wer hat sein Helfermenü bereits bezogen? Papierlisten und abgerissene Bons gehen im Trubel schnell verloren.',
        },
        {
          type: 'heading',
          text: '1. Selbst-Check-in per QR-Code am Einsatzort',
        },
        {
          type: 'paragraph',
          text: 'In den Anlass-Einstellungen lässt sich der QR-Check-in mit einem Klick aktivieren. Das System erzeugt direkt einen druckfertigen A4-Aushang mit QR-Code in den Farben eurer Abteilung – ganz ohne externe Dienste.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Aushang aufhängen:',
              text: 'Hängt das A4-Blatt am Helferbüro, hinter der Bar oder beim Grillstand auf.',
            },
            {
              title: 'Scannen & fertig:',
              text: 'Helfende scannen den Code kurz vor oder nach Schichtbeginn mit ihrer Handykamera und sind sofort als anwesend markiert.',
            },
            {
              title: 'Jederzeit erneuerbar:',
              text: 'Falls ein Foto des Codes die Runde macht, erzeugt die OK-Leitung mit einem Klick einen neuen Geheimcode.',
            },
          ],
        },
        {
          type: 'heading',
          text: '2. Digitale Verpflegungsbons mit Wisch-Schutz',
        },
        {
          type: 'paragraph',
          text: 'Sobald Helfende eingecheckt sind (oder ab der eingestellten Vorlaufzeit, z. B. zwei Stunden vor der Nachmittagsschicht), erscheinen ihre Verpflegungsbons automatisch auf dem eigenen Smartphone.',
        },
        {
          type: 'paragraph',
          text: 'Am Grillstand wischen die Helfenden den Bon vor den Augen des Standpersonals ein – niemand muss fremde Handys anfassen. Danach läuft 120 Sekunden lang eine grosse Live-Uhrzeit mit Sekundenanzeige und Countdown, sodass Screenshots sofort auffallen.',
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Sauberer Kassensturz nach dem Fest',
          text: 'Im OK-Anwesenheitspanel siehst du unter «Verpflegungs-Statistik» auf einen Blick, wie viele Menüs und Getränke ausgegeben und tatsächlich eingelöst wurden – ideal für die Abrechnung der Festkasse.',
        },
      ],
    },
    fr: {
      title: 'Check-in par code QR et bons repas numériques : la fête sans stress',
      excerpt:
        'Comment les comités enregistrent les présences avec une simple affiche QR et distribuent des bons repas numériques directement sur smartphone.',
      body: [
        {
          type: 'paragraph',
          text: "Lors d'une fête de village ou d'un grand camp, le comité d'organisation a déjà beaucoup à gérer. Qui s'est présenté à son créneau ? Qui a déjà pris son repas bénévole ? Les listes papier et les tickets se perdent vite dans l'agitation.",
        },
        {
          type: 'heading',
          text: '1. Auto-check-in par code QR sur place',
        },
        {
          type: 'paragraph',
          text: "Dans les paramètres de l'événement, activez le check-in QR en un clic. L'application génère une affiche A4 prête à imprimer aux couleurs de votre groupe.",
        },
        {
          type: 'list',
          items: [
            {
              title: 'Afficher sur place :',
              text: 'Placez la feuille A4 au bureau des bénévoles, derrière le bar ou au stand grillades.',
            },
            {
              title: 'Scanner et valider :',
              text: 'Les bénévoles scannent le code avec leur téléphone juste avant leur créneau et apparaissent immédiatement comme présents.',
            },
            {
              title: 'Renouvelable à tout moment :',
              text: 'Si le code est partagé en dehors du site, le comité peut générer un nouveau code en un clic.',
            },
          ],
        },
        {
          type: 'heading',
          text: '2. Bons repas numériques anti-capture',
        },
        {
          type: 'paragraph',
          text: "Dès le check-in (ou à partir du délai configuré avant le créneau), les bons apparaissent sur le téléphone du bénévole. Au stand, il suffit de glisser pour valider devant l'équipe : une horloge en direct de 120 secondes empêche l'utilisation de captures d'écran.",
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Bilan clair après la fête',
          text: 'Dans le panneau des présences, les statistiques de restauration indiquent exactement combien de menus et de boissons ont été utilisés.',
        },
      ],
    },
    it: {
      title: 'Check-in con codice QR e buoni pasto digitali: feste senza stress',
      excerpt:
        'Come i comitati registrano le presenze con un semplice foglio QR e gestiscono i buoni pasto direttamente sullo smartphone dei volontari.',
      body: [
        {
          type: 'paragraph',
          text: 'Durante una festa di paese o una grande giornata al campo, il comitato ha già mille cose da seguire. Chi è arrivato al proprio turno? Chi ha già ritirato il pasto? Liste di carta e biglietti si perdono facilmente.',
        },
        {
          type: 'heading',
          text: '1. Auto-check-in con codice QR sul posto',
        },
        {
          type: 'paragraph',
          text: "Nelle impostazioni dell'evento basta attivare il check-in QR. Il sistema genera un foglio A4 pronto per la stampa con i colori della tua sezione.",
        },
        {
          type: 'list',
          items: [
            {
              title: 'Appendere il foglio:',
              text: "Posiziona il foglio A4 all'ufficio volontari, al bar o allo stand griglia.",
            },
            {
              title: 'Scansionare e via:',
              text: 'I volontari scansionano il codice con lo smartphone prima del turno e risultano subito presenti.',
            },
            {
              title: 'Rinnovabile in ogni momento:',
              text: 'Se necessario, la direzione CO può generare un nuovo codice segreto con un clic.',
            },
          ],
        },
        {
          type: 'heading',
          text: '2. Buoni pasto digitali protetti da screenshot',
        },
        {
          type: 'paragraph',
          text: "Dopo il check-in (o nell'anticipo configurato prima del turno), i buoni appaiono sullo smartphone. Allo stand il volontario striscia il dito davanti al personale: un orologio live di 120 secondi impedisce l'uso di screenshot.",
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Conteggio preciso a fine festa',
          text: 'Nella panoramica presenze trovi le statistiche complete di quanti menu e bevande sono stati emessi e riscossi.',
        },
      ],
    },
    en: {
      title: 'QR Code Check-In & Digital Catering Vouchers: Smooth Festival Operations',
      excerpt:
        'How event organizers track attendance with a single printed QR sheet and issue meal vouchers straight to volunteers’ smartphones.',
      body: [
        {
          type: 'paragraph',
          text: 'At a village festival or big camp visitor day, organizers already have their hands full. Who showed up for their shift? Who already claimed their volunteer meal? Paper sheets and tear-off coupons get lost fast.',
        },
        {
          type: 'heading',
          text: '1. Self-Service QR Check-In On Site',
        },
        {
          type: 'paragraph',
          text: 'Enable QR check-in in your event settings with one click. The app generates a print-ready A4 poster in your group’s brand colors, with no third-party QR services required.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Hang the poster:',
              text: 'Place the A4 sheet at the volunteer desk, behind the bar, or at the food stand.',
            },
            {
              title: 'Scan & done:',
              text: 'Volunteers scan the code with their phone camera around shift start and are immediately marked present.',
            },
            {
              title: 'Rotate anytime:',
              text: 'If a photo of the QR code leaks, organizers can regenerate the secret token in one click.',
            },
          ],
        },
        {
          type: 'heading',
          text: '2. Digital Meal Vouchers with Anti-Screenshot Protection',
        },
        {
          type: 'paragraph',
          text: 'Once checked in (or within your configured lead time before a shift), vouchers appear automatically on the volunteer’s phone. At the food stand, they swipe to redeem in front of staff, triggering a 120-second live clock with ticking seconds so screenshots are spotted instantly.',
        },
        {
          type: 'callout',
          tone: 'info',
          title: 'Clean reconciliation after the event',
          text: 'The organizer attendance panel includes a catering summary showing issued vs. redeemed vouchers per item. This is ideal for settling festival accounts.',
        },
      ],
    },
  },
};
