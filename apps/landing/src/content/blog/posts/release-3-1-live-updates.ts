import type { BlogPostDefinition } from '../types';

export const release31LiveUpdatesPost: BlogPostDefinition = {
  slug: 'release-3-1-live-updates',
  publishedAt: '2026-11-27',
  category: 'release',
  version: '3.1',
  readingTimeMinutes: 2,
  author: 'Schichtplan Team',
  helpPath: '/ok/schichten-planen/',
  translations: {
    de: {
      title: 'Release 3.1: Schichten in Echtzeit aktualisieren',
      excerpt:
        'Ab sofort aktualisieren sich freie Plätze im Schichtplan live ohne Neuladen, datenschutzfreundlich, akkuschonend und auch im OK-Bereich aktiv.',
      body: [
        {
          type: 'paragraph',
          text: 'Wenn kurz nach dem Versand des Helferlinks dutzende Personen gleichzeitig auf dem Handy ihre Schichten auswählen, zählt jede Sekunde. Bisher musste die Seite neu geladen werden, um zu sehen, ob ein Platz inzwischen vergeben wurde. Mit Release 3.1 gehört das der Vergangenheit an.',
        },
        {
          type: 'heading',
          text: 'Live-Slot-Aktualisierung über Server-Sent Events (SSE)',
        },
        {
          type: 'paragraph',
          text: 'Sobald sich jemand für eine Schicht einträgt, wieder abmeldet, eine Ersatzsuche startet oder das OK eine Schicht anpasst, aktualisiert sich die Ansicht bei allen anderen Besuchenden automatisch innert eines Augenblicks.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Datenschutzfreundlich gebaut:',
              text: 'Der Live-Stream sendet keinerlei Namen oder Kontaktdaten, sondern nur ein leichtgewichtiges Signal. Die eigentlichen Daten holt der Browser wie gewohnt über die rechtegeprüfte Schnittstelle.',
            },
            {
              title: 'Akkuschonend auf dem Smartphone:',
              text: 'Wird der Browser-Tab in den Hintergrund gelegt, pausiert die Verbindung automatisch. Beim Zurückkehren wird sofort wieder verbunden und der aktuelle Stand geladen.',
            },
            {
              title: 'Auch im OK-Bereich aktiv:',
              text: 'Die Live-Synchronisation läuft sowohl auf dem öffentlichen Schichtplan als auch in der OK-Übersicht, der Schichtplanung und der Anwesenheitsliste.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Übrigens: Versionsanzeige in der Fusszeile',
          text: 'Ganz unten auf jeder Seite findest du neu dezent die laufende Versionsnummer inklusive Commit-Kürzel. Das hilft bei Rückmeldungen und macht transparent, welcher Stand gerade online ist.',
        },
      ],
    },
    fr: {
      title: 'Version 3.1 : Créneaux en temps réel',
      excerpt:
        "Les places libres se mettent désormais à jour en direct sans recharger la page, de manière respectueuse de la vie privée, économe en batterie et aussi dans l'espace CO.",
      body: [
        {
          type: 'paragraph',
          text: "Lorsque des dizaines de bénévoles choisissent leurs créneaux en même temps juste après l'envoi du lien, chaque seconde compte. Jusqu'ici, il fallait rafraîchir la page pour voir si une place venait d'être prise. Avec la version 3.1, c'est terminé.",
        },
        {
          type: 'heading',
          text: 'Mise à jour en direct via Server-Sent Events (SSE)',
        },
        {
          type: 'paragraph',
          text: "Dès qu'une personne s'inscrit, se désinscrit, cherche un remplacement ou que le comité modifie un créneau, l'affichage se met automatiquement à jour chez tous les autres visiteurs en un instant.",
        },
        {
          type: 'list',
          items: [
            {
              title: 'Respect de la vie privée :',
              text: "Le flux en direct ne transmet aucun nom ni coordonnée, uniquement un signal léger. Le navigateur recharge ensuite les données via l'interface sécurisée habituelle.",
            },
            {
              title: 'Économe en batterie sur mobile :',
              text: "Lorsque l'onglet passe en arrière-plan, la connexion se met automatiquement en pause. Dès votre retour, elle reprend et charge l'état actuel.",
            },
            {
              title: "Actif aussi dans l'espace CO :",
              text: "La synchronisation en direct fonctionne aussi bien sur le planning public que dans la vue d'ensemble du comité, la gestion des créneaux et la liste de présence.",
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Numéro de version en pied de page',
          text: 'En bas de chaque page figure désormais discrètement le numéro de version actuel. Pratique pour signaler un retour ou vérifier quelle mise à jour est en ligne.',
        },
      ],
    },
    it: {
      title: 'Versione 3.1: Aggiornamenti dei turni in tempo reale',
      excerpt:
        "I posti liberi nel piano turni si aggiornano ora in diretta senza ricaricare la pagina, nel rispetto della privacy, risparmiando batteria e anche nell'area CO.",
      body: [
        {
          type: 'paragraph',
          text: "Quando decine di volontari scelgono i propri turni contemporaneamente subito dopo l'invio del link, ogni secondo conta. Finora bisognava ricaricare la pagina per vedere se un posto era già stato occupato. Con la versione 3.1 questo è storia passata.",
        },
        {
          type: 'heading',
          text: 'Aggiornamento in tempo reale tramite Server-Sent Events (SSE)',
        },
        {
          type: 'paragraph',
          text: 'Non appena qualcuno si iscrive a un turno, si cancella, cerca un sostituto o il comitato modifica un turno, la schermata si aggiorna automaticamente in un attimo per tutti gli altri visitatori.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Attento alla privacy:',
              text: "Lo stream in diretta non invia alcun nome o contatto, ma solo un segnale leggero. Il browser carica poi i dati tramite l'interfaccia protetta dai permessi.",
            },
            {
              title: 'Risparmio batteria su smartphone:',
              text: 'Quando la scheda passa in background, la connessione si mette in pausa automaticamente. Al ritorno si riconnette subito e aggiorna i dati.',
            },
            {
              title: "Attivo anche nell'area CO:",
              text: 'La sincronizzazione live funziona sia nel piano turni pubblico che nella panoramica del comitato, nella pianificazione e nella lista presenze.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Versione visibile nel piè di pagina',
          text: 'In fondo a ogni pagina trovi ora discretamente il numero di versione in esecuzione, utile per segnalazioni e trasparenza sugli aggiornamenti.',
        },
      ],
    },
    en: {
      title: 'Release 3.1: Real-Time Shift Updates',
      excerpt:
        'Open shift slots now update live without reloading the page: privacy-first, battery-friendly, and active in the organizer area too.',
      body: [
        {
          type: 'paragraph',
          text: 'When dozens of volunteers pick their shifts on their phones right after you share the signup link, every second counts. Previously, you had to refresh the page to see whether a slot had just been taken. With Release 3.1, that is a thing of the past.',
        },
        {
          type: 'heading',
          text: 'Live Slot Updates via Server-Sent Events (SSE)',
        },
        {
          type: 'paragraph',
          text: 'Whenever someone signs up, cancels, looks for a replacement, or an organizer edits a shift, the view updates automatically for everyone else within moments.',
        },
        {
          type: 'list',
          items: [
            {
              title: 'Privacy-first design:',
              text: 'The live stream never broadcasts names or contact details, only a lightweight signal. Each browser then fetches the updated state through the regular permission-checked endpoint.',
            },
            {
              title: 'Battery-friendly on mobile:',
              text: 'When a browser tab moves to the background, the stream pauses automatically. Returning to the tab reconnects immediately and refreshes the latest data.',
            },
            {
              title: 'Active in the organizer area too:',
              text: 'Live synchronization works on both the public shift schedule and inside the organizer overview, shift management, and attendance views.',
            },
          ],
        },
        {
          type: 'callout',
          tone: 'tip',
          title: 'Subtle version display in the footer',
          text: 'At the bottom of every page, you will now see the running version and short commit hash. This is helpful when sharing feedback or checking whether an update is live.',
        },
      ],
    },
  },
};
