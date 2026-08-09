import type { MessageSchema } from '../types'

const de: MessageSchema = {
  nav: {
    ariaLabel: 'Hauptnavigation',
    dashboard: 'Dashboard',
    foodLog: 'Protokoll',
    strategy: 'Strategie',
    more: 'Mehr',
  },
  common: {
    buttons: {
      close: 'Schließen',
      save: 'Speichern',
    },
    aria: {
      goBack: 'Zurück',
    },
  },
  quickAdd: {
    open: 'Essen erfassen',
  },
  dashboard: {
    title: 'Dashboard',
    selectedDate: 'Gewähltes Datum',
    today: {
      label: 'Heute',
      remaining: '{calories} kcal übrig',
      over: '{calories} kcal darüber',
      consumed: '{consumed} von {target} kcal',
      foodLog: 'Protokoll',
    },
    macros: {
      calories: 'Kalorien',
      protein: 'Protein',
      fat: 'Fett',
      carbs: 'Kohlenhydrate',
    },
    energy: {
      title: 'Energie',
      subtitle: 'Tageskalorien im Vergleich zum Ziel',
      target: 'Ziel {calories}',
    },
    insights: {
      title: 'Einblicke',
      average: {
        label: 'Durchschnitt',
        unit: 'kcal pro Tag',
        empty: 'Erfasse einige Tage',
      },
    },
    weight: {
      open: 'Gewichtseinblicke öffnen',
      label: 'Gewichtstrend',
      add: 'Gewicht erfassen',
      building: 'Trend entsteht',
    },
    habits: {
      title: 'Gewohnheiten',
      nutrition: 'Ernährung',
      logged: '{count} von {total} Tagen erfasst',
    },
    empty: {
      title: 'Beginne mit deiner nächsten Mahlzeit',
      body: 'Tippe auf +, um Essen zu erfassen. Vollständige Tage machen deinen Wochenüberblick aussagekräftiger.',
    },
  },
  nutrition: {
    meals: { breakfast: 'Frühstück', lunch: 'Mittagessen', dinner: 'Abendessen', snack: 'Snacks' },
    units: { calories: 'kcal', grams: 'g', kilograms: 'kg' },
    short: { protein: 'P', fat: 'F', carbs: 'KH' },
    fields: {
      calories: 'Kalorien',
      protein: 'Protein (g)',
      carbs: 'Kohlenhydrate (g)',
      fat: 'Fett (g)',
    },
    food: {
      name: 'Lebensmittel',
      namePlaceholder: 'Skyr',
      brand: 'Marke',
      brandPlaceholder: 'Optional',
      servingGrams: 'Portion (g)',
      macrosForServing: 'Nährwerte dieser Portion',
    },
    quickAdd: {
      meal: 'Mahlzeit',
      weight: 'Waagengewicht',
      weightHint:
        'Nutze möglichst eine morgendliche Messung. Der Trend zählt mehr als ein einzelner Tag.',
    },
    weight: {
      title: 'Gewicht erfassen',
      description: 'Eine Messung. Den Rest macht der Trend – alles bleibt auf diesem Gerät.',
    },
    sheet: {
      title: 'Essen erfassen',
      description:
        'Durchsuche deine Lebensmittel, scanne einen Barcode oder gib Nährwerte direkt ein.',
      tabs: { search: 'Suche', scan: 'Scan', quick: 'Schnell', custom: 'Eigenes' },
      search: 'Lebensmittel suchen',
      searchPlaceholder: 'Lebensmittel suchen',
      matches: 'Treffer',
      recents: 'Zuletzt',
      emptyLibrary: 'Noch nichts hier – suche online, scanne oder lege ein Lebensmittel an.',
      noMatches: 'Keines deiner Lebensmittel passt dazu',
      online: 'Open Food Facts',
      onlineSearching: 'Suche läuft …',
      onlineFailed: 'Open Food Facts ist gerade nicht erreichbar',
      onlineNoMatches: 'Keine Online-Treffer',
      perServing: '{grams} g',
      stage: '{name} hinzufügen',
      basketEmpty: 'Noch nichts vorgemerkt',
      adjust: '{name} anpassen',
      less: '{name} verringern',
      more: '{name} erhöhen',
      remove: '{name} entfernen',
      commit: 'Erfassen',
      commitCount: '{count} erfassen',
      committing: 'Speichern …',
      quickHint: 'Nur Nährwerte, ohne Lebensmittel. Nichts landet in deiner Liste.',
      quickAdd: 'Zur Mahlzeit',
      quickName: 'Schnelleintrag',
      customHint: 'Einmal eingeben – danach steht es in deiner Liste und wird lokal gefunden.',
      customAdd: 'Zur Mahlzeit',
      scanAdded: '{name} vorgemerkt',
    },
    scan: {
      hint: 'Richte die Kamera auf den Barcode der Verpackung.',
      flashlight: 'Taschenlampe umschalten',
      cameraFailed:
        'Die Kamera ist nicht verfügbar. Prüfe die Berechtigung und versuche es erneut.',
      lookingUp: 'Barcode wird nachgeschlagen …',
      notFound: 'Open Food Facts kennt kein Produkt zu diesem Barcode',
      failed: 'Dieser Barcode konnte nicht nachgeschlagen werden. Versuche es erneut.',
      cancel: 'Abbrechen',
    },
    toast: {
      foodLogged: '{count} erfasst',
      weightSaved: 'Gewicht erfasst',
      foodDeleted: 'Essen entfernt',
      saveFailed: 'Dieser Eintrag konnte nicht gespeichert werden',
      invalidEntry: 'Prüfe die Werte und versuche es erneut',
      deleteFailed: 'Dieses Essen konnte nicht entfernt werden',
    },
  },
  foodLog: {
    title: 'Ernährungsprotokoll',
    today: 'Heute',
    summary: 'Heutige Nährwertübersicht',
    timeline: 'Verlauf',
    actions: { scan: 'Scan', search: 'Suche', quick: 'Schnell', custom: 'Eigenes' },
    mealCalories: '{calories} kcal',
    addToMeal: 'Essen zu {meal} hinzufügen',
    searchPrompt: 'Lebensmittel suchen',
    logFoods: 'Erfassen',
    empty: {
      title: 'Noch nichts erfasst',
      body: 'Tippe auf +, um dein erstes Essen hinzuzufügen. Mahlzeiten bleiben flexibel.',
    },
    emptyMeal: 'Keine Lebensmittel in dieser Mahlzeit',
    delete: '{name} entfernen',
  },
  insights: {
    title: 'Einblicke',
    weight: {
      trend: 'Gewichtstrend',
    },
    note: 'Einblicke sind Schätzungen aus deinen Einträgen. Ein vollständiger Tag ist nützlicher als ein perfekt wirkender Teil-Tag.',
  },
  strategy: {
    title: 'Strategie',
    checkIn: {
      body: 'Erfasse sieben vollständige Tage, bevor du den Plan anpasst. Drei Wochen zeigen einen belastbaren Trend.',
    },
    plan: {
      eyebrow: 'Aktuelle Ziele',
      title: 'Nachhaltiges Defizit',
      active: 'Aktiv',
    },
    habits: {
      title: 'Was den Plan bewegt',
      log: 'Vollständig Essen erfassen',
      logBody: 'Teil-Tage verzerren den Wochenüberblick',
      strength: 'Krafttraining',
      strengthBody: 'Drei Einheiten pro Woche',
      steps: 'Tägliche Bewegung',
      stepsBody: 'Auf 8.000–10.000 Schritte steigern',
    },
  },
  settings: {
    title: 'Einstellungen',
    appearance: {
      title: 'Darstellung',
      darkMode: 'Dunkler Modus',
    },
    language: {
      title: 'Sprache',
      label: 'App-Sprache',
      // Diese Sprache in ihrem eigenen Namen — bleibt in jedem Katalog
      // unübersetzt.
      nativeName: 'Deutsch',
    },
    data: {
      title: 'Deine Daten',
      description:
        'Alle Daten leben in diesem Browser. Exportiere sie jederzeit — sie gehören dir.',
      export: 'Daten exportieren',
      import: 'Daten importieren',
      importSuccess: 'Daten importiert',
      importError: 'Diese Datei konnte nicht importiert werden',
      invalidBackup: 'Diese Datei ist kein Backup dieser App',
      exportError: 'Deine Daten konnten nicht exportiert werden',
    },
  },
  pwa: {
    updateAvailable: 'Eine neue Version ist verfügbar',
    reload: 'Neu laden',
    dismiss: 'Update-Hinweis ausblenden',
    install: {
      banner: {
        title: 'App installieren',
        body: 'Füge sie zum Startbildschirm hinzu — offline und im Vollbild.',
        action: 'Installieren',
        later: 'Später',
      },
      dialog: {
        title: 'App installieren',
        description:
          'Installiert öffnet sie sich wie jede andere App — im Vollbild, offline, und deine Notizen bleiben auf diesem Gerät.',
        action: 'Installieren',
        prompt: 'Dein Browser kann sie direkt installieren.',
        ios: {
          intro: 'In Safari:',
          share: 'Tippe auf „Teilen“ in der Symbolleiste',
          add: 'Wähle „Zum Home-Bildschirm“',
          confirm: 'Tippe auf „Hinzufügen“',
          note: 'Nur Safari kann unter iOS Apps installieren.',
        },
        android: {
          intro: 'Im Browser-Menü:',
          menu: 'Öffne das Menü (⋮)',
          install: 'Wähle „App installieren“ oder „Zum Startbildschirm“',
          confirm: 'Bestätige die Installation',
        },
        other: {
          intro: 'In deinem Browser:',
          menu: 'Suche „Installieren“ in der Adressleiste oder im Browser-Menü',
          confirm: 'Bestätige die Installation',
        },
      },
      settings: {
        title: 'Installieren',
        description: 'Füge die App zum Startbildschirm hinzu — für Offline-Zugriff.',
        action: 'Anleitung anzeigen',
        installed: 'Diese App ist installiert.',
      },
    },
  },
}

export default de
